"""Pharmacy ViewSets: inventory, prescription queue, and point-of-sale billing.

RBAC: inventory + prescription queue are managed by pharmacy accounts.
Doctors may read inventory and create prescriptions (write to the queue);
patients have no access. Sales are pharmacy-only and scoped to the caller's
own pharmacy.
"""
from datetime import date as date_cls
from decimal import Decimal

from django.db.models import ProtectedError, Sum
from django.db.models import F
from django.utils import timezone
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, mixins, permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response

from core.permissions import IsDoctorOrPharmacy, IsPharmacy

from .models import InventoryItem, Pharmacy, Prescription, PrescriptionStatus, Sale
from .serializers import (
    InventoryItemSerializer,
    PrescriptionSerializer,
    SaleCreateSerializer,
    SaleSerializer,
)
from .services import SaleValidationError, create_sale


def _own_pharmacy(request) -> Pharmacy:
    """The Pharmacy linked to the caller. 403 if none is linked."""
    pharmacy = Pharmacy.objects.filter(user=request.user).first()
    if pharmacy is None:
        raise PermissionDenied("no pharmacy linked to this account")
    return pharmacy


@extend_schema(tags=["pharmacy"])
class InventoryItemViewSet(viewsets.ModelViewSet):
    serializer_class = InventoryItemSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["category", "brand"]
    search_fields = ["name", "brand", "category"]
    ordering_fields = ["name", "quantity", "price"]

    def get_permissions(self):
        # Doctor + pharmacy may read; only pharmacy may mutate stock.
        if self.request.method in permissions.SAFE_METHODS:
            return [IsDoctorOrPharmacy()]
        return [IsPharmacy()]

    def get_queryset(self):
        qs = InventoryItem.objects.all()
        # Pharmacy role sees only its own inventory (§11.2). Doctor keeps the
        # cross-pharmacy read (stock checks across pharmacies, §11.2).
        if getattr(self.request.user, "role", None) == "pharmacy":
            qs = qs.filter(pharmacy=_own_pharmacy(self.request))
        # POS typeahead: ?in_stock=1 hides zero-quantity items (not camelized).
        if self.request.query_params.get("in_stock") == "1":
            qs = qs.filter(quantity__gt=0)
        return qs

    def destroy(self, request, *args, **kwargs):
        # A billed item is PROTECT-referenced by SaleItem — turn the DB guard
        # into a clean 409 instead of a 500 (§23.5).
        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response(
                {"detail": "item has recorded sales and cannot be deleted"},
                status=status.HTTP_409_CONFLICT,
            )

    @extend_schema(responses=InventoryItemSerializer(many=True))
    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        """Items at or below their reorder threshold."""
        items = self.get_queryset().filter(quantity__lte=F("low_stock_threshold"))
        page = self.paginate_queryset(items)
        if page is not None:
            return self.get_paginated_response(self.get_serializer(page, many=True).data)
        return Response(self.get_serializer(items, many=True).data)


@extend_schema(tags=["pharmacy"])
class PrescriptionViewSet(viewsets.ModelViewSet):
    """The prescription queue (FIFO)."""

    queryset = Prescription.objects.all()
    serializer_class = PrescriptionSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter]
    filterset_fields = ["status"]
    search_fields = ["patient_name", "medication", "doctor_name"]

    def get_permissions(self):
        # Doctor + pharmacy may create/read; only pharmacy may fill/reject.
        if self.action in ("fill", "reject"):
            return [IsPharmacy()]
        return [IsDoctorOrPharmacy()]

    @extend_schema(responses=PrescriptionSerializer)
    @action(detail=True, methods=["post"])
    def fill(self, request, pk=None):
        prescription = self.get_object()
        prescription.status = PrescriptionStatus.FILLED
        prescription.filled_by = request.user
        prescription.save(update_fields=["status", "filled_by"])
        return Response(self.get_serializer(prescription).data)

    @extend_schema(responses=PrescriptionSerializer)
    @action(detail=True, methods=["post"])
    def reject(self, request, pk=None):
        prescription = self.get_object()
        prescription.status = PrescriptionStatus.REJECTED
        prescription.filled_by = request.user
        prescription.save(update_fields=["status", "filled_by"])
        return Response(self.get_serializer(prescription).data)


@extend_schema(tags=["pharmacy"])
class SaleViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """Point-of-sale bills. Immutable by design — no update/delete (§23.2).

    All actions are pharmacy-only and scoped to the caller's own pharmacy, so a
    cross-pharmacy ``GET /api/sales/{id}/`` is a 404 (never leaks a bill).
    """

    permission_classes = [IsPharmacy]
    serializer_class = SaleSerializer

    def get_queryset(self):
        qs = (
            Sale.objects.filter(pharmacy=_own_pharmacy(self.request))
            .prefetch_related("items")
            .order_by("-created_at")
        )
        d = self.request.query_params.get("date")
        if d == "today":
            qs = qs.filter(created_at__date=timezone.localdate())
        elif d:
            try:
                parsed = date_cls.fromisoformat(d)
            except ValueError:
                raise ValidationError({"detail": "invalid date format; use YYYY-MM-DD"})
            qs = qs.filter(created_at__date=parsed)
        return qs

    def create(self, request, *args, **kwargs):
        serializer = SaleCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            sale = create_sale(
                user=request.user,
                pharmacy=_own_pharmacy(request),
                **serializer.validated_data,
            )
        except SaleValidationError as exc:
            # camelCase renderer converts inventory_item_id → inventoryItemId in
            # the error `lines`.
            return Response(exc.payload, status=exc.status)
        return Response(SaleSerializer(sale).data, status=status.HTTP_201_CREATED)

    @extend_schema(responses={200: None})
    @action(detail=False, methods=["get"])
    def summary(self, request):
        """Aggregate count + revenue for the dashboard cards (pagination-safe)."""
        qs = self.get_queryset()
        revenue = qs.aggregate(r=Sum("grand_total"))["r"] or Decimal("0.00")
        return Response(
            {"count": qs.count(), "revenue": str(revenue.quantize(Decimal("0.01")))}
        )

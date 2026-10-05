"""Pharmacy ViewSets.

RBAC: inventory + prescription queue are managed by pharmacy accounts.
Doctors may read inventory and create prescriptions (write to the queue);
patients have no access. Reads of inventory are allowed for doctor + pharmacy.
"""
from django_filters.rest_framework import DjangoFilterBackend
from drf_spectacular.utils import extend_schema
from rest_framework import filters, permissions, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from core.permissions import IsApprovedPharmacy, IsApprovedProvider, IsDoctorOrPharmacy

from .models import InventoryItem, Prescription, PrescriptionStatus, Sale
from .serializers import InventoryItemSerializer, PrescriptionSerializer, SaleSerializer


@extend_schema(tags=["pharmacy"])
class SaleViewSet(viewsets.ModelViewSet):
    """Pharmacy POS billing: create a bill (atomically decrements stock) and
    browse past sales. Approved pharmacy only."""

    queryset = Sale.objects.prefetch_related("items").all()
    serializer_class = SaleSerializer
    permission_classes = [IsApprovedPharmacy]
    http_method_names = ["get", "post", "head", "options"]


@extend_schema(tags=["pharmacy"])
class InventoryItemViewSet(viewsets.ModelViewSet):
    queryset = InventoryItem.objects.all()
    serializer_class = InventoryItemSerializer
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["category", "brand"]
    search_fields = ["name", "brand", "category"]
    ordering_fields = ["name", "quantity", "price"]

    def get_permissions(self):
        # Doctor + pharmacy may read; only an APPROVED pharmacy may mutate stock.
        # Role alone is insufficient — an unverified/rejected/suspended pharmacy
        # must not retain write capability (spec §5 server-side gating).
        if self.request.method in permissions.SAFE_METHODS:
            return [IsDoctorOrPharmacy()]
        return [IsApprovedPharmacy()]

    @extend_schema(responses=InventoryItemSerializer(many=True))
    @action(detail=False, methods=["get"], url_path="low-stock")
    def low_stock(self, request):
        """Items at or below their reorder threshold."""
        # Compare quantity to the per-row threshold using an F() expression.
        from django.db.models import F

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
        # Only an APPROVED pharmacy may fill/reject; reads are open to doctor +
        # pharmacy; writes (prescribe) require an APPROVED provider so an
        # unverified/self-claimed doctor or pharmacy cannot touch the queue.
        if self.action in ("fill", "reject"):
            return [IsApprovedPharmacy()]
        if self.request.method in permissions.SAFE_METHODS:
            return [IsDoctorOrPharmacy()]
        return [IsApprovedProvider()]

    @extend_schema(responses=PrescriptionSerializer)
    @action(detail=True, methods=["post"])
    def fill(self, request, pk=None):
        """Fill a prescription; when it is linked to stock, decrement it
        atomically and refuse to fill more than what's on hand."""
        from django.db import transaction

        with transaction.atomic():
            prescription = (
                Prescription.objects.select_for_update().select_related("inventory_item").get(pk=self.get_object().pk)
            )
            item = prescription.inventory_item
            if item is not None:
                if item.quantity < prescription.quantity:
                    return Response(
                        {"detail": f"Insufficient stock for {item.name} ({item.quantity} left)."},
                        status=400,
                    )
                item.quantity -= prescription.quantity
                item.save(update_fields=["quantity"])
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

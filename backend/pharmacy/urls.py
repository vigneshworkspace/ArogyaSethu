from rest_framework.routers import DefaultRouter

from .views import InventoryItemViewSet, PrescriptionViewSet, SaleViewSet

router = DefaultRouter()
router.register("inventory", InventoryItemViewSet, basename="inventory")
router.register("prescriptions", PrescriptionViewSet, basename="prescription")
router.register("sales", SaleViewSet, basename="sale")

urlpatterns = router.urls

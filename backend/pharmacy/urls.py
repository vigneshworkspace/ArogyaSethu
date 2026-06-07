from rest_framework.routers import DefaultRouter

from .views import InventoryItemViewSet, PrescriptionViewSet

router = DefaultRouter()
router.register("inventory", InventoryItemViewSet, basename="inventory")
router.register("prescriptions", PrescriptionViewSet, basename="prescription")

urlpatterns = router.urls

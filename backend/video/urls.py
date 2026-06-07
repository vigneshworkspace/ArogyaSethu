from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import AgoraTokenView, CallInviteViewSet

# Mounted under /api/video/ in config/urls.py
router = DefaultRouter()
router.register("calls", CallInviteViewSet, basename="call")

urlpatterns = [
    path("token/", AgoraTokenView.as_view(), name="video-token"),
] + router.urls

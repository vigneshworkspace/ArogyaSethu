from django.urls import path
from rest_framework.routers import DefaultRouter

from .views import AgoraRtmTokenView, AgoraTokenView, CallInviteViewSet

# Mounted under /api/video/ in config/urls.py
router = DefaultRouter()
router.register("calls", CallInviteViewSet, basename="call")

urlpatterns = [
    path("token/", AgoraTokenView.as_view(), name="video-token"),
    path("rtm-token/", AgoraRtmTokenView.as_view(), name="video-rtm-token"),
] + router.urls

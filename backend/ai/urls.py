from django.urls import path

from .views import ChatView, SymptomCheckerView

# Mounted under /api/ai/ in config/urls.py
urlpatterns = [
    path("chat/", ChatView.as_view(), name="ai-chat"),
    path("symptoms/", SymptomCheckerView.as_view(), name="ai-symptoms"),
]

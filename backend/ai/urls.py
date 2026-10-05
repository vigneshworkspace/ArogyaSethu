from django.urls import path

from .views import ChatStreamView, ChatView, PredictView, SymptomCheckerView

# Mounted under /api/ai/ in config/urls.py
urlpatterns = [
    path("chat/", ChatView.as_view(), name="ai-chat"),
    path("chat/stream/", ChatStreamView.as_view(), name="ai-chat-stream"),
    path("predict/<str:disease>/", PredictView.as_view(), name="ai-predict"),
    path("symptoms/", SymptomCheckerView.as_view(), name="ai-symptoms"),
]

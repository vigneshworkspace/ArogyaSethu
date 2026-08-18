from django.urls import path

from .views import AdminStatsView, AdminUserListView, AdminUserRoleView

# Mounted at /api/admin/ by config/urls.py. Deliberately NOT named "admin" —
# the app is "adminportal" so it never clashes with django.contrib.admin, and
# /api/admin/ does not collide with the Django admin site at /admin/.
urlpatterns = [
    path("stats/", AdminStatsView.as_view(), name="admin-stats"),
    path("users/", AdminUserListView.as_view(), name="admin-users"),
    path(
        "users/<int:user_id>/role/",
        AdminUserRoleView.as_view(),
        name="admin-user-role",
    ),
]

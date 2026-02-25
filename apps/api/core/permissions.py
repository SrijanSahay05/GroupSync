"""
FORGE — Core Permissions
Reusable DRF permission classes.
"""
from rest_framework.permissions import BasePermission


class IsOwner(BasePermission):
    """Permission to only allow owners of an object to access it."""

    def has_object_permission(self, request, view, obj):
        if hasattr(obj, "user"):
            return obj.user == request.user
        if hasattr(obj, "owner"):
            return obj.owner == request.user
        return False


class IsAdminOrReadOnly(BasePermission):
    """Allow read-only access to any request, but only admin can write."""

    def has_permission(self, request, view):
        if request.method in ("GET", "HEAD", "OPTIONS"):
            return True
        return request.user and request.user.is_staff

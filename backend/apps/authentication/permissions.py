from rest_framework import permissions

class IsAdminUserRole(permissions.BasePermission):
    """
    Allows access only to users with the 'admin' role or Django superusers/staff.
    """
    message = "Administrative privilege required to access this resource."

    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role == 'admin' or request.user.is_staff or request.user.is_superuser)
        )


class IsSupportUserRole(permissions.BasePermission):
    """
    Allows access to Admin and Support staff roles.
    """
    message = "Support or administrative privilege required."

    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role in ['admin', 'support'] or request.user.is_staff or request.user.is_superuser)
        )


class IsTechnicianUserRole(permissions.BasePermission):
    """
    Allows access to Technicians and Admin roles.
    """
    message = "Technician or administrative privilege required."

    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role in ['admin', 'technician'] or request.user.is_staff or request.user.is_superuser)
        )


class IsCustomerUserRole(permissions.BasePermission):
    """
    Allows access to verified Customer accounts.
    """
    message = "Customer account required."

    def has_permission(self, request, view):
        return bool(
            request.user and
            request.user.is_authenticated and
            request.user.role == 'customer'
        )


class IsOwnerOrAdmin(permissions.BasePermission):
    """
    Object-level permission allowing owners or admins to access/modify resources.
    """
    message = "You do not have permission to view or modify this record."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        # Admins & Staff always have full access
        if request.user.role == 'admin' or request.user.is_staff or request.user.is_superuser:
            return True

        # Check customer/user association
        if hasattr(obj, 'customer'):
            return obj.customer == request.user
        if hasattr(obj, 'user'):
            return obj.user == request.user
        if hasattr(obj, 'rental') and hasattr(obj.rental, 'customer'):
            return obj.rental.customer == request.user

        # If object is the User model itself
        return obj == request.user


class IsAdminOrReadOnly(permissions.BasePermission):
    """
    Allows read-only access (GET, HEAD, OPTIONS) to any authenticated user,
    but write operations (POST, PUT, PATCH, DELETE) require Admin role.
    """
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return bool(request.user and request.user.is_authenticated)
        return bool(
            request.user and
            request.user.is_authenticated and
            (request.user.role == 'admin' or request.user.is_staff or request.user.is_superuser)
        )


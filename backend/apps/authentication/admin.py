from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, CustomerPreference, AdminActivityLog

class CustomerPreferenceInline(admin.StackedInline):
    model = CustomerPreference
    can_delete = False
    verbose_name_plural = 'Customer Preferences'

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'role', 'phone', 'city', 'is_staff', 'is_active')
    list_filter = ('role', 'is_staff', 'is_active')
    fieldsets = UserAdmin.fieldsets + (
        ('APPLINEX Profile', {'fields': ('role', 'phone', 'address', 'city', 'postal_code', 'profile_image', 'kyc_status', 'kyc_document_type', 'kyc_document_number')}),
    )
    inlines = [CustomerPreferenceInline]

@admin.register(CustomerPreference)
class CustomerPreferenceAdmin(admin.ModelAdmin):
    list_display = ('user', 'property_type', 'family_size', 'budget', 'rental_duration', 'account_status', 'updated_at')
    list_filter = ('property_type', 'account_status')
    search_fields = ('user__username', 'user__email')

@admin.register(AdminActivityLog)
class AdminActivityLogAdmin(admin.ModelAdmin):
    list_display = ('created_at', 'admin_username', 'action_type', 'target_model', 'target_id', 'ip_address')
    list_filter = ('action_type', 'target_model')
    search_fields = ('admin_username', 'action_type', 'target_id')
    readonly_fields = ('created_at',)

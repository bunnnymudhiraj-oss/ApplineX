from django.contrib import admin
from .models import PackageRule, PackageRentalAnalytics, CustomerPreferenceLog, AiRecommendationHistory, SavedCustomerPackage

@admin.register(PackageRule)
class PackageRuleAdmin(admin.ModelAdmin):
    list_display = ('name', 'property_type', 'quality_tier', 'target_occupants', 'min_budget', 'max_budget', 'is_active')
    list_filter = ('property_type', 'quality_tier', 'is_active')
    search_fields = ('name', 'description')

@admin.register(PackageRentalAnalytics)
class PackageRentalAnalyticsAdmin(admin.ModelAdmin):
    list_display = ('package_title', 'property_type', 'quality_tier', 'times_recommended', 'times_customized', 'times_rented', 'total_revenue', 'last_rented_at')
    list_filter = ('property_type', 'quality_tier')
    search_fields = ('package_code', 'package_title')

@admin.register(CustomerPreferenceLog)
class CustomerPreferenceLogAdmin(admin.ModelAdmin):
    list_display = ('customer', 'bhk_type', 'family_members', 'budget', 'preferred_quality', 'is_budget_exceeded', 'converted_to_rental', 'created_at')
    list_filter = ('bhk_type', 'preferred_quality', 'is_budget_exceeded', 'converted_to_rental')
    search_fields = ('customer__username', 'customer__email', 'bhk_type')

@admin.register(AiRecommendationHistory)
class AiRecommendationHistoryAdmin(admin.ModelAdmin):
    list_display = ('id', 'customer', 'property_type', 'family_size', 'budget', 'quality_tier', 'recommendation_score', 'monthly_package_price', 'created_at')
    list_filter = ('property_type', 'quality_tier', 'is_budget_exceeded', 'customer_selected')
    search_fields = ('customer__username', 'customer__email', 'recommended_package_id')
    readonly_fields = ('created_at',)

@admin.register(SavedCustomerPackage)
class SavedCustomerPackageAdmin(admin.ModelAdmin):
    list_display = ('package_title', 'customer', 'package_type', 'property_type', 'final_monthly_price', 'total_deposit', 'duration_months', 'converted_to_rental', 'created_at')
    list_filter = ('package_type', 'property_type', 'quality_tier', 'is_active', 'converted_to_rental')
    search_fields = ('package_title', 'customer__username', 'customer__email')
    readonly_fields = ('created_at', 'updated_at')

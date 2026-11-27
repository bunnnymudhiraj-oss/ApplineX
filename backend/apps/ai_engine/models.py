from django.db import models
from django.conf import settings

PROPERTY_TYPE_CHOICES = (
    ('1bhk', '1 BHK'),
    ('2bhk', '2 BHK'),
    ('3bhk', '3 BHK'),
    ('4bhk', '4 BHK'),
    ('studio', 'Studio Apartment'),
    ('single_room', 'Single Room'),
    ('bachelor', 'Bachelor Pad'),
    ('family', 'Family Home'),
    ('premium_apt', 'Premium Apartment'),
    ('luxury_home', 'Luxury Home / Villa'),
)

QUALITY_TIER_CHOICES = (
    ('lite', 'Lite'),
    ('basic', 'Basic'),
    ('standard', 'Standard'),
    ('value', 'Value'),
    ('premium', 'Premium'),
    ('ultra_premium', 'Ultra Premium'),
    ('luxury', 'Luxury'),
)

class PackageRule(models.Model):
    name = models.CharField(max_length=150, unique=True)
    property_type = models.CharField(max_length=50, choices=PROPERTY_TYPE_CHOICES)
    quality_tier = models.CharField(max_length=30, choices=QUALITY_TIER_CHOICES, default='standard')
    target_occupants = models.CharField(max_length=50, default='1-2')
    min_budget = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    max_budget = models.DecimalField(max_digits=10, decimal_places=2, default=50000.00)
    bundle_discount_override = models.DecimalField(max_digits=5, decimal_places=2, null=True, blank=True)
    is_active = models.BooleanField(default=True)
    
    # JSON list of slots defining categories and keywords
    slots = models.JSONField(default=list, help_text="List of item requirements: [{'category_slugs': [...], 'keywords': [...], 'quantity': 1}]")
    reasons = models.JSONField(default=list, help_text="Bullet reasons explaining why this package is recommended")
    description = models.TextField(blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['property_type', 'quality_tier']
        verbose_name = 'Package Rule'
        verbose_name_plural = 'Package Rules'

    def __str__(self):
        return f"{self.get_property_type_display()} - {self.get_quality_tier_display()} ({self.name})"


class PackageRentalAnalytics(models.Model):
    package_code = models.CharField(max_length=100, unique=True)
    package_title = models.CharField(max_length=200)
    property_type = models.CharField(max_length=50)
    quality_tier = models.CharField(max_length=50, default='standard')
    times_recommended = models.PositiveIntegerField(default=0)
    times_customized = models.PositiveIntegerField(default=0)
    times_rented = models.PositiveIntegerField(default=0)
    total_revenue = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    last_rented_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-times_rented', '-times_recommended']
        verbose_name = 'Package Rental Analytics'
        verbose_name_plural = 'Package Rental Analytics'

    def __str__(self):
        return f"{self.package_title} (Rented: {self.times_rented}, Revenue: Rs.{self.total_revenue})"


class CustomerPreferenceLog(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='package_preferences')
    bhk_type = models.CharField(max_length=50)
    family_members = models.CharField(max_length=50)
    budget = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    rental_duration = models.PositiveIntegerField(default=3)
    preferred_quality = models.CharField(max_length=50, default='standard')
    required_rooms = models.JSONField(default=list)
    required_appliances = models.JSONField(default=list)
    recommended_package_id = models.CharField(max_length=100, blank=True)
    is_budget_exceeded = models.BooleanField(default=False)
    budget_exclusion_notes = models.TextField(blank=True, default='')
    converted_to_rental = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Customer Preference Log'
        verbose_name_plural = 'Customer Preference Logs'

    def __str__(self):
        return f"{self.bhk_type} for {self.family_members} (Budget: Rs.{self.budget}) at {self.created_at.strftime('%Y-%m-%d %H:%M')}"


class AiRecommendationHistory(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='recommendation_histories')
    bhk_configuration = models.CharField(max_length=50)
    property_type = models.CharField(max_length=50)
    family_size = models.CharField(max_length=50)
    budget = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    quality_tier = models.CharField(max_length=50, default='standard')
    recommendation_score = models.FloatField(default=95.0)
    recommended_package_id = models.CharField(max_length=100, blank=True)
    recommended_package_details = models.JSONField(default=dict, blank=True)
    recommended_appliance_ids = models.JSONField(default=list, blank=True)
    monthly_package_price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    is_budget_exceeded = models.BooleanField(default=False)
    exclusion_notes = models.JSONField(default=list, blank=True)
    customer_selected = models.BooleanField(default=False)
    customized_combinations = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'AI Recommendation History'
        verbose_name_plural = 'AI Recommendation Histories'

    def __str__(self):
        user_str = self.customer.email if self.customer else "Guest"
        return f"Rec #{self.id} for {user_str} ({self.property_type}, Score: {self.recommendation_score}%)"


class SavedCustomerPackage(models.Model):
    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='saved_packages')
    package_title = models.CharField(max_length=200)
    package_type = models.CharField(max_length=50, default='custom') # curated, room_wise, custom
    property_type = models.CharField(max_length=50, default='2bhk')
    quality_tier = models.CharField(max_length=50, default='standard')
    items = models.JSONField(default=list) # [{appliance_id, quantity, name, brand, monthly_price, deposit, image_url}]
    total_individual_price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    bundle_discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0.00)
    final_monthly_price = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    total_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    duration_months = models.PositiveIntegerField(default=3)
    is_active = models.BooleanField(default=True)
    converted_to_rental = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Saved Customer Package'
        verbose_name_plural = 'Saved Customer Packages'

    def __str__(self):
        return f"{self.package_title} ({self.customer.email}) - Rs.{self.final_monthly_price}/mo"


class CustomerInteraction(models.Model):
    INTERACTION_CHOICES = (
        ('view', 'Appliance View'),
        ('click', 'Catalog Click'),
        ('wishlist', 'Added to Wishlist / Saved Package'),
        ('booking', 'Rental Booking Initiated'),
    )

    customer = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, null=True, blank=True, related_name='appliance_interactions')
    session_key = models.CharField(max_length=64, blank=True, default='')
    appliance = models.ForeignKey('appliances.Appliance', on_delete=models.CASCADE, related_name='interactions')
    interaction_type = models.CharField(max_length=20, choices=INTERACTION_CHOICES, default='view')
    weight = models.FloatField(default=1.0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['customer', 'appliance']),
            models.Index(fields=['interaction_type']),
        ]

    def save(self, *args, **kwargs):
        weight_map = {'view': 1.0, 'click': 1.5, 'wishlist': 3.0, 'booking': 5.0}
        self.weight = weight_map.get(self.interaction_type, 1.0)
        super().save(*args, **kwargs)

    def __str__(self):
        user_str = self.customer.username if self.customer else f"Session:{self.session_key[:8]}"
        return f"{user_str} -> {self.interaction_type} on {self.appliance.name} (w={self.weight})"


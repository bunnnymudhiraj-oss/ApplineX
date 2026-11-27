from django.contrib.auth.models import AbstractUser
from django.db import models

class User(AbstractUser):
    ROLE_CHOICES = (
        ('customer', 'Customer'),
        ('admin', 'Admin'),
        ('inventory_manager', 'Inventory Manager'),
        ('warehouse_employee', 'Warehouse Employee'),
        ('support', 'Support Staff'),
        ('technician', 'Technician'),
    )
    
    email = models.EmailField(unique=True)
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='customer')
    phone = models.CharField(max_length=20, blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    city = models.CharField(max_length=100, blank=True, null=True)
    postal_code = models.CharField(max_length=20, blank=True, null=True)
    profile_image = models.URLField(max_length=500, blank=True, null=True)
    
    # Digital KYC
    KYC_STATUS_CHOICES = (
        ('not_started', 'KYC Not Completed'),
        ('pending', 'Pending Verification'),
        ('verified', 'Verified'),
        ('rejected', 'Rejected'),
    )
    kyc_status = models.CharField(max_length=20, choices=KYC_STATUS_CHOICES, default='not_started')
    kyc_document_type = models.CharField(max_length=50, blank=True, default='')
    kyc_document_number = models.CharField(max_length=50, blank=True, default='')
    kyc_document_url = models.URLField(max_length=500, blank=True, null=True)
    kyc_verified_at = models.DateTimeField(null=True, blank=True)
    kyc_rejection_reason = models.CharField(max_length=255, blank=True, default='')

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    USERNAME_FIELD = 'email'
    REQUIRED_FIELDS = ['username']

    def __str__(self):
        return f"{self.get_full_name() or self.username} ({self.role})"


class CustomerPreference(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='preference')
    family_size = models.CharField(max_length=50, default='1-2')
    property_type = models.CharField(max_length=50, default='2bhk')
    budget = models.DecimalField(max_digits=10, decimal_places=2, default=5000.00)
    rental_duration = models.PositiveIntegerField(default=12)
    preferred_appliances = models.JSONField(default=list, blank=True)
    preferred_brands = models.JSONField(default=list, blank=True)
    account_status = models.CharField(max_length=30, default='active')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-updated_at']
        verbose_name = 'Customer Preference'
        verbose_name_plural = 'Customer Preferences'

    def __str__(self):
        return f"Preferences for {self.user.email} ({self.property_type}, Budget: Rs.{self.budget})"


class AdminActivityLog(models.Model):
    admin = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='admin_activity_logs')
    admin_username = models.CharField(max_length=150)
    action_type = models.CharField(max_length=100)
    target_model = models.CharField(max_length=100, blank=True, default='')
    target_id = models.CharField(max_length=100, blank=True, default='')
    details = models.JSONField(default=dict, blank=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']
        verbose_name = 'Admin Activity Log'
        verbose_name_plural = 'Admin Activity Logs'

    def __str__(self):
        return f"[{self.created_at.strftime('%Y-%m-%d %H:%M')}] {self.admin_username}: {self.action_type} on {self.target_model} #{self.target_id}"

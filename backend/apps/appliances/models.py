from django.conf import settings
from django.utils import timezone
from django.db import models

class Category(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(max_length=120, unique=True)
    icon_name = models.CharField(max_length=50, default='Box')
    description = models.TextField(blank=True, null=True)
    image = models.ImageField(upload_to='categories/', blank=True, null=True, help_text="Upload category image directly")
    image_url = models.CharField(max_length=500, blank=True, default='', help_text="Image URL or static path")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name_plural = "Categories"
        ordering = ['name']

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.image:
            img_url = self.image.url
            if self.image_url != img_url:
                Category.objects.filter(pk=self.pk).update(image_url=img_url)
                self.image_url = img_url

class Appliance(models.Model):
    STATUS_CHOICES = (
        ('available', 'Available'),
        ('rented', 'Rented'),
        ('out_of_stock', 'Out of Stock'),
        ('maintenance', 'Maintenance'),
    )

    appliance_code = models.CharField(max_length=50, unique=True)
    name = models.CharField(max_length=255)
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name='appliances')
    subcategory = models.CharField(max_length=100, blank=True, default='')
    appliance_type = models.CharField(max_length=100, blank=True, default='')
    brand = models.CharField(max_length=100)
    model_number = models.CharField(max_length=100, blank=True, default='')
    
    monthly_price = models.DecimalField(max_digits=10, decimal_places=2)
    security_deposit = models.DecimalField(max_digits=10, decimal_places=2, default=1000.00)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='available')
    rating = models.DecimalField(max_digits=3, decimal_places=2, default=4.8)
    reviews_count = models.PositiveIntegerField(default=0)
    featured = models.BooleanField(default=False)
    
    image = models.ImageField(upload_to='appliances/', blank=True, null=True, help_text="Upload appliance image file directly")
    image_url = models.CharField(max_length=500, blank=True, default='', help_text="Image URL or static path (e.g., https://... or /images/products/...)")
    gallery_images = models.JSONField(default=list, blank=True)
    
    capacity = models.CharField(max_length=100, blank=True, default='')
    energy_rating = models.CharField(max_length=50, blank=True, default='5 Star')
    dimensions = models.CharField(max_length=150, blank=True, default='')
    power_consumption = models.CharField(max_length=100, blank=True, default='')
    warranty_period = models.CharField(max_length=150, blank=True, default='Full Free Maintenance & Replacement Included')
    
    features = models.JSONField(default=list, blank=True)
    specifications = models.JSONField(default=dict, blank=True)
    description = models.TextField(blank=True, default='')
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-featured', '-rating', 'name']

    def __str__(self):
        return f"{self.appliance_code} - {self.name} ({self.brand})"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.image:
            img_url = self.image.url
            if self.image_url != img_url:
                Appliance.objects.filter(pk=self.pk).update(image_url=img_url)
                self.image_url = img_url

    @property
    def display_image(self):
        if self.image:
            return self.image.url
        return self.image_url or ''

    @property
    def available_units_count(self):
        return self.units.filter(status='available').count()



class Warehouse(models.Model):
    code = models.CharField(max_length=30, unique=True, help_text="Unique Warehouse Code (e.g., WH-BLR-01)")
    name = models.CharField(max_length=150, unique=True, help_text="e.g. Bangalore Central Fulfillment Hub 1")
    city = models.CharField(max_length=100, default='Bangalore')
    address = models.TextField(blank=True, default='')
    contact_person = models.CharField(max_length=100, blank=True, default='')
    contact_phone = models.CharField(max_length=30, blank=True, default='')
    contact_email = models.EmailField(blank=True, default='')
    total_capacity = models.PositiveIntegerField(default=500, help_text="Total unit storage capacity")
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['city', 'name']

    def __str__(self):
        return f"{self.code} - {self.name} ({self.city})"

    @property
    def current_unit_count(self):
        return self.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()

class ApplianceUnit(models.Model):
    UNIT_STATUS_CHOICES = (
        ('available', 'Available in Warehouse'),
        ('reserved', 'Reserved for Booking'),
        ('rented', 'Delivered & Active'),
        ('maintenance', 'Under Maintenance / QC'),
        ('in_transit', 'In Transit (Warehouse Transfer)'),
        ('damaged', 'Damaged / Needs Repair'),
        ('retired', 'Retired'),
    )

    CONDITION_CHOICES = (
        ('brand_new', 'Brand New'),
        ('pristine', 'Pristine / Like-New'),
        ('good', 'Good / Refurbished'),
    )

    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='units')
    serial_number = models.CharField(max_length=100, unique=True)
    status = models.CharField(max_length=30, choices=UNIT_STATUS_CHOICES, default='available')
    condition = models.CharField(max_length=30, choices=CONDITION_CHOICES, default='pristine')
    warehouse = models.ForeignKey('Warehouse', on_delete=models.SET_NULL, null=True, blank=True, related_name='stored_units')
    city = models.CharField(max_length=100, default='Bangalore')
    warehouse_location = models.CharField(max_length=150, default='Central Hub 1')
    qr_code_id = models.CharField(max_length=100, blank=True, default='')
    purchase_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    
    purchase_date = models.DateField(null=True, blank=True)
    last_service_date = models.DateField(null=True, blank=True)
    next_service_due = models.DateField(null=True, blank=True)
    
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['appliance', 'serial_number']

    def __str__(self):
        return f"{self.appliance.brand} {self.appliance.name} [SN: {self.serial_number}] ({self.status})"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.status == 'available' and self.appliance.status == 'out_of_stock':
            self.appliance.status = 'available'
            self.appliance.save(update_fields=['status'])
        elif self.status != 'available' and self.appliance.status == 'available':
            if not self.appliance.units.filter(status='available').exists():
                self.appliance.status = 'out_of_stock'
                self.appliance.save(update_fields=['status'])


class WarehouseStockThreshold(models.Model):
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='stock_thresholds')
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='stock_thresholds', null=True, blank=True)
    min_stock_level = models.PositiveIntegerField(default=3, help_text="Trigger alert when available stock drops to or below this")
    reorder_quantity = models.PositiveIntegerField(default=5, help_text="Recommended quantity to restock")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('appliance', 'warehouse')

    def __str__(self):
        wh_name = self.warehouse.code if self.warehouse else "Global"
        return f"{self.appliance.name} @ {wh_name}: Min {self.min_stock_level}"


class StockReceipt(models.Model):
    receipt_number = models.CharField(max_length=60, unique=True, help_text="e.g. REC-2026-00123")
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='stock_receipts')
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='stock_receipts')
    supplier_name = models.CharField(max_length=150, help_text="Supplier or Vendor Name")
    purchase_reference = models.CharField(max_length=100, blank=True, default='', help_text="PO / Invoice Number")
    purchase_date = models.DateField(default=timezone.localdate)
    quantity_received = models.PositiveIntegerField(default=1)
    unit_purchase_cost = models.DecimalField(max_digits=10, decimal_places=2, default=0.00)
    total_cost = models.DecimalField(max_digits=12, decimal_places=2, default=0.00)
    condition = models.CharField(max_length=30, choices=ApplianceUnit.CONDITION_CHOICES, default='brand_new')
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.receipt_number} ({self.appliance.name} x {self.quantity_received})"


class StockTransfer(models.Model):
    TRANSFER_STATUS_CHOICES = (
        ('requested', 'Requested'),
        ('approved', 'Approved'),
        ('dispatched', 'Dispatched / In Transit'),
        ('received', 'Received & Stored'),
        ('partially_received', 'Partially Received'),
        ('cancelled', 'Cancelled'),
        ('rejected', 'Rejected'),
    )

    transfer_reference = models.CharField(max_length=60, unique=True, help_text="e.g. TR-2026-0042")
    source_warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='transfers_out')
    destination_warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='transfers_in')
    appliance = models.ForeignKey(Appliance, on_delete=models.CASCADE, related_name='transfers')
    requested_quantity = models.PositiveIntegerField(default=1)
    received_quantity = models.PositiveIntegerField(default=0)
    status = models.CharField(max_length=30, choices=TRANSFER_STATUS_CHOICES, default='requested')
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_requested')
    approved_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_approved')
    received_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='transfers_received')
    dispatch_date = models.DateTimeField(null=True, blank=True)
    received_date = models.DateTimeField(null=True, blank=True)
    carrier_details = models.CharField(max_length=150, blank=True, default='')
    tracking_number = models.CharField(max_length=100, blank=True, default='')
    remarks = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.transfer_reference}: {self.source_warehouse.code} -> {self.destination_warehouse.code} ({self.status})"


class StockTransferItem(models.Model):
    transfer = models.ForeignKey(StockTransfer, on_delete=models.CASCADE, related_name='items')
    unit = models.ForeignKey(ApplianceUnit, on_delete=models.CASCADE, related_name='transfer_records')
    received = models.BooleanField(default=False)
    received_condition = models.CharField(max_length=30, choices=ApplianceUnit.CONDITION_CHOICES, blank=True, default='')
    discrepancy_notes = models.CharField(max_length=255, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('transfer', 'unit')


class StockMovement(models.Model):
    MOVEMENT_TYPE_CHOICES = (
        ('intake', 'New Stock Received / Intake'),
        ('restock_manual', 'Manual Stock Addition'),
        ('reserved', 'Appliance Reserved for Rental'),
        ('dispatched', 'Dispatched to Customer'),
        ('rented', 'Delivered & Active Rental'),
        ('returned', 'Appliance Returned by Customer'),
        ('qc_passed', 'Quality Inspection Passed'),
        ('maintenance_start', 'Maintenance / Repair Started'),
        ('maintenance_complete', 'Maintenance Completed'),
        ('transfer_dispatch', 'Warehouse Transfer Dispatched'),
        ('transfer_received', 'Warehouse Transfer Received'),
        ('audit_adjustment', 'Physical Stock Audit Adjustment'),
        ('damaged', 'Marked Damaged'),
        ('retired', 'Appliance Retired / Decommissioned'),
    )

    movement_id = models.CharField(max_length=60, unique=True, help_text="e.g. MOV-2026-99124")
    unit = models.ForeignKey(ApplianceUnit, on_delete=models.CASCADE, related_name='movements')
    serial_number = models.CharField(max_length=100, db_index=True)
    movement_type = models.CharField(max_length=40, choices=MOVEMENT_TYPE_CHOICES)
    previous_status = models.CharField(max_length=30, blank=True, default='')
    new_status = models.CharField(max_length=30)
    previous_location = models.CharField(max_length=150, blank=True, default='')
    new_location = models.CharField(max_length=150)
    source_warehouse = models.ForeignKey(Warehouse, on_delete=models.SET_NULL, null=True, blank=True, related_name='movements_from')
    destination_warehouse = models.ForeignKey(Warehouse, on_delete=models.SET_NULL, null=True, blank=True, related_name='movements_to')
    quantity = models.PositiveIntegerField(default=1)
    reason = models.CharField(max_length=255)
    reference_id = models.CharField(max_length=100, blank=True, default='', help_text="Rental ID, Transfer Ref, or PO number")
    performed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    notes = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.movement_id}: {self.serial_number} - {self.movement_type} ({self.new_status})"


class InventoryAudit(models.Model):
    AUDIT_STATUS_CHOICES = (
        ('in_progress', 'Audit In Progress'),
        ('completed', 'Completed & Submitted'),
        ('approved', 'Reviewed & Approved by Manager'),
        ('cancelled', 'Cancelled'),
    )

    audit_code = models.CharField(max_length=60, unique=True, help_text="e.g. AUD-2026-BLR-01")
    warehouse = models.ForeignKey(Warehouse, on_delete=models.CASCADE, related_name='audits')
    title = models.CharField(max_length=200, help_text="e.g. Q4 2026 Physical Count - Bangalore Central")
    status = models.CharField(max_length=30, choices=AUDIT_STATUS_CHOICES, default='in_progress')
    auditor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='audits_conducted')
    started_at = models.DateTimeField(auto_now_add=True)
    completed_at = models.DateTimeField(null=True, blank=True)
    
    total_expected_units = models.PositiveIntegerField(default=0)
    total_scanned_units = models.PositiveIntegerField(default=0)
    missing_units_count = models.PositiveIntegerField(default=0)
    unexpected_units_count = models.PositiveIntegerField(default=0)
    condition_discrepancies_count = models.PositiveIntegerField(default=0)
    
    notes = models.TextField(blank=True, default='')

    class Meta:
        ordering = ['-started_at']

    def __str__(self):
        return f"{self.audit_code} - {self.warehouse.name} ({self.status})"


class InventoryAuditItem(models.Model):
    DISCREPANCY_CHOICES = (
        ('matched', 'Physically Verified & Matched'),
        ('missing', 'Missing (In DB, Not Found Physically)'),
        ('unexpected', 'Unexpected (Found Physically, Not in Warehouse DB)'),
        ('condition_discrepancy', 'Condition Mismatch'),
    )

    audit = models.ForeignKey(InventoryAudit, on_delete=models.CASCADE, related_name='scanned_items')
    unit = models.ForeignKey(ApplianceUnit, on_delete=models.CASCADE, null=True, blank=True, related_name='audit_records')
    scanned_serial_number = models.CharField(max_length=100)
    expected_warehouse = models.ForeignKey(Warehouse, on_delete=models.SET_NULL, null=True, blank=True, related_name='expected_audit_items')
    discrepancy_type = models.CharField(max_length=30, choices=DISCREPANCY_CHOICES, default='matched')
    recorded_condition = models.CharField(max_length=30, blank=True, default='')
    actual_scanned_condition = models.CharField(max_length=30, blank=True, default='')
    discrepancy_notes = models.CharField(max_length=255, blank=True, default='')
    scanned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('audit', 'scanned_serial_number')


def record_stock_movement(
    unit,
    movement_type,
    previous_status,
    new_status,
    previous_location='',
    new_location='',
    source_warehouse=None,
    destination_warehouse=None,
    reason='',
    reference_id='',
    performed_by=None,
    notes='',
):
    """Log an immutable physical unit movement record with safe defaults."""
    import uuid
    return StockMovement.objects.create(
        movement_id=f"MOV-{unit.id:06d}-{uuid.uuid4().hex[:6].upper()}",
        unit=unit,
        serial_number=unit.serial_number,
        movement_type=movement_type,
        previous_status=previous_status or '',
        new_status=new_status,
        previous_location=(previous_location or 'Unknown Warehouse')[:150],
        new_location=(new_location or 'Customer')[:150],
        source_warehouse=source_warehouse,
        destination_warehouse=destination_warehouse,
        quantity=1,
        reason=(reason or movement_type.replace('_', ' ').title())[:255],
        reference_id=(reference_id or '')[:100],
        performed_by=performed_by,
        notes=notes or '',
    )

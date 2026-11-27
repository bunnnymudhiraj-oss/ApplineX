from django.contrib import admin
from django.utils.html import format_html
from django.utils.safestring import mark_safe
from .models import Category, Appliance, ApplianceUnit, Warehouse, WarehouseStockThreshold, StockReceipt, StockTransfer, StockTransferItem, StockMovement, InventoryAudit, InventoryAuditItem

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('image_thumbnail', 'name', 'slug', 'icon_name', 'appliances_count_display')
    search_fields = ('name', 'slug')
    prepopulated_fields = {'slug': ('name',)}
    readonly_fields = ('image_preview', 'created_at')
    fields = ('name', 'slug', 'icon_name', 'description', 'image', 'image_url', 'image_preview', 'created_at')

    def image_thumbnail(self, obj):
        if not obj:
            return "-"
        url = obj.image.url if obj.image else obj.image_url
        if url:
            return format_html('<img src="{}" style="height:36px;width:36px;border-radius:4px;object-fit:cover;border:1px solid #cbd5e1;background:#fff;" />', url)
        return "-"
    image_thumbnail.short_description = "Icon/Img"

    def image_preview(self, obj):
        if obj and (obj.image or obj.image_url):
            url = obj.image.url if obj.image else obj.image_url
            return format_html(
                '<div style="display:flex;align-items:center;gap:12px;">'
                '<img src="{}" style="max-height:80px;max-width:120px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;padding:2px;object-fit:contain;" />'
                '<span style="font-size:12px;color:#64748b;">{}</span>'
                '</div>',
                url, url
            )
        return mark_safe('<span style="color:#94a3b8;font-size:12px;">(No image provided yet)</span>')
    image_preview.short_description = "Current Preview"

    def appliances_count_display(self, obj):
        return obj.appliances.count()
    appliances_count_display.short_description = "Appliances"


class ApplianceUnitInline(admin.TabularInline):
    model = ApplianceUnit
    extra = 1
    fields = ('serial_number', 'status', 'condition', 'city', 'warehouse_location')
    classes = ('collapse',)


@admin.register(Appliance)
class ApplianceAdmin(admin.ModelAdmin):
    list_display = ('image_thumbnail', 'appliance_code', 'name', 'category', 'brand', 'monthly_price', 'security_deposit', 'status', 'stock_units', 'rating', 'featured')
    list_filter = ('category', 'brand', 'status', 'featured')
    search_fields = ('name', 'appliance_code', 'brand', 'model_number')
    readonly_fields = ('image_preview', 'created_at', 'updated_at')
    inlines = [ApplianceUnitInline]

    def stock_units(self, obj):
        avail = obj.available_units_count
        total = obj.units.count()
        if avail == 0:
            return format_html('<span style="color:#dc2626;font-weight:700;">0/{} units</span>', total)
        elif avail <= 2:
            return format_html('<span style="color:#d97706;font-weight:700;">{}/{} (Low)</span>', avail, total)
        return format_html('<span style="color:#059669;font-weight:600;">{}/{} units</span>', avail, total)
    stock_units.short_description = "Stock" 

    fieldsets = (
        ('Basic Information', {
            'fields': (
                'appliance_code',
                'name',
                'category',
                'subcategory',
                'appliance_type',
                'brand',
                'model_number',
            )
        }),
        ('Pricing & Status', {
            'fields': (
                'monthly_price',
                'security_deposit',
                'status',
                'rating',
                'reviews_count',
                'featured',
            )
        }),
        ('Images & Media', {
            'description': 'Choose either option: Upload an image file directly OR enter an image URL / static path. Both fields are available.',
            'fields': (
                'image',
                'image_url',
                'image_preview',
                'gallery_images',
            )
        }),
        ('Specifications & Features', {
            'classes': ('collapse',),
            'fields': (
                'capacity',
                'energy_rating',
                'dimensions',
                'power_consumption',
                'warranty_period',
                'features',
                'specifications',
                'description',
            ),
        }),
        ('System Timestamps', {
            'classes': ('collapse',),
            'fields': (
                'created_at',
                'updated_at',
            ),
        }),
    )

    def image_thumbnail(self, obj):
        if not obj:
            return "-"
        url = obj.image.url if obj.image else obj.image_url
        if url:
            return format_html('<img src="{}" style="height:36px;width:36px;border-radius:4px;object-fit:cover;border:1px solid #cbd5e1;background:#fff;" />', url)
        return "-"
    image_thumbnail.short_description = "Img"

    def image_preview(self, obj):
        if obj and (obj.image or obj.image_url):
            url = obj.image.url if obj.image else obj.image_url
            return format_html(
                '<div style="display:flex;align-items:center;gap:12px;">'
                '<img src="{}" style="max-height:100px;max-width:150px;border-radius:6px;border:1px solid #cbd5e1;background:#fff;padding:3px;object-fit:contain;" />'
                '<span style="font-size:12px;color:#64748b;">{}</span>'
                '</div>',
                url, url
            )
        return mark_safe('<span style="color:#94a3b8;font-size:12px;">(No image uploaded or linked yet)</span>')
    image_preview.short_description = "Image Preview"


@admin.register(ApplianceUnit)
class ApplianceUnitAdmin(admin.ModelAdmin):
    list_display = ('serial_number', 'appliance', 'status', 'condition', 'city', 'warehouse_location')
    list_filter = ('status', 'condition', 'city')
    search_fields = ('serial_number', 'appliance__name', 'warehouse_location', 'qr_code_id')



@admin.register(Warehouse)
class WarehouseAdmin(admin.ModelAdmin):
    list_display = ('code', 'name', 'city', 'total_capacity', 'current_units', 'contact_person', 'contact_phone', 'is_active')
    list_filter = ('city', 'is_active')
    search_fields = ('code', 'name', 'city', 'address')
    readonly_fields = ('created_at', 'updated_at')

    def current_units(self, obj):
        return obj.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()
    current_units.short_description = "Stored Units"


@admin.register(WarehouseStockThreshold)
class WarehouseStockThresholdAdmin(admin.ModelAdmin):
    list_display = ('appliance', 'warehouse', 'min_stock_level', 'reorder_quantity', 'updated_at')
    list_filter = ('warehouse',)
    search_fields = ('appliance__name', 'appliance__appliance_code')


@admin.register(StockReceipt)
class StockReceiptAdmin(admin.ModelAdmin):
    list_display = ('receipt_number', 'appliance', 'warehouse', 'supplier_name', 'purchase_date', 'quantity_received', 'unit_purchase_cost', 'total_cost', 'condition')
    list_filter = ('warehouse', 'condition', 'purchase_date')
    search_fields = ('receipt_number', 'appliance__name', 'supplier_name', 'purchase_reference')


class StockTransferItemInline(admin.TabularInline):
    model = StockTransferItem
    extra = 0
    readonly_fields = ('unit', 'received', 'received_condition', 'discrepancy_notes')


@admin.register(StockTransfer)
class StockTransferAdmin(admin.ModelAdmin):
    list_display = ('transfer_reference', 'appliance', 'source_warehouse', 'destination_warehouse', 'requested_quantity', 'received_quantity', 'status', 'dispatch_date', 'received_date')
    list_filter = ('status', 'source_warehouse', 'destination_warehouse')
    search_fields = ('transfer_reference', 'appliance__name', 'tracking_number')
    inlines = [StockTransferItemInline]


@admin.register(StockMovement)
class StockMovementAdmin(admin.ModelAdmin):
    list_display = ('movement_id', 'serial_number', 'movement_type', 'previous_status', 'new_status', 'new_location', 'reason', 'created_at')
    list_filter = ('movement_type', 'new_status')
    search_fields = ('movement_id', 'serial_number', 'reference_id', 'reason')
    readonly_fields = ('movement_id', 'unit', 'serial_number', 'movement_type', 'previous_status', 'new_status', 'previous_location', 'new_location', 'source_warehouse', 'destination_warehouse', 'quantity', 'reason', 'reference_id', 'performed_by', 'notes', 'created_at')

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class InventoryAuditItemInline(admin.TabularInline):
    model = InventoryAuditItem
    extra = 0
    readonly_fields = ('scanned_serial_number', 'unit', 'discrepancy_type', 'recorded_condition', 'actual_scanned_condition', 'scanned_at')


@admin.register(InventoryAudit)
class InventoryAuditAdmin(admin.ModelAdmin):
    list_display = ('audit_code', 'warehouse', 'title', 'status', 'total_expected_units', 'total_scanned_units', 'missing_units_count', 'unexpected_units_count', 'started_at')
    list_filter = ('status', 'warehouse')
    search_fields = ('audit_code', 'title', 'warehouse__name')
    inlines = [InventoryAuditItemInline]

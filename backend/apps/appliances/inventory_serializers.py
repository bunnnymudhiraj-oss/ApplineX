from rest_framework import serializers
from .models import (
    Warehouse, 
    WarehouseStockThreshold, 
    StockReceipt, 
    StockTransfer, 
    StockTransferItem, 
    StockMovement, 
    InventoryAudit, 
    InventoryAuditItem,
    Appliance,
    ApplianceUnit
)

class WarehouseSerializer(serializers.ModelSerializer):
    available_units_count = serializers.SerializerMethodField()
    rented_units_count = serializers.SerializerMethodField()
    reserved_units_count = serializers.SerializerMethodField()
    maintenance_units_count = serializers.SerializerMethodField()
    damaged_units_count = serializers.SerializerMethodField()
    in_transit_units_count = serializers.SerializerMethodField()
    total_stored_units = serializers.SerializerMethodField()
    utilization_rate = serializers.SerializerMethodField()
    stock_valuation = serializers.SerializerMethodField()

    class Meta:
        model = Warehouse
        fields = [
            'id', 'code', 'name', 'city', 'address', 'contact_person', 'contact_phone',
            'contact_email', 'total_capacity', 'is_active', 'created_at', 'updated_at',
            'available_units_count', 'rented_units_count', 'reserved_units_count',
            'maintenance_units_count', 'damaged_units_count', 'in_transit_units_count',
            'total_stored_units', 'utilization_rate', 'stock_valuation'
        ]

    def get_available_units_count(self, obj):
        return obj.stored_units.filter(status='available').count()

    def get_rented_units_count(self, obj):
        return obj.stored_units.filter(status='rented').count()

    def get_reserved_units_count(self, obj):
        return obj.stored_units.filter(status='reserved').count()

    def get_maintenance_units_count(self, obj):
        return obj.stored_units.filter(status='maintenance').count()

    def get_damaged_units_count(self, obj):
        return obj.stored_units.filter(status='damaged').count()

    def get_in_transit_units_count(self, obj):
        return obj.stored_units.filter(status='in_transit').count()

    def get_total_stored_units(self, obj):
        return obj.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()

    def get_utilization_rate(self, obj):
        if not obj.total_capacity:
            return 0.0
        stored = obj.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()
        return round((stored / obj.total_capacity) * 100, 1)

    def get_stock_valuation(self, obj):
        units = obj.stored_units.filter(status__in=['available', 'reserved', 'rented', 'maintenance', 'damaged'])
        total_val = sum(float(u.purchase_cost or (u.appliance.monthly_price * 14)) for u in units)
        return round(total_val, 2)


class StockReceiptSerializer(serializers.ModelSerializer):
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    appliance_code = serializers.CharField(source='appliance.appliance_code', read_only=True)
    appliance_brand = serializers.CharField(source='appliance.brand', read_only=True)
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    warehouse_code = serializers.CharField(source='warehouse.code', read_only=True)
    received_by_name = serializers.CharField(source='received_by.get_full_name', read_only=True)

    class Meta:
        model = StockReceipt
        fields = [
            'id', 'receipt_number', 'appliance', 'appliance_name', 'appliance_code', 'appliance_brand',
            'warehouse', 'warehouse_name', 'warehouse_code', 'supplier_name', 'purchase_reference',
            'purchase_date', 'quantity_received', 'unit_purchase_cost', 'total_cost', 'condition',
            'received_by', 'received_by_name', 'notes', 'created_at'
        ]


class StockTransferItemSerializer(serializers.ModelSerializer):
    serial_number = serializers.CharField(source='unit.serial_number', read_only=True)
    unit_status = serializers.CharField(source='unit.status', read_only=True)
    unit_condition = serializers.CharField(source='unit.condition', read_only=True)

    class Meta:
        model = StockTransferItem
        fields = ['id', 'unit', 'serial_number', 'unit_status', 'unit_condition', 'received', 'received_condition', 'discrepancy_notes', 'created_at']


class StockTransferSerializer(serializers.ModelSerializer):
    source_warehouse_name = serializers.CharField(source='source_warehouse.name', read_only=True)
    source_warehouse_code = serializers.CharField(source='source_warehouse.code', read_only=True)
    destination_warehouse_name = serializers.CharField(source='destination_warehouse.name', read_only=True)
    destination_warehouse_code = serializers.CharField(source='destination_warehouse.code', read_only=True)
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    appliance_code = serializers.CharField(source='appliance.appliance_code', read_only=True)
    requested_by_name = serializers.CharField(source='requested_by.get_full_name', read_only=True)
    approved_by_name = serializers.CharField(source='approved_by.get_full_name', read_only=True)
    received_by_name = serializers.CharField(source='received_by.get_full_name', read_only=True)
    items = StockTransferItemSerializer(many=True, read_only=True)

    class Meta:
        model = StockTransfer
        fields = [
            'id', 'transfer_reference', 'source_warehouse', 'source_warehouse_name', 'source_warehouse_code',
            'destination_warehouse', 'destination_warehouse_name', 'destination_warehouse_code',
            'appliance', 'appliance_name', 'appliance_code', 'requested_quantity', 'received_quantity',
            'status', 'requested_by', 'requested_by_name', 'approved_by', 'approved_by_name',
            'received_by', 'received_by_name', 'dispatch_date', 'received_date', 'carrier_details',
            'tracking_number', 'remarks', 'items', 'created_at', 'updated_at'
        ]


class StockMovementSerializer(serializers.ModelSerializer):
    source_warehouse_code = serializers.CharField(source='source_warehouse.code', read_only=True)
    destination_warehouse_code = serializers.CharField(source='destination_warehouse.code', read_only=True)
    performed_by_name = serializers.CharField(source='performed_by.get_full_name', read_only=True)
    appliance_name = serializers.CharField(source='unit.appliance.name', read_only=True)
    appliance_code = serializers.CharField(source='unit.appliance.appliance_code', read_only=True)

    class Meta:
        model = StockMovement
        fields = [
            'id', 'movement_id', 'unit', 'serial_number', 'appliance_name', 'appliance_code',
            'movement_type', 'previous_status', 'new_status', 'previous_location', 'new_location',
            'source_warehouse', 'source_warehouse_code', 'destination_warehouse', 'destination_warehouse_code',
            'quantity', 'reason', 'reference_id', 'performed_by', 'performed_by_name', 'notes', 'created_at'
        ]


class WarehouseStockThresholdSerializer(serializers.ModelSerializer):
    appliance_name = serializers.CharField(source='appliance.name', read_only=True)
    appliance_code = serializers.CharField(source='appliance.appliance_code', read_only=True)
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    warehouse_code = serializers.CharField(source='warehouse.code', read_only=True)

    class Meta:
        model = WarehouseStockThreshold
        fields = [
            'id', 'appliance', 'appliance_name', 'appliance_code', 'warehouse',
            'warehouse_name', 'warehouse_code', 'min_stock_level', 'reorder_quantity', 'updated_at'
        ]


class InventoryAuditItemSerializer(serializers.ModelSerializer):
    appliance_name = serializers.CharField(source='unit.appliance.name', read_only=True)

    class Meta:
        model = InventoryAuditItem
        fields = [
            'id', 'audit', 'unit', 'appliance_name', 'scanned_serial_number', 'expected_warehouse',
            'discrepancy_type', 'recorded_condition', 'actual_scanned_condition', 'discrepancy_notes', 'scanned_at'
        ]


class InventoryAuditSerializer(serializers.ModelSerializer):
    warehouse_name = serializers.CharField(source='warehouse.name', read_only=True)
    warehouse_code = serializers.CharField(source='warehouse.code', read_only=True)
    auditor_name = serializers.CharField(source='auditor.get_full_name', read_only=True)
    scanned_items = InventoryAuditItemSerializer(many=True, read_only=True)

    class Meta:
        model = InventoryAudit
        fields = [
            'id', 'audit_code', 'warehouse', 'warehouse_name', 'warehouse_code', 'title', 'status',
            'auditor', 'auditor_name', 'started_at', 'completed_at', 'total_expected_units',
            'total_scanned_units', 'missing_units_count', 'unexpected_units_count',
            'condition_discrepancies_count', 'notes', 'scanned_items'
        ]


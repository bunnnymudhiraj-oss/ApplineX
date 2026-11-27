import random
import uuid
import csv
from datetime import datetime
from django.db import transaction
from django.db.models import Count, Q, Sum, F
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status, views, permissions, renderers
from rest_framework.response import Response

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
from .inventory_serializers import (
    WarehouseSerializer,
    StockReceiptSerializer,
    StockTransferSerializer,
    StockMovementSerializer,
    WarehouseStockThresholdSerializer,
    InventoryAuditSerializer,
    InventoryAuditItemSerializer
)
from .serializers import ApplianceSerializer

def is_inventory_authorized(user):
    return user.is_authenticated and (user.is_superuser or user.role in ['admin', 'inventory_manager', 'support', 'warehouse_employee'])

def is_admin_or_manager(user):
    return user.is_authenticated and (user.is_superuser or user.role in ['admin', 'inventory_manager'])


class InventoryDashboardView(views.APIView):
    """
    Centralized Inventory Analytics Dashboard:
    Live database-driven metrics derived directly from ApplianceUnit records.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized. Inventory access required.'}, status=status.HTTP_403_FORBIDDEN)

        # Filters
        city = request.GET.get('city')
        warehouse_id = request.GET.get('warehouse')
        category_id = request.GET.get('category')
        brand = request.GET.get('brand')
        condition = request.GET.get('condition')
        stock_status = request.GET.get('status')

        qs = ApplianceUnit.objects.select_related('appliance', 'warehouse', 'appliance__category').all()

        if city:
            qs = qs.filter(city=city)
        if warehouse_id:
            qs = qs.filter(warehouse_id=warehouse_id)
        if category_id:
            qs = qs.filter(appliance__category_id=category_id)
        if brand:
            qs = qs.filter(appliance__brand__iexact=brand)
        if condition:
            qs = qs.filter(condition=condition)
        if stock_status:
            qs = qs.filter(status=stock_status)

        # 1. Core KPIs
        total_physical_appliances = qs.count()
        available_appliances = qs.filter(status='available').count()
        reserved_appliances = qs.filter(status='reserved').count()
        rented_appliances = qs.filter(status='rented').count()
        maintenance_appliances = qs.filter(status='maintenance').count()
        damaged_appliances = qs.filter(status='damaged').count()
        in_transit_appliances = qs.filter(status='in_transit').count()
        retired_appliances = qs.filter(status='retired').count()

        total_warehouse_locations = Warehouse.objects.filter(is_active=True).count()

        # Fleet Valuation
        total_fleet_valuation = sum(float(u.purchase_cost or (u.appliance.monthly_price * 14)) for u in qs)

        # 2. Low-Stock Alerts Computation
        low_stock_appliances = []
        app_qs = Appliance.objects.all()
        if category_id:
            app_qs = app_qs.filter(category_id=category_id)
        if brand:
            app_qs = app_qs.filter(brand__iexact=brand)

        for app in app_qs:
            avail = app.units.filter(status='available').count()
            threshold_obj = app.stock_thresholds.filter(warehouse__isnull=True).first()
            min_thresh = threshold_obj.min_stock_level if threshold_obj else 3
            reorder_qty = threshold_obj.reorder_quantity if threshold_obj else 5

            if avail <= min_thresh:
                low_stock_appliances.append({
                    'appliance_id': app.id,
                    'appliance_code': app.appliance_code,
                    'appliance_name': app.name,
                    'brand': app.brand,
                    'category_name': app.category.name,
                    'available_stock': avail,
                    'min_stock_level': min_thresh,
                    'reorder_quantity': reorder_qty,
                    'status': app.status
                })

        # 3. City-Wise Aggregation
        city_breakdown = qs.values('city').annotate(
            total=Count('id'),
            available=Count('id', filter=Q(status='available')),
            rented=Count('id', filter=Q(status='rented')),
            maintenance=Count('id', filter=Q(status='maintenance'))
        ).order_by('-total')

        # 4. Category-Wise Aggregation
        cat_breakdown = qs.values('appliance__category__name').annotate(
            category_name=F('appliance__category__name'),
            total=Count('id'),
            available=Count('id', filter=Q(status='available')),
            rented=Count('id', filter=Q(status='rented'))
        ).order_by('-total')

        # 5. Warehouse Capacity Utilization
        warehouse_stats = []
        for wh in Warehouse.objects.filter(is_active=True):
            stored = wh.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()
            warehouse_stats.append({
                'id': wh.id,
                'code': wh.code,
                'name': wh.name,
                'city': wh.city,
                'total_capacity': wh.total_capacity,
                'stored_units': stored,
                'available_units': wh.stored_units.filter(status='available').count(),
                'rented_units': wh.stored_units.filter(status='rented').count(),
                'utilization_rate': round((stored / wh.total_capacity * 100), 1) if wh.total_capacity else 0
            })

        # 6. Recent Movements
        recent_movements = StockMovementSerializer(
            StockMovement.objects.select_related('unit', 'unit__appliance', 'source_warehouse', 'destination_warehouse')[:10],
            many=True
        ).data

        unit_items = []
        for u in qs[:100]:
            unit_items.append({
                'id': u.id,
                'serial_number': u.serial_number,
                'qr_code_id': u.qr_code_id,
                'condition': u.condition,
                'status': u.status,
                'city': u.city,
                'warehouse_id': u.warehouse_id,
                'warehouse_code': u.warehouse.code if u.warehouse else '',
                'warehouse_name': u.warehouse.name if u.warehouse else '',
                'warehouse_location': u.warehouse_location,
                'appliance_name': u.appliance.name if u.appliance else '',
                'brand': u.appliance.brand if u.appliance else '',
                'model_number': u.appliance.model_number if u.appliance else '',
                'category': u.appliance.category.name if (u.appliance and u.appliance.category) else '',
                'purchase_cost': float(u.purchase_cost) if u.purchase_cost else float(u.appliance.monthly_price * 14 if u.appliance else 20000),
            })

        kpi_dict = {
            'total_physical_appliances': total_physical_appliances,
            'available_appliances': available_appliances,
            'reserved_appliances': reserved_appliances,
            'rented_appliances': rented_appliances,
            'maintenance_appliances': maintenance_appliances,
            'damaged_appliances': damaged_appliances,
            'in_transit_appliances': in_transit_appliances,
            'retired_appliances': retired_appliances,
            'low_stock_products_count': len(low_stock_appliances),
            'total_warehouse_locations': total_warehouse_locations,
            'total_fleet_valuation': round(total_fleet_valuation, 2),
            'total_physical_units': total_physical_appliances,
            'available_units': available_appliances,
            'reserved_units': reserved_appliances,
            'rented_units': rented_appliances,
            'maintenance_units': maintenance_appliances,
            'damaged_units': damaged_appliances,
            'in_transit_units': in_transit_appliances,
            'retired_units': retired_appliances,
            'low_stock_count': len(low_stock_appliances),
            'total_warehouses': total_warehouse_locations,
        }

        return Response({
            'kpis': kpi_dict,
            'metrics': kpi_dict,
            'units': unit_items,
            'low_stock_alerts': low_stock_appliances[:15],
            'city_breakdown': list(city_breakdown),
            'category_breakdown': list(cat_breakdown),
            'warehouse_stats': warehouse_stats,
            'recent_movements': recent_movements
        }, status=status.HTTP_200_OK)


class WarehouseListCreateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        warehouses = Warehouse.objects.all().order_by('city', 'name')
        serializer = WarehouseSerializer(warehouses, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def post(self, request):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Admin or Inventory Manager privileges required.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = WarehouseSerializer(data=request.data)
        if serializer.is_valid():
            wh = serializer.save()
            return Response(WarehouseSerializer(wh).data, status=status.HTTP_201_CREATED)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)


class WarehouseDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            wh = Warehouse.objects.get(pk=pk)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)

        data = WarehouseSerializer(wh).data
        
        # Breakdown of stored appliances in this warehouse
        stored_apps = wh.stored_units.values(
            'appliance__id', 'appliance__name', 'appliance__brand', 'appliance__appliance_code'
        ).annotate(
            total=Count('id'),
            available=Count('id', filter=Q(status='available')),
            rented=Count('id', filter=Q(status='rented')),
            maintenance=Count('id', filter=Q(status='maintenance')),
            damaged=Count('id', filter=Q(status='damaged'))
        ).order_by('-total')

        data['stored_appliances_breakdown'] = list(stored_apps)
        
        unit_items = []
        for u in wh.stored_units.select_related('appliance').all()[:150]:
            unit_items.append({
                'id': u.id,
                'serial_number': u.serial_number,
                'qr_code_id': u.qr_code_id,
                'appliance_name': u.appliance.name if u.appliance else '',
                'condition': u.condition,
                'status': u.status,
                'purchase_cost': float(u.purchase_cost) if u.purchase_cost else 0.0
            })
        data['stored_units'] = unit_items
        return Response(data, status=status.HTTP_200_OK)

    def put(self, request, pk):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            wh = Warehouse.objects.get(pk=pk)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = WarehouseSerializer(wh, data=request.data, partial=True)
        if serializer.is_valid():
            wh = serializer.save()
            return Response(WarehouseSerializer(wh).data, status=status.HTTP_200_OK)
        return Response({'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

    def patch(self, request, pk):
        return self.put(request, pk)

    def delete(self, request, pk):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            wh = Warehouse.objects.get(pk=pk)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)
        
        if wh.stored_units.filter(status__in=['available', 'rented', 'reserved']).exists():
            return Response({'error': 'Cannot delete warehouse that contains active or available units.'}, status=status.HTTP_400_BAD_REQUEST)
        
        wh.delete()
        return Response({'message': 'Warehouse removed successfully.'}, status=status.HTTP_200_OK)


class StockIntakeView(views.APIView):
    """
    Stock Intake / Purchasing Flow:
    Records supplier, invoice, purchase cost, condition, generates unique physical
    ApplianceUnit records with unique serials & QR IDs, and records StockMovement ledger.
    """
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Admin or Inventory Manager permissions required.'}, status=status.HTTP_403_FORBIDDEN)

        appliance_id = request.data.get('appliance_id') or request.data.get('appliance')
        warehouse_id = request.data.get('warehouse_id') or request.data.get('warehouse')
        supplier_name = request.data.get('supplier_name', 'Direct Manufacturer Purchase')
        purchase_reference = request.data.get('purchase_reference', '')
        purchase_date = request.data.get('purchase_date', str(timezone.localdate()))
        condition = request.data.get('condition', 'brand_new')
        notes = request.data.get('notes', '')

        try:
            quantity = int(request.data.get('quantity') or request.data.get('quantity_received') or 1)
            if quantity <= 0:
                return Response({'error': 'Quantity must be at least 1.'}, status=status.HTTP_400_BAD_REQUEST)
        except (ValueError, TypeError):
            return Response({'error': 'Invalid quantity.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            appliance = Appliance.objects.get(pk=appliance_id)
        except Appliance.DoesNotExist:
            return Response({'error': 'Appliance not found.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            warehouse = Warehouse.objects.get(pk=warehouse_id)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)

        try:
            unit_cost = float(request.data.get('unit_purchase_cost', 0.0) or 0.0)
        except (ValueError, TypeError):
            unit_cost = float(appliance.monthly_price) * 14.0

        total_cost = round(unit_cost * quantity, 2)
        receipt_num = f"REC-{timezone.now().strftime('%Y%m%d')}-{random.randint(1000, 9999)}"

        # 1. Create Stock Receipt
        receipt = StockReceipt.objects.create(
            receipt_number=receipt_num,
            appliance=appliance,
            warehouse=warehouse,
            supplier_name=supplier_name,
            purchase_reference=purchase_reference or f"PO-{receipt_num}",
            purchase_date=purchase_date,
            quantity_received=quantity,
            unit_purchase_cost=unit_cost,
            total_cost=total_cost,
            condition=condition,
            received_by=request.user,
            notes=notes
        )

        # 2. Provision physical units with guaranteed unique serials & QR IDs
        custom_serials = request.data.get('custom_serials')
        if isinstance(custom_serials, str) and custom_serials.strip():
            custom_serials = [s.strip() for s in custom_serials.split(',') if s.strip()]
        elif not isinstance(custom_serials, list):
            custom_serials = []

        created_units = []
        movements = []

        for idx in range(quantity):
            if idx < len(custom_serials) and custom_serials[idx]:
                sn_code = custom_serials[idx]
                if ApplianceUnit.objects.filter(serial_number=sn_code).exists():
                    return Response({'error': f"Duplicate serial number detected: {sn_code} already exists in database."}, status=status.HTTP_400_BAD_REQUEST)
            else:
                clean_brand = appliance.brand[:3].upper().replace(' ', '')
                clean_code = appliance.appliance_code.replace('APX-', '').replace('AP-', '')
                sn_code = f"SN-{clean_brand}-{clean_code}-{random.randint(10000, 99999)}"
                while ApplianceUnit.objects.filter(serial_number=sn_code).exists():
                    sn_code = f"SN-{clean_brand}-{clean_code}-{random.randint(10000, 99999)}"

            qr_id = f"QR-{sn_code}"
            unit = ApplianceUnit.objects.create(
                appliance=appliance,
                warehouse=warehouse,
                warehouse_location=warehouse.name,
                city=warehouse.city,
                serial_number=sn_code,
                qr_code_id=qr_id,
                status='available',
                condition=condition,
                purchase_date=purchase_date,
                purchase_cost=unit_cost
            )
            created_units.append(unit)

            # Record in permanent StockMovement ledger
            movements.append(
                StockMovement(
                    movement_id=f"MOV-IN-{unit.id:06d}-{random.randint(100, 999)}",
                    unit=unit,
                    serial_number=unit.serial_number,
                    movement_type='intake',
                    previous_status='',
                    new_status='available',
                    previous_location='',
                    new_location=warehouse.name,
                    source_warehouse=None,
                    destination_warehouse=warehouse,
                    quantity=1,
                    reason=f"Stock Intake from {supplier_name} (Ref: {receipt.purchase_reference})",
                    reference_id=receipt.receipt_number,
                    performed_by=request.user,
                    notes=notes
                )
            )

        StockMovement.objects.bulk_create(movements)

        # Restore appliance available status if previously out of stock
        if appliance.status == 'out_of_stock':
            appliance.status = 'available'
            appliance.save(update_fields=['status'])

        created_serials = [u.serial_number for u in created_units]
        return Response({
            'message': f"Stock intake completed successfully! Created {quantity} physical units with unique serials.",
            'receipt': StockReceiptSerializer(receipt).data,
            'created_units_count': len(created_units),
            'created_serials': created_serials,
            'sample_serial_number': created_units[0].serial_number if created_units else None,
            'warehouse_new_total': warehouse.stored_units.count()
        }, status=status.HTTP_201_CREATED)

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        receipts = StockReceipt.objects.select_related('appliance', 'warehouse', 'received_by').all()[:50]
        return Response(StockReceiptSerializer(receipts, many=True).data, status=status.HTTP_200_OK)


class StockTransferListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        transfers = StockTransfer.objects.select_related(
            'source_warehouse', 'destination_warehouse', 'appliance', 'requested_by', 'approved_by', 'received_by'
        ).prefetch_related('items', 'items__unit').all()[:50]
        return Response(StockTransferSerializer(transfers, many=True).data, status=status.HTTP_200_OK)

    @transaction.atomic
    def post(self, request):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Admin or Inventory Manager permissions required to request transfers.'}, status=status.HTTP_403_FORBIDDEN)

        source_wh_id = request.data.get('source_warehouse') or request.data.get('source_warehouse_id')
        dest_wh_id = request.data.get('destination_warehouse') or request.data.get('destination_warehouse_id')
        unit_ids = request.data.get('unit_ids', [])
        appliance_id = request.data.get('appliance') or request.data.get('appliance_id')
        carrier_name = request.data.get('carrier_name') or request.data.get('carrier_details') or ''
        tracking_num = request.data.get('tracking_number', '')
        remarks = request.data.get('remarks') or request.data.get('notes') or ''

        if str(source_wh_id) == str(dest_wh_id):
            return Response({'error': 'Source and destination warehouses cannot be the same.'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            source_wh = Warehouse.objects.get(pk=source_wh_id)
            dest_wh = Warehouse.objects.get(pk=dest_wh_id)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Source or destination warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)

        if unit_ids:
            avail_units = ApplianceUnit.objects.filter(id__in=unit_ids, warehouse=source_wh, status='available')
            if not avail_units.exists():
                return Response({'error': 'None of the specified units are available in the source warehouse.'}, status=status.HTTP_400_BAD_REQUEST)
            appliance = avail_units.first().appliance
            quantity = avail_units.count()
        else:
            try:
                quantity = int(request.data.get('requested_quantity', 1))
                if quantity <= 0:
                    return Response({'error': 'Requested quantity must be at least 1.'}, status=status.HTTP_400_BAD_REQUEST)
            except (ValueError, TypeError):
                quantity = 1

            try:
                appliance = Appliance.objects.get(pk=appliance_id)
            except Appliance.DoesNotExist:
                return Response({'error': 'Appliance not found.'}, status=status.HTTP_404_NOT_FOUND)

            avail_units = ApplianceUnit.objects.filter(
                appliance=appliance,
                warehouse=source_wh,
                status='available'
            )[:quantity]

            if avail_units.count() < quantity:
                return Response({'error': f"Insufficient available units in {source_wh.name}. Available: {avail_units.count()}, Requested: {quantity}"}, status=status.HTTP_400_BAD_REQUEST)

        transfer_ref = f"TR-{timezone.now().strftime('%Y%m%d')}-{random.randint(1000, 9999)}"

        transfer = StockTransfer.objects.create(
            transfer_reference=transfer_ref,
            source_warehouse=source_wh,
            destination_warehouse=dest_wh,
            appliance=appliance,
            requested_quantity=quantity,
            status='requested',
            carrier_details=carrier_name,
            tracking_number=tracking_num,
            requested_by=request.user,
            remarks=remarks
        )

        for u in avail_units:
            StockTransferItem.objects.create(
                transfer=transfer,
                unit=u
            )

        transfer_data = StockTransferSerializer(transfer).data
        return Response({
            'transfer': transfer_data,
            **transfer_data,
            'message': 'Transfer requested successfully!'
        }, status=status.HTTP_201_CREATED)


class StockTransferApproveView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Admin permissions required to approve transfers.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            transfer = StockTransfer.objects.get(pk=pk)
        except StockTransfer.DoesNotExist:
            return Response({'error': 'Transfer not found.'}, status=status.HTTP_404_NOT_FOUND)

        if transfer.status != 'requested':
            return Response({'error': f'Transfer is in {transfer.status} state, cannot approve.'}, status=status.HTTP_400_BAD_REQUEST)

        transfer.status = 'approved'
        transfer.approved_by = request.user
        transfer.save()

        return Response({
            'message': 'Transfer approved successfully. Ready for dispatch.',
            'transfer': StockTransferSerializer(transfer).data
        })


class StockTransferDispatchView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            transfer = StockTransfer.objects.get(pk=pk)
        except StockTransfer.DoesNotExist:
            return Response({'error': 'Transfer not found.'}, status=status.HTTP_404_NOT_FOUND)

        if transfer.status not in ['requested', 'approved']:
            return Response({'error': f'Transfer in {transfer.status} state cannot be dispatched.'}, status=status.HTTP_400_BAD_REQUEST)

        carrier = request.data.get('carrier_details', 'Internal Logistics Transport')
        tracking = request.data.get('tracking_number', f"TRK-{uuid.uuid4().hex[:8].upper()}")

        transfer.status = 'dispatched'
        transfer.dispatch_date = timezone.now()
        transfer.carrier_details = carrier
        transfer.tracking_number = tracking
        transfer.save()

        # Update physical units: marked IN_TRANSIT and not available in either warehouse
        for item in transfer.items.all():
            unit = item.unit
            prev_status = unit.status
            unit.status = 'in_transit'
            unit.warehouse_location = f"In Transit ({transfer.source_warehouse.code} -> {transfer.destination_warehouse.code})"
            unit.save(update_fields=['status', 'warehouse_location'])

            StockMovement.objects.create(
                movement_id=f"MOV-DISP-{unit.id:06d}-{random.randint(100, 999)}",
                unit=unit,
                serial_number=unit.serial_number,
                movement_type='transfer_dispatch',
                previous_status=prev_status,
                new_status='in_transit',
                previous_location=transfer.source_warehouse.name,
                new_location=f"In Transit: {carrier} ({tracking})",
                source_warehouse=transfer.source_warehouse,
                destination_warehouse=transfer.destination_warehouse,
                quantity=1,
                reason=f"Stock Transfer Dispatched: {transfer.transfer_reference}",
                reference_id=transfer.transfer_reference,
                performed_by=request.user
            )

        return Response({
            'message': 'Stock transfer dispatched. Units marked as In Transit.',
            'transfer': StockTransferSerializer(transfer).data
        })


class StockTransferReceiveView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            transfer = StockTransfer.objects.get(pk=pk)
        except StockTransfer.DoesNotExist:
            return Response({'error': 'Transfer not found.'}, status=status.HTTP_404_NOT_FOUND)

        if transfer.status != 'dispatched':
            return Response({'error': f'Transfer is in {transfer.status} state, must be dispatched before receiving.'}, status=status.HTTP_400_BAD_REQUEST)

        received_count = 0
        dest_wh = transfer.destination_warehouse

        for item in transfer.items.all():
            unit = item.unit
            item.received = True
            item.received_condition = unit.condition
            item.save(update_fields=['received', 'received_condition'])

            unit.warehouse = dest_wh
            unit.warehouse_location = dest_wh.name
            unit.city = dest_wh.city
            unit.status = 'available'
            unit.save(update_fields=['warehouse', 'warehouse_location', 'city', 'status'])

            received_count += 1

            StockMovement.objects.create(
                movement_id=f"MOV-REC-{unit.id:06d}-{random.randint(100, 999)}",
                unit=unit,
                serial_number=unit.serial_number,
                movement_type='transfer_received',
                previous_status='in_transit',
                new_status='available',
                previous_location=f"In Transit ({transfer.source_warehouse.code})",
                new_location=dest_wh.name,
                source_warehouse=transfer.source_warehouse,
                destination_warehouse=dest_wh,
                quantity=1,
                reason=f"Stock Transfer Received & Stored at {dest_wh.name}",
                reference_id=transfer.transfer_reference,
                performed_by=request.user
            )

        transfer.received_quantity = received_count
        transfer.status = 'received' if received_count >= transfer.requested_quantity else 'partially_received'
        transfer.received_date = timezone.now()
        transfer.received_by = request.user
        transfer.save()

        return Response({
            'message': f"Stock transfer successfully received! {received_count} units added to {dest_wh.name} available inventory.",
            'transfer': StockTransferSerializer(transfer).data
        })


class StockTransferCancelView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            transfer = StockTransfer.objects.get(pk=pk)
        except StockTransfer.DoesNotExist:
            return Response({'error': 'Transfer not found.'}, status=status.HTTP_404_NOT_FOUND)

        if transfer.status == 'received':
            return Response({'error': 'Received transfer cannot be cancelled.'}, status=status.HTTP_400_BAD_REQUEST)

        # If dispatched, restore units back to source warehouse
        if transfer.status == 'dispatched':
            for item in transfer.items.all():
                unit = item.unit
                unit.status = 'available'
                unit.warehouse_location = transfer.source_warehouse.name
                unit.save(update_fields=['status', 'warehouse_location'])

        transfer.status = 'cancelled'
        transfer.remarks = f"{transfer.remarks}\nCancelled by {request.user.get_full_name()}."
        transfer.save()

        return Response({'message': 'Transfer cancelled.', 'transfer': StockTransferSerializer(transfer).data})


class StockMovementListView(views.APIView):
    """
    Permanent Immutable Stock Movement Ledger.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        qs = StockMovement.objects.select_related('unit', 'unit__appliance', 'source_warehouse', 'destination_warehouse', 'performed_by').all()

        m_type = request.GET.get('movement_type')
        serial = request.GET.get('serial_number')
        ref = request.GET.get('reference')
        wh_id = request.GET.get('warehouse')
        search = request.GET.get('search')

        if m_type:
            qs = qs.filter(movement_type=m_type)
        if serial:
            qs = qs.filter(serial_number__icontains=serial)
        if ref:
            qs = qs.filter(reference_id__icontains=ref)
        if wh_id:
            qs = qs.filter(Q(source_warehouse_id=wh_id) | Q(destination_warehouse_id=wh_id))
        if search:
            qs = qs.filter(
                Q(serial_number__icontains=search) |
                Q(movement_id__icontains=search) |
                Q(reference_id__icontains=search) |
                Q(reason__icontains=search) |
                Q(unit__appliance__name__icontains=search)
            )

        try:
            limit = int(request.GET.get('limit', 100))
        except (ValueError, TypeError):
            limit = 100
        limit = max(1, min(limit, 500))
        serializer = StockMovementSerializer(qs[:limit], many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class QrCodeLookupView(views.APIView):
    """
    Mobile & Warehouse Barcode / QR / Serial Lookup Endpoint.
    Returns appliance, current warehouse, condition, status, rental assignment, and movement trail.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        query = request.GET.get('code') or request.GET.get('serial') or request.GET.get('qr_id') or request.GET.get('query')
        if not query:
            return Response({'error': 'QR code ID or serial number required.'}, status=status.HTTP_400_BAD_REQUEST)

        clean_q = query.strip()
        unit = ApplianceUnit.objects.select_related('appliance', 'warehouse', 'appliance__category').filter(
            Q(qr_code_id__iexact=clean_q) | Q(serial_number__iexact=clean_q)
        ).first()

        if not unit:
            return Response({'error': f"No appliance unit found for QR / Serial: '{clean_q}'"}, status=status.HTTP_404_NOT_FOUND)

        # Rental Assignment info (without exposing private customer data to warehouse workers)
        active_rental = unit.rentals.filter(status__in=['active', 'payment_completed', 'dispatched']).first()
        rental_info = None
        if active_rental:
            rental_info = {
                'rental_id': active_rental.rental_id,
                'status': active_rental.status,
                'delivery_city': active_rental.delivery_city,
                'start_date': str(active_rental.start_date),
                'end_date': str(active_rental.end_date)
            }

        # Lifecycle movement history
        movements = StockMovement.objects.filter(
            Q(unit=unit) | Q(serial_number__iexact=unit.serial_number)
        ).order_by('-created_at')[:8]
        movement_data = StockMovementSerializer(movements, many=True).data

        return Response({
            'unit_id': unit.id,
            'serial_number': unit.serial_number,
            'qr_code_id': unit.qr_code_id,
            'status': unit.status,
            'condition': unit.condition,
            'city': unit.city,
            'warehouse_location': unit.warehouse_location,
            'warehouse_code': unit.warehouse.code if unit.warehouse else 'N/A',
            'warehouse_name': unit.warehouse.name if unit.warehouse else 'Unassigned',
            'purchase_date': str(unit.purchase_date) if unit.purchase_date else None,
            'purchase_cost': float(unit.purchase_cost) if unit.purchase_cost else None,
            'appliance': {
                'id': unit.appliance.id,
                'appliance_code': unit.appliance.appliance_code,
                'name': unit.appliance.name,
                'brand': unit.appliance.brand,
                'model_number': unit.appliance.model_number,
                'category_name': unit.appliance.category.name,
                'monthly_price': float(unit.appliance.monthly_price),
                'image_url': unit.appliance.display_image or unit.appliance.image_url
            },
            'rental_assignment': rental_info,
            'movement_history': movement_data,
            'movements': movement_data
        }, status=status.HTTP_200_OK)


class LowStockAlertsView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        alerts = []
        for app in Appliance.objects.select_related('category').all():
            avail = app.units.filter(status='available').count()
            threshold_obj = app.stock_thresholds.filter(warehouse__isnull=True).first()
            min_thresh = threshold_obj.min_stock_level if threshold_obj else 3
            reorder_qty = threshold_obj.reorder_quantity if threshold_obj else 5

            if avail <= min_thresh:
                # Per warehouse breakdown
                wh_stock = app.units.filter(status='available').values('warehouse__name', 'city').annotate(count=Count('id'))
                alerts.append({
                    'appliance_id': app.id,
                    'appliance_code': app.appliance_code,
                    'appliance_name': app.name,
                    'brand': app.brand,
                    'category_name': app.category.name,
                    'available_stock': avail,
                    'min_stock_level': min_thresh,
                    'reorder_quantity': reorder_qty,
                    'shortage': max(0, min_thresh - avail),
                    'warehouse_distribution': list(wh_stock)
                })

        return Response({'alerts': alerts, 'results': alerts, 'count': len(alerts)}, status=status.HTTP_200_OK)


class InventoryAuditListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        audits = InventoryAudit.objects.select_related('warehouse', 'auditor').all()[:20]
        return Response(InventoryAuditSerializer(audits, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        warehouse_id = request.data.get('warehouse') or request.data.get('warehouse_id')
        title = request.data.get('title', 'Warehouse Physical Stock Audit')
        notes = request.data.get('notes', '')

        try:
            wh = Warehouse.objects.get(pk=warehouse_id)
        except Warehouse.DoesNotExist:
            return Response({'error': 'Warehouse not found.'}, status=status.HTTP_404_NOT_FOUND)

        expected_count = wh.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).count()
        audit_code = f"AUD-{timezone.now().strftime('%Y%m')}-{wh.code}-{random.randint(100, 999)}"

        audit = InventoryAudit.objects.create(
            audit_code=audit_code,
            warehouse=wh,
            title=title,
            status='in_progress',
            auditor=request.user,
            total_expected_units=expected_count,
            notes=notes
        )

        audit_data = InventoryAuditSerializer(audit).data
        return Response({
            'audit': audit_data,
            **audit_data,
            'message': 'Audit initialized successfully!'
        }, status=status.HTTP_201_CREATED)


class InventoryAuditDetailView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            audit = InventoryAudit.objects.get(pk=pk)
        except InventoryAudit.DoesNotExist:
            return Response({'error': 'Audit record not found.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(InventoryAuditSerializer(audit).data, status=status.HTTP_200_OK)


class InventoryAuditScanView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            audit = InventoryAudit.objects.get(pk=pk)
        except InventoryAudit.DoesNotExist:
            return Response({'error': 'Audit record not found.'}, status=status.HTTP_404_NOT_FOUND)

        if audit.status != 'in_progress':
            return Response({'error': 'Audit has already been submitted or completed.'}, status=status.HTTP_400_BAD_REQUEST)

        serial = request.data.get('serial_number', '').strip()
        scanned_cond = request.data.get('actual_condition', 'good')

        if not serial:
            return Response({'error': 'Serial number is required.'}, status=status.HTTP_400_BAD_REQUEST)

        # Check if already scanned in this audit
        if audit.scanned_items.filter(scanned_serial_number__iexact=serial).exists():
            return Response({'message': f"Unit {serial} was already scanned in this audit session."}, status=status.HTTP_200_OK)

        unit = ApplianceUnit.objects.filter(Q(serial_number__iexact=serial) | Q(qr_code_id__iexact=serial)).first()

        if unit:
            if unit.warehouse_id == audit.warehouse_id:
                discrepancy = 'condition_discrepancy' if (scanned_cond and scanned_cond != unit.condition) else 'matched'
            else:
                discrepancy = 'unexpected'
            expected_wh = unit.warehouse
            rec_cond = unit.condition
        else:
            discrepancy = 'unexpected'
            expected_wh = None
            rec_cond = ''

        audit_item = InventoryAuditItem.objects.create(
            audit=audit,
            unit=unit,
            scanned_serial_number=serial,
            expected_warehouse=expected_wh,
            discrepancy_type=discrepancy,
            recorded_condition=rec_cond,
            actual_scanned_condition=scanned_cond
        )

        audit.total_scanned_units += 1
        if discrepancy == 'unexpected':
            audit.unexpected_units_count += 1
        elif discrepancy == 'condition_discrepancy':
            audit.condition_discrepancies_count += 1
        audit.save()

        audit_item_data = InventoryAuditItemSerializer(audit_item).data
        return Response({
            'message': f"Scanned unit {serial}: Result = {discrepancy.replace('_', ' ').title()}",
            'scan_status': discrepancy,
            'serial_number': serial,
            'item': audit_item_data,
            'scanned_count': audit.total_scanned_units,
            'missing_count': max(0, audit.total_expected_units - audit.total_scanned_units),
            'unexpected_count': audit.unexpected_units_count,
            'audit_item': audit_item_data,
            'audit': InventoryAuditSerializer(audit).data
        }, status=status.HTTP_200_OK)


class InventoryAuditCompleteView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if not is_admin_or_manager(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            audit = InventoryAudit.objects.get(pk=pk)
        except InventoryAudit.DoesNotExist:
            return Response({'error': 'Audit not found.'}, status=status.HTTP_404_NOT_FOUND)

        wh = audit.warehouse
        expected_serials = set(wh.stored_units.filter(status__in=['available', 'reserved', 'maintenance', 'damaged']).values_list('serial_number', flat=True))
        scanned_serials = set(audit.scanned_items.values_list('scanned_serial_number', flat=True))

        missing_serials = expected_serials - scanned_serials
        audit.missing_units_count = len(missing_serials)

        # Record missing items
        for m_serial in missing_serials:
            m_unit = ApplianceUnit.objects.filter(serial_number=m_serial).first()
            InventoryAuditItem.objects.get_or_create(
                audit=audit,
                scanned_serial_number=m_serial,
                defaults={
                    'unit': m_unit,
                    'expected_warehouse': wh,
                    'discrepancy_type': 'missing',
                    'recorded_condition': m_unit.condition if m_unit else '',
                    'discrepancy_notes': 'Unit not found during physical warehouse scan'
                }
            )

        audit.status = 'completed'
        audit.completed_at = timezone.now()
        audit.save()

        return Response({
            'message': f"Physical Stock Audit submitted. Verified {audit.total_scanned_units} scanned, {audit.missing_units_count} missing, {audit.unexpected_units_count} unexpected.",
            'audit': InventoryAuditSerializer(audit).data
        })



class CSVRenderer(renderers.BaseRenderer):
    media_type = 'text/csv'
    format = 'csv'

    def render(self, data, accepted_media_type=None, renderer_context=None):
        if isinstance(data, (bytes, str)):
            return data.encode('utf-8') if isinstance(data, str) else data
        rows = data
        if isinstance(data, dict):
            rows = data.get('data') or data.get('results') or []
        if isinstance(rows, list) and rows and isinstance(rows[0], dict):
            import io, csv
            out = io.StringIO()
            w = csv.DictWriter(out, fieldnames=list(rows[0].keys()))
            w.writeheader()
            for r in rows:
                w.writerow(r)
            return out.getvalue().encode('utf-8')
        return b""

class InventoryReportsView(views.APIView):
    """
    Generates tabular reports and on-demand CSV exports for stock, movements, and transfers.
    """
    permission_classes = [permissions.IsAuthenticated]
    renderer_classes = [renderers.JSONRenderer, renderers.BrowsableAPIRenderer, CSVRenderer]

    def get(self, request):
        if not is_inventory_authorized(request.user):
            return Response({'error': 'Unauthorized.'}, status=status.HTTP_403_FORBIDDEN)

        report_type = request.GET.get('report_type') or request.GET.get('type') or 'warehouse_summary'
        format_type = request.GET.get('format', 'json')

        if report_type in ['warehouses', 'warehouse_summary']:
            data = []
            for wh in Warehouse.objects.all():
                units = wh.stored_units.all()
                data.append({
                    'Warehouse Code': wh.code,
                    'Warehouse Name': wh.name,
                    'City': wh.city,
                    'Total Capacity': wh.total_capacity,
                    'Available Units': units.filter(status='available').count(),
                    'Rented Units': units.filter(status='rented').count(),
                    'Maintenance Units': units.filter(status='maintenance').count(),
                    'Damaged Units': units.filter(status='damaged').count(),
                    'Total Units': units.count(),
                    'Contact Person': wh.contact_person,
                    'Phone': wh.contact_phone
                })

        elif report_type in ['movements', 'movement_ledger']:
            data = []
            for m in StockMovement.objects.select_related('unit__appliance', 'source_warehouse', 'destination_warehouse')[:250]:
                data.append({
                    'Movement ID': m.movement_id,
                    'Date': m.created_at.strftime('%Y-%m-%d %H:%M'),
                    'Serial Number': m.serial_number,
                    'Appliance': m.unit.appliance.name if m.unit else 'N/A',
                    'Type': m.movement_type,
                    'Previous Status': m.previous_status,
                    'New Status': m.new_status,
                    'Location': m.new_location,
                    'Reason': m.reason,
                    'Reference': m.reference_id
                })

        elif report_type in ['transfers', 'stock_transfers']:
            data = []
            for t in StockTransfer.objects.select_related('source_warehouse', 'destination_warehouse', 'appliance')[:100]:
                data.append({
                    'Transfer Reference': t.transfer_reference,
                    'Date': t.created_at.strftime('%Y-%m-%d'),
                    'Appliance': t.appliance.name,
                    'From Warehouse': t.source_warehouse.name,
                    'To Warehouse': t.destination_warehouse.name,
                    'Requested Qty': t.requested_quantity,
                    'Received Qty': t.received_quantity,
                    'Status': t.status,
                    'Carrier': t.carrier_details,
                    'Tracking': t.tracking_number
                })

        elif report_type in ['low_stock', 'alerts']:
            data = []
            for app in Appliance.objects.select_related('category').all():
                avail = app.units.filter(status='available').count()
                if avail <= 4:
                    data.append({
                        'Appliance Code': app.appliance_code,
                        'Appliance Name': app.name,
                        'Category': app.category.name,
                        'Brand': app.brand,
                        'Available Stock': avail,
                        'Monthly Rent': float(app.monthly_price),
                        'Status': app.status
                    })

        elif report_type in ['audit_discrepancies', 'audits']:
            data = []
            for item in InventoryAuditItem.objects.select_related('audit__warehouse')[:100]:
                data.append({
                    'Audit Code': item.audit.audit_code,
                    'Warehouse': item.audit.warehouse.name,
                    'Serial Number': item.scanned_serial_number,
                    'Discrepancy': item.discrepancy_type,
                    'Recorded Condition': item.recorded_condition,
                    'Actual Condition': item.actual_scanned_condition,
                    'Date': item.scanned_at.strftime('%Y-%m-%d %H:%M') if item.scanned_at else timezone.now().strftime('%Y-%m-%d %H:%M')
                })
            if not data:
                for a in InventoryAudit.objects.select_related('warehouse')[:20]:
                    data.append({
                        'Audit Code': a.audit_code,
                        'Warehouse': a.warehouse.name,
                        'Status': a.status,
                        'Expected Units': a.total_expected_units,
                        'Scanned Units': a.total_scanned_units,
                        'Missing Units': a.missing_units_count,
                        'Unexpected Units': a.unexpected_units_count,
                        'Date': a.started_at.strftime('%Y-%m-%d') if a.started_at else ''
                    })

        else:
            data = []

        if format_type == 'csv' or request.GET.get('format') == 'csv':
            resp = Response(data, status=status.HTTP_200_OK)
            resp['Content-Disposition'] = f'attachment; filename="applinex_inventory_{report_type}_{timezone.now().strftime("%Y%m%d")}.csv"'
            return resp

        return Response({'report_type': report_type, 'data': data}, status=status.HTTP_200_OK)

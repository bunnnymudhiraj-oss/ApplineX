from django.urls import path
from .views import (
    CategoryListView, ApplianceListCreateView, ApplianceDetailView,
    ApplianceFilterMetaView, ApplianceAddStockView, ApplianceUnitsListView
)
from .inventory_views import (
    InventoryDashboardView, WarehouseListCreateView, WarehouseDetailView,
    StockIntakeView, StockTransferListView, StockTransferApproveView,
    StockTransferDispatchView, StockTransferReceiveView, StockTransferCancelView,
    StockMovementListView, QrCodeLookupView, LowStockAlertsView,
    InventoryAuditListView, InventoryAuditDetailView, InventoryAuditScanView,
    InventoryAuditCompleteView, InventoryReportsView
)

urlpatterns = [
    # Appliances & Categories
    path('categories/', CategoryListView.as_view(), name='categories_list'),
    path('appliances/', ApplianceListCreateView.as_view(), name='appliances_list_create'),
    path('appliances/filter-meta/', ApplianceFilterMetaView.as_view(), name='appliance_filter_meta'),
    path('appliances/<int:pk>/', ApplianceDetailView.as_view(), name='appliance_detail'),
    path('appliances/<int:pk>/add-stock/', ApplianceAddStockView.as_view(), name='appliance_add_stock'),
    path('appliances/<int:pk>/units/', ApplianceUnitsListView.as_view(), name='appliance_units_list'),

    # Inventory & Warehouse Management Endpoints
    path('inventory/dashboard/', InventoryDashboardView.as_view(), name='inventory_dashboard'),
    path('inventory/warehouses/', WarehouseListCreateView.as_view(), name='inventory_warehouses_list_create'),
    path('inventory/warehouses/<int:pk>/', WarehouseDetailView.as_view(), name='inventory_warehouse_detail'),
    path('inventory/intake/', StockIntakeView.as_view(), name='inventory_stock_intake'),
    path('inventory/transfers/', StockTransferListView.as_view(), name='inventory_transfers_list_create'),
    path('inventory/transfers/<int:pk>/approve/', StockTransferApproveView.as_view(), name='inventory_transfer_approve'),
    path('inventory/transfers/<int:pk>/dispatch/', StockTransferDispatchView.as_view(), name='inventory_transfer_dispatch'),
    path('inventory/transfers/<int:pk>/receive/', StockTransferReceiveView.as_view(), name='inventory_transfer_receive'),
    path('inventory/transfers/<int:pk>/cancel/', StockTransferCancelView.as_view(), name='inventory_transfer_cancel'),
    path('inventory/movements/', StockMovementListView.as_view(), name='inventory_movements_list'),
    path('inventory/qr-lookup/', QrCodeLookupView.as_view(), name='inventory_qr_lookup'),
    path('inventory/low-stock-alerts/', LowStockAlertsView.as_view(), name='inventory_low_stock_alerts'),
    path('inventory/audits/', InventoryAuditListView.as_view(), name='inventory_audits_list_create'),
    path('inventory/audits/<int:pk>/', InventoryAuditDetailView.as_view(), name='inventory_audit_detail'),
    path('inventory/audits/<int:pk>/scan/', InventoryAuditScanView.as_view(), name='inventory_audit_scan'),
    path('inventory/audits/<int:pk>/complete/', InventoryAuditCompleteView.as_view(), name='inventory_audit_complete'),
    path('inventory/reports/', InventoryReportsView.as_view(), name='inventory_reports'),
]

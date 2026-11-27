import React, { useState, useEffect, useMemo } from 'react';
import {
  inventoryApi,
  appliancesApi
} from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import {
  Warehouse,
  Boxes,
  Truck,
  History,
  QrCode,
  ClipboardCheck,
  AlertTriangle,
  FileSpreadsheet,
  Plus,
  Search,
  Filter,
  RefreshCw,
  CheckCircle2,
  XCircle,
  Eye,
  ArrowRight,
  TrendingUp,
  MapPin,
  Building2,
  DollarSign,
  Package,
  Layers,
  Calendar,
  Send,
  Download,
  ShieldCheck,
  Zap,
  Info
} from 'lucide-react';

const AdminInventory = () => {
  const { addToast } = useNotification();
  const showNotification = (msg, type = 'info') => {
    if (typeof addToast === 'function') addToast(msg, type);
  };

  // Active top-level tab
  const [activeTab, setActiveTab] = useState('overview');

  // Loading states
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Global & Dashboard Data
  const [dashboardData, setDashboardData] = useState(null);
  const [warehouses, setWarehouses] = useState([]);
  const [appliancesList, setAppliancesList] = useState([]);

  // Filters for Overview & Stock List
  const [selectedCity, setSelectedCity] = useState('');
  const [selectedWarehouseId, setSelectedWarehouseId] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  // Warehouse Tab States
  const [warehouseModalOpen, setWarehouseModalOpen] = useState(false);
  const [editingWarehouse, setEditingWarehouse] = useState(null);
  const [warehouseFormData, setWarehouseFormData] = useState({
    code: '',
    name: '',
    city: 'Bangalore',
    address: '',
    contact_person: '',
    contact_phone: '',
    contact_email: '',
    total_capacity: 500,
    is_active: true
  });
  const [viewingWarehouseUnits, setViewingWarehouseUnits] = useState(null);
  const [warehouseUnitsList, setWarehouseUnitsList] = useState([]);
  const [loadingUnits, setLoadingUnits] = useState(false);

  // Stock Intake States
  const [intakeFormData, setIntakeFormData] = useState({
    appliance_id: '',
    warehouse_id: '',
    supplier_name: 'LG Electronics India Logistics',
    purchase_reference: '',
    quantity: 5,
    unit_purchase_cost: 25000,
    condition: 'brand_new',
    custom_serials: '',
    notes: 'Standard batch procurement intake.'
  });
  const [submittingIntake, setSubmittingIntake] = useState(false);
  const [recentReceipts, setRecentReceipts] = useState([]);

  // Stock Transfer States
  const [transfers, setTransfers] = useState([]);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferFormData, setTransferFormData] = useState({
    source_warehouse_id: '',
    destination_warehouse_id: '',
    unit_ids: [],
    carrier_name: 'Blue Dart Express Fleet',
    tracking_number: '',
    notes: 'Inter-warehouse stock rebalancing.'
  });
  const [availableSourceUnits, setAvailableSourceUnits] = useState([]);
  const [loadingSourceUnits, setLoadingSourceUnits] = useState(false);
  const [transferFilterStatus, setTransferFilterStatus] = useState('all');

  // Stock Movement Ledger States
  const [movements, setMovements] = useState([]);
  const [movementTypeFilter, setMovementTypeFilter] = useState('');
  const [movementSearch, setMovementSearch] = useState('');

  // QR / Serial Lookup States
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupResult, setLookupResult] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');

  // Low Stock Alerts States
  const [lowStockAlerts, setLowStockAlerts] = useState([]);

  // Physical Audit States
  const [audits, setAudits] = useState([]);
  const [activeAudit, setActiveAudit] = useState(null);
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditFormData, setAuditFormData] = useState({
    warehouse_id: '',
    notes: 'Periodic physical inventory verification.'
  });
  const [scanSerialInput, setScanSerialInput] = useState('');
  const [scanningAudit, setScanningAudit] = useState(false);
  const [lastScanResult, setLastScanResult] = useState(null);

  // Reports States
  const [reportType, setReportType] = useState('warehouse_summary');
  const [reportPreview, setReportPreview] = useState(null);
  const [loadingReport, setLoadingReport] = useState(false);



  const fetchInitialData = async () => {
    setLoading(true);
    try {
      const [dashRes, whRes, appRes] = await Promise.all([
        inventoryApi.getDashboard(),
        inventoryApi.getWarehouses(),
        appliancesApi.getAppliances()
      ]);
      setDashboardData(dashRes.data);
      setWarehouses(whRes.data || []);
      setAppliancesList(appRes.data || []);

      if (whRes.data?.length > 0) {
        setIntakeFormData(prev => ({
          ...prev,
          warehouse_id: prev.warehouse_id || whRes.data[0].id
        }));
      }
      if (appRes.data?.length > 0) {
        setIntakeFormData(prev => ({
          ...prev,
          appliance_id: prev.appliance_id || appRes.data[0].id
        }));
      }
    } catch (err) {
      console.error('Error fetching inventory data:', err);
      showNotification('Failed to load inventory dashboard data', 'error');
    } finally {
      setLoading(false);
    }
  };


  // Initial Data Fetch
  useEffect(() => {
    fetchInitialData();
  }, []);

  const fetchTransfers = async () => {
    try {
      const res = await inventoryApi.getTransfers({
        status: transferFilterStatus !== 'all' ? transferFilterStatus : undefined
      });
      setTransfers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchMovements = async () => {
    try {
      const res = await inventoryApi.getMovements({
        movement_type: movementTypeFilter || undefined,
        search: movementSearch || undefined
      });
      setMovements(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchLowStockAlerts = async () => {
    try {
      const res = await inventoryApi.getLowStockAlerts();
      setLowStockAlerts(res.data?.alerts || []);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchAudits = async () => {
    try {
      const res = await inventoryApi.getAudits();
      setAudits(res.data || []);
    } catch (err) {
      console.error(err);
    }
  };


  const fetchReportPreview = async (type) => {
    setReportType(type);
    setLoadingReport(true);
    try {
      const res = await inventoryApi.getReports({ report_type: type, format: 'json' });
      setReportPreview(res.data);
    } catch (err) {
      console.error(err);
      showNotification('Failed to fetch report preview', 'error');
    } finally {
      setLoadingReport(false);
    }
  };


  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      if (activeTab === 'overview') {
        const res = await inventoryApi.getDashboard({
          city: selectedCity,
          warehouse_id: selectedWarehouseId,
          category: selectedCategory,
          status: selectedStatus,
          search: searchQuery
        });
        setDashboardData(res.data);
      } else if (activeTab === 'warehouses') {
        const res = await inventoryApi.getWarehouses();
        setWarehouses(res.data || []);
      } else if (activeTab === 'transfers') {
        fetchTransfers();
      } else if (activeTab === 'movements') {
        fetchMovements();
      } else if (activeTab === 'alerts') {
        fetchLowStockAlerts();
      } else if (activeTab === 'audits') {
        fetchAudits();
      }
      showNotification('Inventory refreshed successfully', 'success');
    } catch (err) {
      console.error('Refresh error:', err);
      showNotification('Failed to refresh data', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  // Re-fetch overview when filters change
  useEffect(() => {
    if (activeTab === 'overview' && !loading) {
      const timer = setTimeout(async () => {
        try {
          const res = await inventoryApi.getDashboard({
            city: selectedCity,
            warehouse_id: selectedWarehouseId,
            category: selectedCategory,
            status: selectedStatus,
            search: searchQuery
          });
          setDashboardData(res.data);
        } catch (err) {
          console.error(err);
        }
      }, 300);
      return () => clearTimeout(timer);
    }
  }, [selectedCity, selectedWarehouseId, selectedCategory, selectedStatus, searchQuery, activeTab]);

  // Tab change handlers
  useEffect(() => {
    if (activeTab === 'transfers') fetchTransfers();
    if (activeTab === 'movements') fetchMovements();
    if (activeTab === 'alerts') fetchLowStockAlerts();
    if (activeTab === 'audits') fetchAudits();
    if (activeTab === 'reports') fetchReportPreview('warehouse_summary');
  }, [activeTab]);

  // ----------------------------------------------------
  // Warehouse CRUD Actions
  // ----------------------------------------------------
  const handleOpenWarehouseModal = (wh = null) => {
    if (wh) {
      setEditingWarehouse(wh);
      setWarehouseFormData({
        code: wh.code,
        name: wh.name,
        city: wh.city,
        address: wh.address,
        contact_person: wh.contact_person || '',
        contact_phone: wh.contact_phone || '',
        contact_email: wh.contact_email || '',
        total_capacity: wh.total_capacity || 500,
        is_active: wh.is_active !== undefined ? wh.is_active : true
      });
    } else {
      setEditingWarehouse(null);
      setWarehouseFormData({
        code: `WH-${selectedCity ? selectedCity.slice(0, 3).toUpperCase() : 'HUB'}-${Math.floor(10 + Math.random() * 90)}`,
        name: '',
        city: 'Bangalore',
        address: '',
        contact_person: '',
        contact_phone: '',
        contact_email: '',
        total_capacity: 500,
        is_active: true
      });
    }
    setWarehouseModalOpen(true);
  };

  const handleSaveWarehouse = async (e) => {
    e.preventDefault();
    try {
      if (editingWarehouse) {
        await inventoryApi.updateWarehouse(editingWarehouse.id, warehouseFormData);
        showNotification(`Warehouse "${warehouseFormData.name}" updated successfully`, 'success');
      } else {
        await inventoryApi.createWarehouse(warehouseFormData);
        showNotification(`Warehouse "${warehouseFormData.name}" created successfully`, 'success');
      }
      setWarehouseModalOpen(false);
      const whRes = await inventoryApi.getWarehouses();
      setWarehouses(whRes.data || []);
      const dashRes = await inventoryApi.getDashboard();
      setDashboardData(dashRes.data);
    } catch (err) {
      const errorMsg = err.response?.data?.error || err.response?.data?.code?.[0] || 'Failed to save warehouse';
      showNotification(errorMsg, 'error');
    }
  };

  const handleViewWarehouseUnits = async (wh) => {
    setViewingWarehouseUnits(wh);
    setLoadingUnits(true);
    try {
      const res = await inventoryApi.getWarehouse(wh.id);
      setWarehouseUnitsList(res.data?.stored_units || []);
    } catch (err) {
      console.error(err);
      showNotification('Failed to load warehouse units', 'error');
    } finally {
      setLoadingUnits(false);
    }
  };

  // ----------------------------------------------------
  // Stock Intake Action
  // ----------------------------------------------------
  const handleStockIntakeSubmit = async (e) => {
    e.preventDefault();
    if (!intakeFormData.appliance_id || !intakeFormData.warehouse_id) {
      showNotification('Please select both an appliance and a warehouse', 'error');
      return;
    }
    setSubmittingIntake(true);
    try {
      const res = await inventoryApi.stockIntake(intakeFormData);
      showNotification(res.data?.message || 'Stock successfully received and registered!', 'success');

      // Prepend to recent receipts
      if (res.data?.receipt) {
        setRecentReceipts(prev => [res.data.receipt, ...prev]);
      }

      // Reset intake form quantity and reference
      setIntakeFormData(prev => ({
        ...prev,
        purchase_reference: `PO-APX-${Date.now().toString().slice(-6)}`,
        custom_serials: ''
      }));

      // Refresh dashboard counts
      const dashRes = await inventoryApi.getDashboard();
      setDashboardData(dashRes.data);
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to perform stock intake';
      showNotification(msg, 'error');
    } finally {
      setSubmittingIntake(false);
    }
  };

  // ----------------------------------------------------
  // Stock Transfer Actions
  // ----------------------------------------------------
  const handleOpenTransferModal = async () => {
    if (warehouses.length < 2) {
      showNotification('At least 2 warehouses are required to initiate a transfer.', 'warning');
      return;
    }
    const src = warehouses[0]?.id || '';
    const dst = warehouses[1]?.id || '';
    setTransferFormData({
      source_warehouse_id: src,
      destination_warehouse_id: dst,
      unit_ids: [],
      carrier_name: 'Blue Dart Logistics Express',
      tracking_number: `TRK-APX-${Math.floor(100000 + Math.random() * 900000)}`,
      notes: 'Scheduled inter-city stock rebalancing.'
    });
    setTransferModalOpen(true);
    loadAvailableSourceUnits(src);
  };

  const loadAvailableSourceUnits = async (warehouseId) => {
    if (!warehouseId) return;
    setLoadingSourceUnits(true);
    try {
      const res = await inventoryApi.getWarehouse(warehouseId);
      const avail = (res.data?.stored_units || []).filter(u => u.status === 'available');
      setAvailableSourceUnits(avail);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingSourceUnits(false);
    }
  };

  const handleSourceWarehouseChange = (e) => {
    const srcId = e.target.value;
    setTransferFormData(prev => ({
      ...prev,
      source_warehouse_id: srcId,
      unit_ids: []
    }));
    loadAvailableSourceUnits(srcId);
  };

  const handleToggleTransferUnit = (unitId) => {
    setTransferFormData(prev => {
      const exists = prev.unit_ids.includes(unitId);
      return {
        ...prev,
        unit_ids: exists ? prev.unit_ids.filter(id => id !== unitId) : [...prev.unit_ids, unitId]
      };
    });
  };

  const handleCreateTransfer = async (e) => {
    e.preventDefault();
    if (transferFormData.source_warehouse_id === transferFormData.destination_warehouse_id) {
      showNotification('Source and Destination warehouses must be different.', 'error');
      return;
    }
    if (transferFormData.unit_ids.length === 0) {
      showNotification('Please select at least one unit to transfer.', 'error');
      return;
    }

    try {
      const res = await inventoryApi.createTransfer(transferFormData);
      showNotification(res.data?.message || 'Transfer requested successfully!', 'success');
      setTransferModalOpen(false);
      fetchTransfers();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to create transfer';
      showNotification(msg, 'error');
    }
  };

  const handleTransferAction = async (transferId, action) => {
    try {
      if (action === 'approve') {
        await inventoryApi.approveTransfer(transferId);
        showNotification('Transfer approved successfully', 'success');
      } else if (action === 'dispatch') {
        await inventoryApi.dispatchTransfer(transferId);
        showNotification('Units dispatched! Status is now IN TRANSIT', 'success');
      } else if (action === 'receive') {
        await inventoryApi.receiveTransfer(transferId);
        showNotification('Units received into destination warehouse! Status restored to AVAILABLE', 'success');
      } else if (action === 'cancel') {
        await inventoryApi.cancelTransfer(transferId);
        showNotification('Transfer cancelled', 'info');
      }
      fetchTransfers();
      const dashRes = await inventoryApi.getDashboard();
      setDashboardData(dashRes.data);
    } catch (err) {
      const msg = err.response?.data?.error || `Failed to ${action} transfer`;
      showNotification(msg, 'error');
    }
  };

  // ----------------------------------------------------
  // QR & Serial Lookup Action
  // ----------------------------------------------------
  const handlePerformLookup = async (queryToUse = null) => {
    const q = queryToUse || lookupQuery;
    if (!q || !q.trim()) {
      showNotification('Please enter a serial number or scan a QR code', 'warning');
      return;
    }
    setLookupLoading(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const res = await inventoryApi.qrLookup(q.trim());
      setLookupResult(res.data);
      showNotification(`Found appliance unit: ${res.data.serial_number}`, 'success');
    } catch (err) {
      const msg = err.response?.data?.error || 'Unit not found with that serial or QR identifier';
      setLookupError(msg);
      showNotification(msg, 'error');
    } finally {
      setLookupLoading(false);
    }
  };

  // ----------------------------------------------------
  // Physical Audit Actions
  // ----------------------------------------------------
  const handleStartAuditModal = () => {
    setAuditFormData({
      warehouse_id: warehouses[0]?.id || '',
      notes: 'Scheduled physical stock count and discrepancy audit.'
    });
    setAuditModalOpen(true);
  };

  const handleCreateAudit = async (e) => {
    e.preventDefault();
    if (!auditFormData.warehouse_id) {
      showNotification('Select a warehouse to audit', 'error');
      return;
    }
    try {
      const res = await inventoryApi.createAudit(auditFormData);
      showNotification(res.data?.message || 'Audit initialized successfully!', 'success');
      setAuditModalOpen(false);
      setActiveAudit(res.data?.audit);
      fetchAudits();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to initialize audit';
      showNotification(msg, 'error');
    }
  };

  const handleScanAuditItem = async (e) => {
    e.preventDefault();
    if (!scanSerialInput.trim() || !activeAudit) return;
    setScanningAudit(true);
    try {
      const res = await inventoryApi.scanAuditItem(activeAudit.id, {
        serial_number: scanSerialInput.trim()
      });
      setLastScanResult(res.data);
      setScanSerialInput('');

      // Update active audit object with new counts
      setActiveAudit(prev => ({
        ...prev,
        scanned_count: res.data.scanned_count,
        missing_count: res.data.missing_count,
        unexpected_count: res.data.unexpected_count,
        items: [res.data.item, ...(prev.items || []).filter(i => i.id !== res.data.item.id)]
      }));

      showNotification(`Scanned ${res.data.serial_number}: ${res.data.scan_status.toUpperCase()}`, 'success');
    } catch (err) {
      const msg = err.response?.data?.error || 'Scan error';
      showNotification(msg, 'error');
    } finally {
      setScanningAudit(false);
    }
  };

  const handleCompleteAudit = async () => {
    if (!activeAudit) return;
    if (!window.confirm('Are you sure you want to finalize this audit? Discrepancy counts will be permanently logged.')) return;
    try {
      const res = await inventoryApi.completeAudit(activeAudit.id, {
        resolution_notes: `Audit completed. Discrepancies: ${activeAudit.missing_count || 0} missing, ${activeAudit.unexpected_count || 0} unexpected.`
      });
      showNotification('Audit finalized and completed successfully!', 'success');
      setActiveAudit(res.data?.audit);
      fetchAudits();
    } catch (err) {
      const msg = err.response?.data?.error || 'Failed to complete audit';
      showNotification(msg, 'error');
    }
  };

  // ----------------------------------------------------
  // Reports Actions
  // ----------------------------------------------------
  const handleDownloadCsv = async (type) => {
    try {
      showNotification(`Generating ${type} CSV export...`, 'info');
      const response = await inventoryApi.downloadReportCsv(type);
      const url = window.URL.createObjectURL(new Blob([response.data], { type: 'text/csv' }));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `applinex_${type}_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      showNotification('CSV exported successfully!', 'success');
    } catch (err) {
      console.error(err);
      showNotification('Failed to download CSV export', 'error');
    }
  };

  if (loading) {
    return (
      <div style={{ padding: '2rem' }}>
        <SkeletonLoader count={6} height="120px" />
      </div>
    );
  }

  const metrics = dashboardData?.kpis || dashboardData?.metrics || {
    total_physical_units: 0,
    available_units: 0,
    reserved_units: 0,
    rented_units: 0,
    maintenance_units: 0,
    damaged_units: 0,
    in_transit_units: 0,
    retired_units: 0,
    low_stock_count: 0,
    total_warehouses: 0,
    total_fleet_valuation: 0
  };

  return (
    <div style={{ padding: '1.75rem 2rem', minHeight: '100vh', backgroundColor: '#050B1D', color: '#FFFFFF' }}>

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1.75rem', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #00C4FF 0%, #7C3AED 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 0 16px rgba(0, 196, 255, 0.4)'
            }}>
              <Warehouse size={22} color="#FFFFFF" />
            </div>
            <div>
              <h1 style={{ fontSize: '1.65rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', background: 'linear-gradient(to right, #FFFFFF, #C9D8F5)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                Inventory & Warehouse Management
              </h1>
              <p style={{ margin: 0, fontSize: '0.85rem', color: '#94A3B8' }}>
                Centralized multi-warehouse stock monitoring, serial tracking, transfers & audits
              </p>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <button
            onClick={handleRefresh}
            disabled={refreshing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 0.95rem',
              backgroundColor: '#101B35',
              border: '1px solid #1E2D4A',
              color: '#94A3B8',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 600,
              transition: 'all 0.2s'
            }}
          >
            <RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} />
            <span>{refreshing ? 'Syncing...' : 'Live Sync'}</span>
          </button>

          <button
            onClick={() => handleOpenWarehouseModal()}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 1rem',
              background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(0, 196, 255, 0.3)'
            }}
          >
            <Plus size={16} />
            <span>Add Warehouse</span>
          </button>

          <button
            onClick={handleOpenTransferModal}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.55rem 1rem',
              background: 'linear-gradient(135deg, #7C3AED 0%, #A855F7 100%)',
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '8px',
              cursor: 'pointer',
              fontSize: '0.82rem',
              fontWeight: 700,
              boxShadow: '0 4px 12px rgba(124, 58, 237, 0.3)'
            }}
          >
            <Truck size={16} />
            <span>Initiate Transfer</span>
          </button>
        </div>
      </div>

      {/* Navigation Sub-Tabs */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: '0.4rem',
        borderBottom: '1px solid #1E2D4A',
        marginBottom: '1.75rem',
        overflowX: 'auto',
        paddingBottom: '0.2rem'
      }}>
        {[
          { id: 'overview', label: 'Overview & Stock', icon: Layers },
          { id: 'warehouses', label: 'Warehouses', icon: Building2, badge: warehouses.length },
          { id: 'intake', label: 'Stock Intake', icon: Boxes },
          { id: 'transfers', label: 'Stock Transfers', icon: Truck, badge: transfers.filter(t => ['requested', 'approved', 'dispatched'].includes(t.status)).length || null },
          { id: 'qr_lookup', label: 'QR & Serial Tracker', icon: QrCode },
          { id: 'movements', label: 'Movement Ledger', icon: History },
          { id: 'alerts', label: 'Low Stock Alerts', icon: AlertTriangle, badge: metrics.low_stock_count || null, badgeColor: '#EF4444' },
          { id: 'audits', label: 'Physical Audits', icon: ClipboardCheck },
          { id: 'reports', label: 'Reports & CSV', icon: FileSpreadsheet },
        ].map(tab => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.75rem 1.1rem',
                border: 'none',
                backgroundColor: 'transparent',
                color: isActive ? '#00C4FF' : '#94A3B8',
                borderBottom: isActive ? '2px solid #00C4FF' : '2px solid transparent',
                fontWeight: isActive ? 700 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s',
                whiteSpace: 'nowrap'
              }}
            >
              <Icon size={16} color={isActive ? '#00C4FF' : '#94A3B8'} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && tab.badge !== null && tab.badge > 0 && (
                <span style={{
                  fontSize: '0.68rem',
                  fontWeight: 800,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  backgroundColor: tab.badgeColor || '#7C3AED',
                  color: '#FFFFFF'
                }}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ============================================================== */}
      {/* TAB 1: OVERVIEW & CENTRALIZED STOCK DASHBOARD                  */}
      {/* ============================================================== */}
      {activeTab === 'overview' && (
        <div>
          {/* Key Metric KPI Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>

            {/* Total Physical Units */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase' }}>Fleet Units</span>
                <Boxes size={18} color="#00C4FF" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#FFFFFF' }}>{metrics.total_physical_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#00C4FF', marginTop: '0.25rem' }}>100% database-verified assets</div>
            </div>

            {/* Available Units */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(0, 214, 154, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#00D69A', fontWeight: 600, textTransform: 'uppercase' }}>Ready / Available</span>
                <CheckCircle2 size={18} color="#00D69A" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#00D69A' }}>{metrics.available_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Ready for immediate rental</div>
            </div>

            {/* Currently Rented */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(124, 58, 237, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#C084FC', fontWeight: 600, textTransform: 'uppercase' }}>Active Rented</span>
                <TrendingUp size={18} color="#C084FC" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#C084FC' }}>{metrics.rented_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Generating monthly MRR</div>
            </div>

            {/* Under Maintenance */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#FBBF24', fontWeight: 600, textTransform: 'uppercase' }}>In Maintenance</span>
                <AlertTriangle size={18} color="#FBBF24" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#FBBF24' }}>{metrics.maintenance_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Workshop repair & service</div>
            </div>

            {/* Damaged / Retired */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#F87171', fontWeight: 600, textTransform: 'uppercase' }}>Damaged / Retired</span>
                <XCircle size={18} color="#F87171" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#F87171' }}>{metrics.damaged_units + metrics.retired_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Write-off / salvage candidates</div>
            </div>

            {/* In Transit */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(14, 165, 233, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#38BDF8', fontWeight: 600, textTransform: 'uppercase' }}>In Transit</span>
                <Truck size={18} color="#38BDF8" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#38BDF8' }}>{metrics.in_transit_units}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Inter-warehouse transit</div>
            </div>

            {/* Low Stock Alerts */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(239, 68, 68, 0.4)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#FCA5A5', fontWeight: 600, textTransform: 'uppercase' }}>Low-Stock Models</span>
                <AlertTriangle size={18} color="#EF4444" />
              </div>
              <div style={{ fontSize: '1.85rem', fontWeight: 800, color: '#EF4444' }}>{metrics.low_stock_count}</div>
              <div style={{ fontSize: '0.75rem', color: '#FCA5A5', marginTop: '0.25rem' }}>Threshold breach alerts</div>
            </div>

            {/* Total Fleet Asset Valuation */}
            <div style={{ backgroundColor: '#0B1530', border: '1px solid rgba(0, 196, 255, 0.3)', borderRadius: '12px', padding: '1.1rem 1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.78rem', color: '#00C4FF', fontWeight: 600, textTransform: 'uppercase' }}>Fleet Valuation</span>
                <DollarSign size={18} color="#00C4FF" />
              </div>
              <div style={{ fontSize: '1.65rem', fontWeight: 800, color: '#FFFFFF' }}>₹{(metrics.total_fleet_valuation || 0).toLocaleString()}</div>
              <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '0.25rem' }}>Asset purchase valuation</div>
            </div>
          </div>

          {/* Filter Bar */}
          <div style={{
            backgroundColor: '#0B1530',
            border: '1px solid #1E2D4A',
            borderRadius: '12px',
            padding: '1rem 1.25rem',
            marginBottom: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#00C4FF', fontSize: '0.85rem', fontWeight: 700, minWidth: '80px' }}>
              <Filter size={16} /> Filters:
            </div>

            {/* Search */}
            <div style={{ flex: '1 1 200px', position: 'relative' }}>
              <Search size={15} color="#94A3B8" style={{ position: 'absolute', left: '10px', top: '10px' }} />
              <input
                type="text"
                placeholder="Search serial, appliance, code..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.5rem 0.5rem 0.5rem 2.2rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.84rem',
                  outline: 'none'
                }}
              />
            </div>

            {/* City Filter */}
            <select
              value={selectedCity}
              onChange={e => setSelectedCity(e.target.value)}
              style={{
                padding: '0.5rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.84rem'
              }}
            >
              <option value="">All Cities</option>
              <option value="Bangalore">Bangalore</option>
              <option value="Mumbai">Mumbai</option>
              <option value="Delhi NCR">Delhi NCR</option>
              <option value="Hyderabad">Hyderabad</option>
              <option value="Pune">Pune</option>
              <option value="Chennai">Chennai</option>
            </select>

            {/* Warehouse Filter */}
            <select
              value={selectedWarehouseId}
              onChange={e => setSelectedWarehouseId(e.target.value)}
              style={{
                padding: '0.5rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.84rem'
              }}
            >
              <option value="">All Warehouses</option>
              {warehouses.map(w => (
                <option key={w.id} value={w.id}>{w.code} - {w.name}</option>
              ))}
            </select>

            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={e => setSelectedCategory(e.target.value)}
              style={{
                padding: '0.5rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.84rem'
              }}
            >
              <option value="">All Categories</option>
              {(dashboardData?.category_breakdown || dashboardData?.categories || []).map(c => (
                <option key={c.category_name || c.name || c.id} value={c.category_name || c.name}>{c.category_name || c.name}</option>
              ))}
            </select>

            {/* Stock Status Filter */}
            <select
              value={selectedStatus}
              onChange={e => setSelectedStatus(e.target.value)}
              style={{
                padding: '0.5rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.84rem'
              }}
            >
              <option value="">All Unit Statuses</option>
              <option value="available">Available</option>
              <option value="rented">Rented</option>
              <option value="reserved">Reserved</option>
              <option value="maintenance">Maintenance</option>
              <option value="damaged">Damaged</option>
              <option value="in_transit">In Transit</option>
              <option value="retired">Retired</option>
            </select>

            {(selectedCity || selectedWarehouseId || selectedCategory || selectedStatus || searchQuery) && (
              <button
                onClick={() => {
                  setSelectedCity('');
                  setSelectedWarehouseId('');
                  setSelectedCategory('');
                  setSelectedStatus('');
                  setSearchQuery('');
                }}
                style={{
                  padding: '0.5rem 0.75rem',
                  backgroundColor: 'rgba(239, 68, 68, 0.15)',
                  border: '1px solid rgba(239, 68, 68, 0.3)',
                  color: '#F87171',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}
              >
                Clear
              </button>
            )}
          </div>

          {/* Warehouse Capacity Overview Breakdown */}
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem', marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Building2 size={17} color="#00C4FF" />
              Warehouse Utilization & Capacity Distribution
            </h3>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
              {warehouses.map(wh => {
                const totalStored = (wh.stored_units_count || (wh.available_units_count + wh.rented_units_count + wh.maintenance_units_count)) || 0;
                const capacity = wh.total_capacity || 500;
                const pct = Math.min(100, Math.round((totalStored / capacity) * 100));

                return (
                  <div key={wh.id} style={{ backgroundColor: '#101B35', border: '1px solid #1E2D4A', borderRadius: '10px', padding: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(0, 196, 255, 0.15)', color: '#00C4FF', marginRight: '6px' }}>
                          {wh.code}
                        </span>
                        <strong style={{ fontSize: '0.92rem', color: '#FFFFFF' }}>{wh.name}</strong>
                      </div>
                      <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>{wh.city}</span>
                    </div>

                    {/* Progress Bar */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '4px' }}>
                      <span>Capacity: {totalStored} / {capacity} units</span>
                      <strong style={{ color: pct > 85 ? '#EF4444' : pct > 65 ? '#F59E0B' : '#00C4FF' }}>{pct}% Full</strong>
                    </div>
                    <div style={{ width: '100%', height: '8px', backgroundColor: '#1E2D4A', borderRadius: '999px', overflow: 'hidden', marginBottom: '0.75rem' }}>
                      <div style={{
                        width: `${pct}%`,
                        height: '100%',
                        background: pct > 85
                          ? 'linear-gradient(90deg, #F59E0B, #EF4444)'
                          : 'linear-gradient(90deg, #00C4FF, #7C3AED)',
                        borderRadius: '999px',
                        transition: 'width 0.4s ease'
                      }} />
                    </div>

                    {/* Unit breakdown tags */}
                    <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', fontSize: '0.72rem' }}>
                      <span style={{ backgroundColor: 'rgba(0, 214, 154, 0.12)', color: '#00D69A', padding: '2px 6px', borderRadius: '4px' }}>
                        Avail: {wh.available_units_count || 0}
                      </span>
                      <span style={{ backgroundColor: 'rgba(124, 58, 237, 0.12)', color: '#C084FC', padding: '2px 6px', borderRadius: '4px' }}>
                        Rented: {wh.rented_units_count || 0}
                      </span>
                      <span style={{ backgroundColor: 'rgba(245, 158, 11, 0.12)', color: '#FBBF24', padding: '2px 6px', borderRadius: '4px' }}>
                        Maint: {wh.maintenance_units_count || 0}
                      </span>
                      <span style={{ backgroundColor: 'rgba(239, 68, 68, 0.12)', color: '#F87171', padding: '2px 6px', borderRadius: '4px' }}>
                        Damaged: {wh.damaged_units_count || 0}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Stored Units Fleet Table */}
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Boxes size={17} color="#00C4FF" />
                Physical Inventory Units ({dashboardData?.units?.length || 0})
              </h3>
              <span style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
                Single source of truth: ApplianceUnit records
              </span>
            </div>

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Serial & QR</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Appliance Model</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Category</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Warehouse / Location</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Condition</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Stock Status</th>
                    <th style={{ padding: '0.75rem 0.6rem' }}>Valuation</th>
                    <th style={{ padding: '0.75rem 0.6rem', textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {dashboardData?.units?.slice(0, 50).map((unit) => (
                    <tr key={unit.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.6)', transition: 'background 0.15s' }}>
                      <td style={{ padding: '0.75rem 0.6rem' }}>
                        <div style={{ fontWeight: 700, color: '#FFFFFF', fontFamily: 'monospace' }}>{unit.serial_number}</div>
                        <div style={{ fontSize: '0.72rem', color: '#64748B' }}>QR: {unit.qr_code_id || 'N/A'}</div>
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem' }}>
                        <div style={{ fontWeight: 600, color: '#E2E8F0' }}>{unit.appliance_name}</div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{unit.brand} - {unit.model_number}</div>
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem', color: '#94A3B8' }}>
                        {unit.category}
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem' }}>
                        <div style={{ color: '#00C4FF', fontWeight: 600 }}>{unit.warehouse_code || 'HUB'}</div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{unit.city || unit.warehouse_location}</div>
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem' }}>
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '4px',
                          backgroundColor: unit.condition === 'brand_new' ? 'rgba(0, 214, 154, 0.15)' : 'rgba(124, 58, 237, 0.15)',
                          color: unit.condition === 'brand_new' ? '#00D69A' : '#C084FC'
                        }}>
                          {unit.condition?.replace('_', ' ')?.toUpperCase()}
                        </span>
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem' }}>
                        <StatusBadge status={unit.status} />
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem', fontWeight: 600, color: '#E2E8F0' }}>
                        ₹{Number(unit.purchase_cost || 20000).toLocaleString()}
                      </td>
                      <td style={{ padding: '0.75rem 0.6rem', textAlign: 'right' }}>
                        <button
                          onClick={() => {
                            setActiveTab('qr_lookup');
                            setLookupQuery(unit.serial_number);
                            handlePerformLookup(unit.serial_number);
                          }}
                          style={{
                            padding: '4px 8px',
                            backgroundColor: '#101B35',
                            border: '1px solid #1E2D4A',
                            color: '#00C4FF',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '0.75rem',
                            fontWeight: 600
                          }}
                        >
                          Lifecycle
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!dashboardData?.units || dashboardData.units.length === 0) && (
                    <tr>
                      <td colSpan="8" style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                        No inventory units match the active filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
              {dashboardData?.units?.length > 50 && (
                <div style={{ padding: '0.75rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.78rem' }}>
                  Showing top 50 of {dashboardData.units.length} units. Use filters or Export CSV to inspect full inventory.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 2: WAREHOUSE MANAGEMENT                                    */}
      {/* ============================================================== */}
      {activeTab === 'warehouses' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Warehouse Fulfillment Network</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                Manage physical fulfillment centers, capacities, storage allocations & city hubs
              </p>
            </div>
            <button
              onClick={() => handleOpenWarehouseModal()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.6rem 1.1rem',
                background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.84rem',
                fontWeight: 700
              }}
            >
              <Plus size={16} /> Add New Warehouse
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
            {warehouses.map(wh => {
              const currentUnits = wh.stored_units_count || 0;
              const capacity = wh.total_capacity || 500;
              const utilization = Math.min(100, Math.round((currentUnits / capacity) * 100));

              return (
                <div key={wh.id} style={{
                  backgroundColor: '#0B1530',
                  border: '1px solid #1E2D4A',
                  borderRadius: '12px',
                  padding: '1.25rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between'
                }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '8px',
                          backgroundColor: 'rgba(0, 196, 255, 0.1)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: '1px solid rgba(0, 196, 255, 0.25)'
                        }}>
                          <Building2 size={18} color="#00C4FF" />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                            <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', backgroundColor: '#101B35', color: '#00C4FF', border: '1px solid #1E2D4A' }}>
                              {wh.code}
                            </span>
                            <span style={{ fontSize: '0.72rem', fontWeight: 600, color: wh.is_active ? '#00D69A' : '#EF4444' }}>
                              {wh.is_active ? 'Active' : 'Inactive'}
                            </span>
                          </div>
                          <h4 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '2px 0 0 0', color: '#FFFFFF' }}>{wh.name}</h4>
                        </div>
                      </div>

                      <button
                        onClick={() => handleOpenWarehouseModal(wh)}
                        style={{
                          padding: '4px 8px',
                          backgroundColor: '#101B35',
                          border: '1px solid #1E2D4A',
                          color: '#94A3B8',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          fontSize: '0.75rem',
                          fontWeight: 600
                        }}
                      >
                        Edit
                      </button>
                    </div>

                    <div style={{ fontSize: '0.82rem', color: '#94A3B8', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <MapPin size={14} color="#00C4FF" />
                      <span>{wh.city} &bull; {wh.address}</span>
                    </div>

                    {wh.contact_person && (
                      <div style={{ fontSize: '0.78rem', color: '#64748B', marginBottom: '1rem' }}>
                        Supervisor: <span style={{ color: '#E2E8F0' }}>{wh.contact_person}</span> ({wh.contact_phone || wh.contact_email || 'Direct Hub'})
                      </div>
                    )}

                    {/* Capacity meter */}
                    <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', border: '1px solid #1E2D4A', marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', marginBottom: '0.4rem' }}>
                        <span style={{ color: '#94A3B8' }}>Capacity Utilization</span>
                        <strong style={{ color: utilization > 80 ? '#EF4444' : '#00C4FF' }}>
                          {currentUnits} / {capacity} units ({utilization}%)
                        </strong>
                      </div>
                      <div style={{ width: '100%', height: '8px', backgroundColor: '#1E2D4A', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{
                          width: `${utilization}%`,
                          height: '100%',
                          background: utilization > 80
                            ? 'linear-gradient(90deg, #F59E0B, #EF4444)'
                            : 'linear-gradient(90deg, #00C4FF, #7C3AED)',
                          borderRadius: '999px'
                        }} />
                      </div>

                      {/* Stock breakdowns */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.4rem', marginTop: '0.75rem', textAlign: 'center' }}>
                        <div style={{ backgroundColor: '#0B1530', padding: '4px', borderRadius: '4px' }}>
                          <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Available</div>
                          <div style={{ fontWeight: 700, color: '#00D69A', fontSize: '0.9rem' }}>{wh.available_units_count || 0}</div>
                        </div>
                        <div style={{ backgroundColor: '#0B1530', padding: '4px', borderRadius: '4px' }}>
                          <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Rented</div>
                          <div style={{ fontWeight: 700, color: '#C084FC', fontSize: '0.9rem' }}>{wh.rented_units_count || 0}</div>
                        </div>
                        <div style={{ backgroundColor: '#0B1530', padding: '4px', borderRadius: '4px' }}>
                          <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Maint.</div>
                          <div style={{ fontWeight: 700, color: '#FBBF24', fontSize: '0.9rem' }}>{wh.maintenance_units_count || 0}</div>
                        </div>
                        <div style={{ backgroundColor: '#0B1530', padding: '4px', borderRadius: '4px' }}>
                          <div style={{ fontSize: '0.68rem', color: '#94A3B8' }}>Damaged</div>
                          <div style={{ fontWeight: 700, color: '#F87171', fontSize: '0.9rem' }}>{wh.damaged_units_count || 0}</div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '0.75rem', borderTop: '1px solid #1E2D4A' }}>
                    <div style={{ fontSize: '0.78rem', color: '#94A3B8' }}>
                      Stock Valuation: <strong style={{ color: '#00C4FF' }}>₹{Number(wh.stock_valuation || 0).toLocaleString()}</strong>
                    </div>
                    <button
                      onClick={() => handleViewWarehouseUnits(wh)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        padding: '0.45rem 0.85rem',
                        backgroundColor: '#101B35',
                        border: '1px solid #00C4FF',
                        color: '#00C4FF',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        fontSize: '0.78rem',
                        fontWeight: 600
                      }}
                    >
                      <Eye size={14} /> View Stored Units
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 3: STOCK INTAKE & RESTOCKING                               */}
      {/* ============================================================== */}
      {activeTab === 'intake' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(420px, 1fr))', gap: '1.5rem' }}>
          {/* Intake Form */}
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Boxes size={20} color="#00C4FF" />
              Stock Intake & Restocking Registration
            </h3>
            <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.82rem', color: '#94A3B8' }}>
              Receive new purchase batches or refurbished inventory. Automatically generates unique serial numbers, QR records, and movement audit logs.
            </p>

            <form onSubmit={handleStockIntakeSubmit}>
              {/* Select Appliance */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                  Appliance Model *
                </label>
                <select
                  value={intakeFormData.appliance_id}
                  onChange={e => setIntakeFormData(prev => ({ ...prev, appliance_id: e.target.value }))}
                  required
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '0.85rem'
                  }}
                >
                  <option value="">Select Appliance Model...</option>
                  {appliancesList.map(app => (
                    <option key={app.id} value={app.id}>
                      {app.name} ({app.brand} &bull; {app.appliance_code})
                    </option>
                  ))}
                </select>
              </div>

              {/* Receiving Warehouse */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                  Receiving Destination Warehouse *
                </label>
                <select
                  value={intakeFormData.warehouse_id}
                  onChange={e => setIntakeFormData(prev => ({ ...prev, warehouse_id: e.target.value }))}
                  required
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '0.85rem'
                  }}
                >
                  <option value="">Select Receiving Warehouse...</option>
                  {warehouses.map(wh => (
                    <option key={wh.id} value={wh.id}>
                      {wh.code} - {wh.name} ({wh.city})
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                {/* Quantity */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                    Quantity Received *
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={intakeFormData.quantity}
                    onChange={e => setIntakeFormData(prev => ({ ...prev, quantity: parseInt(e.target.value) || 1 }))}
                    required
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      backgroundColor: '#101B35',
                      border: '1px solid #1E2D4A',
                      color: '#FFFFFF',
                      borderRadius: '8px',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>

                {/* Unit Purchase Cost */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                    Unit Purchase Cost (₹) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="100"
                    value={intakeFormData.unit_purchase_cost}
                    onChange={e => setIntakeFormData(prev => ({ ...prev, unit_purchase_cost: parseFloat(e.target.value) || 0 }))}
                    required
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      backgroundColor: '#101B35',
                      border: '1px solid #1E2D4A',
                      color: '#FFFFFF',
                      borderRadius: '8px',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                {/* Supplier Name */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                    Supplier / Vendor Name
                  </label>
                  <input
                    type="text"
                    value={intakeFormData.supplier_name}
                    onChange={e => setIntakeFormData(prev => ({ ...prev, supplier_name: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      backgroundColor: '#101B35',
                      border: '1px solid #1E2D4A',
                      color: '#FFFFFF',
                      borderRadius: '8px',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>

                {/* Invoice / PO Reference */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                    PO / Invoice Reference
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. PO-LG-2026-9812"
                    value={intakeFormData.purchase_reference}
                    onChange={e => setIntakeFormData(prev => ({ ...prev, purchase_reference: e.target.value }))}
                    style={{
                      width: '100%',
                      padding: '0.6rem 0.75rem',
                      backgroundColor: '#101B35',
                      border: '1px solid #1E2D4A',
                      color: '#FFFFFF',
                      borderRadius: '8px',
                      fontSize: '0.85rem'
                    }}
                  />
                </div>
              </div>

              {/* Condition */}
              <div style={{ marginBottom: '1rem' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                  Intake Condition
                </label>
                <select
                  value={intakeFormData.condition}
                  onChange={e => setIntakeFormData(prev => ({ ...prev, condition: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '0.85rem'
                  }}
                >
                  <option value="brand_new">Brand New (Factory Sealed)</option>
                  <option value="refurbished_a">Refurbished Grade A (Certified)</option>
                  <option value="good">Good (Clean Working Unit)</option>
                  <option value="fair">Fair (Minor cosmetic wear)</option>
                </select>
              </div>

              {/* Custom serials optional */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                  Optional Custom Serial Numbers (Comma-separated)
                </label>
                <input
                  type="text"
                  placeholder="Leave blank to auto-generate unique serials (APX-CODE-2026-XXXX)"
                  value={intakeFormData.custom_serials}
                  onChange={e => setIntakeFormData(prev => ({ ...prev, custom_serials: e.target.value }))}
                  style={{
                    width: '100%',
                    padding: '0.6rem 0.75rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '0.85rem'
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={submittingIntake}
                style={{
                  width: '100%',
                  padding: '0.75rem',
                  background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.92rem',
                  fontWeight: 700,
                  boxShadow: '0 4px 14px rgba(0, 196, 255, 0.3)'
                }}
              >
                {submittingIntake ? 'Registering Physical Units...' : `Submit Intake (${intakeFormData.quantity} Units)`}
              </button>
            </form>
          </div>

          {/* Intake Batch Overview & Receipts */}
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <History size={20} color="#7C3AED" />
              Recent Stock Receipts
            </h3>
            <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.82rem', color: '#94A3B8' }}>
              Procurement ledger entries logged to StockReceipt with unit valuations.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentReceipts.map(rec => (
                <div key={rec.id} style={{ backgroundColor: '#101B35', border: '1px solid #1E2D4A', borderRadius: '8px', padding: '0.9rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.35rem' }}>
                    <strong style={{ color: '#00C4FF', fontSize: '0.88rem' }}>{rec.receipt_number}</strong>
                    <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{new Date(rec.purchase_date).toLocaleDateString()}</span>
                  </div>
                  <div style={{ fontSize: '0.82rem', color: '#FFFFFF', fontWeight: 600 }}>{rec.appliance_name}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '2px' }}>
                    Destination: {rec.warehouse_name} &bull; Qty: <strong style={{ color: '#00D69A' }}>+{rec.quantity_received}</strong>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '4px' }}>
                    Supplier: {rec.supplier_name} &bull; Total Value: ₹{Number(rec.total_cost || 0).toLocaleString()}
                  </div>
                </div>
              ))}
              {recentReceipts.length === 0 && (
                <div style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.85rem' }}>
                  No recent stock receipts logged in this session yet. Submit intake on the left to see receipts appear here.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 4: WAREHOUSE-TO-WAREHOUSE STOCK TRANSFERS                  */}
      {/* ============================================================== */}
      {activeTab === 'transfers' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Inter-Warehouse Stock Transfers</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                5-step transfer lifecycle: Requested &rarr; Approved &rarr; Dispatched (in transit) &rarr; Received &rarr; Completed
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <select
                value={transferFilterStatus}
                onChange={e => {
                  setTransferFilterStatus(e.target.value);
                  fetchTransfers();
                }}
                style={{
                  padding: '0.5rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.82rem'
                }}
              >
                <option value="all">All Transfer Statuses</option>
                <option value="requested">Requested</option>
                <option value="approved">Approved</option>
                <option value="dispatched">Dispatched (In Transit)</option>
                <option value="received">Received / Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>

              <button
                onClick={handleOpenTransferModal}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.55rem 1rem',
                  background: 'linear-gradient(135deg, #7C3AED 0%, #A855F7 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  fontWeight: 700
                }}
              >
                <Plus size={16} /> New Transfer Request
              </button>
            </div>
          </div>

          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Reference #</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Source Warehouse</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}></th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Destination</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Units Count</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Carrier & Tracking</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Status</th>
                  <th style={{ padding: '0.75rem 0.6rem', textAlign: 'right' }}>Workflow Actions</th>
                </tr>
              </thead>
              <tbody>
                {transfers.map(t => (
                  <tr key={t.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.6)' }}>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontWeight: 700, color: '#00C4FF', fontFamily: 'monospace' }}>{t.transfer_reference}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{new Date(t.created_at).toLocaleDateString()}</div>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontWeight: 600, color: '#E2E8F0' }}>{t.source_warehouse_code}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{t.source_warehouse_name}</div>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#00C4FF' }}>
                      <ArrowRight size={16} />
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontWeight: 600, color: '#E2E8F0' }}>{t.destination_warehouse_code}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{t.destination_warehouse_name}</div>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{ fontWeight: 700, color: '#FFFFFF', backgroundColor: '#101B35', padding: '3px 8px', borderRadius: '4px', border: '1px solid #1E2D4A' }}>
                        {t.total_units || t.items?.length || 0} Units
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontSize: '0.78rem', color: '#E2E8F0' }}>{t.carrier_name || 'Fleet Truck'}</div>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8', fontFamily: 'monospace' }}>{t.tracking_number || 'N/A'}</div>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '3px 8px',
                        borderRadius: '4px',
                        textTransform: 'uppercase',
                        backgroundColor: t.status === 'received' ? 'rgba(0, 214, 154, 0.15)' : t.status === 'dispatched' ? 'rgba(14, 165, 233, 0.15)' : t.status === 'approved' ? 'rgba(124, 58, 237, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        color: t.status === 'received' ? '#00D69A' : t.status === 'dispatched' ? '#38BDF8' : t.status === 'approved' ? '#C084FC' : '#FBBF24'
                      }}>
                        {t.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', textAlign: 'right' }}>
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end' }}>
                        {t.status === 'requested' && (
                          <>
                            <button
                              onClick={() => handleTransferAction(t.id, 'approve')}
                              style={{ padding: '4px 8px', backgroundColor: '#7C3AED', color: '#FFFFFF', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 700 }}
                            >
                              Approve
                            </button>
                            <button
                              onClick={() => handleTransferAction(t.id, 'cancel')}
                              style={{ padding: '4px 8px', backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#F87171', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem' }}
                            >
                              Cancel
                            </button>
                          </>
                        )}
                        {t.status === 'approved' && (
                          <button
                            onClick={() => handleTransferAction(t.id, 'dispatch')}
                            style={{ padding: '4px 8px', backgroundColor: '#00C4FF', color: '#050B1D', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 800 }}
                          >
                            Dispatch (In Transit)
                          </button>
                        )}
                        {t.status === 'dispatched' && (
                          <button
                            onClick={() => handleTransferAction(t.id, 'receive')}
                            style={{ padding: '4px 8px', backgroundColor: '#00D69A', color: '#050B1D', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.72rem', fontWeight: 800 }}
                          >
                            Receive Units
                          </button>
                        )}
                        {t.status === 'received' && (
                          <span style={{ fontSize: '0.75rem', color: '#00D69A', fontWeight: 600 }}>&check; Reconciled</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {transfers.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                      No transfers recorded yet. Click "New Transfer Request" to initiate.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 5: QR SCANNER & UNIT LIFECYCLE TRACKER                     */}
      {/* ============================================================== */}
      {activeTab === 'qr_lookup' && (
        <div style={{ maxWidth: '900px', margin: '0 auto' }}>
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 0.5rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <QrCode size={20} color="#00C4FF" />
              Serial Number & QR Code Diagnostic Tracker
            </h3>
            <p style={{ margin: '0 0 1.25rem 0', fontSize: '0.82rem', color: '#94A3B8' }}>
              Scan or enter physical serial number / QR badge ID to view full lifecycle: specifications, warehouse location, condition, rental contracts, maintenance visits, and complete movement audit trail.
            </p>

            <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
              <input
                type="text"
                placeholder="Enter or scan Serial (e.g. APX-REF-2024-001) or QR code ID..."
                value={lookupQuery}
                onChange={e => setLookupQuery(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') handlePerformLookup(); }}
                style={{
                  flex: 1,
                  padding: '0.75rem 1rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #00C4FF',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.95rem',
                  fontFamily: 'monospace',
                  outline: 'none'
                }}
              />
              <button
                onClick={() => handlePerformLookup()}
                disabled={lookupLoading}
                style={{
                  padding: '0.75rem 1.5rem',
                  background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.88rem',
                  fontWeight: 700
                }}
              >
                {lookupLoading ? 'Scanning...' : 'Track Unit'}
              </button>
            </div>

            {/* Quick Sample Serials */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', fontSize: '0.75rem', color: '#94A3B8' }}>
              <span>Quick Test Samples:</span>
              {dashboardData?.units?.slice(0, 4).map(u => (
                <button
                  key={u.id}
                  onClick={() => {
                    setLookupQuery(u.serial_number);
                    handlePerformLookup(u.serial_number);
                  }}
                  style={{
                    padding: '2px 8px',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#00C4FF',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '0.72rem',
                    fontFamily: 'monospace'
                  }}
                >
                  {u.serial_number}
                </button>
              ))}
            </div>
          </div>

          {lookupError && (
            <div style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '8px', padding: '1rem', color: '#F87171', fontSize: '0.88rem', marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <AlertTriangle size={18} /> {lookupError}
            </div>
          )}

          {lookupResult && (
            <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.5rem' }}>
              {/* Unit Header */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #1E2D4A', paddingBottom: '1rem', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '1rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.35rem' }}>
                    <span style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF', fontFamily: 'monospace' }}>
                      {lookupResult.serial_number}
                    </span>
                    <StatusBadge status={lookupResult.status} />
                  </div>
                  <div style={{ fontSize: '0.84rem', color: '#00C4FF' }}>
                    QR Code Identifier: <span style={{ fontFamily: 'monospace' }}>{lookupResult.qr_code_id}</span>
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Asset Purchase Value</div>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#00D69A' }}>
                    ₹{Number(lookupResult.purchase_cost || 22000).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Specs & Location Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', border: '1px solid #1E2D4A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Appliance</div>
                  <div style={{ fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>{lookupResult.appliance?.name}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>{lookupResult.appliance?.brand} &bull; {lookupResult.appliance?.category}</div>
                </div>

                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', border: '1px solid #1E2D4A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Current Warehouse</div>
                  <div style={{ fontWeight: 700, color: '#00C4FF', marginTop: '2px' }}>{lookupResult.warehouse?.name || 'Central Hub'}</div>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>{lookupResult.warehouse?.city} &bull; {lookupResult.warehouse_location}</div>
                </div>

                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', border: '1px solid #1E2D4A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Physical Condition</div>
                  <div style={{ fontWeight: 700, color: '#C084FC', marginTop: '2px', textTransform: 'capitalize' }}>
                    {lookupResult.condition?.replace('_', ' ')}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#94A3B8' }}>Last Inspected: {new Date(lookupResult.last_inspection_date).toLocaleDateString()}</div>
                </div>

                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', border: '1px solid #1E2D4A' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase' }}>Rental Contract</div>
                  {lookupResult.active_rental ? (
                    <div>
                      <div style={{ fontWeight: 700, color: '#00D69A' }}>Active (Order #{lookupResult.active_rental.id})</div>
                      <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Customer: {lookupResult.active_rental.customer_name}</div>
                    </div>
                  ) : (
                    <div style={{ color: '#94A3B8', fontSize: '0.85rem', marginTop: '2px' }}>Not currently out on rental</div>
                  )}
                </div>
              </div>

              {/* Movement History Timeline */}
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 0.85rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <History size={16} color="#00C4FF" />
                Immutable Movement & Audit Trail ({lookupResult.movements?.length || 0} Events)
              </h4>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                {lookupResult.movements?.map((m) => (
                  <div key={m.id} style={{ backgroundColor: '#101B35', border: '1px solid #1E2D4A', borderRadius: '8px', padding: '0.75rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(0, 196, 255, 0.15)', color: '#00C4FF', textTransform: 'uppercase' }}>
                          {m.movement_type?.replace('_', ' ')}
                        </span>
                        <strong style={{ fontSize: '0.84rem', color: '#FFFFFF' }}>{m.notes || 'Movement logged'}</strong>
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '3px' }}>
                        {m.source_location || 'Warehouse'} &rarr; {m.destination_location || 'Warehouse'} &bull; Status changed from <span style={{ color: '#FBBF24' }}>{m.previous_status}</span> to <span style={{ color: '#00D69A' }}>{m.new_status}</span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#64748B' }}>
                      <div>{new Date(m.created_at).toLocaleString()}</div>
                      <div>By: {m.performed_by_name || 'System'}</div>
                    </div>
                  </div>
                ))}
                {(!lookupResult.movements || lookupResult.movements.length === 0) && (
                  <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.82rem' }}>
                    No previous transfer or return events on record for this unit.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 6: IMMUTABLE STOCK MOVEMENT LEDGER                         */}
      {/* ============================================================== */}
      {activeTab === 'movements' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Stock Movement Audit Ledger</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                Permanent, unalterable log of every intake, rental allocation, return inspection & transfer
              </p>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <select
                value={movementTypeFilter}
                onChange={e => {
                  setMovementTypeFilter(e.target.value);
                  fetchMovements();
                }}
                style={{
                  padding: '0.5rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.82rem'
                }}
              >
                <option value="">All Movement Types</option>
                <option value="intake_received">Intake Received</option>
                <option value="rental_allocated">Rental Allocated</option>
                <option value="return_inspected">Return Inspected</option>
                <option value="transfer_dispatched">Transfer Dispatched</option>
                <option value="transfer_received">Transfer Received</option>
                <option value="maintenance_sent">Maintenance Sent</option>
                <option value="maintenance_returned">Maintenance Returned</option>
                <option value="disposed">Disposed / Scrapped</option>
              </select>

              <button
                onClick={() => handleDownloadCsv('movements')}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.5rem 0.85rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#00C4FF',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}
              >
                <Download size={14} /> Export CSV
              </button>
            </div>
          </div>

          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Movement ID & Time</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Unit Serial</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Appliance</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Type</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Movement Route</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Status Delta</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Logged By</th>
                </tr>
              </thead>
              <tbody>
                {movements.map(m => (
                  <tr key={m.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.6)' }}>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontWeight: 700, color: '#00C4FF', fontFamily: 'monospace' }}>{m.movement_id}</div>
                      <div style={{ fontSize: '0.72rem', color: '#64748B' }}>{new Date(m.created_at).toLocaleString()}</div>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', fontFamily: 'monospace', color: '#FFFFFF', fontWeight: 600 }}>
                      {m.serial_number}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#E2E8F0' }}>
                      {m.appliance_name}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 800,
                        padding: '3px 7px',
                        borderRadius: '4px',
                        textTransform: 'uppercase',
                        backgroundColor: m.movement_type === 'intake_received' ? 'rgba(0, 214, 154, 0.15)' : m.movement_type === 'rental_allocated' ? 'rgba(124, 58, 237, 0.15)' : m.movement_type === 'return_inspected' ? 'rgba(14, 165, 233, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                        color: m.movement_type === 'intake_received' ? '#00D69A' : m.movement_type === 'rental_allocated' ? '#C084FC' : m.movement_type === 'return_inspected' ? '#38BDF8' : '#FBBF24'
                      }}>
                        {m.movement_type?.replace('_', ' ')}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <div style={{ fontSize: '0.8rem', color: '#E2E8F0' }}>
                        {m.source_location || 'Warehouse'} &rarr; {m.destination_location || 'Warehouse'}
                      </div>
                      {m.notes && <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{m.notes}</div>}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{ color: '#94A3B8' }}>{m.previous_status}</span> &rarr; <strong style={{ color: '#00D69A' }}>{m.new_status}</strong>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#94A3B8', fontSize: '0.78rem' }}>
                      {m.performed_by_name || 'System'}
                    </td>
                  </tr>
                ))}
                {movements.length === 0 && (
                  <tr>
                    <td colSpan="7" style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                      No movement events found matching filter criteria.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 7: LOW STOCK ALERTS & REORDER RECOMMENDATIONS              */}
      {/* ============================================================== */}
      {activeTab === 'alerts' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0, color: '#EF4444', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <AlertTriangle size={22} color="#EF4444" />
                Active Low-Stock Alerts & Restock Recommendations
              </h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                Models where available physical stock in warehouse fulfillment hubs has fallen below the configured minimum threshold
              </p>
            </div>

            <button
              onClick={() => handleDownloadCsv('low_stock')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.5rem 0.85rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#EF4444',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 600
              }}
            >
              <Download size={14} /> Export Low Stock CSV
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
            {lowStockAlerts.map(alert => (
              <div key={alert.appliance_id} style={{
                backgroundColor: '#0B1530',
                border: '1px solid rgba(239, 68, 68, 0.4)',
                borderRadius: '12px',
                padding: '1.25rem'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <div>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(239, 68, 68, 0.2)', color: '#F87171' }}>
                      ALERT: LOW STOCK
                    </span>
                    <h4 style={{ fontSize: '1.05rem', fontWeight: 700, margin: '4px 0 0 0', color: '#FFFFFF' }}>{alert.appliance_name}</h4>
                  </div>
                  <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>{alert.category}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', margin: '0.75rem 0', backgroundColor: '#101B35', padding: '0.75rem', borderRadius: '8px' }}>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Available Stock</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#EF4444' }}>{alert.available_stock} Units</div>
                  </div>
                  <div>
                    <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Min. Threshold</div>
                    <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#FFFFFF' }}>{alert.min_threshold} Units</div>
                  </div>
                </div>

                <div style={{ fontSize: '0.78rem', color: '#94A3B8', marginBottom: '1rem' }}>
                  Recommended Reorder Batch: <strong style={{ color: '#00C4FF' }}>+{alert.recommended_reorder_quantity || 10} units</strong>
                </div>

                <button
                  onClick={() => {
                    setActiveTab('intake');
                    setIntakeFormData(prev => ({
                      ...prev,
                      appliance_id: alert.appliance_id,
                      quantity: alert.recommended_reorder_quantity || 10
                    }));
                  }}
                  style={{
                    width: '100%',
                    padding: '0.55rem',
                    background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                    border: 'none',
                    color: '#FFFFFF',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    fontSize: '0.82rem',
                    fontWeight: 700
                  }}
                >
                  Restock via Intake Now
                </button>
              </div>
            ))}
            {lowStockAlerts.length === 0 && (
              <div style={{ gridColumn: '1 / -1', padding: '3rem', textAlign: 'center', backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px' }}>
                <CheckCircle2 size={36} color="#00D69A" style={{ margin: '0 auto 0.75rem auto' }} />
                <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0, color: '#00D69A' }}>Optimal Stock Fleet</h3>
                <p style={{ fontSize: '0.85rem', color: '#94A3B8', margin: '0.35rem 0 0 0' }}>
                  All appliances currently meet or exceed their warehouse minimum reserve levels!
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 8: PHYSICAL STOCK AUDIT & RECONCILIATION                   */}
      {/* ============================================================== */}
      {activeTab === 'audits' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Physical Stock Audit & Discrepancy Matching</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                Conduct warehouse floor barcode/serial scans, automatically detect missing or surplus units, and produce audit certificates
              </p>
            </div>

            <button
              onClick={handleStartAuditModal}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.55rem 1rem',
                background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.82rem',
                fontWeight: 700
              }}
            >
              <Plus size={16} /> Start Warehouse Audit
            </button>
          </div>

          {/* Active Live Audit Session */}
          {activeAudit && activeAudit.status !== 'completed' && (
            <div style={{ backgroundColor: '#0B1530', border: '1px solid #00C4FF', borderRadius: '12px', padding: '1.5rem', marginBottom: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 6px', borderRadius: '4px', backgroundColor: 'rgba(0, 196, 255, 0.15)', color: '#00C4FF' }}>
                    IN-PROGRESS AUDIT
                  </span>
                  <h3 style={{ fontSize: '1.25rem', fontWeight: 800, margin: '4px 0 0 0', color: '#FFFFFF' }}>
                    Audit {activeAudit.audit_code} &bull; {activeAudit.warehouse_name}
                  </h3>
                </div>

                <button
                  onClick={handleCompleteAudit}
                  style={{
                    padding: '0.55rem 1.1rem',
                    backgroundColor: '#00D69A',
                    border: 'none',
                    color: '#050B1D',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '0.84rem',
                    fontWeight: 800
                  }}
                >
                  Finalize & Complete Audit
                </button>
              </div>

              {/* Real-time counters */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '1rem', marginBottom: '1.25rem' }}>
                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Expected Units</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FFFFFF' }}>{activeAudit.expected_count}</div>
                </div>
                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: '#00C4FF' }}>Scanned / Verified</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#00C4FF' }}>{activeAudit.scanned_count || 0}</div>
                </div>
                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: '#EF4444' }}>Missing Units</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#EF4444' }}>{activeAudit.missing_count || 0}</div>
                </div>
                <div style={{ backgroundColor: '#101B35', padding: '0.85rem', borderRadius: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '0.72rem', color: '#FBBF24' }}>Unexpected / Surplus</div>
                  <div style={{ fontSize: '1.5rem', fontWeight: 800, color: '#FBBF24' }}>{activeAudit.unexpected_count || 0}</div>
                </div>
              </div>

              {/* Barcode / Serial Scan Input */}
              <form onSubmit={handleScanAuditItem} style={{ display: 'flex', gap: '0.75rem', marginBottom: '1rem' }}>
                <input
                  type="text"
                  placeholder="Scan unit barcode or type serial number and press Enter..."
                  value={scanSerialInput}
                  onChange={e => setScanSerialInput(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '0.75rem 1rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#FFFFFF',
                    borderRadius: '8px',
                    fontSize: '0.9rem',
                    fontFamily: 'monospace'
                  }}
                />
                <button
                  type="submit"
                  disabled={scanningAudit}
                  style={{
                    padding: '0.75rem 1.25rem',
                    backgroundColor: '#00C4FF',
                    border: 'none',
                    color: '#050B1D',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '0.85rem',
                    fontWeight: 700
                  }}
                >
                  {scanningAudit ? 'Verifying...' : 'Scan Serial'}
                </button>
              </form>

              {lastScanResult && (
                <div style={{
                  padding: '0.75rem',
                  borderRadius: '6px',
                  backgroundColor: lastScanResult.scan_status === 'verified' ? 'rgba(0, 214, 154, 0.15)' : 'rgba(245, 158, 11, 0.15)',
                  color: lastScanResult.scan_status === 'verified' ? '#00D69A' : '#FBBF24',
                  fontSize: '0.82rem',
                  fontWeight: 600
                }}>
                  Result: {lastScanResult.message}
                </div>
              )}
            </div>
          )}

          {/* Past Audits Table */}
          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem', overflowX: 'auto' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Audit History & Certificates</h3>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Audit Code</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Warehouse</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Expected</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Scanned</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Discrepancies</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Status</th>
                  <th style={{ padding: '0.75rem 0.6rem' }}>Date</th>
                </tr>
              </thead>
              <tbody>
                {audits.map(a => (
                  <tr key={a.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.6)' }}>
                    <td style={{ padding: '0.75rem 0.6rem', fontFamily: 'monospace', color: '#00C4FF', fontWeight: 700 }}>
                      {a.audit_code}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#E2E8F0', fontWeight: 600 }}>
                      {a.warehouse_name}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>{a.expected_count}</td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#00D69A' }}>{a.scanned_count}</td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{ color: a.missing_count > 0 ? '#EF4444' : '#94A3B8' }}>
                        {a.missing_count} missing
                      </span>
                      {a.unexpected_count > 0 && (
                        <span style={{ color: '#FBBF24', marginLeft: '6px' }}>
                          &bull; {a.unexpected_count} unexpected
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem' }}>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        backgroundColor: a.status === 'completed' ? 'rgba(0, 214, 154, 0.15)' : 'rgba(0, 196, 255, 0.15)',
                        color: a.status === 'completed' ? '#00D69A' : '#00C4FF'
                      }}>
                        {a.status?.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: '0.75rem 0.6rem', color: '#94A3B8', fontSize: '0.78rem' }}>
                      {new Date(a.created_at).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
                {audits.length === 0 && (
                  <tr>
                    <td colSpan="7" style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                      No physical audits conducted yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* TAB 9: REPORTS & CSV EXPORTS                                   */}
      {/* ============================================================== */}
      {activeTab === 'reports' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <div>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Inventory Reports & CSV Data Exports</h2>
              <p style={{ margin: 0, fontSize: '0.82rem', color: '#94A3B8' }}>
                Download audit-ready CSV spreadsheets for finance, operations, asset valuation, and logistics
              </p>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {[
                { type: 'warehouse_summary', label: 'Warehouse Fleet' },
                { type: 'movements', label: 'Movement Ledger' },
                { type: 'low_stock', label: 'Low Stock Alerts' },
                { type: 'transfers', label: 'Stock Transfers' },
                { type: 'audit_discrepancies', label: 'Audit Discrepancies' },
              ].map(r => (
                <button
                  key={r.type}
                  onClick={() => handleDownloadCsv(r.type)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    padding: '0.55rem 0.9rem',
                    backgroundColor: '#101B35',
                    border: '1px solid #1E2D4A',
                    color: '#00C4FF',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    fontSize: '0.8rem',
                    fontWeight: 600
                  }}
                >
                  <Download size={14} /> {r.label} CSV
                </button>
              ))}
            </div>
          </div>

          <div style={{ backgroundColor: '#0B1530', border: '1px solid #1E2D4A', borderRadius: '12px', padding: '1.25rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: '0 0 1rem 0' }}>Report Live Preview: Warehouse Summary</h3>
            {loadingReport ? (
              <SkeletonLoader count={4} height="50px" />
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Warehouse Code</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Name</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>City</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Capacity</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Available</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Rented</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Maintenance</th>
                      <th style={{ padding: '0.75rem 0.6rem' }}>Stock Valuation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {warehouses.map(wh => (
                      <tr key={wh.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.6)' }}>
                        <td style={{ padding: '0.75rem 0.6rem', fontFamily: 'monospace', color: '#00C4FF', fontWeight: 700 }}>
                          {wh.code}
                        </td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#FFFFFF', fontWeight: 600 }}>{wh.name}</td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#94A3B8' }}>{wh.city}</td>
                        <td style={{ padding: '0.75rem 0.6rem' }}>{wh.total_capacity}</td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#00D69A', fontWeight: 700 }}>{wh.available_units_count}</td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#C084FC', fontWeight: 700 }}>{wh.rented_units_count}</td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#FBBF24', fontWeight: 700 }}>{wh.maintenance_units_count}</td>
                        <td style={{ padding: '0.75rem 0.6rem', color: '#E2E8F0', fontWeight: 700 }}>
                          ₹{Number(wh.stock_valuation || 0).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* MODAL: ADD / EDIT WAREHOUSE                                    */}
      {/* ============================================================== */}
      <Modal
        isOpen={warehouseModalOpen}
        onClose={() => setWarehouseModalOpen(false)}
        title={editingWarehouse ? `Edit Warehouse: ${editingWarehouse.code}` : 'Add New Warehouse'}
      >
        <form onSubmit={handleSaveWarehouse}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Warehouse Code *
              </label>
              <input
                type="text"
                value={warehouseFormData.code}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, code: e.target.value.toUpperCase() }))}
                required
                placeholder="e.g. WH-BLR-03"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Warehouse Name *
              </label>
              <input
                type="text"
                value={warehouseFormData.name}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, name: e.target.value }))}
                required
                placeholder="e.g. Bangalore North Logistics Hub"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                City *
              </label>
              <select
                value={warehouseFormData.city}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, city: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              >
                <option value="Bangalore">Bangalore</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi NCR">Delhi NCR</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Pune">Pune</option>
                <option value="Chennai">Chennai</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Total Appliance Capacity (Units) *
              </label>
              <input
                type="number"
                min="10"
                max="10000"
                value={warehouseFormData.total_capacity}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, total_capacity: parseInt(e.target.value) || 500 }))}
                required
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
              Physical Address *
            </label>
            <textarea
              rows="2"
              value={warehouseFormData.address}
              onChange={e => setWarehouseFormData(prev => ({ ...prev, address: e.target.value }))}
              required
              placeholder="Full warehouse street address, industrial zone, pin code"
              style={{
                width: '100%',
                padding: '0.6rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.85rem'
              }}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Supervisor Name
              </label>
              <input
                type="text"
                value={warehouseFormData.contact_person}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, contact_person: e.target.value }))}
                placeholder="Supervisor Name"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Contact Phone
              </label>
              <input
                type="text"
                value={warehouseFormData.contact_phone}
                onChange={e => setWarehouseFormData(prev => ({ ...prev, contact_phone: e.target.value }))}
                placeholder="+91 98765 43210"
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => setWarehouseModalOpen(false)}
              style={{
                padding: '0.6rem 1rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#94A3B8',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.85rem'
              }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '0.6rem 1.25rem',
                background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                fontWeight: 700
              }}
            >
              {editingWarehouse ? 'Save Warehouse Changes' : 'Create Warehouse'}
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL: VIEW WAREHOUSE STORED UNITS                             */}
      {/* ============================================================== */}
      <Modal
        isOpen={Boolean(viewingWarehouseUnits)}
        onClose={() => setViewingWarehouseUnits(null)}
        title={viewingWarehouseUnits ? `Stored Units in ${viewingWarehouseUnits.code} - ${viewingWarehouseUnits.name}` : 'Stored Units'}
      >
        <div style={{ maxHeight: '70vh', overflowY: 'auto' }}>
          {loadingUnits ? (
            <SkeletonLoader count={5} height="40px" />
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.82rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid #1E2D4A', color: '#94A3B8', fontSize: '0.72rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '0.6rem' }}>Serial & QR</th>
                  <th style={{ padding: '0.6rem' }}>Appliance</th>
                  <th style={{ padding: '0.6rem' }}>Condition</th>
                  <th style={{ padding: '0.6rem' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {warehouseUnitsList.map(u => (
                  <tr key={u.id} style={{ borderBottom: '1px solid rgba(30, 45, 74, 0.4)' }}>
                    <td style={{ padding: '0.6rem' }}>
                      <div style={{ fontWeight: 700, color: '#FFFFFF', fontFamily: 'monospace' }}>{u.serial_number}</div>
                      <div style={{ fontSize: '0.7rem', color: '#64748B' }}>QR: {u.qr_code_id}</div>
                    </td>
                    <td style={{ padding: '0.6rem', color: '#E2E8F0' }}>{u.appliance_name}</td>
                    <td style={{ padding: '0.6rem', textTransform: 'capitalize', color: '#C084FC' }}>{u.condition?.replace('_', ' ')}</td>
                    <td style={{ padding: '0.6rem' }}><StatusBadge status={u.status} /></td>
                  </tr>
                ))}
                {warehouseUnitsList.length === 0 && (
                  <tr>
                    <td colSpan="4" style={{ padding: '2rem', textAlign: 'center', color: '#94A3B8' }}>
                      No units currently stored in this warehouse.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL: INITIATE STOCK TRANSFER                                 */}
      {/* ============================================================== */}
      <Modal
        isOpen={transferModalOpen}
        onClose={() => setTransferModalOpen(false)}
        title="Initiate Inter-Warehouse Stock Transfer"
      >
        <form onSubmit={handleCreateTransfer}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Source Warehouse *
              </label>
              <select
                value={transferFormData.source_warehouse_id}
                onChange={handleSourceWarehouseChange}
                required
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              >
                {warehouses.map(wh => (
                  <option key={wh.id} value={wh.id}>{wh.code} - {wh.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Destination Warehouse *
              </label>
              <select
                value={transferFormData.destination_warehouse_id}
                onChange={e => setTransferFormData(prev => ({ ...prev, destination_warehouse_id: e.target.value }))}
                required
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              >
                {warehouses.map(wh => (
                  <option key={wh.id} value={wh.id}>{wh.code} - {wh.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Carrier / Logistics Service
              </label>
              <input
                type="text"
                value={transferFormData.carrier_name}
                onChange={e => setTransferFormData(prev => ({ ...prev, carrier_name: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
                Tracking Reference Number
              </label>
              <input
                type="text"
                value={transferFormData.tracking_number}
                onChange={e => setTransferFormData(prev => ({ ...prev, tracking_number: e.target.value }))}
                style={{
                  width: '100%',
                  padding: '0.6rem 0.75rem',
                  backgroundColor: '#101B35',
                  border: '1px solid #1E2D4A',
                  color: '#FFFFFF',
                  borderRadius: '8px',
                  fontSize: '0.85rem'
                }}
              />
            </div>
          </div>

          {/* Select Units to Transfer */}
          <div style={{ marginBottom: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <label style={{ fontSize: '0.78rem', color: '#94A3B8', fontWeight: 600 }}>
                Select Units to Transfer ({transferFormData.unit_ids.length} selected)
              </label>
              <span style={{ fontSize: '0.72rem', color: '#00C4FF' }}>
                {availableSourceUnits.length} available at source
              </span>
            </div>

            <div style={{ maxHeight: '180px', overflowY: 'auto', backgroundColor: '#101B35', border: '1px solid #1E2D4A', borderRadius: '8px', padding: '0.5rem' }}>
              {loadingSourceUnits ? (
                <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8' }}>Loading units...</div>
              ) : availableSourceUnits.length > 0 ? (
                availableSourceUnits.map(unit => {
                  const isChecked = transferFormData.unit_ids.includes(unit.id);
                  return (
                    <div
                      key={unit.id}
                      onClick={() => handleToggleTransferUnit(unit.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        cursor: 'pointer',
                        backgroundColor: isChecked ? 'rgba(0, 196, 255, 0.15)' : 'transparent',
                        marginBottom: '2px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => { }} // handled by parent div
                        />
                        <span style={{ fontFamily: 'monospace', color: '#FFFFFF', fontSize: '0.82rem', fontWeight: 600 }}>
                          {unit.serial_number}
                        </span>
                      </div>
                      <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                        {unit.appliance_name}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div style={{ padding: '1rem', textAlign: 'center', color: '#94A3B8', fontSize: '0.8rem' }}>
                  No available units located at this source warehouse.
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => setTransferModalOpen(false)}
              style={{ padding: '0.6rem 1rem', backgroundColor: '#101B35', border: '1px solid #1E2D4A', color: '#94A3B8', borderRadius: '8px', cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={transferFormData.unit_ids.length === 0}
              style={{
                padding: '0.6rem 1.25rem',
                background: 'linear-gradient(135deg, #7C3AED 0%, #A855F7 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 700
              }}
            >
              Initiate Transfer ({transferFormData.unit_ids.length} Units)
            </button>
          </div>
        </form>
      </Modal>

      {/* ============================================================== */}
      {/* MODAL: START AUDIT                                             */}
      {/* ============================================================== */}
      <Modal
        isOpen={auditModalOpen}
        onClose={() => setAuditModalOpen(false)}
        title="Start Physical Warehouse Inventory Audit"
      >
        <form onSubmit={handleCreateAudit}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
              Select Warehouse to Audit *
            </label>
            <select
              value={auditFormData.warehouse_id}
              onChange={e => setAuditFormData(prev => ({ ...prev, warehouse_id: e.target.value }))}
              required
              style={{
                width: '100%',
                padding: '0.6rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.85rem'
              }}
            >
              {warehouses.map(wh => (
                <option key={wh.id} value={wh.id}>{wh.code} - {wh.name} ({wh.city})</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: '1.25rem' }}>
            <label style={{ display: 'block', fontSize: '0.78rem', color: '#94A3B8', marginBottom: '0.35rem', fontWeight: 600 }}>
              Audit Purpose & Scope
            </label>
            <textarea
              rows="2"
              value={auditFormData.notes}
              onChange={e => setAuditFormData(prev => ({ ...prev, notes: e.target.value }))}
              style={{
                width: '100%',
                padding: '0.6rem 0.75rem',
                backgroundColor: '#101B35',
                border: '1px solid #1E2D4A',
                color: '#FFFFFF',
                borderRadius: '8px',
                fontSize: '0.85rem'
              }}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <button
              type="button"
              onClick={() => setAuditModalOpen(false)}
              style={{ padding: '0.6rem 1rem', backgroundColor: '#101B35', border: '1px solid #1E2D4A', color: '#94A3B8', borderRadius: '8px', cursor: 'pointer' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              style={{
                padding: '0.6rem 1.25rem',
                background: 'linear-gradient(135deg, #00C4FF 0%, #0077FF 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '8px',
                cursor: 'pointer',
                fontWeight: 700
              }}
            >
              Begin Audit Session
            </button>
          </div>
        </form>
      </Modal>

    </div>
  );
};

export default AdminInventory;

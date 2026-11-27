import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { appliancesApi, uploadApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import StatusBadge from '../../components/common/StatusBadge';
import Modal from '../../components/common/Modal';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import { Package, Plus, Search, Edit2, Trash2, CheckCircle2, AlertTriangle, Eye, UploadCloud, Camera, Sparkles, Image as ImageIcon, MapPin, Warehouse, QrCode, Building2 } from 'lucide-react';

const APPLIANCE_IMAGE_PRESETS = [
  { label: 'Refrigerator', url: '/images/products/french_door_fridge_clean.jpg' },
  { label: 'Washing Machine', url: '/images/products/front_load_washer_clean.jpg' },
  { label: 'Air Conditioner', url: '/images/products/carrier_ac.jpg' },
  { label: 'Microwave Oven', url: '/images/products/microwave_oven_clean.jpg' },
  { label: 'Water Purifier', url: '/images/products/ro_purifier_clean.jpg' },
  { label: 'Smart 4K TV', url: '/images/products/qled_tv_clean.jpg' },
  { label: 'Dishwasher', url: '/images/products/bosch_dishwasher_clean.jpg' },
  { label: 'Air Purifier', url: '/images/products/dyson_purifier_clean.jpg' },
];

const AdminAppliances = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [appliances, setAppliances] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [stockFilter, setStockFilter] = useState(searchParams.get('filter') || 'all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAppliance, setEditingAppliance] = useState(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const fileInputRef = useRef(null);

  // Restock Modal State
  const [restockModalOpen, setRestockModalOpen] = useState(false);
  const [restockingAppliance, setRestockingAppliance] = useState(null);
  const [restockQuantity, setRestockQuantity] = useState(5);
  const [restockCity, setRestockCity] = useState('Bangalore');
  const [restockHub, setRestockHub] = useState('Bangalore Central Fulfillment Hub');
  const [restockCondition, setRestockCondition] = useState('brand_new');
  const [isRestocking, setIsRestocking] = useState(false);
  // Warehouse Locations & Units Inspection State
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [activeApplianceForUnits, setActiveApplianceForUnits] = useState(null);
  const [selectedApplianceUnits, setSelectedApplianceUnits] = useState(null);
  const [loadingUnits, setLoadingUnits] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    appliance_code: '',
    name: '',
    category: '',
    subcategory: '',
    appliance_type: '',
    brand: '',
    model_number: '',
    monthly_price: '',
    security_deposit: '1000',
    status: 'available',
    image_url: '',
    capacity: '',
    energy_rating: '5 Star',
    description: '',
    featured: false,
    initial_stock: 5,
    city: 'Bangalore',
    warehouse_location: 'Central Fulfillment Hub 1',
  });

  const { addToast } = useNotification();

  const fetchData = () => {
    setLoading(true);
    Promise.all([
      appliancesApi.getAppliances(),
      appliancesApi.getCategories()
    ])
      .then(([appRes, catRes]) => {
        setAppliances(appRes.data);
        setCategories(catRes.data);
        if (catRes.data.length > 0 && !formData.category) {
          setFormData((prev) => ({ ...prev, category: catRes.data[0].id }));
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenAdd = () => {
    setEditingAppliance(null);
    setFormData({
      appliance_code: `AP-${Math.floor(1000 + Math.random() * 9000)}`,
      name: '',
      category: categories[0]?.id || 1,
      subcategory: '',
      appliance_type: 'Inverter Smart',
      brand: '',
      model_number: '',
      monthly_price: '',
      security_deposit: '1000',
      status: 'available',
      image_url: '/images/products/french_door_fridge_clean.jpg',
      capacity: '',
      energy_rating: '5 Star',
      description: '',
      featured: false,
      initial_stock: 5,
      city: 'Bangalore',
      warehouse_location: 'Central Fulfillment Hub 1',
    });
    setModalOpen(true);
  };

  const handleImageFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image file (JPG, PNG, WEBP).', 'error');
      return;
    }

    setUploadingImage(true);
    try {
      const formPayload = new FormData();
      formPayload.append('image', file);
      const res = await uploadApi.uploadImage(formPayload);
      if (res.data?.url) {
        setFormData((prev) => ({ ...prev, image_url: res.data.url }));
        addToast('Appliance photo uploaded successfully!', 'success');
      }
    } catch (err) {
      addToast('Failed to upload image. Please check file format.', 'error');
    } finally {
      setUploadingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOpenEdit = (appliance) => {
    setEditingAppliance(appliance);
    setFormData({
      appliance_code: appliance.appliance_code,
      name: appliance.name,
      category: appliance.category,
      subcategory: appliance.subcategory || '',
      appliance_type: appliance.appliance_type || '',
      brand: appliance.brand,
      model_number: appliance.model_number || '',
      monthly_price: appliance.monthly_price,
      security_deposit: appliance.security_deposit,
      status: appliance.status,
      image_url: appliance.image_url,
      capacity: appliance.capacity || '',
      energy_rating: appliance.energy_rating || '5 Star',
      description: appliance.description || '',
      featured: appliance.featured || false,
    });
    setModalOpen(true);
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this appliance?')) return;
    try {
      await appliancesApi.deleteAppliance(id);
      addToast('Appliance deleted successfully.', 'success');
      fetchData();
    } catch (err) {
      addToast('Failed to delete appliance.', 'error');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      if (editingAppliance) {
        await appliancesApi.updateAppliance(editingAppliance.id, formData);
        addToast('Appliance updated successfully.', 'success');
      } else {
        await appliancesApi.createAppliance(formData);
        addToast('New appliance added to catalog.', 'success');
      }
      setModalOpen(false);
      fetchData();
    } catch (err) {
      addToast('Failed to save appliance. Please check all fields.', 'error');
    }
  };

  const handleOpenRestock = (appliance) => {
    setRestockingAppliance(appliance);
    setRestockQuantity(5);
    setRestockCity('Bangalore');
    setRestockHub(`${appliance.brand} Regional Distribution Hub`);
    setRestockCondition('brand_new');
    setRestockModalOpen(true);
  };

  const handleRestockSubmit = async (e) => {
    e.preventDefault();
    if (!restockingAppliance) return;
    setIsRestocking(true);
    try {
      const res = await appliancesApi.addStock(restockingAppliance.id, {
        quantity: restockQuantity,
        city: restockCity,
        warehouse_location: restockHub || `${restockCity} Central Hub`,
        condition: restockCondition
      });
      addToast(res.data?.message || `Successfully added ${restockQuantity} units to warehouse stock!`, 'success');
      setRestockModalOpen(false);
      fetchData();
    } catch (err) {
      console.error(err);
      addToast(err.response?.data?.error || 'Failed to add warehouse units.', 'error');
    } finally {
      setIsRestocking(false);
    }
  };
  const handleViewWarehouseLocations = (appliance) => {
    setActiveApplianceForUnits(appliance);
    setSelectedApplianceUnits(null);
    setLocationModalOpen(true);
    setLoadingUnits(true);
    appliancesApi.getApplianceUnits(appliance.id)
      .then(res => {
        setSelectedApplianceUnits(res.data);
        setLoadingUnits(false);
      })
      .catch(err => {
        console.error(err);
        setLoadingUnits(false);
      });
  };

  const lowStockCount = appliances.filter(a => a.status !== 'out_of_stock' && a.available_units_count > 0 && a.available_units_count < 3).length;
  const outOfStockCount = appliances.filter(a => a.status === 'out_of_stock' || a.available_units_count === 0).length;
  const inStockCount = appliances.filter(a => a.status === 'available' && (a.available_units_count === undefined || a.available_units_count >= 3)).length;

  const handleStockFilter = (tab) => {
    setStockFilter(tab);
    setSearchParams(tab === 'all' ? {} : { filter: tab });
  };

  const filteredAppliances = appliances.filter((a) => {
    const matchesSearch = a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.appliance_code.toLowerCase().includes(search.toLowerCase()) ||
      a.brand.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;

    if (stockFilter === 'low_stock') {
      return a.status !== 'out_of_stock' && a.available_units_count > 0 && a.available_units_count < 3;
    }
    if (stockFilter === 'out_of_stock') {
      return a.status === 'out_of_stock' || a.available_units_count === 0;
    }
    if (stockFilter === 'in_stock') {
      return a.status === 'available' && (a.available_units_count === undefined || a.available_units_count >= 3);
    }
    return true;
  });

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            INVENTORY MANAGEMENT
          </div>
          <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '2px' }}>
            Appliance Fleet
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '2px' }}>
            Add, edit, track stock quantities (&lt; 3 low stock flags), and control live availability.
          </p>
        </div>

        <button onClick={handleOpenAdd} className="btn btn-primary">
          <Plus size={16} /> Add New Appliance
        </button>
      </div>

      {/* Table Card */}
      <div className="app-card" style={{ padding: '1.5rem' }}>
        
        {/* Controls: Search & Stock Quick-Filter Tabs */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}>
          {/* Search */}
          <div style={{ maxWidth: '340px', width: '100%', position: 'relative' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              className="form-control"
              placeholder="Search appliance code, brand, model..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '2.2rem' }}
            />
          </div>

          {/* Quick Stock Filters */}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => handleStockFilter('all')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: stockFilter === 'all' ? '1px solid var(--blue-primary)' : '1px solid var(--border-light)',
                backgroundColor: stockFilter === 'all' ? 'var(--blue-primary)' : '#FFFFFF',
                color: stockFilter === 'all' ? '#FFFFFF' : '#475569'
              }}
            >
              All Items ({appliances.length})
            </button>
            <button
              onClick={() => handleStockFilter('low_stock')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                border: stockFilter === 'low_stock' ? '1px solid #D97706' : '1px solid #FDE68A',
                backgroundColor: stockFilter === 'low_stock' ? '#D97706' : '#FEF3C7',
                color: stockFilter === 'low_stock' ? '#FFFFFF' : '#92400E'
              }}
            >
              ⚠️ Low Stock &lt; 3 ({lowStockCount})
            </button>
            <button
              onClick={() => handleStockFilter('out_of_stock')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: stockFilter === 'out_of_stock' ? '1px solid #DC2626' : '1px solid #FECACA',
                backgroundColor: stockFilter === 'out_of_stock' ? '#DC2626' : '#FEF2F2',
                color: stockFilter === 'out_of_stock' ? '#FFFFFF' : '#991B1B'
              }}
            >
              Out of Stock ({outOfStockCount})
            </button>
            <button
              onClick={() => handleStockFilter('in_stock')}
              style={{
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '0.82rem',
                fontWeight: 600,
                cursor: 'pointer',
                border: stockFilter === 'in_stock' ? '1px solid #059669' : '1px solid #A7F3D0',
                backgroundColor: stockFilter === 'in_stock' ? '#059669' : '#ECFDF5',
                color: stockFilter === 'in_stock' ? '#FFFFFF' : '#065F46'
              }}
            >
              In Stock 3+ ({inStockCount})
            </button>
          </div>
        </div>

        {loading ? (
          <SkeletonLoader count={4} height="80px" />
        ) : (
          <div className="table-responsive">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Appliance Name</th>
                  <th>Category</th>
                  <th>Brand</th>
                  <th>Monthly Rent</th>
                  <th>Deposit</th>
                  <th>Warehouse Stock</th>
                  <th>Status</th>
                  <th>Rating</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppliances.map((app) => {
                  const availCount = app.available_units_count ?? 0;
                  const isOut = app.status === 'out_of_stock' || availCount === 0;
                  return (
                    <tr key={app.id}>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          {isOut ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', fontSize: '0.74rem', fontWeight: 700, backgroundColor: '#F1F5F9', color: '#64748B', border: '1px solid #CBD5E1', padding: '2px 7px', borderRadius: '6px' }}>0 Units (Out)</span>
                          ) : availCount === 1 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.74rem', fontWeight: 800, backgroundColor: '#FEF2F2', color: '#DC2626', border: '1px solid #FCA5A5', padding: '2px 7px', borderRadius: '6px' }}>⚡ Only 1 Left</span>
                          ) : availCount === 2 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.74rem', fontWeight: 800, backgroundColor: '#FFFBEB', color: '#D97706', border: '1px solid #FCD34D', padding: '2px 7px', borderRadius: '6px' }}>⚡ Only 2 Left</span>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', fontSize: '0.74rem', fontWeight: 700, backgroundColor: '#ECFDF5', color: '#059669', border: '1px solid #A7F3D0', padding: '2px 7px', borderRadius: '6px' }}>✓ {availCount} Units</span>
                          )}
                          {app.warehouse_stock?.length > 0 && (
                            <button onClick={() => handleViewWarehouseLocations(app)} style={{ border: 'none', background: 'none', padding: 0, fontSize: '0.68rem', color: '#4F46E5', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '2px', fontWeight: 700, textAlign: 'left' }} title="Click to view warehouse hubs and unit serial numbers">
                              <MapPin size={10} /> {app.warehouse_stock.length} Location{app.warehouse_stock.length > 1 ? 's' : ''}
                            </button>
                          )}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--navy-primary)' }}>
                          {app.name}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{app.model_number}</div>
                      </td>
                      <td>{app.category_name}</td>
                      <td><strong style={{ color: '#475569' }}>{app.brand}</strong></td>
                      <td><strong style={{ color: 'var(--navy-primary)' }}>₹{parseInt(app.monthly_price).toLocaleString()}</strong></td>
                      <td>₹{parseInt(app.security_deposit).toLocaleString()}</td>
                      <td>
                        {isOut ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            backgroundColor: '#F1F5F9',
                            color: '#64748B',
                            border: '1px solid #CBD5E1',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            0 Units (Out)
                          </span>
                        ) : availCount === 1 ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            backgroundColor: '#FEF2F2',
                            color: '#DC2626',
                            border: '1px solid #FCA5A5',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            🔥 Only 1 Left
                          </span>
                        ) : availCount === 2 ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: '0.74rem',
                            fontWeight: 800,
                            backgroundColor: '#FFFBEB',
                            color: '#D97706',
                            border: '1px solid #FCD34D',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            ⚡ Only 2 Left
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            backgroundColor: '#ECFDF5',
                            color: '#059669',
                            border: '1px solid #A7F3D0',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            ✅ {availCount} Units
                          </span>
                        )}
                      </td>
                      <td><StatusBadge status={app.status} /></td>
                      <td>{parseFloat(app.rating).toFixed(1)} ★</td>
                      <td>
                        <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                          <button
                            onClick={() => handleOpenRestock(app)}
                            className="btn btn-sm"
                            style={{
                              padding: '0.3rem 0.6rem',
                              backgroundColor: '#ECFDF5',
                              color: '#065F46',
                              border: '1px solid #A7F3D0',
                              fontWeight: 700,
                              fontSize: '0.74rem',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '3px'
                            }}
                            title="Add physical units to warehouse stock"
                          >
                            <Plus size={12} /> Stock
                          </button>
                          <button
                            onClick={() => handleViewWarehouseLocations(app)}
                            className="btn btn-secondary btn-sm"
                            style={{
                              padding: '0.3rem 0.55rem',
                              color: '#4F46E5',
                              backgroundColor: '#EEF2FF',
                              border: '1px solid #C7D2FE'
                            }}
                            title="Inspect Warehouse Locations & Physical Unit Tracking"
                          >
                            <Warehouse size={13} />
                          </button>
                          <button
                            onClick={() => handleOpenEdit(app)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0.3rem 0.55rem' }}
                          >
                            <Edit2 size={13} />
                          </button>
                          <button
                            onClick={() => handleDelete(app.id)}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0.3rem 0.55rem', color: 'var(--error-red)' }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingAppliance ? `Edit ${editingAppliance.name}` : 'Add New Appliance to Fleet'}
        maxWidth="680px"
      >
        <form onSubmit={handleSubmit}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Appliance Code</label>
              <input
                type="text"
                className="form-control"
                value={formData.appliance_code}
                onChange={(e) => setFormData({ ...formData, appliance_code: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-control"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: parseInt(e.target.value) })}
                required
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Appliance Full Name</label>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. Premium Smart Double Door Refrigerator 340L"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Brand</label>
              <input
                type="text"
                className="form-control"
                placeholder="Samsung, LG, Daikin, Bosch..."
                value={formData.brand}
                onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Model Number</label>
              <input
                type="text"
                className="form-control"
                placeholder="RT34T4513S8"
                value={formData.model_number}
                onChange={(e) => setFormData({ ...formData, model_number: e.target.value })}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Monthly Price (₹)</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={formData.monthly_price}
                onChange={(e) => setFormData({ ...formData, monthly_price: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Security Deposit (₹)</label>
              <input
                type="number"
                step="0.01"
                className="form-control"
                value={formData.security_deposit}
                onChange={(e) => setFormData({ ...formData, security_deposit: e.target.value })}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Stock Status</label>
              <select
                className="form-control"
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
              >
                <option value="available">Available</option>
                <option value="rented">Rented</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>

          {/* Initial Warehouse Stock Provisioning when creating new item */}
          {!editingAppliance && (
            <div style={{
              backgroundColor: '#F0FDF4',
              padding: '1rem',
              borderRadius: '8px',
              border: '1px solid #BBF7D0',
              marginBottom: '1rem'
            }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#166534', marginBottom: '0.5rem' }}>
                📦 Warehouse Stock Provisioning (Physical Units)
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.75rem' }}>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#15803D', display: 'block', marginBottom: '3px' }}>
                    Initial Quantity
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    className="form-control"
                    style={{ fontSize: '0.85rem' }}
                    value={formData.initial_stock || 5}
                    onChange={(e) => setFormData({ ...formData, initial_stock: Math.max(1, parseInt(e.target.value) || 1) })}
                    required
                  />
                  <small style={{ fontSize: '0.68rem', color: '#166534', display: 'block', marginTop: '2px' }}>
                    Auto-generates serial numbers
                  </small>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#15803D', display: 'block', marginBottom: '3px' }}>
                    Warehouse City
                  </label>
                  <select
                    className="form-control"
                    style={{ fontSize: '0.85rem' }}
                    value={formData.city || 'Bangalore'}
                    onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  >
                    <option value="Bangalore">Bangalore</option>
                    <option value="Mumbai">Mumbai</option>
                    <option value="Delhi-NCR">Delhi-NCR</option>
                    <option value="Hyderabad">Hyderabad</option>
                    <option value="Pune">Pune</option>
                    <option value="Chennai">Chennai</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 700, color: '#15803D', display: 'block', marginBottom: '3px' }}>
                    Fulfillment Hub
                  </label>
                  <input
                    type="text"
                    className="form-control"
                    style={{ fontSize: '0.85rem' }}
                    value={formData.warehouse_location || 'Central Fulfillment Hub 1'}
                    onChange={(e) => setFormData({ ...formData, warehouse_location: e.target.value })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Appliance Image Section with Upload, Presets & Live Preview */}
          <div className="form-group" style={{ backgroundColor: '#F8FAFC', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-light)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <label className="form-label" style={{ marginBottom: 0, fontWeight: 700 }}>
                Appliance Product Picture
              </label>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploadingImage}
                style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}
              >
                <UploadCloud size={14} />
                {uploadingImage ? 'Uploading...' : 'Upload Image from Computer'}
              </button>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleImageFileChange}
                accept="image/*"
                style={{ display: 'none' }}
              />
            </div>

            <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', marginBottom: '0.85rem' }}>
              {/* Preview Thumbnail */}
              <div style={{
                width: '74px',
                height: '74px',
                borderRadius: '8px',
                border: '2px solid #CBD5E1',
                backgroundColor: '#FFFFFF',
                overflow: 'hidden',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}>
                {formData.image_url ? (
                  <img
                    src={formData.image_url}
                    alt="Preview"
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                ) : (
                  <ImageIcon size={28} color="#94A3B8" />
                )}
              </div>

              <div style={{ flex: 1 }}>
                <input
                  type="url"
                  className="form-control"
                  placeholder="/images/products/my_product.jpg or uploaded URL"
                  value={formData.image_url}
                  onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                  required
                  style={{ fontSize: '0.85rem' }}
                />
                <div style={{ fontSize: '0.75rem', color: '#64748B', marginTop: '4px' }}>
                  Upload a photo from your computer, choose from presets below, or paste any image URL.
                </div>
              </div>
            </div>

            {/* Presets Bar */}
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 600, color: '#475569', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Sparkles size={12} color="var(--blue-primary)" /> Quick Appliance Presets:
              </div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                {APPLIANCE_IMAGE_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setFormData({ ...formData, image_url: preset.url })}
                    style={{
                      fontSize: '0.72rem',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      backgroundColor: formData.image_url === preset.url ? 'var(--blue-primary)' : '#E2E8F0',
                      color: formData.image_url === preset.url ? '#FFFFFF' : '#1E293B',
                      border: 'none',
                      cursor: 'pointer',
                      fontWeight: 500
                    }}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>


          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '1rem' }}>
            <div className="form-group">
              <label className="form-label">Capacity / Size</label>
              <input
                type="text"
                className="form-control"
                placeholder="340 Litres / 8 Kg / 1.5 Ton"
                value={formData.capacity}
                onChange={(e) => setFormData({ ...formData, capacity: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Energy Rating</label>
              <input
                type="text"
                className="form-control"
                placeholder="5 Star / Inverter Pro"
                value={formData.energy_rating}
                onChange={(e) => setFormData({ ...formData, energy_rating: e.target.value })}
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea
              className="form-control"
              rows="3"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <button type="button" onClick={() => setModalOpen(false)} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {editingAppliance ? 'Save Changes' : 'Create Appliance'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Restock Appliance Modal */}
      <Modal
        isOpen={restockModalOpen}
        onClose={() => setRestockModalOpen(false)}
        title={restockingAppliance ? `Restock: ${restockingAppliance.name}` : 'Add Warehouse Stock'}
        maxWidth="500px"
      >
        <form onSubmit={handleRestockSubmit}>
          <div style={{
            backgroundColor: '#F8FAFC',
            padding: '1rem',
            borderRadius: '8px',
            border: '1px solid #E2E8F0',
            marginBottom: '1.25rem'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--blue-primary)' }}>
                  {restockingAppliance?.appliance_code} • {restockingAppliance?.brand}
                </div>
                <div style={{ fontWeight: 700, color: 'var(--navy-primary)', fontSize: '0.95rem' }}>
                  {restockingAppliance?.name}
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: '0.7rem', color: '#64748B', fontWeight: 600 }}>CURRENT STOCK</div>
                <div style={{
                  fontSize: '1rem',
                  fontWeight: 800,
                  color: (restockingAppliance?.available_units_count ?? 0) < 3 ? '#D97706' : '#059669'
                }}>
                  {restockingAppliance?.available_units_count ?? 0} Available
                </div>
              </div>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" style={{ fontWeight: 700 }}>
              Quantity to Add to Warehouse
            </label>
            <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '0.5rem' }}>
              {[1, 3, 5, 10, 20].map((qty) => (
                <button
                  key={qty}
                  type="button"
                  onClick={() => setRestockQuantity(qty)}
                  className="btn btn-sm"
                  style={{
                    flex: 1,
                    backgroundColor: restockQuantity === qty ? 'var(--blue-primary)' : '#F1F5F9',
                    color: restockQuantity === qty ? '#FFFFFF' : '#334155',
                    fontWeight: 700,
                    border: 'none',
                    borderRadius: '6px',
                    padding: '0.35rem 0'
                  }}
                >
                  +{qty}
                </button>
              ))}
            </div>
            <input
              type="number"
              min="1"
              max="100"
              className="form-control"
              value={restockQuantity}
              onChange={(e) => setRestockQuantity(Math.max(1, parseInt(e.target.value) || 1))}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
            <div className="form-group">
              <label className="form-label">Fulfillment City</label>
              <select
                className="form-control"
                value={restockCity}
                onChange={(e) => {
                  setRestockCity(e.target.value);
                  setRestockHub(`${e.target.value} Central Fulfillment Hub`);
                }}
              >
                <option value="Bangalore">Bangalore</option>
                <option value="Mumbai">Mumbai</option>
                <option value="Delhi-NCR">Delhi-NCR</option>
                <option value="Hyderabad">Hyderabad</option>
                <option value="Pune">Pune</option>
                <option value="Chennai">Chennai</option>
              </select>
            </div>

            <div className="form-group">
              <label className="form-label">Condition</label>
              <select
                className="form-control"
                value={restockCondition}
                onChange={(e) => setRestockCondition(e.target.value)}
              >
                <option value="brand_new">Brand New</option>
                <option value="pristine">Pristine / Like-New</option>
                <option value="good">Good / Refurbished</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Warehouse Location</label>
            <input
              type="text"
              className="form-control"
              value={restockHub}
              onChange={(e) => setRestockHub(e.target.value)}
              placeholder="e.g. Bangalore Central Fulfillment Hub"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
            <button
              type="button"
              onClick={() => setRestockModalOpen(false)}
              className="btn btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isRestocking}
              className="btn btn-primary"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <CheckCircle2 size={16} />
              {isRestocking ? 'Provisioning...' : `Add +${restockQuantity} Units to Stock`}
            </button>
          </div>
        </form>
      </Modal>


      {/* 3. Warehouse Locations & Physical Units Tracking Modal */}
      <Modal
        isOpen={locationModalOpen}
        onClose={() => setLocationModalOpen(false)}
        title={activeApplianceForUnits ? `Warehouse Stock & Locations: ${activeApplianceForUnits.name}` : 'Warehouse Stock & Locations'}
        maxWidth="840px"
      >
        <div>
          {/* Header Stats Strip */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            backgroundColor: '#F8FAFC',
            padding: '1rem 1.25rem',
            borderRadius: '12px',
            border: '1px solid #E2E8F0',
            marginBottom: '1.25rem',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                Appliance Code: <strong style={{ color: 'var(--blue-primary)' }}>{activeApplianceForUnits?.appliance_code}</strong>
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
                {activeApplianceForUnits?.brand} {activeApplianceForUnits?.name}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669' }}>
                  {selectedApplianceUnits?.available_count ?? activeApplianceForUnits?.available_units_count ?? 0}
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B' }}>AVAILABLE</div>
              </div>
              <div style={{ width: '1px', backgroundColor: '#CBD5E1' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#3B82F6' }}>
                  {selectedApplianceUnits?.rented_count ?? 0}
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B' }}>RENTED</div>
              </div>
              <div style={{ width: '1px', backgroundColor: '#CBD5E1' }} />
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#1E293B' }}>
                  {selectedApplianceUnits?.total_count ?? activeApplianceForUnits?.total_units_count ?? 0}
                </div>
                <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#64748B' }}>TOTAL FLEET</div>
              </div>
            </div>
          </div>

          {/* Warehouse Location Cards Breakdown */}
          <div style={{ marginBottom: '1.5rem' }}>
            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: '#334155', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Building2 size={16} color="var(--blue-primary)" /> Stock by Warehouse Location:
            </h4>
            
            {activeApplianceForUnits?.warehouse_stock?.length > 0 ? (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.75rem' }}>
                {activeApplianceForUnits.warehouse_stock.map((w, idx) => (
                  <div key={idx} style={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #CBD5E1',
                    borderRadius: '10px',
                    padding: '0.85rem',
                    boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.75rem', fontWeight: 800, color: 'var(--blue-primary)' }}>
                      <MapPin size={12} /> {w.city}
                    </div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--navy-primary)', margin: '0.2rem 0 0.5rem' }}>
                      {w.warehouse_location}
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: '#475569' }}>
                      <span>Available: <strong style={{ color: '#059669' }}>{w.available}</strong></span>
                      <span>Rented: <strong>{w.rented}</strong></span>
                      <span>Total: <strong>{w.total}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '1rem', backgroundColor: '#F8FAFC', borderRadius: '8px', color: '#64748B', fontSize: '0.82rem' }}>
                No location breakdown available. Click Restock below to assign warehouse units.
              </div>
            )}
          </div>

          {/* Individual Physical Units Table */}
          <div>
            <h4 style={{ fontSize: '0.88rem', fontWeight: 700, color: '#334155', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <QrCode size={16} color="var(--blue-primary)" /> Physical Units Tracking (Serials & QR IDs):
            </h4>

            {loadingUnits ? (
              <SkeletonLoader count={3} height="40px" />
            ) : (selectedApplianceUnits?.units || []).length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', backgroundColor: '#F8FAFC', borderRadius: '8px', color: '#64748B', fontSize: '0.85rem' }}>
                No individual physical unit serial numbers created yet.
              </div>
            ) : (
              <div style={{ maxHeight: '240px', overflowY: 'auto', border: '1px solid #E2E8F0', borderRadius: '8px' }}>
                <table className="app-table" style={{ margin: 0 }}>
                  <thead style={{ position: 'sticky', top: 0, backgroundColor: '#F8FAFC' }}>
                    <tr>
                      <th style={{ fontSize: '0.74rem' }}>Serial Number</th>
                      <th style={{ fontSize: '0.74rem' }}>City & Hub Location</th>
                      <th style={{ fontSize: '0.74rem' }}>Condition</th>
                      <th style={{ fontSize: '0.74rem' }}>Status</th>
                      <th style={{ fontSize: '0.74rem' }}>QR Code ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedApplianceUnits.units.map(unit => (
                      <tr key={unit.id}>
                        <td><code style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--blue-primary)' }}>{unit.serial_number}</code></td>
                        <td style={{ fontSize: '0.78rem' }}><strong>{unit.city}</strong> – {unit.warehouse_location}</td>
                        <td style={{ fontSize: '0.75rem' }}>{unit.condition}</td>
                        <td><StatusBadge status={unit.status} /></td>
                        <td><span style={{ fontSize: '0.72rem', color: '#64748B' }}>{unit.qr_code_id}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '1.5rem' }}>
            <button
              onClick={() => {
                setLocationModalOpen(false);
                handleOpenRestock(activeApplianceForUnits);
              }}
              className="btn btn-outline-primary btn-sm"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 700 }}
            >
              <Plus size={14} /> Add Stock to this Appliance
            </button>
            <button
              onClick={() => setLocationModalOpen(false)}
              className="btn btn-secondary btn-sm"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>


    </div>
  );
};

export default AdminAppliances;

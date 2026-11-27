import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { reportsApi, appliancesApi, rentalsApi } from '../../services/api';
import StatCard from '../../components/common/StatCard';
import StatusBadge from '../../components/common/StatusBadge';
import RentalTrendsChart from '../../components/charts/RentalTrendsChart';
import RevenueOverviewChart from '../../components/charts/RevenueOverviewChart';
import InventoryStatusChart from '../../components/charts/InventoryStatusChart';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import { useNotification } from '../../context/NotificationContext';
import { 
  Package, 
  CheckCircle2, 
  ShoppingBag, 
  Clock, 
  RotateCcw, 
  CreditCard, 
  TrendingUp, 
  BarChart2, 
  Sparkles,
  ArrowRight,
  AlertTriangle,
  Bell,
  Check,
  Trash2
} from 'lucide-react';

const AdminDashboard = () => {
  const { notifications, markAllAsRead, unreadCount, deleteNotification, clearAllNotifications } = useNotification();
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    reportsApi.getAnalytics()
      .then((res) => {
        setAnalytics(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '2rem' }}>
        <SkeletonLoader count={4} height="110px" style={{ marginBottom: '1.5rem' }} />
        <SkeletonLoader count={3} height="280px" />
      </div>
    );
  }

  const kpis = analytics?.kpis || {};
  const charts = analytics?.charts || {};

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Admin Dashboard Header matching reference */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            OPERATIONS & TELEMETRY
          </div>
          <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '2px' }}>
            Admin Dashboard
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '2px' }}>
            Real-time operational metrics, inventory utilization, and financial performance.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          <Link to="/admin/appliances" className="btn btn-primary btn-sm" style={{ textDecoration: 'none' }}>
            + Add Appliance
          </Link>
          <Link to="/admin/reports" className="btn btn-secondary btn-sm" style={{ textDecoration: 'none' }}>
            Export Reports
          </Link>
        </div>
      </div>

      {/* Top 8 Statistics Grid matching the reference screenshot */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
        gap: '1rem'
      }}>
        <StatCard
          title="Total Appliances"
          value={kpis.total_appliances ?? 0}
          icon={Package}
          color="blue"
        />
        <StatCard
          title="Available"
          value={kpis.available ?? 0}
          icon={CheckCircle2}
          color="green"
        />
        <StatCard
          title="Rented"
          value={kpis.rented ?? 0}
          icon={ShoppingBag}
          color="blue"
        />
        <StatCard
          title="Pending Rentals"
          value={kpis.pending_rentals ?? 0}
          icon={Clock}
          color="amber"
        />
        <StatCard
          title="Returns"
          value={kpis.returns ?? 0}
          icon={RotateCcw}
          color="purple"
        />
        <StatCard
          title="Revenue (This Month)"
          value={`₹${parseFloat(kpis.current_month_revenue ?? 0).toLocaleString()}`}
          icon={CreditCard}
          color="green"
        />
        <StatCard
          title="Total Rentals"
          value={kpis.total_rentals ?? 0}
          icon={TrendingUp}
          color="blue"
        />
        <StatCard
          title="Total Payments"
          value={kpis.total_payments ?? 0}
          icon={CreditCard}
          color="cyan"
        />
        <StatCard
          title="Low Stock (< 3 Units)"
          value={kpis.low_stock_count ?? 0}
          icon={AlertTriangle}
          color="amber"
          subtext="Action required: Restock"
        />
        <StatCard
          title="Out of Stock"
          value={kpis.out_of_stock_count ?? 0}
          icon={Package}
          color="purple"
          subtext="Currently 0 units"
        />
      </div>

      {/* Operational Low Stock Alert Section (< 3 Units Remaining) */}
      <div className="app-card" style={{
        padding: '1.5rem',
        borderLeft: (kpis.low_stock_count ?? 0) > 0 ? '5px solid #F59E0B' : '5px solid #10B981',
        backgroundColor: '#FFFFFF',
        boxShadow: (kpis.low_stock_count ?? 0) > 0 ? '0 4px 20px rgba(245, 158, 11, 0.08)' : '0 4px 20px rgba(16, 185, 129, 0.08)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              backgroundColor: (kpis.low_stock_count ?? 0) > 0 ? '#FEF3C7' : '#ECFDF5',
              color: (kpis.low_stock_count ?? 0) > 0 ? '#D97706' : '#059669',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              {(kpis.low_stock_count ?? 0) > 0 ? <AlertTriangle size={22} /> : <CheckCircle2 size={22} />}
            </div>
            <div>
              <div style={{
                fontSize: '0.75rem',
                fontWeight: 800,
                color: (kpis.low_stock_count ?? 0) > 0 ? '#D97706' : '#059669',
                textTransform: 'uppercase',
                letterSpacing: '0.06em'
              }}>
                {(kpis.low_stock_count ?? 0) > 0 ? 'INVENTORY SAFETY BUFFER ALERT' : 'WAREHOUSE INVENTORY STATUS'}
              </div>
              <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                {(kpis.low_stock_count ?? 0) > 0 
                  ? `Low Stock Fleet: Only 1 or 2 Units Left (${kpis.low_stock_count} Appliances)`
                  : 'All Appliance Models In Stock (Healthy Fleet Levels)'}
              </h3>
            </div>
          </div>

          <Link
            to="/admin/appliances"
            className="btn btn-sm"
            style={{
              backgroundColor: (kpis.low_stock_count ?? 0) > 0 ? '#FEF3C7' : '#ECFDF5',
              color: (kpis.low_stock_count ?? 0) > 0 ? '#B45309' : '#065F46',
              border: (kpis.low_stock_count ?? 0) > 0 ? '1px solid #FDE68A' : '1px solid #A7F3D0',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              textDecoration: 'none'
            }}
          >
            Manage Fleet & Restock <ArrowRight size={14} />
          </Link>
        </div>

        <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
          {(kpis.low_stock_count ?? 0) > 0
            ? 'The following appliances have critically low warehouse stock (< 3 units). Units are flagged so operations and procurement can coordinate restocking before items reach complete outage.'
            : 'All catalog items have at least 3 active warehouse units available for instant booking dispatch.'}
        </p>

        {/* Horizontal scrollable or grid of low stock items */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '1rem'
        }}>
          {(analytics?.low_stock_alerts?.items || []).slice(0, 6).map((item) => {
            const isOnlyOne = item.available_units_count === 1;
            return (
              <div
                key={item.id}
                style={{
                  border: isOnlyOne ? '1px solid #FECACA' : '1px solid #FDE68A',
                  backgroundColor: isOnlyOne ? '#FFF5F5' : '#FFFDF5',
                  borderRadius: '10px',
                  padding: '0.85rem 1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.85rem',
                  transition: 'transform 0.15s ease'
                }}
              >
                <img
                  src={item.image_url}
                  alt={item.name}
                  style={{
                    width: '52px',
                    height: '52px',
                    objectFit: 'contain',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    padding: '4px',
                    border: '1px solid #E2E8F0'
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2px' }}>
                    <span style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--blue-primary)' }}>
                      {item.appliance_code}
                    </span>
                    <span style={{
                      fontSize: '0.72rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: isOnlyOne ? '#FEF2F2' : '#FEF3C7',
                      color: isOnlyOne ? '#DC2626' : '#D97706',
                      border: isOnlyOne ? '1px solid #FCA5A5' : '1px solid #FCD34D'
                    }}>
                      {isOnlyOne ? '🔥 Only 1 Left' : '⚡ Only 2 Left'}
                    </span>
                  </div>
                  <div style={{
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    color: 'var(--navy-primary)',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}>
                    {item.name}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: '#64748B' }}>
                    {item.brand} • ₹{parseInt(item.monthly_price).toLocaleString()}/mo
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Operational Live Notifications Activity Hub */}
      <div className="app-card" style={{ padding: '1.5rem', backgroundColor: '#FFFFFF' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              backgroundColor: '#EFF6FF',
              color: 'var(--blue-primary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Bell size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
                Live Operations & Dispatch Notifications
              </h3>
              <p style={{ fontSize: '0.8rem', color: '#64748B', margin: '2px 0 0' }}>
                Real-time operational alerts: bookings placed, customer returns, cancellations & low stock.
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {unreadCount > 0 && (
              <span style={{
                fontSize: '0.75rem',
                backgroundColor: '#EF4444',
                color: '#FFFFFF',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px'
              }}>
                {unreadCount} Unread
              </span>
            )}
            {unreadCount > 0 && (
              <button
                onClick={markAllAsRead}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                title="Mark all notifications as read"
              >
                <Check size={14} /> Mark Read
              </button>
            )}
            {notifications.length > 0 && (
              <button
                onClick={clearAllNotifications}
                className="btn btn-secondary btn-sm"
                style={{ fontSize: '0.78rem', display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#EF4444' }}
                title="Delete and clear all notifications"
              >
                <Trash2 size={13} /> Clear All
              </button>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          {(notifications || []).length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B', fontSize: '0.85rem' }}>
              No operational notifications right now. All fleet systems clear.
            </div>
          ) : (
            (notifications || []).slice(0, 5).map((notif, idx) => {
              const isWarning = notif.type === 'warning';
              const isSuccess = notif.type === 'success';
              return (
                <div
                  key={notif.id || idx}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '0.85rem',
                    padding: '0.85rem 1rem',
                    backgroundColor: notif.read ? '#F8FAFC' : '#EFF6FF',
                    border: notif.read ? '1px solid #E2E8F0' : '1px solid #BFDBFE',
                    borderRadius: '10px'
                  }}
                >
                  <div style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    backgroundColor: isWarning ? '#FEF3C7' : isSuccess ? '#DCFCE7' : '#DBEAFE',
                    color: isWarning ? '#D97706' : isSuccess ? '#16A34A' : '#2563EB',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                    marginTop: '2px'
                  }}>
                    {isWarning ? <AlertTriangle size={16} /> : isSuccess ? <CheckCircle2 size={16} /> : <Package size={16} />}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '0.4rem' }}>
                      <strong style={{ fontSize: '0.88rem', color: 'var(--navy-primary)' }}>
                        {notif.title}
                      </strong>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span style={{ fontSize: '0.72rem', color: '#94A3B8' }}>{notif.time}</span>
                        <button
                          onClick={() => deleteNotification && deleteNotification(notif.id)}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#94A3B8',
                            cursor: 'pointer',
                            padding: '2px',
                            display: 'flex',
                            alignItems: 'center'
                          }}
                          title="Dismiss notification"
                          onMouseEnter={(e) => e.currentTarget.style.color = '#EF4444'}
                          onMouseLeave={(e) => e.currentTarget.style.color = '#94A3B8'}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                    <p style={{ fontSize: '0.82rem', color: '#475569', margin: '4px 0 0', lineHeight: 1.45 }}>
                      {notif.message}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* 3 Main Charts matching reference screenshot: Rental Trends, Revenue Overview, Inventory Status */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1.2fr 1.2fr 1fr',
        gap: '1.5rem',
        alignItems: 'stretch'
      }} className="admin-charts-grid">
        
        {/* Rental Trends Chart */}
        <div className="app-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)' }}>
              Rental Trends
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#64748B' }}>Past 6 Months</span>
          </div>
          <RentalTrendsChart data={charts.rental_trends} />
        </div>

        {/* Revenue Overview Chart */}
        <div className="app-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)' }}>
              Revenue Overview
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#00C4FF', fontWeight: 600 }}>Gross Settlement</span>
          </div>
          <RevenueOverviewChart data={charts.revenue_overview} />
        </div>

        {/* Inventory Status Donut Chart */}
        <div className="app-card" style={{ padding: '1.5rem', display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)' }}>
              Inventory Status
            </h3>
            <span style={{ fontSize: '0.75rem', color: '#10B981', fontWeight: 600 }}>Active Fleet</span>
          </div>
          <InventoryStatusChart data={charts.inventory_status} />
        </div>

      </div>

      {/* Category Performance Breakdown Table */}
      <div className="app-card" style={{ padding: '1.5rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
          <div>
            <h3 style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--navy-primary)' }}>
              Category Fleet Performance
            </h3>
            <p style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '2px' }}>
              Stock allocation and active utilization breakdown by category.
            </p>
          </div>
          <Link to="/admin/ai-insights" className="btn btn-ai btn-sm" style={{ textDecoration: 'none' }}>
            <Sparkles size={14} /> AI Demand Forecast
          </Link>
        </div>

        <div className="table-responsive">
          <table className="app-table">
            <thead>
              <tr>
                <th>Category Name</th>
                <th>Total Stock</th>
                <th>Rentals Generated</th>
                <th>Utilization Rate</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {(charts.category_breakdown || []).map((cat, idx) => (
                <tr key={idx}>
                  <td><strong style={{ color: 'var(--navy-primary)' }}>{cat.category}</strong></td>
                  <td>{cat.total_stock} units</td>
                  <td>{cat.rentals_count} bookings</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <div style={{ width: '80px', height: '6px', backgroundColor: '#E2E8F0', borderRadius: '3px', overflow: 'hidden' }}>
                        <div style={{ width: cat.utilization_rate, height: '100%', backgroundColor: 'var(--blue-primary)' }} />
                      </div>
                      <span style={{ fontWeight: 600, fontSize: '0.82rem' }}>{cat.utilization_rate}</span>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-available">Healthy Flow</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <style>{`
        @media (max-width: 1100px) {
          .admin-charts-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>
    </div>
  );
};

export default AdminDashboard;

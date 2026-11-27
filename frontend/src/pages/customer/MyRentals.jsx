import React, { useState, useEffect, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { rentalsApi } from '../../services/api';
import StatusBadge from '../../components/common/StatusBadge';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import CustomerServiceVisits from '../../components/customer/CustomerServiceVisits';
import ScheduleMaintenanceModal from '../../components/customer/ScheduleMaintenanceModal';
import { Package, Calendar, Clock, ArrowRight, Eye, RotateCcw, Wrench, Search, X } from 'lucide-react';

const MyRentals = () => {
  const [rentals, setRentals] = useState([]);
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [bookingModalRental, setBookingModalRental] = useState(null);
  const [visitsKey, setVisitsKey] = useState(0);

  useEffect(() => {
    if (activeTab === 'service_visits') {
      return;
    }
    setLoading(true);
    rentalsApi.getRentals({ tab: activeTab !== 'all' ? activeTab : undefined })
      .then((res) => {
        setRentals(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [activeTab]);

  const activeRentals = rentals.filter((r) => ['active', 'payment_completed', 'dispatched'].includes(r.status));

  const filteredRentals = useMemo(() => {
    if (!searchQuery.trim()) return rentals;
    const q = searchQuery.toLowerCase().trim();
    return rentals.filter((r) => {
      const applianceName = r.appliance?.name?.toLowerCase() || '';
      const categoryName = r.appliance?.category?.name?.toLowerCase() || '';
      const rentalId = r.rental_id?.toLowerCase() || '';
      const address = r.delivery_address?.toLowerCase() || '';
      const city = r.delivery_city?.toLowerCase() || '';
      const status = r.status?.toLowerCase() || '';
      return (
        applianceName.includes(q) ||
        categoryName.includes(q) ||
        rentalId.includes(q) ||
        address.includes(q) ||
        city.includes(q) ||
        status.includes(q)
      );
    });
  }, [rentals, searchQuery]);

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '80vh', padding: '2rem 0 4rem' }}>
      <div className="container-custom">
        
        {/* Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              CUSTOMER PORTAL
            </div>
            <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '2px' }}>
              My Rentals
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '2px' }}>
              Manage and track all your active, past, and requested household appliance leases.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem' }}>
            {activeRentals.length > 0 && (
              <button 
                type="button" 
                className="btn btn-secondary" 
                onClick={() => setBookingModalRental(activeRentals[0])}
                style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              >
                <Wrench size={16} /> Book Service Visit
              </button>
            )}
            <Link to="/appliances" className="btn btn-primary" style={{ textDecoration: 'none' }}>
              + Rent Another Appliance
            </Link>
          </div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', borderBottom: '1px solid var(--border-light)', paddingBottom: '0.5rem', overflowX: 'auto' }}>
          {[
            { id: 'all', label: 'All Rentals' },
            { id: 'active', label: 'Active' },
            { id: 'service_visits', label: 'Service Requests / Maintenance' },
            { id: 'pending', label: 'Pending' },
            { id: 'returned', label: 'Returned' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                padding: '0.55rem 1.15rem',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: activeTab === tab.id ? 'var(--blue-primary)' : 'transparent',
                color: activeTab === tab.id ? '#FFFFFF' : '#64748B',
                fontWeight: 600,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all var(--transition-fast)',
                whiteSpace: 'nowrap'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search Bar for Rentals */}
        {activeTab !== 'service_visits' && rentals.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            marginBottom: '1.25rem',
            backgroundColor: '#FFFFFF',
            padding: '0.75rem 1.25rem',
            borderRadius: '12px',
            border: '1px solid var(--border-light)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
            flexWrap: 'wrap'
          }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                placeholder="Search rentals by appliance name, rental ID, address..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="form-control"
                style={{
                  paddingLeft: '2.4rem',
                  fontSize: '0.88rem',
                  backgroundColor: '#F8FAFC'
                }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'none',
                    border: 'none',
                    color: '#94A3B8',
                    cursor: 'pointer',
                    padding: 0
                  }}
                  title="Clear search"
                >
                  <X size={15} />
                </button>
              )}
            </div>
            <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>
              Showing {filteredRentals.length} of {rentals.length} rentals
            </div>
          </div>
        )}

        {/* Content */}
        {activeTab === 'service_visits' ? (
          <CustomerServiceVisits
            key={visitsKey}
            onOpenBookModal={activeRentals.length > 0 ? () => setBookingModalRental(activeRentals[0]) : null}
          />
        ) : loading ? (
          <SkeletonLoader count={3} height="140px" />
        ) : rentals.length === 0 ? (
          <div className="app-card" style={{ padding: '4rem 2rem', textAlign: 'center' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#F1F5F9', color: '#94A3B8', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <Package size={28} />
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.35rem' }}>
              No Rentals in this Section
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              You don't have any rental bookings under the selected filter.
            </p>
            <Link to="/appliances" className="btn btn-primary btn-sm">
              Browse Appliances Catalog
            </Link>
          </div>
        ) : filteredRentals.length === 0 ? (
          <div className="app-card" style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
            <div style={{ width: '52px', height: '52px', borderRadius: '50%', backgroundColor: '#FEF2F2', color: '#EF4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <Search size={24} />
            </div>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.35rem' }}>
              No Rentals Found
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              No rental bookings match your search term "{searchQuery}".
            </p>
            <button type="button" onClick={() => setSearchQuery('')} className="btn btn-outline btn-sm">
              Clear Search Filter
            </button>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            {filteredRentals.map((rental) => (
              <div
                key={rental.id}
                className="app-card"
                style={{
                  padding: '1.5rem',
                  display: 'grid',
                  gridTemplateColumns: '90px 1.5fr 1fr 1fr auto',
                  gap: '1.5rem',
                  alignItems: 'center'
                }}
              >
                {/* Appliance Image */}
                <div style={{
                  height: '80px',
                  backgroundColor: '#F8FAFC',
                  borderRadius: '8px',
                  border: '1px solid var(--border-light)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: '0.35rem'
                }}>
                  <img
                    src={rental.appliance_details?.image_url}
                    alt={rental.appliance_details?.name}
                    style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                  />
                </div>

                {/* Details */}
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase' }}>
                    {rental.rental_id}
                  </div>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--navy-primary)', marginTop: '2px', marginBottom: '4px' }}>
                    {rental.appliance_details?.name}
                  </h3>
                  <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                    Category: {rental.appliance_details?.category_name}
                  </div>
                </div>

                {/* Period & Rate */}
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', fontWeight: 600 }}>Lease Period</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--navy-primary)', marginTop: '2px' }}>
                    {rental.start_date} → {rental.end_date}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                    {rental.duration_months} Month(s) @ ₹{parseInt(rental.monthly_rate).toLocaleString()}/mo
                  </div>
                </div>

                {/* Status & Amount */}
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', fontWeight: 600 }}>Status & Paid</div>
                  <div style={{ marginTop: '3px', marginBottom: '4px' }}>
                    <StatusBadge status={rental.status} />
                  </div>
                  <div style={{ fontSize: '0.9rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
                    Total: ₹{parseFloat(rental.total_amount).toLocaleString()}
                  </div>
                </div>

                {/* Actions */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <Link
                    to={`/dashboard/rentals/${rental.id}`}
                    className="btn btn-primary btn-sm"
                    style={{ textDecoration: 'none', justifyContent: 'center' }}
                  >
                    <Eye size={14} /> Track Timeline
                  </Link>
                  <Link
                    to={`/appliances/${rental.appliance}`}
                    className="btn btn-secondary btn-sm"
                    style={{ textDecoration: 'none', justifyContent: 'center' }}
                  >
                    View Specs
                  </Link>
                </div>

              </div>
            ))}
          </div>
        )}

      </div>

      {bookingModalRental && (
        <ScheduleMaintenanceModal
          rental={bookingModalRental}
          isOpen={Boolean(bookingModalRental)}
          onClose={() => setBookingModalRental(null)}
          onSuccess={() => {
            setBookingModalRental(null);
            setVisitsKey((k) => k + 1);
            setActiveTab('service_visits');
          }}
        />
      )}
    </div>
  );
};

export default MyRentals;

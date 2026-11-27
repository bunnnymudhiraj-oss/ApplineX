import React, { useState } from 'react';
import { 
  X, 
  Wrench, 
  Truck, 
  Calendar, 
  Clock, 
  CheckCircle2, 
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';
import { serviceVisitsApi } from '../../services/api';

const ScheduleMaintenanceModal = ({ rental, isOpen, onClose, onSuccess }) => {
  const { addToast, addNotification, notifyAdmin, fetchDbNotifications } = useNotification();
  const [serviceType, setServiceType] = useState('repair');
  const [selectedDate, setSelectedDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 2);
    return d.toISOString().split('T')[0];
  });
  const [selectedSlot, setSelectedSlot] = useState('10:00 AM - 01:00 PM');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!isOpen || !rental) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');

    try {
      const payload = {
        rental_id: rental.id || rental.rental_id,
        service_type: serviceType,
        appointment_date: selectedDate,
        time_slot: selectedSlot,
        issue_description: notes.trim() || `Customer requested ${serviceType} visit for ${rental.appliance?.name || 'appliance'}.`,
        priority: serviceType === 'repair' ? 'high' : 'medium',
        service_address: rental.delivery_address,
        customer_phone: rental.delivery_phone
      };

      const res = await serviceVisitsApi.createVisit(payload);

      setSubmitting(false);
      addToast(`Service visit booked successfully! Reference: ${res.data.booking_reference}. Initial status: Awaiting Assignment.`, 'success');
      addNotification('Service Visit Booked 📅', `Technician visit scheduled for ${selectedDate} (${selectedSlot}). Ref: ${res.data.booking_reference}`, 'success');
      
      if (notifyAdmin) {
        notifyAdmin(
          'New Service Visit Booked 🔧',
          `Customer scheduled ${serviceType} visit for Rental #${rental.rental_id} (${res.data.booking_reference}) on ${selectedDate} (${selectedSlot}).`,
          'info'
        );
      }
      
      if (fetchDbNotifications) {
        fetchDbNotifications();
      }

      if (onSuccess) {
        onSuccess(res.data);
      }
      onClose();
    } catch (err) {
      setSubmitting(false);
      const msg = err.response?.data?.error || err.response?.data?.detail || 'Failed to book service visit. Please check the date and details.';
      setErrorMsg(msg);
      addToast(msg, 'error');
    }
  };


  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(5, 11, 20, 0.75)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.5rem',
        animation: 'fadeIn 0.2s ease-out'
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          maxWidth: '560px',
          width: '100%',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.3)',
          position: 'relative',
          padding: '2rem',
          maxHeight: '90vh',
          overflowY: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close button */}
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: '#F1F5F9',
            border: 'none',
            borderRadius: '50%',
            width: '36px',
            height: '36px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: '#64748B'
          }}
          aria-label="Close"
        >
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            backgroundColor: 'var(--blue-subtle)',
            color: 'var(--blue-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Wrench size={22} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
              Book Free Service & Relocation
            </h3>
            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
              Appliance: {rental.appliance_details?.name || rental.rental_id}
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Service Type Selection */}
          <div style={{ marginBottom: '1.5rem' }}>
            <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-primary)', display: 'block', marginBottom: '0.5rem' }}>
              Select Service Type:
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '0.5rem' }}>
              {[
                { id: 'routine', label: 'Routine Checkup', icon: Wrench, sub: '₹0 Free' },
                { id: 'relocation', label: 'Relocation', icon: Truck, sub: '₹0 Free' },
                { id: 'repair', label: 'Inspection / Fix', icon: ShieldCheck, sub: '₹0 Free' },
              ].map((type) => {
                const Icon = type.icon;
                const isSelected = serviceType === type.id;
                return (
                  <button
                    key={type.id}
                    type="button"
                    onClick={() => setServiceType(type.id)}
                    style={{
                      padding: '0.85rem 0.5rem',
                      borderRadius: '10px',
                      border: isSelected ? '2px solid var(--blue-primary)' : '1px solid var(--border-medium)',
                      backgroundColor: isSelected ? '#EFF6FF' : '#FFFFFF',
                      color: isSelected ? 'var(--blue-primary)' : '#475569',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.35rem',
                      cursor: 'pointer'
                    }}
                  >
                    <Icon size={18} />
                    <span style={{ fontSize: '0.78rem', fontWeight: 700 }}>{type.label}</span>
                    <span style={{ fontSize: '0.7rem', color: '#10B981', fontWeight: 800 }}>{type.sub}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Slot Selection */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
            <div>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Calendar size={14} /> Preferred Date:
              </label>
              <input
                type="date"
                className="form-control"
                value={selectedDate}
                min={new Date().toISOString().split('T')[0]}
                onChange={(e) => setSelectedDate(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Clock size={14} /> Time Window:
              </label>
              <select
                className="form-control"
                value={selectedSlot}
                onChange={(e) => setSelectedSlot(e.target.value)}
              >
                <option value="10:00 AM - 01:00 PM">10:00 AM - 01:00 PM (Morning Slot)</option>
                <option value="01:00 PM - 04:00 PM">01:00 PM - 04:00 PM (Afternoon Slot)</option>
                <option value="04:00 PM - 07:00 PM">04:00 PM - 07:00 PM (Evening Slot)</option>
                <option value="09:00 AM - 12:00 PM">09:00 AM - 12:00 PM (Early Slot)</option>
              </select>
            </div>
          </div>

          {errorMsg && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '0.75rem 1rem',
              backgroundColor: '#FEF2F2',
              border: '1px solid #FCA5A5',
              borderRadius: '8px',
              color: '#B91C1C',
              fontSize: '0.85rem',
              marginBottom: '1rem'
            }}>
              <AlertCircle size={16} />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Notes / Special instructions */}
          <div className="form-group">
            <label className="form-label">
              Special Instructions / Issue Description (Optional):
            </label>
            <textarea
              className="form-control"
              rows="3"
              placeholder="E.g., Please carry an extra power cord / Moving to 3rd floor..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {/* Zero Charge Banner */}
          <div style={{
            backgroundColor: '#ECFDF5',
            border: '1px solid #A7F3D0',
            borderRadius: '10px',
            padding: '0.85rem 1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            marginBottom: '1.5rem'
          }}>
            <CheckCircle2 size={20} color="#059669" />
            <div style={{ fontSize: '0.82rem', color: '#047857' }}>
              <strong>100% Free Guarantee:</strong> All doorstep maintenance, repairs, and relocation assistance are free of charge for active ApplineX subscribers.
            </div>
          </div>

          {/* Submit button */}
          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} className="btn btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="btn btn-primary">
              {submitting ? 'Booking Technician...' : 'Confirm Free Appointment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default ScheduleMaintenanceModal;

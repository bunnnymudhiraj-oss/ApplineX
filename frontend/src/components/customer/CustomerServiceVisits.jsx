import React, { useState, useEffect } from 'react';
import { serviceVisitsApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import { 
  Wrench, 
  Calendar, 
  Clock, 
  MapPin, 
  Phone, 
  User, 
  CheckCircle2, 
  AlertCircle, 
  RotateCcw, 
  X, 
  Truck, 
  HelpCircle,
  ChevronRight,
  ShieldCheck,
  FileText
} from 'lucide-react';

const STATUS_CONFIG = {
  BOOKED: { label: 'Booked', color: '#64748B', bg: '#F1F5F9', step: 1 },
  AWAITING_ASSIGNMENT: { label: 'Awaiting Assignment', color: '#D97706', bg: '#FEF3C7', step: 1 },
  ASSIGNED: { label: 'Technician Assigned', color: '#2563EB', bg: '#EFF6FF', step: 2 },
  ACCEPTED: { label: 'Accepted by Technician', color: '#4F46E5', bg: '#EEF2FF', step: 3 },
  ON_THE_WAY: { label: 'Technician On The Way', color: '#0284C7', bg: '#E0F2FE', step: 4 },
  IN_PROGRESS: { label: 'Service In Progress', color: '#D97706', bg: '#FEF3C7', step: 5 },
  COMPLETED: { label: 'Completed', color: '#16A34A', bg: '#DCFCE7', step: 6 },
  RESCHEDULED: { label: 'Rescheduled', color: '#7C3AED', bg: '#F5F3FF', step: 1 },
  CANCELLED: { label: 'Cancelled', color: '#DC2626', bg: '#FEE2E2', step: 0 },
  UNABLE_TO_COMPLETE: { label: 'Unable to Complete', color: '#DC2626', bg: '#FEE2E2', step: 5 },
};

const STEPS = [
  { key: 'AWAITING_ASSIGNMENT', title: 'Booked / Dispatch' },
  { key: 'ASSIGNED', title: 'Tech Assigned' },
  { key: 'ACCEPTED', title: 'Accepted' },
  { key: 'ON_THE_WAY', title: 'On the Way' },
  { key: 'IN_PROGRESS', title: 'In Progress' },
  { key: 'COMPLETED', title: 'Completed' },
];

export const CustomerServiceVisits = ({ rentalId, rental, onOpenBookModal }) => {
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [rescheduleModal, setRescheduleModal] = useState(null);
  const [cancelModal, setCancelModal] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlot, setRescheduleSlot] = useState('10:00 AM - 01:00 PM');
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [cancelReason, setCancelReason] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const { addToast, fetchDbNotifications } = useNotification();

  const fetchVisits = async () => {
    setLoading(true);
    try {
      const params = {};
      if (rentalId) params.rental_id = rentalId;
      const res = await serviceVisitsApi.getVisits(params);
      setVisits(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVisits();
  }, [rentalId]);

  const handleRescheduleSubmit = async (e) => {
    e.preventDefault();
    if (!rescheduleModal) return;
    setActionLoading(true);
    try {
      await serviceVisitsApi.updateStatus(rescheduleModal.id, {
        status: 'RESCHEDULED',
        appointment_date: rescheduleDate,
        time_slot: rescheduleSlot,
        reschedule_reason: rescheduleReason
      });
      addToast(`Visit #${rescheduleModal.booking_reference} successfully rescheduled to ${rescheduleDate} (${rescheduleSlot}).`, 'success');
      setRescheduleModal(null);
      setRescheduleReason('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchVisits();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to reschedule visit.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const handleCancelSubmit = async (e) => {
    e.preventDefault();
    if (!cancelModal) return;
    setActionLoading(true);
    try {
      await serviceVisitsApi.updateStatus(cancelModal.id, {
        status: 'CANCELLED',
        cancellation_reason: cancelReason || 'Cancelled by customer'
      });
      addToast(`Visit #${cancelModal.booking_reference} has been cancelled.`, 'info');
      setCancelModal(null);
      setCancelReason('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchVisits();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to cancel appointment.', 'error');
    } finally {
      setActionLoading(false);
    }
  };

  const getStepProgress = (currentStatus) => {
    const config = STATUS_CONFIG[currentStatus] || { step: 1 };
    return config.step;
  };

  return (
    <div style={{ marginTop: '1.5rem' }}>
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        marginBottom: '1.25rem',
        flexWrap: 'wrap',
        gap: '0.75rem'
      }}>
        <div>
          <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
            Service Requests & Maintenance Visits
          </h3>
          <p style={{ fontSize: '0.85rem', color: '#64748B', margin: '2px 0 0' }}>
            ₹0 Doorstep maintenance, diagnostics, and repairs by certified ApplineX engineers.
          </p>
        </div>

        {onOpenBookModal && (
          <button 
            type="button" 
            className="btn btn-primary btn-sm"
            onClick={onOpenBookModal}
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <Wrench size={15} /> Book Service Visit
          </button>
        )}
      </div>

      {loading ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B' }}>
          Loading service visits...
        </div>
      ) : visits.length === 0 ? (
        <div style={{ 
          padding: '2.5rem', 
          backgroundColor: '#FFFFFF', 
          borderRadius: '12px', 
          border: '1px solid var(--border-light)',
          textAlign: 'center' 
        }}>
          <Wrench size={36} color="#94A3B8" style={{ margin: '0 auto 0.75rem' }} />
          <h4 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.25rem' }}>
            No Service Visits Scheduled
          </h4>
          <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
            Need inspection, deep filter cleaning, or repairs? Schedule a doorstep visit at ₹0 extra charge.
          </p>
          {onOpenBookModal && (
            <button 
              type="button" 
              className="btn btn-primary btn-sm"
              onClick={onOpenBookModal}
            >
              Book Service Visit Now
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {visits.map((visit) => {
            const statusConfig = STATUS_CONFIG[visit.status] || STATUS_CONFIG.AWAITING_ASSIGNMENT;
            const currentStep = getStepProgress(visit.status);
            const canModify = !['IN_PROGRESS', 'COMPLETED', 'CANCELLED'].includes(visit.status);

            return (
              <div 
                key={visit.id}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '14px',
                  border: '1px solid var(--border-light)',
                  boxShadow: '0 4px 15px rgba(0,0,0,0.03)',
                  overflow: 'hidden'
                }}
              >
                {/* Header Strip */}
                <div style={{
                  padding: '1rem 1.25rem',
                  backgroundColor: '#F8FAFC',
                  borderBottom: '1px solid var(--border-light)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ 
                        fontFamily: 'monospace', 
                        fontWeight: 800, 
                        color: 'var(--navy-primary)',
                        fontSize: '0.95rem' 
                      }}>
                        {visit.booking_reference}
                      </span>
                      <span style={{
                        padding: '3px 10px',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 700,
                        backgroundColor: statusConfig.bg,
                        color: statusConfig.color
                      }}>
                        {statusConfig.label}
                      </span>
                      <span style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        padding: '2px 8px',
                        borderRadius: '4px',
                        backgroundColor: visit.priority === 'urgent' || visit.priority === 'high' ? '#FEE2E2' : '#EFF6FF',
                        color: visit.priority === 'urgent' || visit.priority === 'high' ? '#DC2626' : '#2563EB',
                        textTransform: 'uppercase'
                      }}>
                        {visit.priority} Priority
                      </span>
                    </div>
                    <div style={{ fontSize: '0.8rem', color: '#64748B', marginTop: '3px' }}>
                      Appliance: <strong>{visit.appliance_name}</strong> • Rental ID: <strong>{visit.rental_id}</strong>
                    </div>
                  </div>

                  {canModify && (
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleModal(visit);
                          setRescheduleDate(visit.appointment_date);
                          setRescheduleSlot(visit.time_slot);
                        }}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid var(--border-medium)',
                          backgroundColor: '#FFFFFF',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#475569',
                          cursor: 'pointer'
                        }}
                      >
                        Reschedule
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelModal(visit)}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: '6px',
                          border: '1px solid #FECACA',
                          backgroundColor: '#FEF2F2',
                          fontSize: '0.78rem',
                          fontWeight: 600,
                          color: '#DC2626',
                          cursor: 'pointer'
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>

                {/* Body Details */}
                <div style={{ padding: '1.25rem' }}>
                  
                  {/* Progress Stepper (if not cancelled) */}
                  {visit.status !== 'CANCELLED' && (
                    <div style={{ marginBottom: '1.5rem' }}>
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        position: 'relative',
                        margin: '0.5rem 0 1rem'
                      }}>
                        {/* Connecting line */}
                        <div style={{
                          position: 'absolute',
                          top: '12px',
                          left: '20px',
                          right: '20px',
                          height: '3px',
                          backgroundColor: '#E2E8F0',
                          zIndex: 1
                        }} />
                        <div style={{
                          position: 'absolute',
                          top: '12px',
                          left: '20px',
                          width: `${Math.min(100, Math.max(0, ((currentStep - 1) / (STEPS.length - 1)) * 100))}%`,
                          height: '3px',
                          backgroundColor: '#2563EB',
                          zIndex: 2,
                          transition: 'width 0.3s ease'
                        }} />

                        {STEPS.map((s, idx) => {
                          const stepIdx = idx + 1;
                          const isDone = currentStep >= stepIdx;
                          const isCurrent = currentStep === stepIdx;

                          return (
                            <div key={s.key} style={{ zIndex: 3, textAlign: 'center', width: '70px' }}>
                              <div style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                backgroundColor: isDone ? '#2563EB' : '#FFFFFF',
                                border: isDone ? '2px solid #2563EB' : '2px solid #CBD5E1',
                                color: isDone ? '#FFFFFF' : '#64748B',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontSize: '0.75rem',
                                fontWeight: 800,
                                margin: '0 auto 4px'
                              }}>
                                {isDone ? '✓' : stepIdx}
                              </div>
                              <span style={{ 
                                fontSize: '0.72rem', 
                                fontWeight: isCurrent ? 800 : 600,
                                color: isCurrent ? '#1E40AF' : isDone ? '#334155' : '#94A3B8'
                              }}>
                                {s.title}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Visit Attributes Grid */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '1rem',
                    marginBottom: '1rem'
                  }}>
                    {/* Appointment Slot Card */}
                    <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                        Appointment Time
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', color: 'var(--navy-primary)', fontWeight: 700, fontSize: '0.9rem' }}>
                        <Calendar size={15} color="#2563EB" /> {visit.appointment_date}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px', color: '#475569', fontSize: '0.85rem' }}>
                        <Clock size={15} color="#2563EB" /> {visit.time_slot}
                      </div>
                    </div>

                    {/* Service Address Card */}
                    <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                        Service Address
                      </div>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginTop: '4px', color: '#334155', fontSize: '0.85rem', lineHeight: 1.4 }}>
                        <MapPin size={15} color="#2563EB" style={{ marginTop: '2px', flexShrink: 0 }} />
                        <span>{visit.service_address}</span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', color: '#64748B', fontSize: '0.8rem' }}>
                        <Phone size={13} /> {visit.customer_phone}
                      </div>
                    </div>

                    {/* Technician Assigned Card */}
                    <div style={{ 
                      padding: '0.85rem', 
                      backgroundColor: visit.assigned_technician ? '#EFF6FF' : '#FFFBEB', 
                      borderRadius: '10px',
                      border: visit.assigned_technician ? '1px solid #BFDBFE' : '1px solid #FDE68A'
                    }}>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: visit.assigned_technician ? '#1D4ED8' : '#B45309', textTransform: 'uppercase' }}>
                        Assigned Technician
                      </div>
                      {visit.assigned_technician ? (
                        <div style={{ marginTop: '4px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, fontSize: '0.92rem', color: '#1E3A8A' }}>
                            <ShieldCheck size={16} color="#2563EB" /> {visit.technician_name}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.82rem', color: '#1D4ED8', marginTop: '2px' }}>
                            <Phone size={13} /> <strong>{visit.technician_phone || 'Verified Direct Line'}</strong>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#3B82F6', marginTop: '2px' }}>
                            {visit.technician_email}
                          </div>
                        </div>
                      ) : (
                        <div style={{ marginTop: '4px', fontSize: '0.82rem', color: '#92400E' }}>
                          <div style={{ fontWeight: 700 }}>Awaiting Technician Assignment</div>
                          <div style={{ fontSize: '0.75rem', marginTop: '2px', color: '#B45309' }}>
                            Our dispatch hub is assigning an expert engineer for your slot.
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Reported Issue */}
                  <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px', fontSize: '0.85rem', marginBottom: '0.75rem' }}>
                    <strong style={{ color: '#334155' }}>Reported Problem: </strong>
                    <span style={{ color: '#475569' }}>{visit.issue_description}</span>
                  </div>

                  {/* Technician Completion Work Notes (if completed) */}
                  {visit.status === 'COMPLETED' && visit.completion_notes && (
                    <div style={{
                      padding: '1rem',
                      backgroundColor: '#F0FDF4',
                      border: '1px solid #BBF7D0',
                      borderRadius: '10px',
                      marginTop: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#166534', fontSize: '0.88rem', marginBottom: '4px' }}>
                        <CheckCircle2 size={16} /> Technician Work Notes & Resolution:
                      </div>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#15803D', lineHeight: 1.5 }}>
                        {visit.completion_notes}
                      </p>
                      {visit.completed_at && (
                        <div style={{ fontSize: '0.75rem', color: '#166534', marginTop: '6px' }}>
                          Completed on: {new Date(visit.completed_at).toLocaleString()}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Unable to complete warning */}
                  {visit.status === 'UNABLE_TO_COMPLETE' && (
                    <div style={{
                      padding: '1rem',
                      backgroundColor: '#FEF2F2',
                      border: '1px solid #FECACA',
                      borderRadius: '10px',
                      marginTop: '0.75rem'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: '#991B1B', fontSize: '0.88rem', marginBottom: '4px' }}>
                        <AlertCircle size={16} /> Visit Incomplete Reason:
                      </div>
                      <p style={{ margin: 0, fontSize: '0.85rem', color: '#B91C1C', lineHeight: 1.5 }}>
                        {visit.unable_to_complete_reason || 'Parts required or customer unavailable.'}
                      </p>
                      {visit.follow_up_required && (
                        <div style={{ fontSize: '0.78rem', color: '#991B1B', fontWeight: 700, marginTop: '4px' }}>
                          Follow-up visit required: Our central customer support team will contact you shortly.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Cancellation reason */}
                  {visit.status === 'CANCELLED' && visit.cancellation_reason && (
                    <div style={{
                      padding: '0.75rem 1rem',
                      backgroundColor: '#F8FAFC',
                      borderRadius: '8px',
                      borderLeft: '4px solid #DC2626',
                      fontSize: '0.82rem',
                      color: '#475569',
                      marginTop: '0.5rem'
                    }}>
                      <strong>Cancellation Reason: </strong>{visit.cancellation_reason}
                    </div>
                  )}

                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', maxWidth: '480px', width: '100%', padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
                Reschedule Service Visit
              </h3>
              <button 
                type="button" 
                onClick={() => setRescheduleModal(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>
            
            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking Ref: <strong>{rescheduleModal.booking_reference}</strong> ({rescheduleModal.appliance_name})
            </p>

            <form onSubmit={handleRescheduleSubmit}>
              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">New Appointment Date:</label>
                <input 
                  type="date" 
                  className="form-control"
                  min={new Date().toISOString().split('T')[0]}
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  required
                />
              </div>

              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">New Time Slot:</label>
                <select 
                  className="form-control"
                  value={rescheduleSlot}
                  onChange={(e) => setRescheduleSlot(e.target.value)}
                  required
                >
                  <option value="10:00 AM - 01:00 PM">10:00 AM - 01:00 PM</option>
                  <option value="01:00 PM - 04:00 PM">01:00 PM - 04:00 PM</option>
                  <option value="04:00 PM - 07:00 PM">04:00 PM - 07:00 PM</option>
                  <option value="09:00 AM - 12:00 PM">09:00 AM - 12:00 PM</option>
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Reason for Rescheduling:</label>
                <textarea 
                  className="form-control"
                  rows="2"
                  placeholder="E.g., Out of station / Prefer weekend slot..."
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setRescheduleModal(null)}
                  disabled={actionLoading}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Updating...' : 'Confirm Reschedule'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Modal */}
      {cancelModal && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '14px', maxWidth: '440px', width: '100%', padding: '1.75rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: '#DC2626', margin: 0 }}>
                Cancel Service Visit
              </h3>
              <button 
                type="button" 
                onClick={() => setCancelModal(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>
            
            <p style={{ fontSize: '0.85rem', color: '#475569', marginBottom: '1.25rem' }}>
              Are you sure you want to cancel service visit <strong>#{cancelModal.booking_reference}</strong>? You can book another appointment anytime.
            </p>

            <form onSubmit={handleCancelSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Reason for Cancellation:</label>
                <textarea 
                  className="form-control"
                  rows="2"
                  placeholder="E.g., Problem solved automatically / Not available..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setCancelModal(null)}
                  disabled={actionLoading}
                >
                  Keep Appointment
                </button>
                <button 
                  type="submit" 
                  className="btn btn-danger"
                  style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
                  disabled={actionLoading}
                >
                  {actionLoading ? 'Cancelling...' : 'Confirm Cancellation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default CustomerServiceVisits;

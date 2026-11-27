import React, { useState, useEffect, useMemo } from 'react';
import { serviceVisitsApi, dispatchApi } from '../../services/api';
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
  Filter, 
  Search, 
  ShieldCheck, 
  ChevronRight, 
  AlertTriangle,
  FileText,
  UserCheck,
  RefreshCw,
  Eye,
  Zap,
  ArrowRightLeft,
  Users,
  Timer,
  Package,
  Layers
} from 'lucide-react';

const STATUS_BADGES = {
  BOOKED: { label: 'Booked', color: '#64748B', bg: '#F1F5F9' },
  AWAITING_ASSIGNMENT: { label: 'Awaiting Assignment', color: '#D97706', bg: '#FEF3C7' },
  ASSIGNED: { label: 'Assigned', color: '#2563EB', bg: '#EFF6FF' },
  ACCEPTED: { label: 'Accepted by Tech', color: '#4F46E5', bg: '#EEF2FF' },
  ON_THE_WAY: { label: 'On The Way', color: '#0284C7', bg: '#E0F2FE' },
  IN_PROGRESS: { label: 'In Progress', color: '#D97706', bg: '#FEF3C7' },
  ON_HOLD: { label: 'On Hold (Parts/Follow-up)', color: '#DC2626', bg: '#FEE2E2' },
  COMPLETED: { label: 'Completed', color: '#16A34A', bg: '#DCFCE7' },
  RESCHEDULED: { label: 'Rescheduled', color: '#7C3AED', bg: '#F5F3FF' },
  CANCELLED: { label: 'Cancelled', color: '#DC2626', bg: '#FEE2E2' },
  UNABLE_TO_COMPLETE: { label: 'Unable to Complete', color: '#DC2626', bg: '#FEE2E2' },
};

const AdminServiceVisits = ({ isSupportView = false }) => {
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('');
  
  // Dispatch Overview metrics from real DB
  const [dispatchOverview, setDispatchOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [autoAssigning, setAutoAssigning] = useState(false);

  // Assign / Reassign Modal
  const [assignModalVisit, setAssignModalVisit] = useState(null);
  const [technicians, setTechnicians] = useState([]);
  const [loadingTechs, setLoadingTechs] = useState(false);
  const [selectedTechId, setSelectedTechId] = useState('');
  const [reassignReason, setReassignReason] = useState('');
  const [assigning, setAssigning] = useState(false);

  // Details Modal
  const [detailsModalVisit, setDetailsModalVisit] = useState(null);

  // Manage Status Modal
  const [manageStatusVisit, setManageStatusVisit] = useState(null);
  const [newStatus, setNewStatus] = useState('');
  const [statusNotes, setStatusNotes] = useState('');
  const [updatingStatus, setUpdatingStatus] = useState(false);

  const { addToast, fetchDbNotifications } = useNotification();

  const fetchVisits = async () => {
    setLoading(true);
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;
      if (dateFilter) params.date = dateFilter;
      if (search.trim()) params.search = search.trim();
      
      const res = await serviceVisitsApi.getVisits(params);
      setVisits(res.data || []);
    } catch (err) {
      console.error(err);
      addToast('Failed to fetch service visits.', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchOverview = async () => {
    setLoadingOverview(true);
    try {
      const res = await dispatchApi.getOverview();
      setDispatchOverview(res.data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingOverview(false);
    }
  };

  // Silent polling support
  const fetchVisitsSilent = async () => {
    try {
      const params = {};
      if (statusFilter !== 'all') params.status = statusFilter;
      if (priorityFilter !== 'all') params.priority = priorityFilter;
      if (dateFilter) params.date = dateFilter;
      if (search.trim()) params.search = search.trim();
      const res = await serviceVisitsApi.getVisits(params);
      setVisits(res.data || []);
      const ovRes = await dispatchApi.getOverview();
      setDispatchOverview(ovRes.data);
    } catch (err) {
      // silent background update
    }
  };

  useEffect(() => {
    fetchVisits();
    fetchOverview();
  }, [statusFilter, priorityFilter, dateFilter]);

  // Real-time synchronization interval for Admin Dispatch
  useEffect(() => {
    const interval = setInterval(() => {
      fetchVisitsSilent();
    }, 5000);
    return () => clearInterval(interval);
  }, [statusFilter, priorityFilter, dateFilter, search]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchVisits();
  };

  // Auto-Dispatch
  const handleAutoDispatch = async () => {
    setAutoAssigning(true);
    try {
      const res = await dispatchApi.autoAssign();
      addToast(res.data?.message || 'Auto-dispatch completed.', 'success');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchVisits();
      fetchOverview();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to auto-dispatch.', 'error');
    } finally {
      setAutoAssigning(false);
    }
  };

  // Open Assign / Reassign Modal
  const handleOpenAssignModal = async (visit) => {
    setAssignModalVisit(visit);
    setSelectedTechId(visit.assigned_technician || '');
    setReassignReason('');
    setLoadingTechs(true);
    try {
      const res = await serviceVisitsApi.getAvailableTechnicians({
        date: visit.appointment_date,
        time_slot: visit.time_slot,
        exclude_visit_id: visit.id
      });
      setTechnicians(res.data || []);
    } catch (err) {
      addToast('Failed to fetch technicians list.', 'error');
    } finally {
      setLoadingTechs(false);
    }
  };

  // Submit Technician Assignment / Reassignment
  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    if (!assignModalVisit || !selectedTechId) return;

    const isReassignment = Boolean(assignModalVisit.assigned_technician);
    if (isReassignment && !reassignReason.trim()) {
      addToast('A reason is mandatory when reassigning a service job.', 'error');
      return;
    }

    setAssigning(true);
    try {
      if (isReassignment) {
        await serviceVisitsApi.reassignTechnician(assignModalVisit.id, {
          new_technician_id: selectedTechId,
          reason: reassignReason.trim()
        });
        addToast(`Job #${assignModalVisit.booking_reference} reassigned successfully!`, 'success');
      } else {
        await serviceVisitsApi.assignTechnician(assignModalVisit.id, {
          technician_id: selectedTechId
        });
        addToast(`Technician assigned successfully to #${assignModalVisit.booking_reference}.`, 'success');
      }
      setAssignModalVisit(null);
      setSelectedTechId('');
      setReassignReason('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchVisits();
      fetchOverview();
    } catch (err) {
      const errMsg = err.response?.data?.error || 'Failed to complete assignment.';
      addToast(errMsg, 'error');
    } finally {
      setAssigning(false);
    }
  };

  // Submit Status Change
  const handleStatusUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!manageStatusVisit || !newStatus) return;

    setUpdatingStatus(true);
    try {
      await serviceVisitsApi.updateStatus(manageStatusVisit.id, {
        status: newStatus,
        notes: statusNotes,
        completion_notes: newStatus === 'COMPLETED' ? statusNotes : undefined,
        cancellation_reason: newStatus === 'CANCELLED' ? statusNotes : undefined,
        unable_to_complete_reason: newStatus === 'UNABLE_TO_COMPLETE' ? statusNotes : undefined,
      });
      addToast(`Visit #${manageStatusVisit.booking_reference} updated to ${newStatus}.`, 'success');
      setManageStatusVisit(null);
      setNewStatus('');
      setStatusNotes('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchVisits();
      fetchOverview();
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to update status.', 'error');
    } finally {
      setUpdatingStatus(false);
    }
  };

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Page Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            {isSupportView ? 'SUPPORT DESK • SERVICE QUEUE' : 'CENTRAL DISPATCH CONTROL'}
          </div>
          <h1 style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
            Technician Dispatch & Assignment Management
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '3px 0 0' }}>
            Concurrency-protected job allocation, real-time workload balancing, conflict prevention, and complete audit tracking.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={handleAutoDispatch}
            disabled={autoAssigning}
            className="btn btn-primary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#4F46E5', borderColor: '#4F46E5' }}
          >
            <Zap size={15} /> {autoAssigning ? 'Balancing & Dispatching...' : 'Auto-Dispatch Jobs'}
          </button>

          <button 
            type="button" 
            onClick={() => { fetchVisits(); fetchOverview(); }} 
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={15} /> Refresh Board
          </button>
        </div>
      </div>

      {/* DISPATCH OVERVIEW METRICS BOARD (12 Real Database Metrics) */}
      <div>
        <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--navy-primary)', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <Layers size={16} color="var(--blue-primary)" /> Dispatch Telemetry & Operational Health
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
          gap: '0.85rem'
        }}>
          {[
            { 
              label: 'Total Open Jobs', 
              val: dispatchOverview?.total_open_jobs ?? '...', 
              color: 'var(--blue-primary)', 
              bg: '#EFF6FF', 
              icon: Wrench,
              action: () => setStatusFilter('all')
            },
            { 
              label: 'Unassigned Pool', 
              val: dispatchOverview?.unassigned_jobs ?? '...', 
              color: '#D97706', 
              bg: '#FEF3C7', 
              icon: AlertCircle,
              action: () => setStatusFilter('AWAITING_ASSIGNMENT')
            },
            { 
              label: 'Awaiting Acceptance', 
              val: dispatchOverview?.awaiting_acceptance ?? '...', 
              color: '#2563EB', 
              bg: '#EFF6FF', 
              icon: Clock,
              action: () => setStatusFilter('ASSIGNED')
            },
            { 
              label: 'Assigned Active', 
              val: dispatchOverview?.assigned_jobs ?? '...', 
              color: '#4F46E5', 
              bg: '#EEF2FF', 
              icon: UserCheck,
              action: () => setStatusFilter('ACCEPTED')
            },
            { 
              label: 'In Progress Visits', 
              val: dispatchOverview?.in_progress_jobs ?? '...', 
              color: '#0284C7', 
              bg: '#E0F2FE', 
              icon: Truck,
              action: () => setStatusFilter('IN_PROGRESS')
            },
            { 
              label: 'Available Techs', 
              val: dispatchOverview?.available_technicians ?? '...', 
              color: '#16A34A', 
              bg: '#DCFCE7', 
              icon: Users,
              action: null
            },
            { 
              label: 'Techs On Active Jobs', 
              val: dispatchOverview?.technicians_on_active_jobs ?? '...', 
              color: '#7C3AED', 
              bg: '#F5F3FF', 
              icon: ShieldCheck,
              action: null
            },
            { 
              label: "Today's Schedule", 
              val: dispatchOverview?.today_visits ?? '...', 
              color: '#0891B2', 
              bg: '#ECFEFF', 
              icon: Calendar,
              action: () => setDateFilter(new Date().toISOString().split('T')[0])
            },
            { 
              label: 'SLA Breaches / Overdue', 
              val: dispatchOverview?.sla_breaches ?? '...', 
              color: '#DC2626', 
              bg: '#FEE2E2', 
              icon: Timer,
              action: () => setPriorityFilter('urgent')
            },
            { 
              label: 'Completed Visits', 
              val: dispatchOverview?.completed_jobs ?? '...', 
              color: '#16A34A', 
              bg: '#DCFCE7', 
              icon: CheckCircle2,
              action: () => setStatusFilter('COMPLETED')
            },
            { 
              label: 'Follow-Up Required', 
              val: dispatchOverview?.follow_up_jobs ?? '...', 
              color: '#EA580C', 
              bg: '#FFEDD5', 
              icon: AlertTriangle,
              action: () => setStatusFilter('UNABLE_TO_COMPLETE')
            },
            { 
              label: 'Awaiting Spare Parts', 
              val: dispatchOverview?.parts_requested_jobs ?? '...', 
              color: '#B45309', 
              bg: '#FEF3C7', 
              icon: Package,
              action: () => setStatusFilter('ON_HOLD')
            },
          ].map((m, i) => {
            const Icon = m.icon;
            return (
              <div 
                key={i} 
                className="app-card" 
                onClick={m.action ? m.action : undefined}
                style={{ 
                  padding: '1rem', 
                  display: 'flex', 
                  alignItems: 'center', 
                  gap: '0.75rem',
                  cursor: m.action ? 'pointer' : 'default',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  border: '1px solid var(--border-light)'
                }}
              >
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '8px',
                  backgroundColor: m.bg,
                  color: m.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Icon size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--navy-primary)', lineHeight: 1.1 }}>
                    {m.val}
                  </div>
                  <div style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748B', marginTop: '2px', whiteSpace: 'nowrap' }}>
                    {m.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Filters & Search Bar */}
      <div className="app-card" style={{ padding: '1.25rem' }}>
        <form onSubmit={handleSearchSubmit} style={{
          display: 'grid',
          gridTemplateColumns: '2fr 1.2fr 1fr 1fr auto',
          gap: '1rem',
          alignItems: 'center'
        }}>
          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              className="form-control"
              placeholder="Search reference, customer, rental ID, appliance..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: '2.25rem' }}
            />
          </div>

          {/* Status Filter */}
          <div>
            <select 
              className="form-control"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="AWAITING_ASSIGNMENT">Awaiting Assignment</option>
              <option value="ASSIGNED">Technician Assigned</option>
              <option value="ACCEPTED">Accepted by Tech</option>
              <option value="ON_THE_WAY">On The Way</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="ON_HOLD">On Hold (Parts/Follow-up)</option>
              <option value="COMPLETED">Completed</option>
              <option value="RESCHEDULED">Rescheduled</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="UNABLE_TO_COMPLETE">Unable to Complete</option>
            </select>
          </div>

          {/* Priority Filter */}
          <div>
            <select
              className="form-control"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
            >
              <option value="all">All Priorities</option>
              <option value="low">Low Priority</option>
              <option value="medium">Medium Priority</option>
              <option value="high">High Priority</option>
              <option value="urgent">Urgent Priority</option>
            </select>
          </div>

          {/* Date Filter */}
          <div>
            <input
              type="date"
              className="form-control"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
            />
          </div>

          {/* Apply button */}
          <button type="submit" className="btn btn-primary" style={{ padding: '0.65rem 1.25rem' }}>
            Filter
          </button>
        </form>
      </div>

      {/* Main Table */}
      <div className="app-card" style={{ padding: '0', overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B' }}>
            Loading service visit records...
          </div>
        ) : visits.length === 0 ? (
          <div style={{ padding: '4rem 2rem', textAlign: 'center' }}>
            <Wrench size={40} color="#94A3B8" style={{ margin: '0 auto 1rem' }} />
            <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.35rem' }}>
              No Service Visits Found
            </h3>
            <p style={{ fontSize: '0.85rem', color: '#64748B' }}>
              No bookings match the selected filters or search criteria.
            </p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid var(--border-light)', color: '#475569', fontWeight: 700, fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '1rem' }}>Booking Ref</th>
                  <th style={{ padding: '1rem' }}>Customer & Rental</th>
                  <th style={{ padding: '1rem' }}>Appliance & Issue</th>
                  <th style={{ padding: '1rem' }}>Appointment Slot</th>
                  <th style={{ padding: '1rem' }}>Priority</th>
                  <th style={{ padding: '1rem' }}>Assigned Technician</th>
                  <th style={{ padding: '1rem' }}>Status</th>
                  <th style={{ padding: '1rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {visits.map((visit) => {
                  const badge = STATUS_BADGES[visit.status] || STATUS_BADGES.AWAITING_ASSIGNMENT;

                  return (
                    <tr 
                      key={visit.id} 
                      style={{ 
                        borderBottom: '1px solid var(--border-light)',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#F8FAFC'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      {/* Booking Ref */}
                      <td style={{ padding: '1rem' }}>
                        <div style={{ fontWeight: 800, color: 'var(--navy-primary)', fontFamily: 'monospace' }}>
                          {visit.booking_reference}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8', marginTop: '2px' }}>
                          {new Date(visit.created_at).toLocaleDateString()}
                        </div>
                      </td>

                      {/* Customer & Rental */}
                      <td style={{ padding: '1rem' }}>
                        <div style={{ fontWeight: 700, color: 'var(--navy-primary)' }}>
                          {visit.customer_name}
                        </div>
                        <div style={{ fontSize: '0.78rem', color: '#64748B' }}>
                          {visit.customer_email}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--blue-primary)', fontFamily: 'monospace', marginTop: '2px' }}>
                          Rental #{visit.rental_id}
                        </div>
                      </td>

                      {/* Appliance & Issue */}
                      <td style={{ padding: '1rem', maxWidth: '240px' }}>
                        <div style={{ fontWeight: 700, color: '#334155' }}>
                          {visit.appliance_name}
                        </div>
                        <div style={{
                          fontSize: '0.8rem',
                          color: '#64748B',
                          marginTop: '2px',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}>
                          {visit.issue_description}
                        </div>
                        {visit.parts_requested && (
                          <div style={{ fontSize: '0.72rem', color: '#DC2626', fontWeight: 700, marginTop: '2px' }}>
                            ⚙️ Parts Needed: {visit.parts_description}
                          </div>
                        )}
                        {visit.escalated && (
                          <div style={{ fontSize: '0.72rem', color: '#7C3AED', fontWeight: 700, marginTop: '2px' }}>
                            🚨 Escalated: {visit.escalation_reason}
                          </div>
                        )}
                      </td>

                      {/* Appointment Slot */}
                      <td style={{ padding: '1rem', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontWeight: 700, color: '#1E293B' }}>
                          <Calendar size={14} color="#2563EB" /> {visit.appointment_date}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                          <Clock size={13} /> {visit.time_slot}
                        </div>
                        {visit.sla_deadline && (
                          <div style={{ fontSize: '0.72rem', color: '#DC2626', fontWeight: 600, marginTop: '2px' }}>
                            SLA: {new Date(visit.sla_deadline).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        )}
                      </td>

                      {/* Priority */}
                      <td style={{ padding: '1rem' }}>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '4px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          backgroundColor: visit.priority === 'urgent' || visit.priority === 'high' ? '#FEE2E2' : '#EFF6FF',
                          color: visit.priority === 'urgent' || visit.priority === 'high' ? '#DC2626' : '#2563EB'
                        }}>
                          {visit.priority}
                        </span>
                      </td>

                      {/* Assigned Technician */}
                      <td style={{ padding: '1rem' }}>
                        {visit.assigned_technician ? (
                          <div>
                            <div style={{ fontWeight: 700, color: '#1E3A8A', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <ShieldCheck size={14} color="#2563EB" /> {visit.technician_name}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                              {visit.technician_phone || 'Verified Tech'}
                            </div>
                            {visit.reassignment_count > 0 && (
                              <div style={{ fontSize: '0.7rem', color: '#B45309', fontWeight: 600 }}>
                                Reassigned ({visit.reassignment_count}x)
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{
                            padding: '3px 8px',
                            borderRadius: '6px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: '#FEF3C7',
                            color: '#B45309'
                          }}>
                            Unassigned
                          </span>
                        )}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '1rem' }}>
                        <span style={{
                          padding: '4px 10px',
                          borderRadius: '999px',
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          backgroundColor: badge.bg,
                          color: badge.color
                        }}>
                          {badge.label}
                        </span>
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '1rem', textAlign: 'right' }}>
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => setDetailsModalVisit(visit)}
                            className="btn btn-secondary btn-sm"
                            title="View Dossier & Assignment History"
                            style={{ padding: '0.35rem 0.65rem' }}
                          >
                            <Eye size={14} /> Dossier
                          </button>

                          <button
                            type="button"
                            onClick={() => handleOpenAssignModal(visit)}
                            className="btn btn-primary btn-sm"
                            style={{ padding: '0.35rem 0.65rem', whiteSpace: 'nowrap' }}
                          >
                            {visit.assigned_technician ? (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <ArrowRightLeft size={13} /> Reassign
                              </span>
                            ) : (
                              'Assign Tech'
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setManageStatusVisit(visit);
                              setNewStatus(visit.status);
                            }}
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '0.35rem 0.65rem' }}
                          >
                            Status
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

      {/* ASSIGN / REASSIGN TECHNICIAN MODAL */}
      {assignModalVisit && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(5, 11, 20, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            maxWidth: '560px',
            width: '100%',
            padding: '2rem',
            boxShadow: '0 25px 50px rgba(0,0,0,0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
                  {assignModalVisit.assigned_technician ? 'Reassign Field Technician' : 'Assign Field Technician'}
                </h3>
                <div style={{ fontSize: '0.82rem', color: '#64748B', marginTop: '2px' }}>
                  Booking #{assignModalVisit.booking_reference} • {assignModalVisit.appliance_name}
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setAssignModalVisit(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Appointment Slot Details Callout */}
            <div style={{
              padding: '1rem',
              backgroundColor: '#EFF6FF',
              borderRadius: '10px',
              border: '1px solid #BFDBFE',
              marginBottom: '1.25rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center'
            }}>
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase' }}>
                  Scheduled Appointment Slot
                </div>
                <div style={{ fontWeight: 800, color: '#1E3A8A', fontSize: '0.95rem', marginTop: '2px' }}>
                  {assignModalVisit.appointment_date} • {assignModalVisit.time_slot}
                </div>
              </div>
              <span style={{
                fontSize: '0.75rem',
                fontWeight: 700,
                padding: '3px 8px',
                borderRadius: '999px',
                backgroundColor: '#DBEAFE',
                color: '#1D4ED8'
              }}>
                {assignModalVisit.priority.toUpperCase()}
              </span>
            </div>

            <form onSubmit={handleAssignSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-primary)', display: 'block', marginBottom: '0.5rem' }}>
                  Select Eligible Certified Technician:
                </label>

                {loadingTechs ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#64748B' }}>
                    Checking technician slot availability and active workload...
                  </div>
                ) : technicians.length === 0 ? (
                  <div style={{ padding: '1.5rem', textAlign: 'center', color: '#DC2626' }}>
                    No technician accounts found.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', maxHeight: '220px', overflowY: 'auto' }}>
                    {technicians.map((tech) => {
                      const isSelected = String(selectedTechId) === String(tech.id);
                      const isAvailable = tech.is_available;

                      return (
                        <div
                          key={tech.id}
                          onClick={() => {
                            if (isAvailable) setSelectedTechId(tech.id);
                          }}
                          style={{
                            padding: '0.85rem 1rem',
                            borderRadius: '10px',
                            border: isSelected 
                              ? '2px solid var(--blue-primary)' 
                              : isAvailable 
                                ? '1px solid var(--border-medium)' 
                                : '1px dashed #FECACA',
                            backgroundColor: isSelected 
                              ? '#EFF6FF' 
                              : isAvailable 
                                ? '#FFFFFF' 
                                : '#FEF2F2',
                            opacity: isAvailable ? 1 : 0.65,
                            cursor: isAvailable ? 'pointer' : 'not-allowed',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center'
                          }}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <UserCheck size={16} color={isAvailable ? '#2563EB' : '#94A3B8'} />
                              <strong style={{ fontSize: '0.92rem', color: isAvailable ? '#0F172A' : '#64748B' }}>
                                {tech.full_name}
                              </strong>
                              {isSelected && (
                                <span style={{ fontSize: '0.72rem', backgroundColor: '#2563EB', color: '#FFFFFF', padding: '1px 6px', borderRadius: '4px', fontWeight: 700 }}>
                                  SELECTED
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                              {tech.phone} • Active Workload: <strong>{tech.active_workload} active jobs</strong>
                            </div>
                            {!isAvailable && (
                              <div style={{ fontSize: '0.72rem', color: '#DC2626', fontWeight: 600, marginTop: '2px' }}>
                                ⚠️ Slot Conflict: {tech.conflict_reason || 'Already assigned to an appointment'}
                              </div>
                            )}
                          </div>

                          <div>
                            {isAvailable ? (
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16A34A', backgroundColor: '#DCFCE7', padding: '3px 8px', borderRadius: '999px' }}>
                                Available
                              </span>
                            ) : (
                              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#DC2626', backgroundColor: '#FEE2E2', padding: '3px 8px', borderRadius: '999px' }}>
                                Busy
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Mandatory Reassignment Reason Field if Reassigning */}
              {assignModalVisit.assigned_technician && (
                <div style={{ marginBottom: '1.25rem' }}>
                  <label className="form-label" style={{ fontWeight: 700, color: '#DC2626' }}>
                    Reassignment Reason (Mandatory Audit Trail):
                  </label>
                  <textarea
                    className="form-control"
                    rows="2"
                    placeholder="Specify why this job is being reassigned (e.g., Technician requested release, emergency coverage, skill mismatch)..."
                    value={reassignReason}
                    onChange={(e) => setReassignReason(e.target.value)}
                    required
                  />
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setAssignModalVisit(null)}
                  disabled={assigning}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={assigning || !selectedTechId || (assignModalVisit.assigned_technician && !reassignReason.trim())}
                >
                  {assigning ? 'Confirming Assignment...' : (assignModalVisit.assigned_technician ? 'Confirm Reassignment' : 'Confirm Technician Assignment')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DETAILS, ASSIGNMENT HISTORY & DOSSIER MODAL */}
      {detailsModalVisit && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(5, 11, 20, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}>
          <div style={{
            backgroundColor: '#FFFFFF',
            borderRadius: '16px',
            maxWidth: '720px',
            width: '100%',
            maxHeight: '88vh',
            overflowY: 'auto',
            padding: '2rem',
            boxShadow: '0 25px 50px rgba(0,0,0,0.25)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem' }}>
              <div>
                <span style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--blue-primary)', fontSize: '0.85rem' }}>
                  #{detailsModalVisit.booking_reference}
                </span>
                <h3 style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                  Service Visit Dossier & Audit Trail
                </h3>
              </div>
              <button 
                type="button"
                onClick={() => setDetailsModalVisit(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Grid Attributes */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem', fontSize: '0.85rem' }}>
              <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px' }}>
                <span style={{ color: '#64748B' }}>Customer:</span>
                <div style={{ fontWeight: 700, color: 'var(--navy-primary)' }}>{detailsModalVisit.customer_name}</div>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>{detailsModalVisit.customer_email}</div>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Phone: {detailsModalVisit.customer_phone}</div>
              </div>

              <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px' }}>
                <span style={{ color: '#64748B' }}>Appliance & Rental:</span>
                <div style={{ fontWeight: 700, color: 'var(--navy-primary)' }}>{detailsModalVisit.appliance_name}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--blue-primary)', fontFamily: 'monospace' }}>
                  Rental ID: {detailsModalVisit.rental_id}
                </div>
                <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Category: {detailsModalVisit.category_name}</div>
              </div>

              <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px' }}>
                <span style={{ color: '#64748B' }}>Appointment Slot & SLA:</span>
                <div style={{ fontWeight: 700, color: '#0F172A' }}>{detailsModalVisit.appointment_date}</div>
                <div style={{ color: '#475569' }}>{detailsModalVisit.time_slot}</div>
                {detailsModalVisit.sla_deadline && (
                  <div style={{ color: '#DC2626', fontSize: '0.78rem', fontWeight: 600, marginTop: '2px' }}>
                    SLA Deadline: {new Date(detailsModalVisit.sla_deadline).toLocaleString()}
                  </div>
                )}
              </div>

              <div style={{ padding: '0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px' }}>
                <span style={{ color: '#64748B' }}>Responsible Technician:</span>
                <div style={{ fontWeight: 700, color: detailsModalVisit.assigned_technician ? '#1E3A8A' : '#D97706' }}>
                  {detailsModalVisit.technician_name || 'Awaiting Assignment'}
                </div>
                {detailsModalVisit.technician_phone && (
                  <div style={{ fontSize: '0.78rem', color: '#64748B' }}>Phone: {detailsModalVisit.technician_phone}</div>
                )}
                {detailsModalVisit.accepted_at && (
                  <div style={{ fontSize: '0.75rem', color: '#16A34A', fontWeight: 600, marginTop: '2px' }}>
                    Accepted: {new Date(detailsModalVisit.accepted_at).toLocaleString()}
                  </div>
                )}
              </div>
            </div>

            {/* Address & Issue */}
            <div style={{ marginBottom: '1.25rem', fontSize: '0.85rem' }}>
              <div style={{ fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Service Address:</div>
              <div style={{ padding: '0.75rem', backgroundColor: '#F8FAFC', borderRadius: '8px', color: '#475569' }}>
                {detailsModalVisit.service_address}
              </div>
            </div>

            <div style={{ marginBottom: '1.25rem', fontSize: '0.85rem' }}>
              <div style={{ fontWeight: 700, color: '#334155', marginBottom: '4px' }}>Reported Problem / Instructions:</div>
              <div style={{ padding: '0.75rem', backgroundColor: '#F8FAFC', borderRadius: '8px', color: '#475569' }}>
                {detailsModalVisit.issue_description}
              </div>
            </div>

            {/* Work Completion Notes */}
            {detailsModalVisit.completion_notes && (
              <div style={{ marginBottom: '1.25rem', fontSize: '0.85rem' }}>
                <div style={{ fontWeight: 700, color: '#166534', marginBottom: '4px' }}>Technician Work Completion Notes:</div>
                <div style={{ padding: '0.75rem', backgroundColor: '#F0FDF4', borderRadius: '8px', color: '#15803D', border: '1px solid #BBF7D0' }}>
                  {detailsModalVisit.completion_notes}
                </div>
              </div>
            )}

            {/* Reassignment Audit History Trail */}
            <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--border-light)', paddingTop: '1.25rem' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ArrowRightLeft size={16} color="var(--blue-primary)" /> Technician Assignment & Dispatch Audit History
              </h4>
              {(!detailsModalVisit.assignment_history || detailsModalVisit.assignment_history.length === 0) ? (
                <div style={{ padding: '0.75rem', backgroundColor: '#F8FAFC', borderRadius: '6px', fontSize: '0.8rem', color: '#64748B' }}>
                  No historical reassignments recorded yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                  {detailsModalVisit.assignment_history.map((ah) => (
                    <div key={ah.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.6rem 0.85rem', backgroundColor: '#F8FAFC', borderRadius: '8px', fontSize: '0.8rem', borderLeft: '3px solid var(--blue-primary)' }}>
                      <div>
                        <strong style={{ color: '#1E3A8A' }}>[{ah.action}]</strong> {ah.notes}
                        <div style={{ color: '#64748B', fontSize: '0.75rem', marginTop: '2px' }}>
                          By: {ah.assigned_by_name} {ah.reassignment_reason ? `• Reason: "${ah.reassignment_reason}"` : ''}
                        </div>
                      </div>
                      <div style={{ color: '#94A3B8', fontSize: '0.75rem', whiteSpace: 'nowrap' }}>
                        {new Date(ah.created_at).toLocaleString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Status History Trail */}
            <div style={{ marginTop: '1.5rem', borderTop: '1px solid var(--border-light)', paddingTop: '1.25rem' }}>
              <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Clock size={16} color="var(--blue-primary)" /> Status Progression Trail
              </h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                {detailsModalVisit.status_history?.map((h) => (
                  <div key={h.id} style={{ display: 'flex', justifyContent: 'space-between', padding: '0.5rem 0.75rem', backgroundColor: '#F8FAFC', borderRadius: '6px', fontSize: '0.78rem' }}>
                    <div>
                      <strong style={{ color: '#1E293B' }}>{h.to_status}</strong>: {h.notes}
                      <div style={{ color: '#94A3B8', fontSize: '0.72rem' }}>By: {h.changed_by_name}</div>
                    </div>
                    <div style={{ color: '#94A3B8', fontSize: '0.72rem', whiteSpace: 'nowrap' }}>
                      {new Date(h.created_at).toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.5rem' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDetailsModalVisit(null)}>
                Close Dossier
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MANAGE STATUS MODAL */}
      {manageStatusVisit && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(5, 11, 20, 0.75)',
          backdropFilter: 'blur(6px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1100,
          padding: '1rem'
        }}>
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '480px', width: '100%', padding: '2rem' }}>
            <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--navy-primary)', marginBottom: '0.25rem' }}>
              Update Service Booking Status
            </h3>
            <p style={{ fontSize: '0.82rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Ref: <strong>{manageStatusVisit.booking_reference}</strong> ({manageStatusVisit.appliance_name})
            </p>

            <form onSubmit={handleStatusUpdateSubmit}>
              <div style={{ marginBottom: '1rem' }}>
                <label className="form-label">New Status:</label>
                <select 
                  className="form-control"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  required
                >
                  <option value="AWAITING_ASSIGNMENT">Awaiting Assignment</option>
                  <option value="ASSIGNED">Technician Assigned</option>
                  <option value="ACCEPTED">Accepted by Technician</option>
                  <option value="ON_THE_WAY">Technician On The Way</option>
                  <option value="IN_PROGRESS">Service In Progress</option>
                  <option value="ON_HOLD">On Hold (Parts/Follow-up)</option>
                  <option value="COMPLETED">Completed</option>
                  <option value="RESCHEDULED">Rescheduled</option>
                  <option value="CANCELLED">Cancelled</option>
                  <option value="UNABLE_TO_COMPLETE">Unable to Complete</option>
                </select>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">Operational / Resolution Notes:</label>
                <textarea 
                  className="form-control"
                  rows="3"
                  placeholder="Notes explaining this status change..."
                  value={statusNotes}
                  onChange={(e) => setStatusNotes(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setManageStatusVisit(null)} disabled={updatingStatus}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={updatingStatus}>
                  {updatingStatus ? 'Updating...' : 'Save Status Update'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default AdminServiceVisits;

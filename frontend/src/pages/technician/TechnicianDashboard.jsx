import React, { useState, useEffect, useMemo } from 'react';
import { serviceVisitsApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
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
  Truck, 
  Navigation, 
  Check, 
  X, 
  ShieldCheck, 
  AlertTriangle,
  Play,
  RotateCcw,
  RefreshCw,
  FileText,
  ExternalLink,
  ChevronRight,
  ChevronDown,
  Package,
  Flag,
  HelpCircle,
  ArrowRightLeft,
  Lock,
  Layers,
  Search,
  Filter,
  History,
  Sparkles
} from 'lucide-react';

const STATUS_CONFIG = {
  BOOKED: { label: 'Unassigned', color: '#D97706', bg: '#FEF3C7' },
  AWAITING_ASSIGNMENT: { label: 'Available in Pool', color: '#D97706', bg: '#FEF3C7' },
  ASSIGNED: { label: 'Assigned to You', color: '#2563EB', bg: '#EFF6FF', next: 'ACCEPTED', nextLabel: 'Accept Job' },
  ACCEPTED: { label: 'Accepted', color: '#4F46E5', bg: '#EEF2FF', next: 'ON_THE_WAY', nextLabel: 'Start Navigation (On The Way)' },
  ON_THE_WAY: { label: 'On The Way', color: '#0284C7', bg: '#E0F2FE', next: 'IN_PROGRESS', nextLabel: 'Arrived (Start Work)' },
  IN_PROGRESS: { label: 'Service In Progress', color: '#D97706', bg: '#FEF3C7', next: 'COMPLETED', nextLabel: 'Complete Service' },
  ON_HOLD: { label: 'On Hold (Parts/Follow-up)', color: '#DC2626', bg: '#FEE2E2', next: 'IN_PROGRESS', nextLabel: 'Resume Work' },
  COMPLETED: { label: 'Job Completed', color: '#16A34A', bg: '#DCFCE7' },
  UNABLE_TO_COMPLETE: { label: 'Unable to Complete', color: '#DC2626', bg: '#FEE2E2', next: 'ACCEPTED', nextLabel: 'Retry / Reopen' },
  RESCHEDULED: { label: 'Rescheduled', color: '#7C3AED', bg: '#F5F3FF', next: 'ACCEPTED', nextLabel: 'Acknowledge Reschedule' },
  CANCELLED: { label: 'Cancelled', color: '#94A3B8', bg: '#F1F5F9' },
};

// Accurate local date string (YYYY-MM-DD) avoiding UTC midnight timezone displacement
const getLocalDateStr = () => {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const TechnicianDashboard = () => {
  const { user } = useAuth();
  const { addToast, fetchDbNotifications } = useNotification();
  
  // Assigned Jobs state
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(true);
  
  // Available Pool state
  const [availableJobs, setAvailableJobs] = useState([]);
  const [loadingAvailable, setLoadingAvailable] = useState(false);
  const [claimingJobId, setClaimingJobId] = useState(null);

  // Tabs
  const [activeTab, setActiveTab] = useState('available');

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [sortBy, setSortBy] = useState('date_asc');

  // Expandable History set
  const [expandedHistoryIds, setExpandedHistoryIds] = useState(new Set());

  // Modal states
  const [completeModalJob, setCompleteModalJob] = useState(null);
  const [completionNotes, setCompletionNotes] = useState('');

  const [incompleteModalJob, setIncompleteModalJob] = useState(null);
  const [incompleteReason, setIncompleteReason] = useState('');
  const [followUpRequired, setFollowUpRequired] = useState(false);

  const [partsModalJob, setPartsModalJob] = useState(null);
  const [partsDescription, setPartsDescription] = useState('');

  const [escalateModalJob, setEscalateModalJob] = useState(null);
  const [escalateReason, setEscalateReason] = useState('');

  const [releaseModalJob, setReleaseModalJob] = useState(null);
  const [releaseReason, setReleaseReason] = useState('');

  const [submittingAction, setSubmittingAction] = useState(false);
  const [actionJobId, setActionJobId] = useState(null);

  const toggleHistory = (jobId) => {
    setExpandedHistoryIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  };

  // Fetch Assigned Jobs (silent option to prevent UI flicker on polling)
  const fetchJobs = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await serviceVisitsApi.getVisits();
      setJobs(res.data || []);
    } catch (err) {
      if (!silent) {
        console.error(err);
        addToast('Failed to load assigned jobs.', 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  // Fetch Available Pool Jobs (silent option to prevent UI flicker on polling)
  const fetchAvailableJobs = async (silent = false) => {
    if (!silent) setLoadingAvailable(true);
    try {
      const res = await serviceVisitsApi.getAvailableJobs();
      setAvailableJobs(res.data || []);
    } catch (err) {
      if (!silent) {
        console.error(err);
        addToast('Failed to load available jobs pool.', 'error');
      }
    } finally {
      if (!silent) setLoadingAvailable(false);
    }
  };

  const refreshAll = () => {
    fetchJobs(false);
    fetchAvailableJobs(false);
  };

  // Initial load
  useEffect(() => {
    refreshAll();
  }, []);

  // Background synchronization interval (every 4 seconds)
  useEffect(() => {
    const interval = setInterval(() => {
      fetchAvailableJobs(true);
      fetchJobs(true);
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  // Claim Available Job with atomic locking and first-accepted confirmation
  const handleClaimJob = async (job) => {
    setClaimingJobId(job.id);
    try {
      await serviceVisitsApi.claimJob(job.id);
      addToast(`🎉 First-Acceptance Confirmed! Job #${job.booking_reference} is assigned to you.`, 'success');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchAvailableJobs(true);
      fetchJobs(false);
      setActiveTab('all');
    } catch (err) {
      if (err.response?.status === 409) {
        addToast(
          'This service job has already been accepted by another technician. Refresh to see available jobs.',
          'error'
        );
      } else {
        addToast(err.response?.data?.error || 'Failed to claim job.', 'error');
      }
      fetchAvailableJobs(true);
    } finally {
      setClaimingJobId(null);
    }
  };

  // Lifecycle Transitions (Accept / On the Way / Start Work / Resume / Acknowledge Reschedule)
  const handleTransition = async (job, targetStatus) => {
    setSubmittingAction(true);
    setActionJobId(job.id);
    try {
      await serviceVisitsApi.updateStatus(job.id, {
        status: targetStatus,
        notes: `Technician transitioned job to ${STATUS_CONFIG[targetStatus]?.label || targetStatus}`
      });
      addToast(`Job #${job.booking_reference} updated to ${STATUS_CONFIG[targetStatus]?.label || targetStatus}.`, 'success');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to update job status.', 'error');
    } finally {
      setSubmittingAction(false);
      setActionJobId(null);
    }
  };

  // Submit Job Completion
  const handleCompleteSubmit = async (e) => {
    e.preventDefault();
    if (!completeModalJob || !completionNotes.trim()) return;

    setSubmittingAction(true);
    try {
      await serviceVisitsApi.updateStatus(completeModalJob.id, {
        status: 'COMPLETED',
        completion_notes: completionNotes.trim()
      });
      addToast(`Job #${completeModalJob.booking_reference} marked as completed! Customer & dispatch notified.`, 'success');
      setCompleteModalJob(null);
      setCompletionNotes('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to complete visit.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Submit Incomplete Visit Report
  const handleIncompleteSubmit = async (e) => {
    e.preventDefault();
    if (!incompleteModalJob || !incompleteReason.trim()) return;

    setSubmittingAction(true);
    try {
      await serviceVisitsApi.updateStatus(incompleteModalJob.id, {
        status: 'UNABLE_TO_COMPLETE',
        unable_to_complete_reason: incompleteReason.trim(),
        follow_up_required: followUpRequired
      });
      addToast(`Visit #${incompleteModalJob.booking_reference} marked unable to complete. Dispatch alerted.`, 'warning');
      setIncompleteModalJob(null);
      setIncompleteReason('');
      setFollowUpRequired(false);
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to submit report.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Spare Parts Request
  const handlePartsSubmit = async (e) => {
    e.preventDefault();
    if (!partsModalJob || !partsDescription.trim()) return;

    setSubmittingAction(true);
    try {
      await serviceVisitsApi.requestParts(partsModalJob.id, {
        parts_description: partsDescription.trim()
      });
      addToast(`Spare parts request submitted for #${partsModalJob.booking_reference}. Visit placed on hold.`, 'warning');
      setPartsModalJob(null);
      setPartsDescription('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to submit parts request.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Escalate to Dispatch
  const handleEscalateSubmit = async (e) => {
    e.preventDefault();
    if (!escalateModalJob || !escalateReason.trim()) return;

    setSubmittingAction(true);
    try {
      await serviceVisitsApi.escalateVisit(escalateModalJob.id, {
        escalation_reason: escalateReason.trim()
      });
      addToast(`Job #${escalateModalJob.booking_reference} escalated to Dispatch & Support.`, 'warning');
      setEscalateModalJob(null);
      setEscalateReason('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to escalate job.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  // Release Job back to Available Pool
  const handleReleaseSubmit = async (e) => {
    e.preventDefault();
    if (!releaseModalJob) return;

    setSubmittingAction(true);
    try {
      await serviceVisitsApi.releaseJob(releaseModalJob.id, {
        reason: releaseReason.trim() || 'Released back to available pool by technician.'
      });
      addToast(`Job #${releaseModalJob.booking_reference} released back to available pool.`, 'info');
      setReleaseModalJob(null);
      setReleaseReason('');
      if (fetchDbNotifications) fetchDbNotifications();
      fetchJobs(true);
      fetchAvailableJobs(true);
    } catch (err) {
      addToast(err.response?.data?.error || 'Failed to release job.', 'error');
    } finally {
      setSubmittingAction(false);
    }
  };

  const todayStr = getLocalDateStr();

  // Metrics calculation
  const metrics = useMemo(() => {
    const availableCount = availableJobs.length;
    const allAssigned = jobs.length;
    const today = jobs.filter((j) => j.appointment_date === todayStr && j.status !== 'CANCELLED').length;
    const inProgress = jobs.filter((j) => ['ON_THE_WAY', 'IN_PROGRESS', 'ON_HOLD'].includes(j.status)).length;
    const upcoming = jobs.filter((j) => ['ASSIGNED', 'ACCEPTED', 'RESCHEDULED'].includes(j.status)).length;
    const completed = jobs.filter((j) => j.status === 'COMPLETED').length;
    return { availableCount, allAssigned, today, inProgress, upcoming, completed };
  }, [jobs, availableJobs, todayStr]);

  // Priority sorting weight
  const priorityWeight = { urgent: 4, high: 3, medium: 2, low: 1 };

  // Filter jobs by tab, search text, priority, and sort order
  const filteredJobs = useMemo(() => {
    let sourceList = [];
    if (activeTab === 'available') {
      sourceList = availableJobs;
    } else if (activeTab === 'today') {
      sourceList = jobs.filter((j) => j.appointment_date === todayStr);
    } else if (activeTab === 'in_progress') {
      sourceList = jobs.filter((j) => ['ON_THE_WAY', 'IN_PROGRESS', 'ON_HOLD'].includes(j.status));
    } else if (activeTab === 'upcoming') {
      sourceList = jobs.filter((j) => ['ASSIGNED', 'ACCEPTED', 'RESCHEDULED'].includes(j.status));
    } else if (activeTab === 'completed') {
      sourceList = jobs.filter((j) => j.status === 'COMPLETED');
    } else {
      sourceList = jobs;
    }

    // Search query filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      sourceList = sourceList.filter((j) => {
        const refMatch = j.booking_reference?.toLowerCase().includes(q);
        const rentMatch = j.rental_id?.toLowerCase().includes(q);
        const appMatch = j.appliance_name?.toLowerCase().includes(q);
        const custMatch = j.customer_name?.toLowerCase().includes(q);
        const phoneMatch = j.customer_phone?.toLowerCase().includes(q);
        const addrMatch = j.service_address?.toLowerCase().includes(q);
        const descMatch = j.issue_description?.toLowerCase().includes(q);
        return refMatch || rentMatch || appMatch || custMatch || phoneMatch || addrMatch || descMatch;
      });
    }

    // Priority filter
    if (priorityFilter !== 'all') {
      if (priorityFilter === 'urgent_high') {
        sourceList = sourceList.filter((j) => j.priority === 'urgent' || j.priority === 'high');
      } else {
        sourceList = sourceList.filter((j) => j.priority === priorityFilter);
      }
    }

    // Sorting
    const sorted = [...sourceList].sort((a, b) => {
      if (sortBy === 'priority') {
        const pDiff = (priorityWeight[b.priority] || 0) - (priorityWeight[a.priority] || 0);
        if (pDiff !== 0) return pDiff;
      }
      if (sortBy === 'date_desc') {
        return (b.appointment_date || '').localeCompare(a.appointment_date || '');
      }
      // default: date_asc
      const dDiff = (a.appointment_date || '').localeCompare(b.appointment_date || '');
      if (dDiff !== 0) return dDiff;
      return (a.time_slot || '').localeCompare(b.time_slot || '');
    });

    return sorted;
  }, [jobs, availableJobs, activeTab, todayStr, searchQuery, priorityFilter, sortBy]);

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '88vh', padding: '2rem 0 4rem' }}>
      <div className="container-custom">

        {/* Technician Top Header Banner */}
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          border: '1px solid var(--border-light)',
          padding: '1.75rem',
          boxShadow: '0 4px 20px rgba(0,0,0,0.03)',
          marginBottom: '2rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                FIELD TECHNICIAN DISPATCH & WORKSPACE
              </span>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, backgroundColor: '#DCFCE7', color: '#166534', padding: '2px 8px', borderRadius: '999px' }}>
                Verified Dispatch
              </span>
            </div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '4px 0 0' }}>
              Welcome back, {user?.first_name || 'Technician'}! 🔧
            </h1>
            <p style={{ color: '#64748B', fontSize: '0.88rem', margin: '4px 0 0' }}>
              Signed in as: <strong>{user?.email}</strong> • Direct Contact: <strong>{user?.phone || '+91 98451 23456'}</strong> • Real-Time Concurrency Guard Active
            </p>
          </div>

          <button
            type="button"
            onClick={refreshAll}
            className="btn btn-secondary btn-sm"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            <RefreshCw size={15} /> Refresh Dashboard
          </button>
        </div>

        {/* Metric Summary Cards */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '1rem',
          marginBottom: '2rem'
        }}>
          {[
            { 
              tabKey: 'available',
              label: 'Claimable Pool', 
              val: metrics.availableCount, 
              color: '#B45309', 
              bg: '#FEF3C7', 
              icon: Layers 
            },
            { 
              tabKey: 'all',
              label: 'Total Assigned', 
              val: metrics.allAssigned, 
              color: '#3B82F6', 
              bg: '#EFF6FF', 
              icon: Wrench 
            },
            { 
              tabKey: 'today',
              label: "Today's Visits", 
              val: metrics.today, 
              color: '#D97706', 
              bg: '#FEF3C7', 
              icon: Calendar 
            },
            { 
              tabKey: 'in_progress',
              label: 'In-Progress / Travel', 
              val: metrics.inProgress, 
              color: '#2563EB', 
              bg: '#EFF6FF', 
              icon: Truck 
            },
            { 
              tabKey: 'upcoming',
              label: 'Upcoming / Scheduled', 
              val: metrics.upcoming, 
              color: '#4F46E5', 
              bg: '#EEF2FF', 
              icon: Clock 
            },
            { 
              tabKey: 'completed',
              label: 'Completed Jobs', 
              val: metrics.completed, 
              color: '#16A34A', 
              bg: '#DCFCE7', 
              icon: CheckCircle2 
            },
          ].map((m, idx) => {
            const Icon = m.icon;
            const isSelected = activeTab === m.tabKey;
            return (
              <div 
                key={idx} 
                onClick={() => setActiveTab(m.tabKey)}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '12px',
                  border: isSelected ? '2px solid var(--blue-primary)' : '1px solid var(--border-light)',
                  padding: '1.25rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '1rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  boxShadow: isSelected ? '0 4px 12px rgba(37,99,235,0.08)' : 'none'
                }}
              >
                <div style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '10px',
                  backgroundColor: m.bg,
                  color: m.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0
                }}>
                  <Icon size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 800, color: 'var(--navy-primary)', lineHeight: 1.1 }}>
                    {m.val}
                  </div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748B', marginTop: '2px' }}>
                    {m.label}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Filter Navigation Tabs */}
        <div style={{
          display: 'flex',
          gap: '0.5rem',
          marginBottom: '1.25rem',
          borderBottom: '1px solid var(--border-light)',
          paddingBottom: '0.5rem',
          overflowX: 'auto'
        }}>
          {[
            { id: 'available', label: `⚡ Available Jobs Pool (${metrics.availableCount})` },
            { id: 'all', label: `My Assigned Jobs (${metrics.allAssigned})` },
            { id: 'today', label: `Today's Visits (${metrics.today})` },
            { id: 'in_progress', label: `In-Progress (${metrics.inProgress})` },
            { id: 'upcoming', label: `Upcoming Appointments (${metrics.upcoming})` },
            { id: 'completed', label: `Completed (${metrics.completed})` },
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

        {/* Search, Filter & Sort Bar */}
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          border: '1px solid var(--border-light)',
          padding: '0.85rem 1.25rem',
          marginBottom: '1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}>
          {/* Search Input */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1 1 280px', minWidth: '220px' }}>
            <Search size={16} color="#64748B" />
            <input
              type="text"
              placeholder="Search by Ref #, customer, appliance, address..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                border: 'none',
                outline: 'none',
                fontSize: '0.88rem',
                color: '#1E293B',
                backgroundColor: 'transparent'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94A3B8', padding: '2px' }}
              >
                <X size={15} />
              </button>
            )}
          </div>

          {/* Priority & Sorting Filters */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 600 }}>Priority:</span>
              <select
                value={priorityFilter}
                onChange={(e) => setPriorityFilter(e.target.value)}
                style={{
                  fontSize: '0.82rem',
                  padding: '0.35rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-light)',
                  backgroundColor: '#F8FAFC',
                  color: '#334155',
                  fontWeight: 600
                }}
              >
                <option value="all">All Priorities</option>
                <option value="urgent_high">Urgent & High</option>
                <option value="urgent">Urgent Only</option>
                <option value="high">High Only</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 600 }}>Sort:</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  fontSize: '0.82rem',
                  padding: '0.35rem 0.65rem',
                  borderRadius: '6px',
                  border: '1px solid var(--border-light)',
                  backgroundColor: '#F8FAFC',
                  color: '#334155',
                  fontWeight: 600
                }}
              >
                <option value="date_asc">Earliest Appointment First</option>
                <option value="date_desc">Latest Appointment First</option>
                <option value="priority">Highest Priority First</option>
              </select>
            </div>
          </div>
        </div>

        {/* ===================== AVAILABLE JOBS POOL TAB ===================== */}
        {activeTab === 'available' ? (
          <div>
            <div style={{
              backgroundColor: '#EFF6FF',
              border: '1px solid #BFDBFE',
              borderRadius: '12px',
              padding: '1rem 1.25rem',
              marginBottom: '1.5rem',
              display: 'flex',
              alignItems: 'center',
              gap: '12px'
            }}>
              <Lock size={20} color="#2563EB" />
              <div>
                <strong style={{ fontSize: '0.9rem', color: '#1E3A8A' }}>
                  Atomic Job Claiming Active (One Job, One Responsible Technician)
                </strong>
                <p style={{ margin: '2px 0 0', fontSize: '0.82rem', color: '#1D4ED8' }}>
                  Jobs shown here are currently unassigned. When you click <strong>Claim Job</strong>, the database locks the visit record atomically. First technician to confirm gets the assignment.
                </p>
              </div>
            </div>

            {loadingAvailable ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B' }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                Scanning available service jobs pool...
              </div>
            ) : filteredJobs.length === 0 ? (
              <div style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '14px',
                border: '1px solid var(--border-light)',
                padding: '4rem 2rem',
                textAlign: 'center'
              }}>
                <CheckCircle2 size={44} color="#16A34A" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.35rem' }}>
                  {availableJobs.length === 0 ? 'All Jobs Assigned!' : 'No Matching Available Jobs'}
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748B' }}>
                  {availableJobs.length === 0 
                    ? 'There are currently no unassigned service jobs in the dispatch pool. Check your assigned jobs or refresh shortly.'
                    : 'No jobs match your search or priority filter criteria.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {filteredJobs.map((job) => {
                  const isClaiming = claimingJobId === job.id;
                  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.service_address)}`;
                  const isHistoryExpanded = expandedHistoryIds.has(job.id);

                  return (
                    <div
                      key={job.id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '14px',
                        border: '1px solid var(--border-light)',
                        boxShadow: '0 4px 15px rgba(0,0,0,0.02)',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Top Bar */}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--navy-primary)', fontSize: '1rem' }}>
                            #{job.booking_reference}
                          </span>
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: '#FEF3C7',
                            color: '#B45309'
                          }}>
                            ⚡ Unassigned / Ready to Claim
                          </span>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            backgroundColor: job.priority === 'urgent' || job.priority === 'high' ? '#FEE2E2' : '#EFF6FF',
                            color: job.priority === 'urgent' || job.priority === 'high' ? '#DC2626' : '#2563EB'
                          }}>
                            {job.priority} Priority
                          </span>
                        </div>

                        <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                          Rental Contract: <strong style={{ fontFamily: 'monospace', color: 'var(--blue-primary)' }}>{job.rental_id}</strong>
                        </div>
                      </div>

                      {/* Body Content */}
                      <div style={{ padding: '1.25rem' }}>
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                          gap: '1.25rem',
                          marginBottom: '1.25rem'
                        }}>
                          {/* Appliance Details */}
                          <div style={{ padding: '1rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                              Appliance Requiring Service
                            </div>
                            <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '4px 0 2px' }}>
                              {job.appliance_name}
                            </h4>
                            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                              Model: {job.appliance_model || 'Standard Unit'} • Category: {job.category_name}
                            </div>
                          </div>

                          {/* Customer & Location Area */}
                          <div style={{ padding: '1rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                              Customer Details & Contact
                            </div>
                            <div style={{ fontWeight: 800, color: 'var(--navy-primary)', fontSize: '0.98rem', marginTop: '4px' }}>
                              {job.customer_name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                              <Phone size={14} color="#2563EB" />
                              {job.customer_phone ? (
                                <a
                                  href={`tel:${job.customer_phone}`}
                                  style={{ fontWeight: 700, color: '#2563EB', textDecoration: 'none', fontSize: '0.88rem' }}
                                >
                                  {job.customer_phone}
                                </a>
                              ) : (
                                <span style={{ fontSize: '0.85rem', color: '#94A3B8' }}>Contact Available on Claim</span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                              {job.customer_email}
                            </div>
                          </div>

                          {/* Scheduled Slot & SLA */}
                          <div style={{ padding: '1rem', backgroundColor: '#EFF6FF', borderRadius: '10px', border: '1px solid #BFDBFE' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase' }}>
                              Appointment Window & SLA
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#1E3A8A', fontSize: '0.98rem', marginTop: '4px' }}>
                              <Calendar size={16} color="#2563EB" /> {job.appointment_date}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1D4ED8', fontSize: '0.88rem', marginTop: '4px' }}>
                              <Clock size={15} /> Slot: {job.time_slot}
                            </div>
                            {job.sla_deadline && (
                              <div style={{ fontSize: '0.75rem', color: '#DC2626', fontWeight: 700, marginTop: '4px' }}>
                                ⏱️ SLA Deadline: {new Date(job.sla_deadline).toLocaleString()}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Service Address */}
                        <div style={{
                          padding: '1rem',
                          backgroundColor: '#F8FAFC',
                          borderRadius: '10px',
                          marginBottom: '1rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', maxWidth: '75%' }}>
                            <MapPin size={18} color="#2563EB" style={{ marginTop: '2px', flexShrink: 0 }} />
                            <div>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                                Service Destination
                              </div>
                              <div style={{ fontSize: '0.88rem', color: '#1E293B', fontWeight: 600, marginTop: '2px' }}>
                                {job.service_address}
                              </div>
                            </div>
                          </div>

                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                          >
                            <Navigation size={14} color="#2563EB" /> View on Map
                          </a>
                        </div>

                        {/* Issue description */}
                        <div style={{
                          padding: '0.85rem 1rem',
                          backgroundColor: '#FEF3C7',
                          borderRadius: '8px',
                          border: '1px solid #FDE68A',
                          fontSize: '0.85rem',
                          color: '#92400E',
                          marginBottom: '1rem'
                        }}>
                          <strong>Reported Issue: </strong>{job.issue_description}
                        </div>

                        {/* Expandable History Toggle */}
                        {job.status_history?.length > 0 && (
                          <div style={{ marginBottom: '1rem' }}>
                            <button
                              type="button"
                              onClick={() => toggleHistory(job.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--blue-primary)',
                                fontSize: '0.82rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: 0
                              }}
                            >
                              <History size={14} />
                              {isHistoryExpanded ? 'Hide History & Notes' : `View Activity Timeline (${job.status_history.length})`}
                              {isHistoryExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>

                            {isHistoryExpanded && (
                              <div style={{
                                marginTop: '0.75rem',
                                padding: '0.85rem 1rem',
                                backgroundColor: '#F8FAFC',
                                borderRadius: '8px',
                                border: '1px solid var(--border-light)',
                                fontSize: '0.8rem'
                              }}>
                                <div style={{ fontWeight: 700, color: '#475569', marginBottom: '0.5rem' }}>
                                  Activity Timeline:
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                  {job.status_history.map((sh, idx) => (
                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}>
                                      <span>
                                        <strong>{sh.to_status}</strong>: {sh.notes} (by {sh.changed_by_name})
                                      </span>
                                      <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                                        {new Date(sh.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Bottom Claim Action Bar */}
                        <div style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem',
                          paddingTop: '0.75rem',
                          borderTop: '1px solid var(--border-light)'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 600 }}>
                              ⏱️ Est. Duration: <strong>45-60 Mins</strong>
                            </span>
                            <span style={{ fontSize: '0.75rem', color: '#16A34A', backgroundColor: '#DCFCE7', padding: '2px 8px', borderRadius: '4px', fontWeight: 700 }}>
                              ⚡ Instant First-Accepted Dispatch
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleClaimJob(job)}
                            disabled={isClaiming}
                            className="btn btn-primary"
                            style={{
                              padding: '0.65rem 1.5rem',
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              backgroundColor: 'var(--blue-primary)',
                              boxShadow: '0 4px 12px rgba(37,99,235,0.2)'
                            }}
                          >
                            {isClaiming ? (
                              <>
                                <RefreshCw size={16} className="animate-spin" /> Committing Atomic Claim...
                              </>
                            ) : (
                              <>
                                <Check size={16} /> Accept Job Now (First Claim Wins)
                              </>
                            )}
                          </button>
                        </div>

                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          /* ===================== ASSIGNED JOBS TABS ===================== */
          <div>
            {loading ? (
              <div style={{ padding: '3rem', textAlign: 'center', color: '#64748B' }}>
                <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 0.5rem' }} />
                Loading your assigned jobs...
              </div>
            ) : filteredJobs.length === 0 ? (
              <div style={{
                backgroundColor: '#FFFFFF',
                borderRadius: '14px',
                border: '1px solid var(--border-light)',
                padding: '4rem 2rem',
                textAlign: 'center'
              }}>
                <Wrench size={44} color="#94A3B8" style={{ margin: '0 auto 1rem' }} />
                <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.35rem' }}>
                  No Jobs in this View
                </h3>
                <p style={{ fontSize: '0.85rem', color: '#64748B' }}>
                  {jobs.length === 0 
                    ? 'You have not claimed any jobs yet. Visit the Claimable Jobs Pool tab to pick jobs!'
                    : 'No jobs match your selected tab or search filters.'}
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {filteredJobs.map((job) => {
                  const statusCfg = STATUS_CONFIG[job.status] || STATUS_CONFIG.ASSIGNED;
                  const isClosed = ['COMPLETED', 'CANCELLED'].includes(job.status);
                  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(job.service_address)}`;
                  const isHistoryExpanded = expandedHistoryIds.has(job.id);
                  const isOperating = actionJobId === job.id;

                  // Can release back to pool if not finished or in-progress
                  const canRelease = ['ASSIGNED', 'ACCEPTED', 'RESCHEDULED', 'ON_HOLD'].includes(job.status);

                  return (
                    <div
                      key={job.id}
                      style={{
                        backgroundColor: '#FFFFFF',
                        borderRadius: '14px',
                        border: '1px solid var(--border-light)',
                        boxShadow: '0 4px 15px rgba(0,0,0,0.02)',
                        overflow: 'hidden'
                      }}
                    >
                      {/* Top Bar */}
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
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{ fontFamily: 'monospace', fontWeight: 800, color: 'var(--navy-primary)', fontSize: '1rem' }}>
                            #{job.booking_reference}
                          </span>
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: '999px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            backgroundColor: statusCfg.bg,
                            color: statusCfg.color
                          }}>
                            {statusCfg.label}
                          </span>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            backgroundColor: job.priority === 'urgent' || job.priority === 'high' ? '#FEE2E2' : '#EFF6FF',
                            color: job.priority === 'urgent' || job.priority === 'high' ? '#DC2626' : '#2563EB'
                          }}>
                            {job.priority} Priority
                          </span>
                          {job.parts_requested && (
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor: '#FEE2E2',
                              color: '#DC2626'
                            }}>
                              ⚙️ Parts Requested
                            </span>
                          )}
                          {job.escalated && (
                            <span style={{
                              padding: '2px 8px',
                              borderRadius: '4px',
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              backgroundColor: '#FEF3C7',
                              color: '#D97706'
                            }}>
                              🚨 Escalated
                            </span>
                          )}
                        </div>

                        <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                          Rental Contract: <strong style={{ fontFamily: 'monospace', color: 'var(--blue-primary)' }}>{job.rental_id}</strong>
                        </div>
                      </div>

                      {/* Body Content */}
                      <div style={{ padding: '1.25rem' }}>
                        
                        {/* Grid of details */}
                        <div style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                          gap: '1.25rem',
                          marginBottom: '1.25rem'
                        }}>
                          
                          {/* Appliance Card */}
                          <div style={{ padding: '1rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                              Appliance Details
                            </div>
                            <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '4px 0 2px' }}>
                              {job.appliance_name}
                            </h4>
                            <div style={{ fontSize: '0.8rem', color: '#64748B' }}>
                              Model: {job.appliance_model || 'Standard Unit'} • Category: {job.category_name}
                            </div>
                          </div>

                          {/* Customer Contact */}
                          <div style={{ padding: '1rem', backgroundColor: '#F8FAFC', borderRadius: '10px' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                              Customer Contact
                            </div>
                            <div style={{ fontWeight: 800, color: 'var(--navy-primary)', fontSize: '0.98rem', marginTop: '4px' }}>
                              {job.customer_name}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                              <Phone size={14} color="#2563EB" />
                              {job.customer_phone ? (
                                <a 
                                  href={`tel:${job.customer_phone}`} 
                                  style={{ fontWeight: 700, color: '#2563EB', textDecoration: 'none', fontSize: '0.88rem' }}
                                >
                                  {job.customer_phone}
                                </a>
                              ) : (
                                <span style={{ fontSize: '0.85rem', color: '#94A3B8' }}>No phone recorded</span>
                              )}
                            </div>
                            <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                              {job.customer_email}
                            </div>
                          </div>

                          {/* Scheduled Appointment */}
                          <div style={{ padding: '1rem', backgroundColor: '#EFF6FF', borderRadius: '10px', border: '1px solid #BFDBFE' }}>
                            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#1D4ED8', textTransform: 'uppercase' }}>
                              Scheduled Window
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#1E3A8A', fontSize: '0.98rem', marginTop: '4px' }}>
                              <Calendar size={16} color="#2563EB" /> {job.appointment_date}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#1D4ED8', fontSize: '0.88rem', marginTop: '4px' }}>
                              <Clock size={15} /> Slot: {job.time_slot}
                            </div>
                            {job.sla_deadline && (
                              <div style={{ fontSize: '0.75rem', color: '#DC2626', fontWeight: 700, marginTop: '4px' }}>
                                ⏱️ SLA Deadline: {new Date(job.sla_deadline).toLocaleString()}
                              </div>
                            )}
                          </div>

                        </div>

                        {/* Service Address & Directions */}
                        <div style={{
                          padding: '1rem',
                          backgroundColor: '#F8FAFC',
                          borderRadius: '10px',
                          marginBottom: '1rem',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          flexWrap: 'wrap',
                          gap: '0.75rem'
                        }}>
                          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', maxWidth: '75%' }}>
                            <MapPin size={18} color="#2563EB" style={{ marginTop: '2px', flexShrink: 0 }} />
                            <div>
                              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748B', textTransform: 'uppercase' }}>
                                Service Destination
                              </div>
                              <div style={{ fontSize: '0.88rem', color: '#1E293B', fontWeight: 600, marginTop: '2px' }}>
                                {job.service_address}
                              </div>
                            </div>
                          </div>

                          <a
                            href={mapUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                          >
                            <Navigation size={14} color="#2563EB" /> Open Google Maps
                          </a>
                        </div>

                        {/* Reported Issue */}
                        <div style={{
                          padding: '0.85rem 1rem',
                          backgroundColor: '#FEF3C7',
                          borderRadius: '8px',
                          border: '1px solid #FDE68A',
                          fontSize: '0.85rem',
                          color: '#92400E',
                          marginBottom: '1rem'
                        }}>
                          <strong>Reported Issue: </strong>{job.issue_description}
                        </div>

                        {/* Parts or Hold Callout */}
                        {job.parts_requested && (
                          <div style={{
                            padding: '0.85rem 1rem',
                            backgroundColor: '#FEE2E2',
                            borderRadius: '8px',
                            border: '1px solid #FECACA',
                            fontSize: '0.85rem',
                            color: '#991B1B',
                            marginBottom: '1rem'
                          }}>
                            <strong>Parts Requested: </strong>{job.parts_description || 'Awaiting inventory parts dispatch.'}
                          </div>
                        )}

                        {/* Rescheduled Info Callout */}
                        {job.status === 'RESCHEDULED' && (
                          <div style={{
                            padding: '0.85rem 1rem',
                            backgroundColor: '#F5F3FF',
                            borderRadius: '8px',
                            border: '1px solid #DDD6FE',
                            fontSize: '0.85rem',
                            color: '#6D28D9',
                            marginBottom: '1rem'
                          }}>
                            <strong>Appointment Rescheduled: </strong>
                            New date is {job.appointment_date} ({job.time_slot}).
                            {job.reschedule_reason && <span> Reason: {job.reschedule_reason}</span>}
                          </div>
                        )}

                        {/* Unable to Complete Callout */}
                        {job.status === 'UNABLE_TO_COMPLETE' && (
                          <div style={{
                            padding: '1rem',
                            backgroundColor: '#FEF2F2',
                            borderRadius: '8px',
                            border: '1px solid #FECACA',
                            fontSize: '0.85rem',
                            color: '#991B1B',
                            marginBottom: '1rem'
                          }}>
                            <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <AlertCircle size={16} /> Non-Completion Report Filed:
                            </div>
                            <p style={{ margin: '4px 0 0' }}>
                              <strong>Reason: </strong>{job.unable_to_complete_reason || 'Field obstruction noted.'}
                            </p>
                            {job.follow_up_required && (
                              <div style={{ marginTop: '4px', fontSize: '0.78rem', color: '#B91C1C', fontWeight: 700 }}>
                                ⚠️ Follow-up or dispatcher assistance flagged.
                              </div>
                            )}
                          </div>
                        )}

                        {/* Cancelled Callout */}
                        {job.status === 'CANCELLED' && (
                          <div style={{
                            padding: '0.85rem 1rem',
                            backgroundColor: '#F1F5F9',
                            borderRadius: '8px',
                            border: '1px solid #E2E8F0',
                            fontSize: '0.85rem',
                            color: '#475569',
                            marginBottom: '1rem'
                          }}>
                            <strong>Booking Cancelled: </strong>
                            {job.cancellation_reason || 'Cancelled by customer or dispatch team.'}
                          </div>
                        )}

                        {/* Completion Notes display (if completed) */}
                        {job.status === 'COMPLETED' && job.completion_notes && (
                          <div style={{
                            padding: '1rem',
                            backgroundColor: '#F0FDF4',
                            border: '1px solid #BBF7D0',
                            borderRadius: '10px',
                            marginBottom: '1rem'
                          }}>
                            <div style={{ fontWeight: 700, color: '#166534', fontSize: '0.88rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <CheckCircle2 size={16} /> Work Recorded & Resolution Notes:
                            </div>
                            <p style={{ margin: '4px 0 0', color: '#15803D', fontSize: '0.85rem', lineHeight: 1.5 }}>
                              {job.completion_notes}
                            </p>
                          </div>
                        )}

                        {/* Expandable History Toggle */}
                        {job.status_history?.length > 0 && (
                          <div style={{ marginBottom: '1rem' }}>
                            <button
                              type="button"
                              onClick={() => toggleHistory(job.id)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: 'var(--blue-primary)',
                                fontSize: '0.82rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: 0
                              }}
                            >
                              <History size={14} />
                              {isHistoryExpanded ? 'Hide Activity Timeline' : `View Activity Timeline (${job.status_history.length})`}
                              {isHistoryExpanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                            </button>

                            {isHistoryExpanded && (
                              <div style={{
                                marginTop: '0.75rem',
                                padding: '0.85rem 1rem',
                                backgroundColor: '#F8FAFC',
                                borderRadius: '8px',
                                border: '1px solid var(--border-light)',
                                fontSize: '0.8rem'
                              }}>
                                <div style={{ fontWeight: 700, color: '#475569', marginBottom: '0.5rem' }}>
                                  Activity Timeline & Audit Trail:
                                </div>
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                                  {job.status_history.map((sh, idx) => (
                                    <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', color: '#64748B' }}>
                                      <span>
                                        <strong>{sh.to_status}</strong>: {sh.notes} (by {sh.changed_by_name})
                                      </span>
                                      <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                                        {new Date(sh.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Action Bar (Valid transitions for Technician) */}
                        {!isClosed && (
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '0.75rem',
                            paddingTop: '0.75rem',
                            borderTop: '1px solid var(--border-light)'
                          }}>
                            {/* Exception / Escalation Actions */}
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                              {job.status !== 'UNABLE_TO_COMPLETE' && (
                                <button
                                  type="button"
                                  onClick={() => setIncompleteModalJob(job)}
                                  className="btn btn-secondary btn-sm"
                                  disabled={submittingAction}
                                  style={{ color: '#DC2626', borderColor: '#FECACA', backgroundColor: '#FEF2F2' }}
                                >
                                  Unable to Complete
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => setPartsModalJob(job)}
                                className="btn btn-secondary btn-sm"
                                disabled={submittingAction}
                                style={{ color: '#B45309', borderColor: '#FDE68A', backgroundColor: '#FEF3C7' }}
                              >
                                Request Parts
                              </button>

                              <button
                                type="button"
                                onClick={() => setEscalateModalJob(job)}
                                className="btn btn-secondary btn-sm"
                                disabled={submittingAction}
                                style={{ color: '#7C3AED', borderColor: '#E9D5FF', backgroundColor: '#FAF5FF' }}
                              >
                                Escalate
                              </button>

                              {/* Allowed to Release back to pool if not in-progress or closed */}
                              {canRelease && (
                                <button
                                  type="button"
                                  onClick={() => setReleaseModalJob(job)}
                                  className="btn btn-secondary btn-sm"
                                  disabled={submittingAction}
                                  style={{ color: '#475569' }}
                                >
                                  Release to Pool
                                </button>
                              )}
                            </div>

                            {/* Lifecycle Step Progression */}
                            <div style={{ display: 'flex', gap: '0.5rem' }}>
                              {job.status === 'ASSIGNED' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'ACCEPTED')}
                                  className="btn btn-primary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <Check size={16} />} 
                                  Accept Assignment
                                </button>
                              )}

                              {job.status === 'ACCEPTED' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'ON_THE_WAY')}
                                  className="btn btn-primary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <Truck size={16} />} 
                                  Start Travel (On The Way)
                                </button>
                              )}

                              {job.status === 'ON_THE_WAY' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'IN_PROGRESS')}
                                  className="btn btn-primary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <Play size={16} />} 
                                  Mark Arrival: Start Service
                                </button>
                              )}

                              {job.status === 'ON_HOLD' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'IN_PROGRESS')}
                                  className="btn btn-primary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <Play size={16} />} 
                                  Resume Service Work
                                </button>
                              )}

                              {/* Handling RESCHEDULED appointments */}
                              {job.status === 'RESCHEDULED' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'ACCEPTED')}
                                  className="btn btn-primary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px', backgroundColor: '#7C3AED', borderColor: '#7C3AED' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <Check size={16} />} 
                                  Acknowledge Rescheduled Slot
                                </button>
                              )}

                              {/* Handling UNABLE_TO_COMPLETE retry */}
                              {job.status === 'UNABLE_TO_COMPLETE' && (
                                <button
                                  type="button"
                                  onClick={() => handleTransition(job, 'ACCEPTED')}
                                  className="btn btn-secondary btn-sm"
                                  disabled={submittingAction}
                                  style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
                                >
                                  {isOperating ? <RefreshCw size={14} className="animate-spin" /> : <RotateCcw size={16} />} 
                                  Retry / Reopen Job
                                </button>
                              )}

                              {job.status === 'IN_PROGRESS' && (
                                <button
                                  type="button"
                                  onClick={() => setCompleteModalJob(job)}
                                  className="btn btn-success btn-sm"
                                  disabled={submittingAction}
                                  style={{
                                    backgroundColor: '#16A34A',
                                    color: '#FFFFFF',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '6px'
                                  }}
                                >
                                  <CheckCircle2 size={16} /> Complete Visit & Submit Work Notes
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

      </div>

      {/* COMPLETE JOB MODAL */}
      {completeModalJob && (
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
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '520px', width: '100%', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#16A34A', textTransform: 'uppercase' }}>
                  JOB CLOSURE
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                  Submit Service Completion
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setCompleteModalJob(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking: <strong>#{completeModalJob.booking_reference}</strong> ({completeModalJob.appliance_name})
            </p>

            <form onSubmit={handleCompleteSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Technician Work & Resolution Notes (Mandatory):
                </label>
                <textarea
                  className="form-control"
                  rows="4"
                  placeholder="Detail parts cleaned/replaced, diagnostic checks passed, system working properly..."
                  value={completionNotes}
                  onChange={(e) => setCompletionNotes(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setCompleteModalJob(null)}
                  disabled={submittingAction}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-success"
                  style={{ backgroundColor: '#16A34A', color: '#FFFFFF' }}
                  disabled={submittingAction || !completionNotes.trim()}
                >
                  {submittingAction ? 'Closing Job...' : 'Confirm Job Completed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UNABLE TO COMPLETE MODAL */}
      {incompleteModalJob && (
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
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '500px', width: '100%', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#DC2626', textTransform: 'uppercase' }}>
                  EXCEPTION REPORT
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#DC2626', margin: '2px 0 0' }}>
                  Report Unable to Complete
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setIncompleteModalJob(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking: <strong>#{incompleteModalJob.booking_reference}</strong> ({incompleteModalJob.appliance_name})
            </p>

            <form onSubmit={handleIncompleteSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Reason for Non-Completion (Required):
                </label>
                <textarea
                  className="form-control"
                  rows="3"
                  placeholder="E.g., Customer not at home / Major replacement component needed / Power line fault..."
                  value={incompleteReason}
                  onChange={(e) => setIncompleteReason(e.target.value)}
                  required
                />
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '0.85rem' }}>
                  <input
                    type="checkbox"
                    checked={followUpRequired}
                    onChange={(e) => setFollowUpRequired(e.target.checked)}
                  />
                  <span>Follow-up visit or support dispatcher intervention required</span>
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setIncompleteModalJob(null)}
                  disabled={submittingAction}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-danger"
                  style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
                  disabled={submittingAction || !incompleteReason.trim()}
                >
                  {submittingAction ? 'Submitting...' : 'Submit Incomplete Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* REQUEST SPARE PARTS MODAL */}
      {partsModalJob && (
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
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '500px', width: '100%', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#D97706', textTransform: 'uppercase' }}>
                  INVENTORY & PARTS
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                  Request Spare Parts
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setPartsModalJob(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking: <strong>#{partsModalJob.booking_reference}</strong> ({partsModalJob.appliance_name})
            </p>

            <form onSubmit={handlePartsSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Required Parts & Specifications (Required):
                </label>
                <textarea
                  className="form-control"
                  rows="3"
                  placeholder="E.g., LG Inverter Compressor Relay Model #R-402, 1x Drainage Pipe 1.5m..."
                  value={partsDescription}
                  onChange={(e) => setPartsDescription(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setPartsModalJob(null)}
                  disabled={submittingAction}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  disabled={submittingAction || !partsDescription.trim()}
                >
                  {submittingAction ? 'Submitting...' : 'Submit Parts Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ESCALATE MODAL */}
      {escalateModalJob && (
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
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '500px', width: '100%', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#7C3AED', textTransform: 'uppercase' }}>
                  DISPATCH ESCALATION
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                  Escalate Job to Support/Admin
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setEscalateModalJob(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking: <strong>#{escalateModalJob.booking_reference}</strong> ({escalateModalJob.appliance_name})
            </p>

            <form onSubmit={handleEscalateSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Escalation Reason & Notes (Required):
                </label>
                <textarea
                  className="form-control"
                  rows="3"
                  placeholder="Describe why support dispatcher intervention or immediate supervisor review is required..."
                  value={escalateReason}
                  onChange={(e) => setEscalateReason(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setEscalateModalJob(null)}
                  disabled={submittingAction}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-primary"
                  style={{ backgroundColor: '#7C3AED', borderColor: '#7C3AED' }}
                  disabled={submittingAction || !escalateReason.trim()}
                >
                  {submittingAction ? 'Escalating...' : 'Confirm Escalation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* RELEASE JOB MODAL */}
      {releaseModalJob && (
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
          <div style={{ backgroundColor: '#FFFFFF', borderRadius: '16px', maxWidth: '500px', width: '100%', padding: '2rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#D97706', textTransform: 'uppercase' }}>
                  JOB RELEASE
                </span>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                  Release Job Back to Pool
                </h3>
              </div>
              <button 
                type="button" 
                onClick={() => setReleaseModalJob(null)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#64748B' }}
              >
                <X size={20} />
              </button>
            </div>

            <p style={{ fontSize: '0.85rem', color: '#64748B', marginBottom: '1.25rem' }}>
              Booking: <strong>#{releaseModalJob.booking_reference}</strong> ({releaseModalJob.appliance_name})
            </p>

            <form onSubmit={handleReleaseSubmit}>
              <div style={{ marginBottom: '1.25rem' }}>
                <label className="form-label">
                  Reason for Releasing Job (Optional):
                </label>
                <textarea
                  className="form-control"
                  rows="3"
                  placeholder="E.g., Vehicle breakdown / Schedule emergency / Releasing so another technician can claim..."
                  value={releaseReason}
                  onChange={(e) => setReleaseReason(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
                <button 
                  type="button" 
                  className="btn btn-secondary" 
                  onClick={() => setReleaseModalJob(null)}
                  disabled={submittingAction}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="btn btn-warning"
                  disabled={submittingAction}
                >
                  {submittingAction ? 'Releasing...' : 'Release to Available Pool'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};

export default TechnicianDashboard;

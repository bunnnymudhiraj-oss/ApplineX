import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useWishlist } from '../../context/WishlistContext';
import { useNotification } from '../../context/NotificationContext';
import { supportApi, rentalsApi } from '../../services/api';
import Modal from '../../components/common/Modal';
import StatusBadge from '../../components/common/StatusBadge';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import {
  ShieldCheck,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Search,
  RotateCw,
  PlusCircle,
  MessageSquare,
  Bot,
  Zap,
  Wrench,
  CreditCard,
  Truck,
  RotateCcw,
  UserCheck,
  HelpCircle,
  PhoneCall,
  Flame,
  ChevronRight,
  ExternalLink,
  Calendar
} from 'lucide-react';

const CATEGORY_CHOICES = [
  { id: 'payment', name: 'Payment & Billing', icon: CreditCard, color: '#2563EB', bg: '#EFF6FF' },
  { id: 'appliance', name: 'Appliance Malfunction', icon: Wrench, color: '#DC2626', bg: '#FEF2F2' },
  { id: 'delivery', name: 'Delivery Tracking', icon: Truck, color: '#D97706', bg: '#FFFBEB' },
  { id: 'refund', name: 'Security Deposit & Refunds', icon: RotateCcw, color: '#059669', bg: '#ECFDF5' },
  { id: 'cancellation', name: 'Rental Cancellation', icon: ShieldCheck, color: '#7C3AED', bg: '#F5F3FF' },
  { id: 'account', name: 'Account & Login', icon: UserCheck, color: '#0284C7', bg: '#F0F9FF' },
  { id: 'general', name: 'General Questions', icon: HelpCircle, color: '#4B5563', bg: '#F3F4F6' },
  { id: 'escalation', name: 'Human Support Escalation', icon: PhoneCall, color: '#EA580C', bg: '#FFF7ED' },
];

const HAZARD_KEYWORDS = [
  'smoke', 'smoking', 'fire', 'spark', 'sparks', 'sparking',
  'burning', 'burning smell', 'burnt', 'shock', 'shocks', 'electric shock',
  'electrocute', 'gas leak', 'smell gas', 'leaking gas', 'blast', 'explosion',
  'wire exposed', 'exposed wire', 'flame', 'flames', 'melted', 'melting wire'
];

const CustomerSupport = () => {
  const { user } = useAuth();
  const { setIsAiConciergeOpen } = useWishlist();
  const { addToast } = useNotification();
  const [searchParams, setSearchParams] = useSearchParams();

  // Tabs: 'tickets' | 'create'
  const initialTab = searchParams.get('tab') === 'create' ? 'create' : 'tickets';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Core Data
  const [tickets, setTickets] = useState([]);
  const [rentals, setRentals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // New Request Form State
  const [reqCategory, setReqCategory] = useState(searchParams.get('category') || 'appliance');
  const [reqRentalId, setReqRentalId] = useState('');
  const [reqSubject, setReqSubject] = useState('');
  const [reqDescription, setReqDescription] = useState('');
  const [reqPriority, setReqPriority] = useState('medium');
  const [submitting, setSubmitting] = useState(false);

  // Live Hazard Detection
  const [hazardDetected, setHazardDetected] = useState(false);
  const [detectedHazardWords, setDetectedHazardWords] = useState([]);

  // Diagnostic State (Optional Inline Auto-Troubleshoot)
  const [diagnosticResult, setDiagnosticResult] = useState(null);
  const [isDiagnosing, setIsDiagnosing] = useState(false);

  // Selected Ticket Detail Modal
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [detailModalOpen, setDetailModalOpen] = useState(false);

  // Load Data
  const loadData = async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);

    try {
      const [ticketsRes, rentalsRes] = await Promise.all([
        supportApi.getTickets(),
        rentalsApi.getRentals()
      ]);

      setTickets(ticketsRes.data || []);
      setRentals(rentalsRes.data || []);

      if (rentalsRes.data && rentalsRes.data.length > 0 && !reqRentalId) {
        setReqRentalId(rentalsRes.data[0].id);
      }
      if (isManualRefresh) {
        addToast('Support tickets refreshed.', 'success');
      }
    } catch (err) {
      console.error('Error fetching support data', err);
      addToast('Failed to load support records.', 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Sync tab with URL
  const switchTab = (tab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'create' ? { tab: 'create' } : {});
  };

  // Live Hazard Detection while typing
  useEffect(() => {
    const text = `${reqSubject} ${reqDescription}`.toLowerCase();
    const matched = HAZARD_KEYWORDS.filter((kw) => text.includes(kw));
    if (matched.length > 0) {
      setHazardDetected(true);
      setDetectedHazardWords(matched);
      setReqPriority('urgent');
    } else {
      setHazardDetected(false);
      setDetectedHazardWords([]);
    }
  }, [reqSubject, reqDescription]);

  // Handle Quick Diagnostics
  const handleRunDiagnosis = async () => {
    if (!reqDescription.trim()) {
      addToast('Please enter an issue description first.', 'warning');
      return;
    }
    setIsDiagnosing(true);
    setDiagnosticResult(null);
    try {
      const res = await supportApi.diagnoseIssue({
        category: reqCategory,
        description: reqDescription,
        rental_id: reqRentalId || undefined
      });
      setDiagnosticResult(res.data);
      if (res.data?.recommended_priority) {
        setReqPriority(res.data.recommended_priority);
      }
      addToast('Automated diagnosis completed.', 'success');
    } catch (err) {
      console.error(err);
      addToast('Diagnostic check failed.', 'error');
    } finally {
      setIsDiagnosing(false);
    }
  };

  // Submit Support Request
  const handleSubmitRequest = async (e) => {
    e.preventDefault();
    if (!reqSubject.trim() || !reqDescription.trim()) {
      addToast('Subject and description are required.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      let diagNotes = '';
      if (diagnosticResult?.findings) {
        diagNotes += `Diagnostic Findings:\n- ${diagnosticResult.findings.join('\n- ')}\n`;
      }
      if (diagnosticResult?.recommended_steps) {
        diagNotes += `\nRecommended Steps:\n- ${diagnosticResult.recommended_steps.join('\n- ')}`;
      }

      const payload = {
        category: reqCategory,
        subject: reqSubject.trim(),
        description: reqDescription.trim(),
        priority: hazardDetected ? 'urgent' : reqPriority,
        diagnostic_steps: diagNotes.trim()
      };
      if (reqRentalId) {
        payload.rental = reqRentalId;
      }

      const res = await supportApi.createTicket(payload);
      setSubmitting(false);

      if (res.data?.is_duplicate) {
        addToast(res.data.message || 'Tracking your recently created ticket.', 'info');
      } else {
        addToast(`Ticket #${res.data.ticket_id || res.data.ticket?.ticket_id} submitted successfully!`, 'success');
      }

      // Reset form
      setReqSubject('');
      setReqDescription('');
      setDiagnosticResult(null);
      await loadData();
      switchTab('tickets');
    } catch (err) {
      setSubmitting(false);
      const errMsg = err.response?.data?.errors?.rental?.[0] || err.response?.data?.error || 'Failed to submit support ticket.';
      addToast(errMsg, 'error');
    }
  };

  // Filtered Tickets
  const filteredTickets = tickets.filter((t) => {
    // Search
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || (
      t.ticket_id?.toLowerCase().includes(q) ||
      t.subject?.toLowerCase().includes(q) ||
      t.description?.toLowerCase().includes(q) ||
      t.appliance_name?.toLowerCase().includes(q) ||
      t.rental_code?.toLowerCase().includes(q)
    );

    // Status
    const matchesStatus = statusFilter === 'all' || t.status === statusFilter;

    // Category
    const matchesCategory = categoryFilter === 'all' || t.category === categoryFilter;

    return matchesSearch && matchesStatus && matchesCategory;
  });

  // KPI counts
  const activeInquiries = tickets.filter((t) => t.status === 'open').length;
  const withSpecialists = tickets.filter((t) => ['in_progress', 'assigned', 'waiting_for_customer'].includes(t.status)).length;
  const resolvedTickets = tickets.filter((t) => ['resolved', 'closed'].includes(t.status)).length;

  return (
    <div style={{ backgroundColor: 'var(--bg-main)', minHeight: '85vh', padding: '2rem 0 5rem' }}>
      <div className="container-custom">
        
        {/* 1. HERO BANNER: Problem Resolution & Support Portal */}
        <div style={{
          background: 'linear-gradient(135deg, #091C3E 0%, #153E75 45%, #1864AB 100%)',
          borderRadius: '16px',
          padding: '2.25rem 2.5rem',
          color: '#FFFFFF',
          marginBottom: '2rem',
          boxShadow: '0 10px 25px rgba(9, 28, 62, 0.18)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '2rem'
        }}>
          {/* Left Title & Description */}
          <div style={{ maxWidth: '620px', flex: 1, minWidth: '300px' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              backgroundColor: 'rgba(255, 255, 255, 0.12)',
              border: '1px solid rgba(255, 255, 255, 0.22)',
              borderRadius: '9999px',
              padding: '0.32rem 0.85rem',
              fontSize: '0.74rem',
              fontWeight: 700,
              letterSpacing: '0.08em',
              textTransform: 'uppercase',
              color: 'rgba(255, 255, 255, 0.95)',
              marginBottom: '1rem'
            }}>
              <ShieldCheck size={14} color="#00C4FF" /> APPLINEX CUSTOMER CARE
            </div>

            <h1 style={{
              fontSize: '2.2rem',
              fontWeight: 800,
              color: '#FFFFFF',
              margin: '0 0 0.85rem 0',
              lineHeight: 1.2,
              letterSpacing: '-0.01em'
            }}>
              Problem Resolution & Support Portal
            </h1>

            <p style={{
              fontSize: '0.94rem',
              color: 'rgba(255, 255, 255, 0.84)',
              lineHeight: 1.55,
              margin: 0
            }}>
              Need help with a payment, delayed delivery, appliance fault, or refund? Our dedicated resolution system is here to investigate, diagnose, and resolve your issue with end-to-end transparency.
            </p>
          </div>

          {/* Right Card: Want Instant AI Diagnosis? */}
          <div style={{
            backgroundColor: 'rgba(255, 255, 255, 0.10)',
            border: '1px solid rgba(255, 255, 255, 0.18)',
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)',
            borderRadius: '14px',
            padding: '1.6rem 1.75rem',
            textAlign: 'center',
            width: '320px',
            flexShrink: 0,
            boxShadow: '0 8px 24px rgba(0, 0, 0, 0.12)'
          }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: 'linear-gradient(135deg, #8B5CF6 0%, #6366F1 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 0.75rem',
              boxShadow: '0 4px 14px rgba(99, 102, 241, 0.35)'
            }}>
              <Bot size={24} color="#FFFFFF" />
            </div>

            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#FFFFFF', margin: '0 0 0.35rem 0' }}>
              Want Instant AI Diagnosis?
            </h3>
            <p style={{ fontSize: '0.82rem', color: 'rgba(255, 255, 255, 0.82)', margin: '0 0 1.25rem 0', lineHeight: 1.4 }}>
              Get verified account data & auto-troubleshooting in seconds.
            </p>

            <button
              type="button"
              onClick={() => {
                if (setIsAiConciergeOpen) setIsAiConciergeOpen(true);
              }}
              style={{
                width: '100%',
                backgroundColor: '#FFFFFF',
                color: '#153E75',
                border: 'none',
                borderRadius: '8px',
                padding: '0.7rem 1.2rem',
                fontWeight: 700,
                fontSize: '0.88rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.45rem',
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#F8FAFC';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
            >
              Launch AI Concierge →
            </button>
          </div>
        </div>

        {/* 2. FOUR KPI STAT CARDS */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1.25rem',
          marginBottom: '2rem'
        }}>
          {/* Card 1: Active Inquiries */}
          <div className="app-card" style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid #E2E8F0' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#FEF2F2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <AlertTriangle size={22} color="#EF4444" />
            </div>
            <div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Active Inquiries</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.15 }}>
                {activeInquiries}
              </div>
            </div>
          </div>

          {/* Card 2: With Specialists */}
          <div className="app-card" style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid #E2E8F0' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#EFF6FF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Clock size={22} color="#3B82F6" />
            </div>
            <div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>With Specialists</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.15 }}>
                {withSpecialists}
              </div>
            </div>
          </div>

          {/* Card 3: Resolved Tickets */}
          <div className="app-card" style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid #E2E8F0' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#ECFDF5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <CheckCircle2 size={22} color="#10B981" />
            </div>
            <div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Resolved Tickets</div>
              <div style={{ fontSize: '1.8rem', fontWeight: 800, color: '#0F172A', lineHeight: 1.15 }}>
                {resolvedTickets}
              </div>
            </div>
          </div>

          {/* Card 4: Support SLA */}
          <div className="app-card" style={{ padding: '1.25rem 1.5rem', display: 'flex', alignItems: 'center', gap: '1rem', border: '1px solid #E2E8F0' }}>
            <div style={{
              width: '46px',
              height: '46px',
              borderRadius: '12px',
              backgroundColor: '#F5F3FF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <ShieldCheck size={22} color="#8B5CF6" />
            </div>
            <div>
              <div style={{ fontSize: '0.82rem', color: '#64748B', fontWeight: 600 }}>Support SLA</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669', lineHeight: 1.25 }}>
                24/7 Verified
              </div>
            </div>
          </div>
        </div>

        {/* 3. TWO CLEAN TABS: My Support Tickets (X) & Raise a Support Request */}
        <div style={{
          display: 'flex',
          gap: '1.5rem',
          borderBottom: '1px solid #E2E8F0',
          marginBottom: '1.75rem'
        }}>
          {/* Tab 1 */}
          <button
            type="button"
            onClick={() => switchTab('tickets')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 0.25rem',
              background: 'none',
              border: 'none',
              fontSize: '0.94rem',
              fontWeight: activeTab === 'tickets' ? 700 : 500,
              color: activeTab === 'tickets' ? '#1E60D5' : '#64748B',
              borderBottom: activeTab === 'tickets' ? '2.5px solid #1E60D5' : '2.5px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <MessageSquare size={17} />
            My Support Tickets ({tickets.length})
          </button>

          {/* Tab 2 */}
          <button
            type="button"
            onClick={() => switchTab('create')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.75rem 0.25rem',
              background: 'none',
              border: 'none',
              fontSize: '0.94rem',
              fontWeight: activeTab === 'create' ? 700 : 500,
              color: activeTab === 'create' ? '#1E60D5' : '#64748B',
              borderBottom: activeTab === 'create' ? '2.5px solid #1E60D5' : '2.5px solid transparent',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <PlusCircle size={17} />
            Raise a Support Request
          </button>
        </div>

        {/* -------------------------------------------------------------
            TAB 1: MY SUPPORT TICKETS (SEARCH, FILTER & LIST)
           ------------------------------------------------------------- */}
        {activeTab === 'tickets' && (
          <div>
            {/* Search & Filter Bar */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.85rem',
              flexWrap: 'wrap',
              marginBottom: '1.5rem'
            }}>
              {/* Search input */}
              <div style={{
                position: 'relative',
                flex: 1,
                minWidth: '260px'
              }}>
                <Search
                  size={17}
                  color="#94A3B8"
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }}
                />
                <input
                  type="text"
                  placeholder="Search by ticket ID, subject, or appliance..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 1rem 0 2.4rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    backgroundColor: '#FFFFFF',
                    fontSize: '0.88rem',
                    color: '#0F172A',
                    outline: 'none'
                  }}
                />
              </div>

              {/* Status Select */}
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                style={{
                  height: '42px',
                  padding: '0 1.75rem 0 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontSize: '0.88rem',
                  color: '#334155',
                  fontWeight: 500,
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="all">All Statuses</option>
                <option value="open">Open</option>
                <option value="assigned">Assigned</option>
                <option value="in_progress">In Progress</option>
                <option value="waiting_for_customer">Waiting for Customer</option>
                <option value="resolved">Resolved</option>
                <option value="closed">Closed</option>
              </select>

              {/* Category Select */}
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                style={{
                  height: '42px',
                  padding: '0 1.75rem 0 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  fontSize: '0.88rem',
                  color: '#334155',
                  fontWeight: 500,
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="all">All Issue Categories</option>
                <option value="payment">Payment & Billing</option>
                <option value="appliance">Appliance Malfunction</option>
                <option value="delivery">Delivery Tracking</option>
                <option value="refund">Deposit & Refunds</option>
                <option value="cancellation">Rental Cancellation</option>
                <option value="account">Account & Login</option>
                <option value="general">General Questions</option>
                <option value="escalation">Human Support Escalation</option>
              </select>

              {/* Refresh Button */}
              <button
                type="button"
                onClick={() => loadData(true)}
                disabled={refreshing}
                style={{
                  height: '42px',
                  padding: '0 1.15rem',
                  borderRadius: '8px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#334155',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                <RotateCw size={15} className={refreshing ? 'spin-animate' : ''} />
                Refresh
              </button>
            </div>

            {/* Ticket List or Empty State */}
            {loading ? (
              <SkeletonLoader count={3} height="110px" />
            ) : filteredTickets.length === 0 ? (
              <div className="app-card" style={{
                padding: '4rem 2rem',
                textAlign: 'center',
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2E8F0',
                borderRadius: '12px'
              }}>
                <div style={{
                  width: '56px',
                  height: '56px',
                  borderRadius: '50%',
                  backgroundColor: '#F1F5F9',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1rem'
                }}>
                  <MessageSquare size={26} color="#94A3B8" />
                </div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#1E293B', margin: '0 0 0.5rem 0' }}>
                  No Support Tickets Found
                </h3>
                <p style={{ color: '#64748B', fontSize: '0.9rem', maxWidth: '420px', margin: '0 auto 1.5rem' }}>
                  {searchQuery || statusFilter !== 'all' || categoryFilter !== 'all'
                    ? 'No support inquiries match your current search filters.'
                    : 'You have no open tickets at the moment. Need help with an appliance or payment?'}
                </p>
                <button
                  type="button"
                  onClick={() => switchTab('create')}
                  className="btn btn-primary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700 }}
                >
                  <PlusCircle size={17} /> Raise a Support Request
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {filteredTickets.map((t) => (
                  <div
                    key={t.id}
                    className="app-card"
                    onClick={() => {
                      setSelectedTicket(t);
                      setDetailModalOpen(true);
                    }}
                    style={{
                      padding: '1.25rem 1.5rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '1rem',
                      cursor: 'pointer',
                      border: '1px solid #E2E8F0',
                      borderRadius: '12px',
                      transition: 'all 0.15s ease',
                      borderLeft: t.priority === 'urgent' ? '4px solid #DC2626' : '4px solid var(--blue-primary)'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--blue-primary)';
                      e.currentTarget.style.boxShadow = '0 4px 14px rgba(0,0,0,0.05)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = '#E2E8F0';
                      e.currentTarget.style.boxShadow = 'none';
                    }}
                  >
                    <div style={{ flex: 1, minWidth: '280px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.35rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, color: 'var(--navy-primary)', fontSize: '0.95rem' }}>
                          #{t.ticket_id}
                        </span>
                        <StatusBadge status={t.status} />
                        <span style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          backgroundColor: t.priority === 'urgent' ? '#FEE2E2' : t.priority === 'high' ? '#FEF3C7' : '#EFF6FF',
                          color: t.priority === 'urgent' ? '#B91C1C' : t.priority === 'high' ? '#B45309' : '#1E40AF',
                          textTransform: 'uppercase'
                        }}>
                          {t.priority}
                        </span>
                        <span style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 600 }}>
                          • {t.category_display || t.category?.toUpperCase() || 'GENERAL'}
                        </span>
                      </div>

                      <h4 style={{ fontSize: '1.02rem', fontWeight: 700, color: '#0F172A', margin: '0 0 0.35rem 0' }}>
                        {t.subject}
                      </h4>
                      <p style={{
                        color: '#475569',
                        fontSize: '0.86rem',
                        margin: 0,
                        lineHeight: 1.45,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      }}>
                        {t.description}
                      </p>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', marginTop: '0.65rem', fontSize: '0.78rem', color: '#64748B', flexWrap: 'wrap' }}>
                        <span>Created: {new Date(t.created_at).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' })}</span>
                        {t.rental_code && <span>Rental: <strong>{t.rental_code}</strong></span>}
                        {t.assigned_team && <span>Team: <strong>{t.assigned_team}</strong></span>}
                        {t.admin_response && (
                          <span style={{ color: '#059669', fontWeight: 700 }}>
                            ✓ Staff Response Available
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="btn btn-secondary"
                      style={{ fontSize: '0.82rem', padding: '0.45rem 0.9rem' }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTicket(t);
                        setDetailModalOpen(true);
                      }}
                    >
                      View Details →
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* -------------------------------------------------------------
            TAB 2: RAISE A SUPPORT REQUEST (INLINE FORM WITH QUICK ACTIONS)
           ------------------------------------------------------------- */}
        {activeTab === 'create' && (
          <div className="app-card" style={{ padding: '2rem 2.25rem', border: '1px solid #E2E8F0', borderRadius: '14px' }}>
            
            <div style={{ marginBottom: '1.75rem' }}>
              <h2 style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
                Submit a Support & Problem Resolution Request
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '4px 0 0 0' }}>
                Select an issue category below, describe the symptom, and our automated diagnostic engine will inspect verified records.
              </p>
            </div>

            {/* Quick Category Chips */}
            <div style={{ marginBottom: '1.75rem' }}>
              <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '0.65rem' }}>
                Select Issue Category *
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                {CATEGORY_CHOICES.map((cat) => {
                  const Icon = cat.icon;
                  const isSelected = reqCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setReqCategory(cat.id)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.65rem',
                        padding: '0.75rem 0.9rem',
                        borderRadius: '10px',
                        border: isSelected ? `2px solid ${cat.color}` : '1px solid #E2E8F0',
                        backgroundColor: isSelected ? cat.bg : '#FFFFFF',
                        cursor: 'pointer',
                        textAlign: 'left',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <Icon size={18} color={cat.color} />
                      <span style={{ fontSize: '0.86rem', fontWeight: isSelected ? 700 : 500, color: isSelected ? '#0F172A' : '#475569' }}>
                        {cat.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <form onSubmit={handleSubmitRequest}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem', marginBottom: '1.25rem' }}>
                
                {/* Associated Rental */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                    Associated Rental Appliance (Optional)
                  </label>
                  <select
                    value={reqRentalId}
                    onChange={(e) => setReqRentalId(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: '1px solid #CBD5E1',
                      fontSize: '0.88rem',
                      backgroundColor: '#FFFFFF',
                      outline: 'none'
                    }}
                  >
                    <option value="">-- General / Not Appliance Specific --</option>
                    {rentals.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.rental_id} — {r.appliance_details?.name || r.appliance?.name || 'Appliance'} ({r.status})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Priority */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                    Urgency Level
                  </label>
                  <select
                    value={hazardDetected ? 'urgent' : reqPriority}
                    onChange={(e) => setReqPriority(e.target.value)}
                    disabled={hazardDetected}
                    style={{
                      width: '100%',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      border: hazardDetected ? '2px solid #EF4444' : '1px solid #CBD5E1',
                      fontSize: '0.88rem',
                      backgroundColor: hazardDetected ? '#FEF2F2' : '#FFFFFF',
                      outline: 'none',
                      fontWeight: hazardDetected ? 700 : 500,
                      color: hazardDetected ? '#B91C1C' : '#334155'
                    }}
                  >
                    <option value="low">Low — Routine Question or Minor Inquiry</option>
                    <option value="medium">Medium — Standard Request (Within 24 Hours)</option>
                    <option value="high">High — Priority / Urgent Billing or Appliance Fault</option>
                    <option value="urgent">Urgent — Immediate Breakdown / Emergency</option>
                  </select>
                </div>
              </div>

              {/* Subject */}
              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                  Subject *
                </label>
                <input
                  type="text"
                  placeholder="E.g. Refrigerator not cooling properly, or payment debited but not reflected..."
                  value={reqSubject}
                  onChange={(e) => setReqSubject(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.75rem 0.95rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.9rem',
                    outline: 'none'
                  }}
                  required
                />
              </div>

              {/* Description */}
              <div style={{ marginBottom: '1.5rem' }}>
                <label style={{ display: 'block', fontSize: '0.84rem', fontWeight: 700, color: '#334155', marginBottom: '0.4rem' }}>
                  Detailed Description *
                </label>
                <textarea
                  rows={4}
                  placeholder="Describe what occurred, any error codes displayed, date/time noticed, and symptoms observed..."
                  value={reqDescription}
                  onChange={(e) => setReqDescription(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.85rem',
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '0.9rem',
                    fontFamily: 'inherit',
                    outline: 'none'
                  }}
                  required
                />
              </div>

              {/* CRITICAL SAFETY HAZARD DETECTED BANNER */}
              {hazardDetected && (
                <div style={{
                  backgroundColor: '#FEF2F2',
                  border: '2px solid #EF4444',
                  borderRadius: '10px',
                  padding: '1.25rem',
                  marginBottom: '1.5rem',
                  color: '#991B1B'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', marginBottom: '0.5rem' }}>
                    <Flame size={22} color="#DC2626" />
                    <h4 style={{ fontSize: '1rem', fontWeight: 800, margin: 0, color: '#B91C1C' }}>
                      CRITICAL ELECTRICAL & FIRE HAZARD DETECTED ({detectedHazardWords.join(', ')})
                    </h4>
                  </div>
                  <ul style={{ margin: '0 0 0.75rem 1.25rem', padding: 0, fontSize: '0.86rem', lineHeight: 1.5 }}>
                    <li><strong>Do NOT touch the appliance</strong> with bare or wet hands.</li>
                    <li>Immediately turn off the main wall power socket or MCB breaker if safe.</li>
                    <li>Priority has been automatically escalated to <strong>URGENT</strong> for emergency technician dispatch.</li>
                  </ul>
                </div>
              )}

              {/* Diagnostic Inline Tool Button */}
              {diagnosticResult && (
                <div style={{
                  backgroundColor: '#F8FAFC',
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '1.25rem',
                  marginBottom: '1.5rem'
                }}>
                  <h4 style={{ fontSize: '0.95rem', fontWeight: 800, color: '#0F172A', display: 'flex', alignItems: 'center', gap: '0.45rem', margin: '0 0 0.5rem 0' }}>
                    <CheckCircle2 size={18} color="#059669" /> Diagnostic Findings & Safe Steps
                  </h4>
                  {diagnosticResult.findings?.map((f, idx) => (
                    <div key={idx} style={{ fontSize: '0.86rem', color: '#334155', marginBottom: '0.3rem' }}>
                      • {f}
                    </div>
                  ))}
                  {diagnosticResult.recommended_steps && diagnosticResult.recommended_steps.length > 0 && (
                    <div style={{ marginTop: '0.75rem', paddingTop: '0.75rem', borderTop: '1px dashed #CBD5E1' }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', marginBottom: '0.35rem' }}>
                        Safe Manufacturer Troubleshooting:
                      </div>
                      {diagnosticResult.recommended_steps.slice(0, 3).map((s, idx) => (
                        <div key={idx} style={{ fontSize: '0.84rem', color: '#475569', marginBottom: '0.25rem' }}>
                          ✓ {s}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Actions Row */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
                <button
                  type="button"
                  onClick={handleRunDiagnosis}
                  disabled={isDiagnosing || !reqDescription.trim()}
                  style={{
                    backgroundColor: '#F1F5F9',
                    border: '1px solid #CBD5E1',
                    borderRadius: '8px',
                    padding: '0.65rem 1.15rem',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    color: '#1E293B',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.45rem'
                  }}
                >
                  <Zap size={16} color="var(--blue-primary)" />
                  {isDiagnosing ? 'Inspecting Records...' : 'Run Auto-Diagnosis'}
                </button>

                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button
                    type="button"
                    onClick={() => switchTab('tickets')}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="btn btn-primary"
                    style={{ fontWeight: 700, padding: '0.65rem 1.6rem' }}
                  >
                    {submitting ? 'Submitting Request...' : 'Submit Support Request'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        )}

      </div>

      {/* 4. TICKET DETAILS MODAL */}
      {selectedTicket && (
        <Modal
          isOpen={detailModalOpen}
          onClose={() => setDetailModalOpen(false)}
          title={`Support Ticket #${selectedTicket.ticket_id}`}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <StatusBadge status={selectedTicket.status} />
              <span style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: selectedTicket.priority === 'urgent' ? '#FEE2E2' : selectedTicket.priority === 'high' ? '#FEF3C7' : '#EFF6FF',
                color: selectedTicket.priority === 'urgent' ? '#B91C1C' : selectedTicket.priority === 'high' ? '#B45309' : '#1E40AF',
                textTransform: 'uppercase'
              }}>
                {selectedTicket.priority} PRIORITY
              </span>
              <span style={{ fontSize: '0.82rem', color: '#64748B' }}>
                Category: <strong>{selectedTicket.category_display || selectedTicket.category}</strong>
              </span>
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Subject</div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                {selectedTicket.subject}
              </h3>
            </div>

            <div>
              <div style={{ fontSize: '0.78rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Description</div>
              <p style={{ color: '#334155', fontSize: '0.9rem', lineHeight: 1.5, marginTop: '2px', whiteSpace: 'pre-wrap' }}>
                {selectedTicket.description}
              </p>
            </div>

            {selectedTicket.diagnostic_steps && (
              <div style={{ backgroundColor: '#F8FAFC', padding: '0.9rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
                <div style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                  Diagnostic Records
                </div>
                <div style={{ fontSize: '0.84rem', color: '#334155', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                  {selectedTicket.diagnostic_steps}
                </div>
              </div>
            )}

            {selectedTicket.admin_response ? (
              <div style={{ backgroundColor: '#ECFDF5', padding: '1rem', borderRadius: '8px', border: '1px solid #A7F3D0' }}>
                <div style={{ fontSize: '0.78rem', color: '#047857', fontWeight: 800, textTransform: 'uppercase', marginBottom: '4px' }}>
                  ✓ Official Response from {selectedTicket.assigned_staff_name || selectedTicket.assigned_team || 'Support Specialist'}
                </div>
                <p style={{ margin: 0, color: '#065F46', fontSize: '0.9rem', lineHeight: 1.5, whiteSpace: 'pre-wrap' }}>
                  {selectedTicket.admin_response}
                </p>
              </div>
            ) : (
              <div style={{ backgroundColor: '#FFFBEB', padding: '0.85rem', borderRadius: '8px', border: '1px solid #FDE68A', color: '#92400E', fontSize: '0.84rem' }}>
                ⏳ Assigned to <strong>{selectedTicket.assigned_team || 'Customer Support'}</strong>. Our engineer will respond within our 2-4 business hour SLA.
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setDetailModalOpen(false)}
                className="btn btn-secondary"
              >
                Close
              </button>
            </div>
          </div>
        </Modal>
      )}

    </div>
  );
};

export default CustomerSupport;

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { rentalsApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import Modal from '../../components/common/Modal';
import { 
  ShieldAlert, 
  Clock, 
  Search, 
  RefreshCw, 
  PhoneCall, 
  Sliders, 
  FileText, 
  AlertTriangle, 
  CheckCircle2, 
  DollarSign, 
  Send,
  User,
  ExternalLink,
  ShieldCheck,
  ChevronDown,
  Layers
} from 'lucide-react';

const AdminOverdueDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('-days_overdue');
  const [runningJob, setRunningJob] = useState(false);

  // Fee adjustment modal
  const [waiveModalOpen, setWaiveModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [newFee, setNewFee] = useState('0');
  const [waiveReason, setWaiveReason] = useState('');
  const [submittingWaiver, setSubmittingWaiver] = useState(false);

  // Contact log modal
  const [contactModalOpen, setContactModalOpen] = useState(false);
  const [contactChannel, setContactChannel] = useState('phone');
  const [contactOutcome, setContactOutcome] = useState('promised_to_pay');
  const [promisedDate, setPromisedDate] = useState('');
  const [contactNotes, setContactNotes] = useState('');
  const [submittingContact, setSubmittingContact] = useState(false);

  // Policy modal
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [policyData, setPolicyData] = useState(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  const { addToast } = useNotification();

  const fetchDashboardData = () => {
    setLoading(true);
    rentalsApi.getAdminOverdueDashboard({
      status: statusFilter,
      search: search,
      sort_by: sortBy
    })
      .then((res) => {
        setData(res.data);
        setPolicyData(res.data.policy);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchDashboardData();
  }, [statusFilter, sortBy]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    fetchDashboardData();
  };

  const handleTriggerJob = async () => {
    setRunningJob(true);
    try {
      const res = await rentalsApi.triggerOverdueProcessing();
      setRunningJob(false);
      addToast(
        `Automated run completed: Checked ${res.data?.metrics?.active_rentals_checked} rentals, dispatched ${res.data?.metrics?.reminders_dispatched} reminders.`,
        'success'
      );
      fetchDashboardData();
    } catch (err) {
      setRunningJob(false);
      addToast('Failed to trigger overdue processing.', 'error');
    }
  };

  const handleOpenWaiveModal = (inv) => {
    setSelectedInvoice(inv);
    setNewFee('0');
    setWaiveReason('');
    setWaiveModalOpen(true);
  };

  const handleSubmitWaiver = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    if (!waiveReason.trim()) {
      addToast('Please provide an administrative reason for the waiver/adjustment.', 'error');
      return;
    }

    setSubmittingWaiver(true);
    try {
      const res = await rentalsApi.waiveLateFee(selectedInvoice.id, {
        new_late_fee: parseFloat(newFee || 0),
        reason: waiveReason
      });
      setSubmittingWaiver(false);
      setWaiveModalOpen(false);
      addToast(res.data?.message || 'Late fee adjusted successfully.', 'success');
      fetchDashboardData();
    } catch (err) {
      setSubmittingWaiver(false);
      addToast(err.response?.data?.error || 'Failed to adjust late fee.', 'error');
    }
  };

  const handleOpenContactModal = (inv) => {
    setSelectedInvoice(inv);
    setContactChannel('phone');
    setContactOutcome('promised_to_pay');
    setPromisedDate('');
    setContactNotes('');
    setContactModalOpen(true);
  };

  const handleSubmitContact = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    if (!contactNotes.trim()) {
      addToast('Please enter customer contact notes.', 'error');
      return;
    }

    setSubmittingContact(true);
    try {
      const res = await rentalsApi.logContactAttempt(selectedInvoice.id, {
        contact_channel: contactChannel,
        contact_outcome: contactOutcome,
        promised_payment_date: promisedDate || null,
        notes: contactNotes
      });
      setSubmittingContact(false);
      setContactModalOpen(false);
      addToast(res.data?.message || 'Contact attempt recorded.', 'success');
      fetchDashboardData();
    } catch (err) {
      setSubmittingContact(false);
      addToast(err.response?.data?.error || 'Failed to record contact attempt.', 'error');
    }
  };

  const handleDispatchReminder = async (inv) => {
    try {
      const res = await rentalsApi.triggerReminder(inv.id, { stage: 'custom_manual' });
      addToast(res.data?.message || 'Reminder notification dispatched to customer.', 'success');
      fetchDashboardData();
    } catch (err) {
      addToast('Failed to dispatch reminder.', 'error');
    }
  };

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      const res = await rentalsApi.updateLateFeePolicy(policyData);
      setSavingPolicy(false);
      setPolicyModalOpen(false);
      addToast('Late fee policy updated successfully.', 'success');
      fetchDashboardData();
    } catch (err) {
      setSavingPolicy(false);
      addToast('Failed to update late fee policy.', 'error');
    }
  };

  const metrics = data?.metrics || {
    total_outstanding_balance: 0,
    total_late_fees: 0,
    total_unpaid_invoices: 0,
    overdue_count: 0,
    escalated_count: 0,
    grace_period_count: 0,
    disputed_count: 0
  };

  return (
    <div style={{ padding: '2rem', display: 'flex', flexDirection: 'column', gap: '2rem' }}>
      
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            REVENUE RECOVERY & ACCOUNTS RECEIVABLE
          </div>
          <h1 style={{ fontSize: '1.9rem', fontWeight: 800, color: 'var(--navy-primary)', marginTop: '2px' }}>
            Overdue Accounts & Recovery Management
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '2px' }}>
            Monitor past-due leases, grace period compliance, automated reminders, and administrative recovery decisions.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
          <button
            onClick={() => setPolicyModalOpen(true)}
            className="btn btn-secondary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem' }}
          >
            <Sliders size={16} /> Late-Fee Policy ({data?.policy?.grace_period_days || 3}D Grace)
          </button>
          <button
            onClick={handleTriggerJob}
            disabled={runningJob}
            className="btn btn-primary"
            style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontSize: '0.85rem', fontWeight: 700 }}
          >
            <RefreshCw size={16} className={runningJob ? 'spin-animation' : ''} />
            {runningJob ? 'Processing Engine...' : 'Run Overdue Processing'}
          </button>
        </div>
      </div>

      {/* KPI Cards Strip */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '1.25rem'
      }}>
        <div className="app-card" style={{ padding: '1.25rem', borderLeft: '4px solid #DC2626' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Total Overdue Balance</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#DC2626', marginTop: '4px' }}>
            ₹{metrics.total_outstanding_balance.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '4px' }}>Across {metrics.total_unpaid_invoices} unpaid invoices</div>
        </div>

        <div className="app-card" style={{ padding: '1.25rem', borderLeft: '4px solid #D97706' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Late Fees Accrued</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#D97706', marginTop: '4px' }}>
            ₹{metrics.total_late_fees.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '4px' }}>Post-grace period policy charges</div>
        </div>

        <div className="app-card" style={{ padding: '1.25rem', borderLeft: '4px solid #991B1B' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Escalated Accounts (7+ Days)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#991B1B', marginTop: '4px' }}>
            {metrics.escalated_count}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '4px' }}>Requires staff recovery contact</div>
        </div>

        <div className="app-card" style={{ padding: '1.25rem', borderLeft: '4px solid #2563EB' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>In Grace Period (Zero Fees)</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#2563EB', marginTop: '4px' }}>
            {metrics.grace_period_count}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '4px' }}>Within 3-day grace window</div>
        </div>

        <div className="app-card" style={{ padding: '1.25rem', borderLeft: '4px solid #7C3AED' }}>
          <div style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 700, textTransform: 'uppercase' }}>Billing Disputes</div>
          <div style={{ fontSize: '1.6rem', fontWeight: 800, color: '#7C3AED', marginTop: '4px' }}>
            {metrics.disputed_count}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#94A3B8', marginTop: '4px' }}>Linked to active support tickets</div>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="app-card" style={{ padding: '1.5rem' }}>
        
        {/* Filter & Search Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
          
          {/* Tabs */}
          <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: 'All Unpaid' },
              { id: 'overdue', label: 'Overdue' },
              { id: 'in_grace_period', label: 'In Grace Period' },
              { id: 'escalated', label: 'Escalated (7+ Days)' },
              { id: 'partially_paid', label: 'Partially Paid' },
              { id: 'disputed', label: 'Disputed' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setStatusFilter(tab.id)}
                style={{
                  padding: '0.4rem 0.85rem',
                  borderRadius: '6px',
                  border: statusFilter === tab.id ? '1px solid var(--blue-primary)' : '1px solid #E2E8F0',
                  backgroundColor: statusFilter === tab.id ? '#EFF6FF' : '#FFFFFF',
                  color: statusFilter === tab.id ? 'var(--blue-primary)' : '#475569',
                  fontWeight: statusFilter === tab.id ? 700 : 500,
                  fontSize: '0.82rem',
                  cursor: 'pointer'
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Search & Sort */}
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <form onSubmit={handleSearchSubmit} style={{ position: 'relative', width: '260px' }}>
              <Search size={16} color="#94A3B8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                className="form-control"
                placeholder="Search customer, invoice, rental..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: '2.1rem', fontSize: '0.84rem' }}
              />
            </form>

            <select
              className="form-control"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{ fontSize: '0.84rem', width: '180px' }}
            >
              <option value="-days_overdue">Days Overdue (High-Low)</option>
              <option value="days_overdue">Days Overdue (Low-High)</option>
              <option value="-balance_due">Balance Due (High-Low)</option>
              <option value="due_date">Due Date (Oldest First)</option>
            </select>
          </div>

        </div>

        {/* Overdue Table */}
        {loading ? (
          <SkeletonLoader count={5} height="70px" />
        ) : !data?.invoices || data.invoices.length === 0 ? (
          <div style={{ padding: '3.5rem', textAlign: 'center', color: '#94A3B8' }}>
            <div style={{ width: '56px', height: '56px', borderRadius: '50%', backgroundColor: '#F0FDF4', color: '#16A34A', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1rem' }}>
              <CheckCircle2 size={28} />
            </div>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--navy-primary)' }}>Zero Overdue Accounts</div>
            <p style={{ fontSize: '0.85rem', marginTop: '4px' }}>All rental invoices in this category are completely settled.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="app-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Rental / Appliance</th>
                  <th>Invoice / Month</th>
                  <th>Due Date & Overdue</th>
                  <th>Principal</th>
                  <th>Late Fee</th>
                  <th>Total Balance</th>
                  <th>Reminders Sent</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {data.invoices.map((inv) => {
                  const isOverdue = inv.days_overdue > (data.policy?.grace_period_days || 3);
                  const inGrace = inv.days_overdue > 0 && inv.days_overdue <= (data.policy?.grace_period_days || 3);

                  return (
                    <tr key={inv.id}>
                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--navy-primary)', fontSize: '0.88rem' }}>
                          {inv.customer_name || 'Customer'}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#64748B' }}>{inv.customer_email}</div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, color: 'var(--blue-primary)', fontSize: '0.85rem' }}>
                          {inv.rental_id_code}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: '#475569' }}>{inv.appliance_name}</div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 700, color: 'var(--navy-primary)', fontSize: '0.85rem' }}>
                          {inv.invoice_number}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#94A3B8' }}>Month {inv.billing_month_number}</div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem', color: isOverdue ? '#DC2626' : 'var(--text-primary)' }}>
                          {inv.due_date}
                        </div>
                        <div style={{
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: isOverdue ? '#991B1B' : inGrace ? '#92400E' : '#0369A1'
                        }}>
                          {isOverdue 
                            ? `${inv.days_overdue} Days Overdue ${inv.is_escalated ? '🚨 [ESCALATED]' : ''}`
                            : inGrace 
                            ? `Grace Period (${inv.days_overdue}d over)`
                            : `Due in ${Math.abs(inv.days_overdue)} days`
                          }
                        </div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>
                          ₹{parseFloat(inv.rent_amount || 0).toLocaleString()}
                        </div>
                      </td>

                      <td>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: inv.late_fee_amount > 0 ? '#DC2626' : '#64748B' }}>
                          ₹{parseFloat(inv.late_fee_amount || 0).toLocaleString()}
                        </div>
                        {inv.late_fee_waived > 0 && (
                          <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 600 }}>
                            -₹{inv.late_fee_waived} Waived
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ fontWeight: 800, fontSize: '0.95rem', color: isOverdue ? '#DC2626' : 'var(--navy-primary)' }}>
                          ₹{parseFloat(inv.balance_due || inv.total_due).toLocaleString()}
                        </div>
                        {inv.amount_paid > 0 && (
                          <div style={{ fontSize: '0.7rem', color: '#059669' }}>
                            ₹{inv.amount_paid} Paid
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ fontSize: '0.78rem', color: '#475569' }}>
                          {inv.reminder_logs && inv.reminder_logs.length > 0 ? (
                            <span>
                              <strong>{inv.reminder_logs.length}</strong> sent • Last: {inv.reminder_logs[0]?.reminder_stage}
                            </span>
                          ) : (
                            <span style={{ color: '#94A3B8' }}>None yet</span>
                          )}
                        </div>
                        {inv.recovery_contacts && inv.recovery_contacts.length > 0 && (
                          <div style={{ fontSize: '0.72rem', color: 'var(--blue-primary)', fontWeight: 600 }}>
                            {inv.recovery_contacts.length} Contact(s) Logged
                          </div>
                        )}
                      </td>

                      <td>
                        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                          <button
                            onClick={() => handleOpenWaiveModal(inv)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
                            title="Waive or Adjust Late Fee"
                          >
                            Waive Fee
                          </button>

                          <button
                            onClick={() => handleOpenContactModal(inv)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', color: 'var(--blue-primary)' }}
                            title="Log Customer Contact Attempt"
                          >
                            <PhoneCall size={12} /> Contact
                          </button>

                          <button
                            onClick={() => handleDispatchReminder(inv)}
                            className="btn btn-secondary btn-sm"
                            style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem' }}
                            title="Dispatch Immediate Reminder"
                          >
                            <Send size={12} />
                          </button>

                          {inv.support_ticket && (
                            <Link
                              to="/support/tickets"
                              className="btn btn-sm"
                              style={{ fontSize: '0.75rem', padding: '0.3rem 0.6rem', backgroundColor: '#EDE9FE', color: '#6D28D9', textDecoration: 'none' }}
                              title="View Linked Support Ticket"
                            >
                              Ticket #{inv.support_ticket}
                            </Link>
                          )}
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

      {/* Waive / Adjust Late Fee Modal */}
      <Modal
        isOpen={waiveModalOpen}
        onClose={() => setWaiveModalOpen(false)}
        title={selectedInvoice ? `Waive / Adjust Fee: ${selectedInvoice.invoice_number}` : 'Fee Waiver'}
      >
        {selectedInvoice && (
          <form onSubmit={handleSubmitWaiver} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                <span style={{ color: '#64748B' }}>Customer:</span>
                <span style={{ fontWeight: 700 }}>{selectedInvoice.customer_name} ({selectedInvoice.customer_email})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                <span style={{ color: '#64748B' }}>Rental ID:</span>
                <span>{selectedInvoice.rental_id_code} ({selectedInvoice.appliance_name})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.4rem', fontSize: '0.85rem' }}>
                <span style={{ color: '#64748B' }}>Current Late Fee Applied:</span>
                <span style={{ fontWeight: 700, color: '#DC2626' }}>₹{selectedInvoice.late_fee_amount}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                <span style={{ color: '#64748B' }}>Current Total Balance Due:</span>
                <span style={{ fontWeight: 800 }}>₹{selectedInvoice.balance_due}</span>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                New Late Fee Amount (₹) *
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max={parseFloat(selectedInvoice.late_fee_amount || 0)}
                className="form-control"
                value={newFee}
                onChange={(e) => setNewFee(e.target.value)}
                required
              />
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                Set to 0.00 for a 100% full fee waiver. Waived difference: ₹{(parseFloat(selectedInvoice.late_fee_amount || 0) - parseFloat(newFee || 0)).toFixed(2)}.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Administrative Reason & Audit Note *
              </label>
              <textarea
                className="form-control"
                rows={3}
                placeholder="Reason for waiver (e.g. Banking gateway delay, customer hardship, verified technician delay)..."
                value={waiveReason}
                onChange={(e) => setWaiveReason(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setWaiveModalOpen(false)}
                className="btn btn-secondary"
                disabled={submittingWaiver}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submittingWaiver}
              >
                {submittingWaiver ? 'Applying Waiver...' : 'Confirm Fee Waiver'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Log Contact Attempt Modal */}
      <Modal
        isOpen={contactModalOpen}
        onClose={() => setContactModalOpen(false)}
        title={selectedInvoice ? `Log Recovery Contact: ${selectedInvoice.customer_name}` : 'Log Contact'}
      >
        {selectedInvoice && (
          <form onSubmit={handleSubmitContact} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Contact Channel *
              </label>
              <select
                className="form-control"
                value={contactChannel}
                onChange={(e) => setContactChannel(e.target.value)}
              >
                <option value="phone">Phone Call</option>
                <option value="email">Direct Email</option>
                <option value="whatsapp">WhatsApp / SMS</option>
                <option value="in_person">In-Person Logistics Visit</option>
                <option value="ticket">Support Ticket Desk</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Outcome / Customer Response *
              </label>
              <select
                className="form-control"
                value={contactOutcome}
                onChange={(e) => setContactOutcome(e.target.value)}
              >
                <option value="promised_to_pay">Customer Promised to Pay by Date</option>
                <option value="payment_arrangement_agreed">Agreed on Payment Arrangement / Split</option>
                <option value="hardship_reported">Financial Hardship / Difficulty Reported</option>
                <option value="disputed_charge">Disputed Billing / Charges</option>
                <option value="unreachable">Customer Unreachable / No Answer</option>
                <option value="resolved">Resolved & Paid Immediately</option>
              </select>
            </div>

            {contactOutcome === 'promised_to_pay' && (
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Promised Payment Date
                </label>
                <input
                  type="date"
                  className="form-control"
                  value={promisedDate}
                  onChange={(e) => setPromisedDate(e.target.value)}
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Detailed Conversation Notes & Action Items *
              </label>
              <textarea
                className="form-control"
                rows={3}
                placeholder="Details of customer response, agreed follow-up timeline, or difficulties discussed..."
                value={contactNotes}
                onChange={(e) => setContactNotes(e.target.value)}
                required
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setContactModalOpen(false)}
                className="btn btn-secondary"
                disabled={submittingContact}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submittingContact}
              >
                {submittingContact ? 'Logging...' : 'Save Contact Record'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Late-Fee Policy Modal */}
      <Modal
        isOpen={policyModalOpen}
        onClose={() => setPolicyModalOpen(false)}
        title="Configure Overdue Late-Fee Policy"
      >
        {policyData && (
          <form onSubmit={handleSavePolicy} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Complimentary Grace Period (Days) *
              </label>
              <input
                type="number"
                min="0"
                max="14"
                className="form-control"
                value={policyData.grace_period_days}
                onChange={(e) => setPolicyData({ ...policyData, grace_period_days: parseInt(e.target.value) || 0 })}
                required
              />
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                Default: 3 days. No late fees are ever charged during this initial window.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Late Fee Type *
              </label>
              <select
                className="form-control"
                value={policyData.fee_type}
                onChange={(e) => setPolicyData({ ...policyData, fee_type: e.target.value })}
              >
                <option value="percentage">Percentage of Monthly Rent</option>
                <option value="fixed">Fixed Flat Fee</option>
              </select>
            </div>

            {policyData.fee_type === 'percentage' ? (
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Fee Rate (%) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  className="form-control"
                  value={policyData.fee_rate}
                  onChange={(e) => setPolicyData({ ...policyData, fee_rate: parseFloat(e.target.value) || 0 })}
                  required
                />
              </div>
            ) : (
              <div>
                <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                  Fixed Flat Fee (₹) *
                </label>
                <input
                  type="number"
                  min="0"
                  className="form-control"
                  value={policyData.fixed_amount}
                  onChange={(e) => setPolicyData({ ...policyData, fixed_amount: parseFloat(e.target.value) || 0 })}
                  required
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Maximum Late-Fee Cap (₹) *
              </label>
              <input
                type="number"
                min="0"
                className="form-control"
                value={policyData.max_cap}
                onChange={(e) => setPolicyData({ ...policyData, max_cap: parseFloat(e.target.value) || 0 })}
                required
              />
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                Strict ceiling to prevent disproportionate penalties as required by policy.
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setPolicyModalOpen(false)}
                className="btn btn-secondary"
                disabled={savingPolicy}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={savingPolicy}
              >
                {savingPolicy ? 'Saving Policy...' : 'Save Policy Settings'}
              </button>
            </div>
          </form>
        )}
      </Modal>

    </div>
  );
};

export default AdminOverdueDashboard;

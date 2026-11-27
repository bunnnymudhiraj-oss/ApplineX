import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { rentalsApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import Modal from '../common/Modal';
import { 
  AlertTriangle, 
  CreditCard, 
  Clock, 
  HelpCircle, 
  ShieldAlert, 
  FileText, 
  ChevronRight, 
  RefreshCw,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

const OverduePaymentBanner = ({ onPaymentSettled }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState(null);
  const [customAmount, setCustomAmount] = useState('');
  const [payMethod, setPayMethod] = useState('card');
  const [processingPay, setProcessingPay] = useState(false);

  const [disputeModalOpen, setDisputeModalOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeDetails, setDisputeDetails] = useState('');
  const [submittingDispute, setSubmittingDispute] = useState(false);

  const [troubleshootModalOpen, setTroubleshootModalOpen] = useState(false);

  const { addToast } = useNotification();

  const fetchSummary = () => {
    setLoading(true);
    rentalsApi.getCustomerOverdueSummary()
      .then((res) => {
        setData(res.data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchSummary();
  }, []);

  if (loading || !data || !data.invoices || data.invoices.length === 0) {
    return null;
  }

  const overdueInvoices = data.invoices.filter((i) => i.days_overdue > 0);
  const hasOverdue = overdueInvoices.length > 0;
  const isGracePeriodOnly = !hasOverdue && data.invoices.some((i) => i.status === 'in_grace_period');

  const handleOpenPay = (inv) => {
    setSelectedInvoice(inv);
    setCustomAmount(inv.balance_due || inv.total_due);
    setPayModalOpen(true);
  };

  const handleOpenDispute = (inv) => {
    setSelectedInvoice(inv);
    setDisputeReason('');
    setDisputeDetails('');
    setDisputeModalOpen(true);
  };

  const handleProcessPayment = async (e) => {
    e.preventDefault();
    if (!selectedInvoice) return;
    const amountVal = parseFloat(customAmount);
    if (!amountVal || amountVal <= 0) {
      addToast('Please enter a valid payment amount.', 'error');
      return;
    }

    setProcessingPay(true);
    try {
      const res = await rentalsApi.payInvoice(selectedInvoice.id, {
        amount: amountVal,
        payment_method: payMethod
      });
      setProcessingPay(false);
      setPayModalOpen(false);
      addToast(res.data?.message || 'Payment processed successfully!', 'success');
      fetchSummary();
      if (onPaymentSettled) onPaymentSettled();
    } catch (err) {
      setProcessingPay(false);
      addToast(err.response?.data?.error || 'Payment failed. Please retry.', 'error');
    }
  };

  const handleSubmitDispute = async (e) => {
    e.preventDefault();
    if (!disputeReason.trim()) {
      addToast('Please provide a reason for disputing this invoice.', 'error');
      return;
    }

    setSubmittingDispute(true);
    try {
      const res = await rentalsApi.disputeInvoice(selectedInvoice.id, {
        reason: disputeReason,
        details: disputeDetails
      });
      setSubmittingDispute(false);
      setDisputeModalOpen(false);
      addToast(res.data?.message || 'Billing dispute submitted. Support ticket opened.', 'success');
      fetchSummary();
    } catch (err) {
      setSubmittingDispute(false);
      addToast(err.response?.data?.error || 'Failed to submit dispute.', 'error');
    }
  };

  return (
    <>
      <div style={{
        backgroundColor: hasOverdue ? '#FEF2F2' : isGracePeriodOnly ? '#FFFBEB' : '#F0F9FF',
        border: `1.5px solid ${hasOverdue ? '#F87171' : isGracePeriodOnly ? '#FCD34D' : '#BAE6FD'}`,
        borderRadius: '14px',
        padding: '1.25rem 1.5rem',
        marginBottom: '2rem',
        boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
      }}>
        {/* Top Banner Row */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              backgroundColor: hasOverdue ? '#FEE2E2' : isGracePeriodOnly ? '#FEF3C7' : '#E0F2FE',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              {hasOverdue ? (
                <ShieldAlert size={24} color="#DC2626" />
              ) : isGracePeriodOnly ? (
                <Clock size={24} color="#D97706" />
              ) : (
                <AlertCircle size={24} color="#0284C7" />
              )}
            </div>

            <div>
              <div style={{
                fontSize: '0.78rem',
                fontWeight: 800,
                color: hasOverdue ? '#DC2626' : isGracePeriodOnly ? '#B45309' : '#0284C7',
                textTransform: 'uppercase',
                letterSpacing: '0.06em'
              }}>
                {hasOverdue ? 'ACTION REQUIRED — OVERDUE RENTAL PAYMENT' : isGracePeriodOnly ? 'PAYMENT IN GRACE PERIOD (ZERO LATE FEES)' : 'UPCOMING PAYMENT DUE'}
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--navy-primary)', margin: '2px 0 0' }}>
                Total Outstanding Balance: ₹{data.total_balance_due.toLocaleString()}
                {data.total_late_fees > 0 && (
                  <span style={{ fontSize: '0.85rem', fontWeight: 600, color: '#DC2626', marginLeft: '0.5rem' }}>
                    (Includes ₹{data.total_late_fees.toLocaleString()} authorized late fees)
                  </span>
                )}
              </h3>
              <p style={{ fontSize: '0.82rem', color: '#64748B', margin: '3px 0 0' }}>
                {hasOverdue 
                  ? 'Your account has overdue rental dues past the complimentary grace period. Please settle your balance or request support.'
                  : `Next billing due date: ${data.next_due_date || 'Upcoming'}. You have a 3-day grace period with zero penalties.`
                }
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button
              onClick={() => handleOpenPay(data.invoices[0])}
              className="btn btn-primary"
              style={{
                backgroundColor: hasOverdue ? '#DC2626' : 'var(--blue-primary)',
                borderColor: hasOverdue ? '#DC2626' : 'var(--blue-primary)',
                padding: '0.5rem 1.25rem',
                fontSize: '0.86rem',
                fontWeight: 700
              }}
            >
              Pay Now (₹{parseFloat(data.invoices[0]?.balance_due || 0).toLocaleString()})
            </button>
            <button
              onClick={() => setTroubleshootModalOpen(true)}
              className="btn btn-secondary btn-sm"
              style={{ fontSize: '0.82rem', borderColor: '#CBD5E1' }}
            >
              <HelpCircle size={15} /> Payment Troubleshooting
            </button>
          </div>
        </div>

        {/* Invoice breakdown items */}
        <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {data.invoices.map((inv) => {
            const isOverdue = inv.days_overdue > (data.policy?.grace_period_days || 3);
            const inGrace = inv.days_overdue > 0 && inv.days_overdue <= (data.policy?.grace_period_days || 3);

            return (
              <div
                key={inv.id}
                style={{
                  backgroundColor: '#FFFFFF',
                  borderRadius: '10px',
                  border: '1px solid #E2E8F0',
                  padding: '0.85rem 1rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '0.75rem'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong style={{ fontSize: '0.92rem', color: 'var(--navy-primary)' }}>
                      {inv.appliance_name} • Month {inv.billing_month_number}
                    </strong>
                    <span style={{ fontSize: '0.78rem', color: '#64748B' }}>({inv.invoice_number})</span>
                    
                    {/* Badge */}
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      backgroundColor: isOverdue ? '#FEE2E2' : inGrace ? '#FEF3C7' : inv.status === 'partially_paid' ? '#E0F2FE' : '#F1F5F9',
                      color: isOverdue ? '#991B1B' : inGrace ? '#92400E' : inv.status === 'partially_paid' ? '#0369A1' : '#475569'
                    }}>
                      {isOverdue 
                        ? `OVERDUE (${inv.days_overdue} DAYS)`
                        : inGrace 
                        ? `GRACE PERIOD (${inv.days_overdue}D OVERDUE - ZERO FEE)`
                        : inv.status.toUpperCase()
                      }
                    </span>
                  </div>

                  <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '3px' }}>
                    Due Date: <strong>{inv.due_date}</strong> • Rent: ₹{inv.rent_amount}
                    {inv.late_fee_amount > 0 && (
                      <span style={{ color: '#DC2626', fontWeight: 600 }}> + Late Fee: ₹{inv.late_fee_amount}</span>
                    )}
                    {inv.amount_paid > 0 && (
                      <span style={{ color: '#059669', fontWeight: 600 }}> (Paid: ₹{inv.amount_paid})</span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '1rem', fontWeight: 800, color: isOverdue ? '#DC2626' : 'var(--navy-primary)' }}>
                      ₹{parseFloat(inv.balance_due || inv.total_due).toLocaleString()}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#94A3B8' }}>Balance Due</div>
                  </div>

                  <button
                    onClick={() => handleOpenPay(inv)}
                    className="btn btn-primary btn-sm"
                    style={{ fontSize: '0.78rem', padding: '0.35rem 0.8rem' }}
                  >
                    Pay
                  </button>

                  <button
                    onClick={() => handleOpenDispute(inv)}
                    className="btn btn-secondary btn-sm"
                    style={{ fontSize: '0.75rem', padding: '0.35rem 0.65rem', color: '#64748B' }}
                    title="Report billing issue or question"
                  >
                    Dispute
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Pay Invoice Modal */}
      <Modal
        isOpen={payModalOpen}
        onClose={() => setPayModalOpen(false)}
        title={selectedInvoice ? `Pay Rental Invoice: ${selectedInvoice.invoice_number}` : 'Pay Invoice'}
      >
        {selectedInvoice && (
          <form onSubmit={handleProcessPayment} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ backgroundColor: '#F8FAFC', padding: '1rem', borderRadius: '8px', border: '1px solid #E2E8F0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem' }}>
                <span style={{ color: '#64748B' }}>Appliance:</span>
                <span style={{ fontWeight: 700, color: 'var(--navy-primary)' }}>{selectedInvoice.appliance_name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem' }}>
                <span style={{ color: '#64748B' }}>Invoice Due Date:</span>
                <span>{selectedInvoice.due_date}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem' }}>
                <span style={{ color: '#64748B' }}>Monthly Rent + GST:</span>
                <span>₹{(parseFloat(selectedInvoice.rent_amount) + parseFloat(selectedInvoice.tax_amount)).toLocaleString()}</span>
              </div>
              {selectedInvoice.late_fee_amount > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem', color: '#DC2626' }}>
                  <span>Authorized Late Fee:</span>
                  <span>+ ₹{parseFloat(selectedInvoice.late_fee_amount).toLocaleString()}</span>
                </div>
              )}
              {selectedInvoice.late_fee_waived > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem', fontSize: '0.88rem', color: '#059669' }}>
                  <span>Fee Waived by Admin:</span>
                  <span>- ₹{parseFloat(selectedInvoice.late_fee_waived).toLocaleString()}</span>
                </div>
              )}
              <div style={{ borderTop: '1px solid #CBD5E1', paddingTop: '0.5rem', display: 'flex', justifyContent: 'space-between', fontWeight: 800, fontSize: '1rem', color: 'var(--navy-primary)' }}>
                <span>Remaining Balance Due:</span>
                <span>₹{parseFloat(selectedInvoice.balance_due || selectedInvoice.total_due).toLocaleString()}</span>
              </div>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Payment Amount (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                max={parseFloat(selectedInvoice.balance_due || selectedInvoice.total_due)}
                className="form-control"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                required
              />
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>
                You may make a partial payment or pay the entire balance in full.
              </span>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Select Payment Mode
              </label>
              <select
                className="form-control"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value)}
              >
                <option value="card">Credit / Debit Card (Visa, MasterCard, RuPay)</option>
                <option value="upi">UPI / Instant QR (Google Pay, PhonePe, Paytm)</option>
                <option value="razorpay">NetBanking (SBI, HDFC, ICICI, Axis)</option>
              </select>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="btn btn-secondary"
                disabled={processingPay}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={processingPay}
              >
                {processingPay ? 'Processing Payment...' : `Confirm & Pay ₹${parseFloat(customAmount || 0).toLocaleString()}`}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Raise Dispute Modal */}
      <Modal
        isOpen={disputeModalOpen}
        onClose={() => setDisputeModalOpen(false)}
        title={selectedInvoice ? `Raise Billing Dispute: ${selectedInvoice.invoice_number}` : 'Billing Dispute'}
      >
        {selectedInvoice && (
          <form onSubmit={handleSubmitDispute} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <p style={{ fontSize: '0.85rem', color: '#475569', lineHeight: 1.5 }}>
              Raising a dispute flags this invoice for priority review by our Billing & Accounts team and automatically
              generates a linked Support Ticket. Overdue recovery actions will be temporarily paused during investigation.
            </p>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Reason for Dispute *
              </label>
              <select
                className="form-control"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                required
              >
                <option value="">-- Select dispute reason --</option>
                <option value="Payment already deducted from bank account">Payment already deducted from bank account</option>
                <option value="Incorrect late fee applied during grace period">Incorrect late fee applied during grace period</option>
                <option value="Appliance was returned or under repair">Appliance was returned or under repair</option>
                <option value="Billing cycle / duration discrepancy">Billing cycle / duration discrepancy</option>
                <option value="Temporary financial hardship assistance request">Temporary financial hardship assistance request</option>
                <option value="Other billing question">Other billing question</option>
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: '0.35rem' }}>
                Additional Details / Transaction Reference
              </label>
              <textarea
                className="form-control"
                rows={3}
                placeholder="Include transaction ID, date of payment, or explanation..."
                value={disputeDetails}
                onChange={(e) => setDisputeDetails(e.target.value)}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
              <button
                type="button"
                onClick={() => setDisputeModalOpen(false)}
                className="btn btn-secondary"
                disabled={submittingDispute}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="btn btn-primary"
                disabled={submittingDispute}
              >
                {submittingDispute ? 'Submitting Dispute...' : 'Open Dispute Ticket'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Payment Troubleshooting Guidance Modal */}
      <Modal
        isOpen={troubleshootModalOpen}
        onClose={() => setTroubleshootModalOpen(false)}
        title="Payment Failure Recovery & Guidance"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.88rem', color: '#334155' }}>
          <div style={{ padding: '0.75rem', backgroundColor: '#EFF6FF', borderRadius: '8px', border: '1px solid #BFDBFE' }}>
            <strong style={{ color: '#1E40AF' }}>ApplineX Payment Guarantee:</strong>
            <p style={{ margin: '3px 0 0', fontSize: '0.82rem', color: '#1E40AF' }}>
              If your bank account was debited but the invoice does not show as Paid, our automated gateway reconciles
              transactions within 2 hours. Zero double charges are ever applied.
            </p>
          </div>

          <div>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '4px' }}>
              Common Causes & Safe Resolution:
            </h4>
            <ul style={{ paddingLeft: '1.25rem', margin: 0, lineHeight: 1.6 }}>
              <li><strong>OTP Timeout:</strong> Bank OTP sessions expire after 3 minutes. Please retry with a stable internet connection.</li>
              <li><strong>E-Commerce Permissions:</strong> Ensure your debit/credit card has online transactions enabled in your mobile banking app.</li>
              <li><strong>UPI High Success Mode:</strong> Switching to UPI (Google Pay, PhonePe, Paytm) provides instant 99.4% confirmation.</li>
            </ul>
          </div>

          <div>
            <h4 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '4px' }}>
              Still having trouble?
            </h4>
            <p style={{ margin: 0, fontSize: '0.84rem' }}>
              Our dedicated Billing Support team can review your transaction ID or generate a direct UPI payment link.
            </p>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <button
              onClick={() => setTroubleshootModalOpen(false)}
              className="btn btn-secondary"
            >
              Close
            </button>
            <Link
              to="/dashboard/support"
              className="btn btn-primary"
              style={{ textDecoration: 'none' }}
              onClick={() => setTroubleshootModalOpen(false)}
            >
              Open Support Ticket →
            </Link>
          </div>
        </div>
      </Modal>
    </>
  );
};

export default OverduePaymentBanner;


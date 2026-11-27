import React, { useState, useEffect } from 'react';
import { rentalsApi } from '../../services/api';
import { useNotification } from '../../context/NotificationContext';
import { 
  X, 
  Calculator, 
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  ShieldCheck, 
  ArrowRight,
  TrendingDown,
  Info
} from 'lucide-react';

const SettlementCalculatorModal = ({ rental, isOpen, onClose, onSettlementInitiated }) => {
  const todayStr = new Date().toISOString().split('T')[0];
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [estimate, setEstimate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [reason, setReason] = useState('Relocation / No longer needed');
  const { addToast, addNotification } = useNotification();

  const fetchEstimate = async (dateVal) => {
    if (!rental?.id) return;
    setLoading(true);
    try {
      const res = await rentalsApi.getSettlementEstimate(rental.id, {
        cancellation_date: dateVal
      });
      setEstimate(res.data);
      setLoading(false);
    } catch (err) {
      console.error(err);
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && rental?.id) {
      fetchEstimate(selectedDate);
    }
  }, [isOpen, rental?.id, selectedDate]);

  if (!isOpen || !rental) return null;

  const handleRequestEarlyReturn = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await rentalsApi.requestSettlementQuote(rental.id, {
        cancellation_date: selectedDate,
        reason: reason
      });
      setSubmitting(false);
      addToast(`Early return requested! Settlement quote #${res.data.quote_id} locked.`, 'success');
      addNotification('Early Return Requested 🚚', `Settlement quote generated for ${rental.rental_id}. Logistics assigned for pickup.`, 'info');
      if (onSettlementInitiated) {
        onSettlementInitiated(res.data);
      }
      onClose();
    } catch (err) {
      setSubmitting(false);
      addToast(err.response?.data?.error || 'Failed to submit return request.', 'error');
    }
  };

  const netBalance = estimate ? parseFloat(estimate.net_settlement_balance || 0) : 0;
  const isPreDelivery = estimate?.is_pre_delivery;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 1100,
      padding: '1rem'
    }}>
      <div style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '16px',
        maxWidth: '680px',
        width: '100%',
        maxHeight: '92vh',
        display: 'flex',
        flexDirection: 'column',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          backgroundColor: '#0F172A',
          color: '#FFFFFF',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              backgroundColor: '#1E293B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Calculator size={20} color="#38BDF8" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800 }}>
                Rental Billing & Settlement Calculator
              </h3>
              <div style={{ fontSize: '0.78rem', color: '#94A3B8', marginTop: '2px' }}>
                {rental.appliance_details?.name || 'Smart Appliance'} • Contract #{rental.rental_id}
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              color: '#94A3B8',
              cursor: 'pointer',
              padding: '6px'
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* Scrollable Content */}
        <div style={{ padding: '1.5rem', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Policy & Date Picker Bar */}
          <div style={{
            backgroundColor: '#F8FAFC',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            padding: '1rem',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem'
          }}>
            <div>
              <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', fontWeight: 700, color: '#64748B' }}>
                Contractual Policy Applied
              </div>
              <div style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0F172A', marginTop: '2px' }}>
                {rental.proration_rule === 'daily_30_basis' 
                  ? 'Daily Prorated (30-day Month Basis)' 
                  : (rental.proration_rule === 'daily_actual_calendar' 
                    ? 'Daily Prorated (Actual Days in Month)' 
                    : 'Full Monthly Cycle Billing')}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                Monthly Rate: ₹{parseFloat(rental.monthly_rate).toLocaleString()} • Notice Period: {rental.notice_period_days || 7} Days
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', display: 'block', marginBottom: '4px' }}>
                Intended Return Date
              </label>
              <input
                type="date"
                className="form-control"
                value={selectedDate}
                min={rental.start_date}
                max={rental.end_date}
                onChange={(e) => setSelectedDate(e.target.value)}
                style={{ fontSize: '0.85rem', padding: '0.4rem 0.65rem' }}
              />
            </div>
          </div>

          {/* Loading Indicator */}
          {loading && (
            <div style={{ padding: '2rem', textAlign: 'center', color: '#64748B', fontSize: '0.9rem' }}>
              Calculating contractual billing, prorated days, and deposit eligibility...
            </div>
          )}

          {/* Calculation Breakdown */}
          {!loading && estimate && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              
              {/* Duration Summary Pill */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0.75rem 1rem',
                backgroundColor: '#EFF6FF',
                borderRadius: '10px',
                border: '1px solid #BFDBFE',
                fontSize: '0.85rem',
                color: '#1E40AF'
              }}>
                <div>
                  <strong>Active Tenure:</strong> {estimate.billable_full_months} month(s) and {estimate.billable_prorated_days} day(s)
                  <span style={{ fontSize: '0.78rem', marginLeft: '6px', color: '#3B82F6' }}>
                    ({estimate.total_active_days} days up to cutoff {estimate.effective_cutoff_date})
                  </span>
                </div>
                {estimate.notice_days_applied > 0 && (
                  <span style={{ fontSize: '0.75rem', fontWeight: 600, backgroundColor: '#DBEAFE', padding: '2px 8px', borderRadius: '6px' }}>
                    +{estimate.notice_days_applied}d Notice Included
                  </span>
                )}
              </div>

              {/* Itemized Table */}
              <div style={{ border: '1px solid #E2E8F0', borderRadius: '12px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F8FAFC', borderBottom: '1px solid #E2E8F0', color: '#475569', textAlign: 'left' }}>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 700 }}>Line Item Description</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 700, textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '0.75rem 1rem', fontWeight: 700, textAlign: 'center' }}>Type</th>
                    </tr>
                  </thead>
                  <tbody>
                    {estimate.itemized_breakdown.map((item, idx) => {
                      const isCredit = item.direction === 'refund' || item.direction === 'deposit';
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #F1F5F9', backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#FBFDFE' }}>
                          <td style={{ padding: '0.65rem 1rem', color: '#1E293B' }}>{item.description}</td>
                          <td style={{ padding: '0.65rem 1rem', textAlign: 'right', fontWeight: 700, color: isCredit ? '#059669' : '#DC2626' }}>
                            {isCredit ? '+' : '−'}₹{parseFloat(item.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                          <td style={{ padding: '0.65rem 1rem', textAlign: 'center' }}>
                            <span style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              padding: '2px 8px',
                              borderRadius: '999px',
                              backgroundColor: isCredit ? '#DCFCE7' : '#FEE2E2',
                              color: isCredit ? '#166534' : '#991B1B'
                            }}>
                              {item.direction}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Summary Cards Grid */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', backgroundColor: '#F8FAFC', border: '1px solid #E2E8F0' }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748B', fontWeight: 600 }}>Total Verified Rent Paid</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0F172A', marginTop: '2px' }}>
                    ₹{estimate.payments_already_received.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#64748B', marginTop: '2px' }}>
                    Gross Charges Incurred: ₹{estimate.gross_rental_charges.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>

                <div style={{ padding: '0.9rem 1rem', borderRadius: '10px', backgroundColor: '#F0FDF4', border: '1px solid #BBF7D0' }}>
                  <div style={{ fontSize: '0.75rem', color: '#166534', fontWeight: 600 }}>Refundable Security Deposit</div>
                  <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#166534', marginTop: '2px' }}>
                    ₹{estimate.net_deposit_refund.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: '#15803D', marginTop: '2px' }}>
                    Held on Record: ₹{estimate.security_deposit_held.toLocaleString('en-IN', { minimumFractionDigits: 2 })} (0 Deductions)
                  </div>
                </div>
              </div>

              {/* Final Settlement Net Banner */}
              <div style={{
                padding: '1.1rem 1.25rem',
                borderRadius: '12px',
                backgroundColor: netBalance >= 0 ? '#ECFDF5' : '#FEF2F2',
                border: netBalance >= 0 ? '1px solid #A7F3D0' : '1px solid #FECACA',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}>
                <div>
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', color: netBalance >= 0 ? '#047857' : '#B91C1C' }}>
                    {netBalance >= 0 ? 'Estimated Net Refund to You' : 'Estimated Net Balance Due'}
                  </div>
                  <div style={{ fontSize: '1.65rem', fontWeight: 900, color: netBalance >= 0 ? '#065F46' : '#991B1B', marginTop: '2px' }}>
                    ₹{Math.abs(netBalance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: netBalance >= 0 ? '#047857' : '#991B1B', maxWidth: '320px', lineHeight: 1.4 }}>
                  {netBalance >= 0 
                    ? 'Credited directly to your original payment method after doorstep pickup and QC inspection.'
                    : 'Remaining subscription dues required to complete contract closure.'}
                </div>
              </div>

              {/* Disclaimers & Notes */}
              <div style={{ display: 'flex', gap: '0.5rem', fontSize: '0.76rem', color: '#64748B', lineHeight: 1.4 }}>
                <Info size={16} color="#3B82F6" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>
                  <strong>Estimate Transparency Guarantee:</strong> This figure is a contractual calculation estimate based on your chosen date. 
                  Final settlement is confirmed after doorstep appliance pickup and QC verification. If the appliance has zero damages, you receive 100% of your eligible deposit refund.
                </span>
              </div>

              {/* Early Return Submission Form */}
              {rental.status === 'active' && (
                <form onSubmit={handleRequestEarlyReturn} style={{ borderTop: '1px solid #E2E8F0', paddingTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1E293B', display: 'block', marginBottom: '4px' }}>
                      Reason for Return / Closure
                    </label>
                    <select
                      className="form-control"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      style={{ fontSize: '0.85rem' }}
                    >
                      <option value="Relocation / Moving House">Relocation / Moving House</option>
                      <option value="Purchased Own Appliance">Purchased Own Appliance</option>
                      <option value="Tenure Completed / No Longer Needed">Tenure Completed / No Longer Needed</option>
                      <option value="Temporary Lifestyle Change">Temporary Lifestyle Change</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={onClose}
                      disabled={submitting}
                    >
                      Keep Appliance
                    </button>
                    <button
                      type="submit"
                      className="btn btn-primary"
                      disabled={submitting}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
                    >
                      {submitting ? 'Locking Quote...' : 'Confirm Return & Lock Settlement Quote'} <ArrowRight size={16} />
                    </button>
                  </div>
                </form>
              )}

            </div>
          )}

        </div>

      </div>
    </div>
  );
};

export default SettlementCalculatorModal;


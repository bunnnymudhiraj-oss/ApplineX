import React, { useState } from 'react';
import Modal from '../common/Modal';
import { 
  ShieldCheck, 
  RotateCcw, 
  Truck, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  FileText, 
  Sparkles,
  HelpCircle,
  Calendar,
  AlertTriangle,
  RefreshCw,
  Search,
  Scale
} from 'lucide-react';

const POLICY_SECTIONS = [
  {
    id: 1,
    title: '1. Free Cancellation Before Dispatch',
    category: 'cancellation',
    icon: CheckCircle2,
    iconColor: '#10B981',
    badge: '100% Full Refund',
    badgeBg: '#DCFCE7',
    badgeColor: '#15803D',
    summary: 'Cancel anytime prior to appliance dispatch directly from your dashboard with zero deductions.',
    details: [
      'Customers can cancel their rental booking anytime before the order transitions to "Dispatched" status via the Customer Dashboard (Active Rentals > Cancel Booking).',
      'You will receive a 100% full refund of all upfront fees paid, including the first month advance rent, refundable security deposit, delivery fee, and damage waiver fee.',
      'No cancellation penalties, handling charges, or administrative fees apply for cancellations made before dispatch.'
    ]
  },
  {
    id: 2,
    title: '2. Post-Dispatch Cancellation and Delivery Refusal',
    category: 'cancellation',
    icon: Truck,
    iconColor: '#F59E0B',
    badge: 'Nominal ₹199 Transit Fee',
    badgeBg: '#FEF3C7',
    badgeColor: '#B45309',
    summary: 'Cancellations while in transit or doorstep refusal incur a contractually disclosed ₹199 transit fee.',
    details: [
      'If you choose to cancel after the appliance has been dispatched for delivery, or refuse delivery upon doorstep arrival for non-defect reasons, a nominal transit and handling fee of ₹199 is deducted.',
      'This ₹199 fee is an actual, properly disclosed charge reflecting the direct costs of two-way vehicle transit, fuel, technician allocation, and inventory re-staging.',
      '100% of your refundable security deposit and all remaining prepaid upfront balances are refunded to your original payment method.',
      'If delivery refusal is due to physical transit damage or product mismatch, the ₹199 fee is completely waived.'
    ]
  },
  {
    id: 3,
    title: '3. Early Return During an Active Rental Subscription',
    category: 'returns',
    icon: RotateCcw,
    iconColor: '#3B82F6',
    badge: '7-Day Prior Notice',
    badgeBg: '#EFF6FF',
    badgeColor: '#1D4ED8',
    summary: 'Subscriptions can be ended early with 7 days notice. Rental is calculated pro-rata only for days kept.',
    details: [
      'Need to relocate or end your rental before tenure ends? You may request an early return directly from the Rental Tracker with at least 7 days advance notice.',
      'Monthly rent is calculated strictly on a pro-rata basis for the actual duration the appliance remained in your possession.',
      'Any advance monthly rent paid for unused days will be credited back alongside your eligible security deposit upon return verification.'
    ]
  },
  {
    id: 4,
    title: '4. Security Deposit Refund and Inspection',
    category: 'deposits',
    icon: ShieldCheck,
    iconColor: '#059669',
    badge: 'Protected Escrow',
    badgeBg: '#ECFDF5',
    badgeColor: '#047857',
    summary: 'Deposits are held safely and refunded after standard QC inspection. Normal wear & tear is never penalized.',
    details: [
      'Your security deposit is held in a protected escrow balance throughout your subscription tenure.',
      'Upon pickup, an authorized technician performs an objective Quality Check (QC) verifying power-on, functional components, and standard accessories (remotes, cords, trays).',
      'Deductions are strictly limited to documented, contractually supported outstanding dues, missing physical accessories, or heavy damage exceeding normal usage.',
      'Normal wear and tear resulting from routine everyday use is NEVER treated as customer-caused damage and incurs zero deduction.'
    ]
  },
  {
    id: 5,
    title: '5. Refund Processing and Payment Timelines',
    category: 'refunds',
    icon: Clock,
    iconColor: '#6366F1',
    badge: 'Transparent Timelines',
    badgeBg: '#EEF2FF',
    badgeColor: '#4338CA',
    summary: 'Refunds are initiated immediately upon approval. Banking clearance timelines vary by payment method.',
    details: [
      'Refunds are initiated directly to your original source payment method (bank account, UPI, card) upon cancellation confirmation or post-inspection sign-off.',
      'UPI / NetBanking / IMPS: Typically credited to your account within 1 to 2 business days.',
      'Credit & Debit Cards: Processed through the payment gateway within 3 to 7 business days, subject to your issuing bank settlement cycles.',
      'Security Deposit Release: Completed within 48 to 72 business hours post physical QC pickup and warehouse reconciliation.',
      'ApplineX provides a verifiable Refund Transaction Reference (REF-APX-...) for real-time tracking.'
    ]
  },
  {
    id: 6,
    title: '6. Faulty, Damaged, or Incorrect Appliances',
    category: 'quality',
    icon: AlertTriangle,
    iconColor: '#DC2626',
    badge: '100% Free Remedy',
    badgeBg: '#FEE2E2',
    badgeColor: '#B91C1C',
    summary: 'Defective or mismatched appliances are replaced immediately or refunded 100% with zero transit charges.',
    details: [
      'If an appliance arrives with transit damage, functional defects, or differs from the catalog model you ordered, you are entitled to immediate customer remedies.',
      'Remedies include: (a) Free priority replacement dispatched within 24 hours, or (b) Immediate cancellation with a 100% complete refund of all charges paid.',
      'No transit fees, restocking charges, or ₹199 handling fees will ever be applied to faulty or damaged deliveries.',
      'Doorstep technicians test appliances live before departure to confirm flawless operation.'
    ]
  },
  {
    id: 7,
    title: '7. Missed Delivery and Rescheduling',
    category: 'delivery',
    icon: Calendar,
    iconColor: '#8B5CF6',
    badge: 'Flexible Rescheduling',
    badgeBg: '#F5F3FF',
    badgeColor: '#6D28D9',
    summary: 'Reschedule delivery slots free of charge up to 12 hours prior to the scheduled delivery window.',
    details: [
      'Customers may modify or reschedule their delivery date and time slot free of charge by notifying support at least 12 hours prior to the allocated slot.',
      'If our logistics vehicle arrives and the customer is unavailable, the first re-delivery attempt is scheduled free of charge.',
      'Repeated failed delivery attempts exceeding 2 visits may require standard re-dispatch logistics reimbursement before re-attempting.'
    ]
  },
  {
    id: 8,
    title: '8. Appliance Upgrades and Relocation',
    category: 'relocation',
    icon: Sparkles,
    iconColor: '#D97706',
    badge: 'Free Annual Move',
    badgeBg: '#FFFBEB',
    badgeColor: '#B45309',
    summary: 'Enjoy 1 complimentary doorstep intra-city relocation per year and seamless model upgrades.',
    details: [
      'Active subscribers with 6+ months continuous tenure are eligible for 1 free doorstep relocation within the same city per calendar year.',
      'Our team coordinates safe de-installation, padded transit, and re-installation at your new home address at zero additional cost.',
      'Model upgrades: Want a larger refrigerator, higher capacity washer, or newer smart TV? Seamlessly swap appliances at the end of your tenure commitment without re-registration charges.'
    ]
  },
  {
    id: 9,
    title: '9. Refund Disputes and Review Procedures',
    category: 'disputes',
    icon: Scale,
    iconColor: '#0284C7',
    badge: 'Fair Dispute Review',
    badgeBg: '#E0F2FE',
    badgeColor: '#0369A1',
    summary: 'Contest any deduction or refund delay with photographic proof reviewed by our senior grievance team.',
    details: [
      'If you disagree with any QC deduction, damage assessment, or refund amount, you may raise an instant dispute under "Refund Grievance" on the Support Desk.',
      'Every deduction requires photographic evidence taken at pickup, logged in your customer portal, and counter-signed on the digital handover slip.',
      'A senior grievance manager will independently review your dispute within 3 business days and issue an itemized determination.',
      'All consumer rights guaranteed under the Consumer Protection Act, 2019 (India) and relevant consumer laws are fully reserved.'
    ]
  },
  {
    id: 10,
    title: '10. How to Request a Cancellation or Refund',
    category: 'process',
    icon: HelpCircle,
    iconColor: '#1E60D5',
    badge: 'Self-Serve & Support',
    badgeBg: '#EFF6FF',
    badgeColor: '#1E40AF',
    summary: 'Easily initiate requests via Customer Dashboard, Rental Tracker, or 24/7 AI Concierge.',
    details: [
      'Before Dispatch: Navigate to Customer Dashboard > Active Bookings > Click "Cancel Booking" for automatic 100% refund initiation.',
      'Active Subscriptions: Open Rental Tracker > Click "Request Return / Pickup" to schedule doorstep technician inspection.',
      'Customer Care & Live Help: Message our 24/7 AI Concierge with your Order ID, or raise a ticket on the Support Desk for immediate assistance.'
    ]
  }
];

const CancellationTermsModal = ({ isOpen, onClose }) => {
  const [filterCategory, setFilterCategory] = useState('all');
  const [expandedSection, setExpandedSection] = useState(null);

  const filteredSections = filterCategory === 'all'
    ? POLICY_SECTIONS
    : POLICY_SECTIONS.filter(s => s.category === filterCategory);

  const toggleSection = (id) => {
    setExpandedSection(prev => prev === id ? null : id);
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="ApplineX Customer Cancellation, Returns & Refund Policy"
      maxWidth="840px"
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', color: '#1E293B', maxHeight: '74vh', overflowY: 'auto', paddingRight: '4px' }}>
        
        {/* Header Guarantee Banner */}
        <div style={{
          background: 'linear-gradient(135deg, #EFF6FF 0%, #DBEAFE 100%)',
          border: '1px solid #BFDBFE',
          borderRadius: '12px',
          padding: '1.2rem',
          display: 'flex',
          alignItems: 'center',
          gap: '1rem'
        }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '50%',
            backgroundColor: '#1E60D5',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 12px rgba(30, 96, 213, 0.25)'
          }}>
            <ShieldCheck size={24} />
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <h4 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#1E3A8A', margin: 0 }}>
                Transparent Customer Protection & Fair Refund Terms
              </h4>
              <span style={{
                backgroundColor: '#DCFCE7',
                color: '#15803D',
                fontSize: '0.72rem',
                fontWeight: 700,
                padding: '2px 8px',
                borderRadius: '999px'
              }}>
                Policy v2.1 • Compliant with Indian Consumer Law
              </span>
            </div>
            <p style={{ fontSize: '0.82rem', color: '#3B82F6', marginTop: '4px', margin: 0, lineHeight: 1.45 }}>
              Rent with total peace of mind. Free pre-dispatch cancellations, zero hidden charges, transparent ₹199 post-dispatch transit rules, and protected deposit settlements.
            </p>
          </div>
        </div>

        {/* Quick Category Filter Tabs */}
        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', paddingBottom: '0.25rem' }}>
          {[
            { id: 'all', label: 'All 10 Sections' },
            { id: 'cancellation', label: 'Cancellations (Pre & Post)' },
            { id: 'returns', label: 'Early Returns' },
            { id: 'deposits', label: 'Security Deposits & QC' },
            { id: 'refunds', label: 'Payment Timelines' },
            { id: 'quality', label: 'Damaged / Defective' },
            { id: 'disputes', label: 'Grievance & Review' }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilterCategory(tab.id)}
              style={{
                fontSize: '0.76rem',
                fontWeight: 600,
                padding: '0.35rem 0.75rem',
                borderRadius: '999px',
                border: filterCategory === tab.id ? '1px solid #1E60D5' : '1px solid #E2E8F0',
                backgroundColor: filterCategory === tab.id ? '#1E60D5' : '#F8FAFC',
                color: filterCategory === tab.id ? '#FFFFFF' : '#475569',
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Policy Sections Cards */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          {filteredSections.map((sec) => {
            const Icon = sec.icon;
            const isExpanded = expandedSection === sec.id || filterCategory !== 'all';

            return (
              <div
                key={sec.id}
                style={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '10px',
                  padding: '1rem',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                  transition: 'border-color 0.15s ease'
                }}
              >
                <div 
                  onClick={() => toggleSection(sec.id)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    cursor: 'pointer',
                    userSelect: 'none',
                    gap: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      backgroundColor: `${sec.iconColor}15`,
                      color: sec.iconColor,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}>
                      <Icon size={18} />
                    </div>
                    <div>
                      <h5 style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--navy-primary)', margin: 0 }}>
                        {sec.title}
                      </h5>
                      <div style={{ fontSize: '0.78rem', color: '#64748B', marginTop: '2px' }}>
                        {sec.summary}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
                    <span style={{
                      backgroundColor: sec.badgeBg,
                      color: sec.badgeColor,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      whiteSpace: 'nowrap'
                    }}>
                      {sec.badge}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#94A3B8' }}>
                      {isExpanded ? '▲' : '▼'}
                    </span>
                  </div>
                </div>

                {isExpanded && (
                  <div style={{
                    marginTop: '0.85rem',
                    paddingTop: '0.75rem',
                    borderTop: '1px solid #F1F5F9',
                    fontSize: '0.82rem',
                    color: '#334155',
                    lineHeight: 1.55
                  }}>
                    <ul style={{ margin: 0, paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                      {sec.details.map((detail, idx) => (
                        <li key={idx} style={{ color: '#475569' }}>
                          {detail}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Realistic Refund Settlement Timelines Breakdown */}
        <div style={{
          backgroundColor: '#F8FAFC',
          border: '1px solid #E2E8F0',
          borderRadius: '10px',
          overflow: 'hidden'
        }}>
          <div style={{
            backgroundColor: '#F1F5F9',
            padding: '0.75rem 1rem',
            fontWeight: 700,
            fontSize: '0.84rem',
            color: 'var(--navy-primary)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <Clock size={16} color="var(--blue-primary)" />
            Verified Payment & Refund Timelines (Banking Channels)
          </div>
          <div style={{ padding: '0.75rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #E2E8F0', paddingBottom: '0.4rem', flexWrap: 'wrap', gap: '0.25rem' }}>
              <span>UPI / IMPS / NetBanking:</span>
              <strong style={{ color: '#10B981' }}>1 - 2 Business Days (Post Approval)</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #E2E8F0', paddingBottom: '0.4rem', flexWrap: 'wrap', gap: '0.25rem' }}>
              <span>Credit & Debit Cards:</span>
              <strong style={{ color: 'var(--navy-primary)' }}>3 - 7 Business Days (Bank Clearing Cycles)</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
              <span>Security Deposit Settlement:</span>
              <strong style={{ color: '#1E60D5' }}>Within 48 - 72 Hours (Post Doorstep QC Inspection)</strong>
            </div>
          </div>
          <div style={{
            backgroundColor: '#F1F5F9',
            padding: '0.5rem 1rem',
            fontSize: '0.72rem',
            color: '#64748B',
            borderTop: '1px solid #E2E8F0'
          }}>
            ℹ️ Timelines are dependent on bank settlement hours and national clearing holidays. Real-time transaction reference IDs are furnished for every refund.
          </div>
        </div>

        {/* Footer actions */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.25rem', paddingTop: '0.75rem', borderTop: '1px solid #E2E8F0', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ fontSize: '0.75rem', color: '#64748B' }}>
            Have questions regarding a refund? Visit the Support Desk or contact our 24/7 AI Concierge.
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onClose}
            style={{ padding: '0.5rem 1.6rem', fontSize: '0.85rem' }}
          >
            I Understand
          </button>
        </div>

      </div>
    </Modal>
  );
};

export default CancellationTermsModal;

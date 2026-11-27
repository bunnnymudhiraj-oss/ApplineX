import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { 
  Calculator, 
  CheckCircle2, 
  Sparkles,
  Info,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  Package,
  ShieldCheck,
  AlertCircle
} from 'lucide-react';
import { appliancesApi } from '../../services/api';
import { 
  calculateRentVsBuySavings, 
  formatINR, 
  TENURE_OPTIONS 
} from '../../utils/savingsCalculator';

const RentVsBuyCalculator = ({ 
  appliance = null,
  defaultMonthlyRent = 1499, 
  defaultApplianceName = "Samsung Inverter 340L Refrigerator",
  defaultRetailPrice = 35976,
  defaultSecurityDeposit = 1000
}) => {
  // Catalogue options for dropdown if not pinned to a single appliance
  const [catalogList, setCatalogList] = useState([]);
  const [selectedCatalogId, setSelectedCatalogId] = useState(appliance?.id || null);

  // Active appliance state
  const [applianceName, setApplianceName] = useState(
    appliance ? `${appliance.brand} ${appliance.name}` : defaultApplianceName
  );
  const [isRetailPriceEstimated, setIsRetailPriceEstimated] = useState(true);

  // Calculator inputs
  const [tenureMonths, setTenureMonths] = useState(3);
  const [monthlyRent, setMonthlyRent] = useState(
    appliance?.monthly_price ? Number(appliance.monthly_price) : defaultMonthlyRent
  );
  const [retailPrice, setRetailPrice] = useState(
    appliance?.specifications?.retail_price || appliance?.specifications?.mrp 
      ? Number(appliance.specifications.retail_price || appliance.specifications.mrp) 
      : defaultRetailPrice
  );
  const [securityDeposit, setSecurityDeposit] = useState(
    appliance?.security_deposit ? Number(appliance.security_deposit) : defaultSecurityDeposit
  );

  // Optional toggles for transparent comparisons
  const [includeMaintenance, setIncludeMaintenance] = useState(false);
  const [maintenanceCost, setMaintenanceCost] = useState(1500);
  const [includeResale, setIncludeResale] = useState(false);
  const [resaleValue, setResaleValue] = useState(Math.round(defaultRetailPrice * 0.45));
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  // Load catalogue on mount if not provided with fixed appliance
  useEffect(() => {
    if (!appliance) {
      appliancesApi.getAppliances({ limit: 12 })
        .then((res) => {
          const items = Array.isArray(res.data) ? res.data : (res.data?.results || []);
          if (items.length > 0) {
            setCatalogList(items);
          }
        })
        .catch((err) => {
          console.warn('Could not fetch catalogue for calculator:', err);
        });
    }
  }, [appliance]);

  // Synchronize when appliance prop changes (e.g. from ApplianceDetail page)
  useEffect(() => {
    if (appliance) {
      setApplianceName(`${appliance.brand || ''} ${appliance.name || ''}`.trim());
      const rent = Number(appliance.monthly_price) || defaultMonthlyRent;
      setMonthlyRent(rent);
      const deposit = Number(appliance.security_deposit) || defaultSecurityDeposit;
      setSecurityDeposit(deposit);

      const mrp = appliance.specifications?.retail_price || appliance.specifications?.mrp;
      if (mrp && Number(mrp) > 0) {
        setRetailPrice(Number(mrp));
        setIsRetailPriceEstimated(false);
      } else {
        // Reasonable estimated default if not stored in DB, clearly flagged
        setRetailPrice(rent * 24);
        setIsRetailPriceEstimated(true);
      }
    }
  }, [appliance, defaultMonthlyRent, defaultSecurityDeposit]);

  // Handle switching appliance via dropdown
  const handleSelectApplianceFromCatalog = (id) => {
    setSelectedCatalogId(id);
    const item = catalogList.find((it) => it.id === Number(id));
    if (item) {
      setApplianceName(`${item.brand || ''} ${item.name || ''}`.trim());
      const rent = Number(item.monthly_price) || defaultMonthlyRent;
      setMonthlyRent(rent);
      const deposit = Number(item.security_deposit) || defaultSecurityDeposit;
      setSecurityDeposit(deposit);

      const mrp = item.specifications?.retail_price || item.specifications?.mrp;
      if (mrp && Number(mrp) > 0) {
        setRetailPrice(Number(mrp));
        setIsRetailPriceEstimated(false);
      } else {
        setRetailPrice(rent * 24);
        setIsRetailPriceEstimated(true);
      }
    }
  };

  // Perform accurate calculations via core engine
  const calculation = calculateRentVsBuySavings({
    monthlyRent,
    retailPrice,
    tenureMonths,
    securityDeposit,
    damageProtectionOptIn: false,
    maintenanceCost: includeMaintenance ? maintenanceCost : 0,
    resaleValue: includeResale ? resaleValue : 0,
    deliveryFee: 0 // Free delivery for 3+ months per ApplineX policy
  });

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 40,
        spread: 55,
        origin: { y: 0.75 }
      });
    } catch (e) {
      // Ignore if confetti fails
    }
  };

  return (
    <div className="app-card" style={{
      padding: '2rem',
      background: 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 100%)',
      border: '1px solid var(--blue-border)',
      boxShadow: 'var(--shadow-md)',
      borderRadius: '16px'
    }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            backgroundColor: 'var(--blue-subtle)',
            color: 'var(--blue-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Calculator size={22} />
          </div>
          <div>
            <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
              Rent vs. Buy Financial Calculator
            </h3>
            <p style={{ fontSize: '0.82rem', color: '#64748B', margin: 0 }}>
              Compare upfront purchase + upkeep vs. renting <strong style={{ color: 'var(--navy-primary)' }}>{applianceName}</strong>
            </p>
          </div>
        </div>

        {calculation.upfrontSavingsPercentage > 0 && (
          <div style={{
            backgroundColor: '#ECFDF5',
            border: '1px solid #A7F3D0',
            color: '#047857',
            padding: '0.35rem 0.85rem',
            borderRadius: '9999px',
            fontSize: '0.8rem',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '0.35rem'
          }}>
            <Sparkles size={14} /> Save up to {calculation.upfrontSavingsPercentage}% upfront
          </div>
        )}
      </div>

      {/* Catalogue Selector (if on landing page without a locked appliance) */}
      {!appliance && catalogList.length > 0 && (
        <div style={{
          marginBottom: '1.25rem',
          backgroundColor: '#F1F5F9',
          padding: '0.75rem 1rem',
          borderRadius: '10px',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexWrap: 'wrap'
        }}>
          <span style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--navy-primary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Package size={15} color="var(--blue-primary)" /> Select Catalogue Appliance:
          </span>
          <select
            className="form-control"
            value={selectedCatalogId || ''}
            onChange={(e) => handleSelectApplianceFromCatalog(e.target.value)}
            style={{
              flex: 1,
              minWidth: '220px',
              fontSize: '0.85rem',
              padding: '0.35rem 0.65rem',
              borderRadius: '8px',
              borderColor: '#CBD5E1',
              backgroundColor: '#FFFFFF'
            }}
          >
            <option value="">Default: Samsung Inverter 340L Refrigerator</option>
            {catalogList.map((item) => (
              <option key={item.id} value={item.id}>
                {item.brand} {item.name} — ₹{parseInt(item.monthly_price).toLocaleString()}/mo
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Interactive Controls */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
        gap: '1.5rem',
        marginBottom: '2rem',
        backgroundColor: '#FFFFFF',
        padding: '1.25rem',
        borderRadius: '12px',
        border: '1px solid var(--border-light)'
      }}>
        {/* Tenure Slider */}
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--navy-primary)' }}>Rental Duration:</span>
            <span style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--blue-primary)' }}>
              {tenureMonths} Months
              {calculation.discountPercent > 0 && (
                <span style={{ fontSize: '0.72rem', color: '#10B981', marginLeft: '6px', fontWeight: 700 }}>
                  ({calculation.discountPercent}% OFF)
                </span>
              )}
            </span>
          </div>
          <input
            type="range"
            min="3"
            max="36"
            step="1"
            value={tenureMonths}
            onChange={(e) => {
              const val = Number(e.target.value);
              setTenureMonths(val);
              if (val >= 12) triggerConfetti();
            }}
            style={{ width: '100%', cursor: 'pointer', accentColor: 'var(--blue-primary)' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94A3B8', marginTop: '4px' }}>
            {TENURE_OPTIONS.map((opt) => (
              <span 
                key={opt}
                onClick={() => setTenureMonths(opt)}
                style={{ 
                  cursor: 'pointer',
                  fontWeight: tenureMonths === opt ? 800 : 500,
                  color: tenureMonths === opt ? 'var(--blue-primary)' : '#94A3B8'
                }}
              >
                {opt} mo
              </span>
            ))}
          </div>
        </div>

        {/* Monthly Rate & Retail Price Customizer */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748B', display: 'block', marginBottom: '4px' }}>
              Monthly Rent (₹)
            </label>
            <input
              type="number"
              className="form-control"
              value={monthlyRent}
              onChange={(e) => setMonthlyRent(Math.max(100, Number(e.target.value) || 0))}
              style={{ fontSize: '0.9rem', padding: '0.45rem 0.65rem' }}
            />
          </div>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <label style={{ fontSize: '0.78rem', fontWeight: 600, color: '#64748B', margin: 0 }}>
                Buying Retail Price (₹)
              </label>
              {isRetailPriceEstimated && (
                <span style={{ fontSize: '0.68rem', color: '#D97706', fontWeight: 600 }}>
                  (User Estimate)
                </span>
              )}
            </div>
            <input
              type="number"
              className="form-control"
              value={retailPrice}
              onChange={(e) => {
                setRetailPrice(Math.max(1000, Number(e.target.value) || 0));
                setIsRetailPriceEstimated(true);
              }}
              style={{ fontSize: '0.9rem', padding: '0.45rem 0.65rem' }}
            />
          </div>
        </div>
      </div>

      {/* Advanced Assumptions Disclosure & Toggles */}
      <div style={{
        marginBottom: '1.5rem',
        padding: '0.75rem 1rem',
        backgroundColor: '#F8FAFC',
        borderRadius: '10px',
        border: '1px dashed #CBD5E1',
        fontSize: '0.8rem',
        color: '#475569'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={16} color="var(--blue-primary)" />
            <span>
              Security Deposit: <strong>{formatINR(securityDeposit)}</strong> (Refundable at tenure end per return policy)
            </span>
          </div>

          <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.78rem' }}>
              <input
                type="checkbox"
                checked={includeMaintenance}
                onChange={(e) => setIncludeMaintenance(e.target.checked)}
              />
              Include Out-of-Warranty Repair (~₹1,500)
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', cursor: 'pointer', fontSize: '0.78rem' }}>
              <input
                type="checkbox"
                checked={includeResale}
                onChange={(e) => setIncludeResale(e.target.checked)}
              />
              Include Resale Value
            </label>
          </div>
        </div>
      </div>

      {/* Comparison Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        gap: '1.5rem',
        marginBottom: '1.5rem'
      }}>
        {/* Renting with ApplineX Card */}
        <div style={{
          backgroundColor: '#F0F9FF',
          border: '2px solid var(--blue-primary)',
          borderRadius: '14px',
          padding: '1.5rem',
          position: 'relative'
        }}>
          <div style={{
            position: 'absolute',
            top: '-12px',
            left: '1.5rem',
            backgroundColor: 'var(--blue-primary)',
            color: '#FFFFFF',
            fontSize: '0.72rem',
            fontWeight: 800,
            padding: '2px 10px',
            borderRadius: '9999px',
            letterSpacing: '0.04em'
          }}>
            RECOMMENDED SMART CHOICE
          </div>

          <h4 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--navy-primary)', marginBottom: '0.5rem' }}>
            Renting via ApplineX
          </h4>

          <div style={{ fontSize: '2rem', fontWeight: 800, color: 'var(--blue-primary)', marginBottom: '0.25rem' }}>
            {formatINR(calculation.totalRentalCost)}
            <span style={{ fontSize: '0.8rem', color: '#64748B', fontWeight: 400 }}> / total {tenureMonths} mos</span>
          </div>

          <div style={{ fontSize: '0.8rem', color: '#475569', marginBottom: '1rem', fontWeight: 500 }}>
            {formatINR(calculation.effectiveMonthlyRent)}/mo × {tenureMonths} mos 
            {calculation.discountPercent > 0 && ` (${calculation.discountPercent}% tenure discount applied)`}
          </div>

          <div style={{ 
            backgroundColor: '#E0F2FE', 
            padding: '0.65rem 0.85rem', 
            borderRadius: '8px', 
            marginBottom: '1rem',
            fontSize: '0.78rem',
            color: 'var(--navy-primary)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
              <span>Initial Day 1 Cash Due:</span>
              <strong>{formatINR(calculation.upfrontCashRenting)}</strong>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#0369A1' }}>
              Includes 1st mo rent ({formatINR(calculation.effectiveMonthlyRent)}) + refundable deposit ({formatINR(securityDeposit)})
            </div>
          </div>

          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.82rem' }}>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#047857', fontWeight: 600 }}>
              <CheckCircle2 size={16} /> ₹0 Upfront Appliance Retail Purchase
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#047857', fontWeight: 600 }}>
              <CheckCircle2 size={16} /> 100% Free Doorstep Maintenance & Support
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#047857', fontWeight: 600 }}>
              <CheckCircle2 size={16} /> Free Relocation When You Shift Homes (12+ mo)
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#047857', fontWeight: 600 }}>
              <CheckCircle2 size={16} /> Easy Mid-Tenure Upgrades to Newer Models
            </li>
          </ul>
        </div>

        {/* Buying Brand New Card */}
        <div style={{
          backgroundColor: '#FFFFFF',
          border: '1px solid var(--border-medium)',
          borderRadius: '14px',
          padding: '1.5rem'
        }}>
          <h4 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#64748B', marginBottom: '0.5rem' }}>
            Buying Brand New
          </h4>

          <div style={{ fontSize: '2rem', fontWeight: 800, color: '#334155', marginBottom: '0.25rem' }}>
            {formatINR(calculation.totalBuyingCost)}
            <span style={{ fontSize: '0.8rem', color: '#94A3B8', fontWeight: 400 }}> / estimated cost</span>
          </div>

          <div style={{ fontSize: '0.8rem', color: '#64748B', marginBottom: '1rem', fontWeight: 500 }}>
            {formatINR(retailPrice)} retail price {includeMaintenance ? `+ ${formatINR(maintenanceCost)} upkeep` : ''} {includeResale ? `- ${formatINR(resaleValue)} resale` : ''}
          </div>

          <div style={{ 
            backgroundColor: '#F1F5F9', 
            padding: '0.65rem 0.85rem', 
            borderRadius: '8px', 
            marginBottom: '1rem',
            fontSize: '0.78rem',
            color: '#334155'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '2px' }}>
              <span>Initial Day 1 Cash Due:</span>
              <strong>{formatINR(calculation.upfrontCashBuying)}</strong>
            </div>
            <div style={{ fontSize: '0.72rem', color: '#64748B' }}>
              Full retail price paid upfront at checkout
            </div>
          </div>

          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: '0.6rem', fontSize: '0.82rem', color: '#64748B' }}>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              • High {formatINR(retailPrice)} locked-in upfront capital
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              • Out-of-pocket repairs after manufacturer warranty
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              • Moving charges & re-installation when shifting homes
            </li>
            <li style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              • Depreciation & resale hassle when upgrading appliances
            </li>
          </ul>
        </div>
      </div>

      {/* Prominent 4-Item Savings Summary */}
      <div style={{
        backgroundColor: 'var(--navy-primary)',
        color: '#FFFFFF',
        borderRadius: '12px',
        padding: '1.25rem 1.5rem',
        marginBottom: '1rem'
      }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '1.25rem'
        }}>
          {/* 1. Estimated Upfront Cash Saved */}
          <div>
            <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
              Estimated Upfront Cash Saved
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#00C4FF', marginTop: '2px' }}>
              {calculation.isRentingCheaperUpfront 
                ? formatINR(calculation.upfrontCashSaved)
                : calculation.upfrontCashSaved === 0 
                  ? '₹0'
                  : `-${formatINR(Math.abs(calculation.upfrontCashSaved))}`}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#CBD5E1', marginTop: '2px' }}>
              {calculation.isRentingCheaperUpfront 
                ? 'Immediate liquidity retained in your bank on Day 1'
                : 'Both require similar initial cash'}
            </div>
          </div>

          {/* 2. Estimated Total Cost Difference */}
          <div>
            <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
              Total Cost Difference ({tenureMonths} Mos)
            </div>
            <div style={{ 
              fontSize: '1.45rem', 
              fontWeight: 800, 
              color: calculation.isRentingCheaperOverall ? '#10B981' : '#F59E0B', 
              marginTop: '2px' 
            }}>
              {calculation.isRentingCheaperOverall 
                ? `${formatINR(calculation.totalCostDifference)} Saved`
                : calculation.isCostEqual
                  ? '₹0 Difference'
                  : `Buying costs ${formatINR(Math.abs(calculation.totalCostDifference))} less net`}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#CBD5E1', marginTop: '2px' }}>
              {calculation.isRentingCheaperOverall
                ? `Renting costs less over the full ${tenureMonths}-month tenure`
                : `Total estimated cost difference across ${tenureMonths} months`}
            </div>
          </div>

          {/* 3. Rental Cost Over Selected Period */}
          <div>
            <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
              Rental Cost ({tenureMonths} Mos)
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>
              {formatINR(calculation.totalRentalCost)}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#94A3B8', marginTop: '2px' }}>
              {formatINR(calculation.effectiveMonthlyRent)}/mo (Deposit refunded)
            </div>
          </div>

          {/* 4. Estimated Buying Cost Over Same Period */}
          <div>
            <div style={{ fontSize: '0.72rem', color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: 700 }}>
              Estimated Buying Cost
            </div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#FFFFFF', marginTop: '2px' }}>
              {formatINR(calculation.totalBuyingCost)}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#94A3B8', marginTop: '2px' }}>
              Purchase + upkeep assumptions
            </div>
          </div>
        </div>
      </div>

      {/* Explanatory Footer & "How we calculate your savings" Collapsible */}
      <div style={{
        border: '1px solid #E2E8F0',
        borderRadius: '10px',
        backgroundColor: '#FFFFFF',
        overflow: 'hidden'
      }}>
        <button
          onClick={() => setShowHowItWorks(!showHowItWorks)}
          style={{
            width: '100%',
            padding: '0.75rem 1rem',
            background: 'none',
            border: 'none',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: 'var(--navy-primary)'
          }}
        >
          <span style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <HelpCircle size={16} color="var(--blue-primary)" />
            How we calculate your savings & financial assumptions
          </span>
          {showHowItWorks ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {showHowItWorks && (
          <div style={{
            padding: '1rem',
            borderTop: '1px solid #E2E8F0',
            backgroundColor: '#F8FAFC',
            fontSize: '0.8rem',
            color: '#475569',
            lineHeight: 1.6
          }}>
            <p style={{ margin: '0 0 0.5rem 0' }}>
              <strong>1. Upfront Cash Saved vs. Total Cost Savings:</strong> Upfront cash savings measures how much less liquid cash you must pay on Day 1 (Buying Retail Price minus First Month's Rent and Deposit). Total cost difference compares the total financial outflow across the selected {tenureMonths}-month duration.
            </p>
            <p style={{ margin: '0 0 0.5rem 0' }}>
              <strong>2. Refundable Security Deposit:</strong> Your security deposit ({formatINR(securityDeposit)}) is held securely during your rental period and returned upon appliance return per ApplineX return inspection policy. Because it is refundable, it is accounted for in upfront checkout liquidity but is <em>not</em> treated as a consumed rental expense.
            </p>
            <p style={{ margin: '0 0 0.5rem 0' }}>
              <strong>3. Delivery & Maintenance:</strong> Delivery is free for rentals of 3+ months. All repairs, servicing, and doorstep maintenance are covered at ₹0 throughout your tenure under ApplineX's comprehensive rental policy.
            </p>
            <p style={{ margin: 0 }}>
              <strong>4. Transparent Estimates:</strong> Retail prices and ownership costs are estimates based on prevailing market MRP and user input. The actual checkout amount displayed during booking is authoritative.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RentVsBuyCalculator;

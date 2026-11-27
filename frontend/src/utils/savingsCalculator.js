/**
 * ApplineX - Rent vs. Buy Financial Savings Calculator Engine
 *
 * Implements mathematically accurate, business-policy-grounded calculations
 * separating Upfront Cash Required (Immediate Liquidity) from Total Ownership Cost
 * over a given rental duration.
 */

export const TENURE_OPTIONS = [3, 6, 12, 24, 36];

/**
 * Calculates tenure discount based on ApplineX pricing policy.
 * >= 24 months: 15% discount
 * >= 12 months: 10% discount
 * >= 6 months: 5% discount
 * >= 3 months: 0% discount
 */
export const getTenureDiscountPercent = (months) => {
  if (months >= 24) return 15.0;
  if (months >= 12) return 10.0;
  if (months >= 6) return 5.0;
  return 0.0;
};

/**
 * Calculates comprehensive Rent vs. Buy comparison.
 *
 * @param {Object} params
 * @param {number} params.monthlyRent - Base monthly rental price (₹)
 * @param {number} params.retailPrice - Buying retail price / MRP (₹)
 * @param {number} params.tenureMonths - Duration in months (e.g. 3, 6, 12, 24, 36)
 * @param {number} [params.securityDeposit] - Refundable security deposit (₹)
 * @param {boolean} [params.damageProtectionOptIn=false] - Optional damage protection waiver
 * @param {number} [params.maintenanceCost=0] - Estimated out-of-pocket maintenance if buying (₹)
 * @param {number} [params.resaleValue=0] - Estimated resale value if buying & reselling (₹)
 * @param {number} [params.deliveryFee=0] - Delivery fee for rental (₹0 for 3+ months per policy)
 */
export const calculateRentVsBuySavings = ({
  monthlyRent = 1499,
  retailPrice = 35976,
  tenureMonths = 3,
  securityDeposit = 1000,
  damageProtectionOptIn = false,
  maintenanceCost = 0,
  resaleValue = 0,
  deliveryFee = 0,
}) => {
  const safeMonthlyRent = Math.max(0, Number(monthlyRent) || 0);
  const safeRetailPrice = Math.max(0, Number(retailPrice) || 0);
  const safeTenureMonths = Math.max(1, Number(tenureMonths) || 3);
  const safeDeposit = Math.max(0, Number(securityDeposit) || 0);
  const safeMaintenance = Math.max(0, Number(maintenanceCost) || 0);
  const safeResale = Math.max(0, Number(resaleValue) || 0);
  const damageFeePerMonth = damageProtectionOptIn ? 99 : 0;

  // 1. Tenure-based pricing & discounts
  const discountPercent = getTenureDiscountPercent(safeTenureMonths);
  const effectiveMonthlyRent = Math.round(safeMonthlyRent * (1 - discountPercent / 100));

  // 2. RENTING FINANCIALS
  // Total rental payments across duration
  const totalRentalPayments = effectiveMonthlyRent * safeTenureMonths;

  // Upfront cash required to rent on Day 1 (Checkout due)
  // Consists of: 1st month rent + refundable deposit + delivery fee + 1st month damage protection
  const upfrontCashRenting = effectiveMonthlyRent + safeDeposit + deliveryFee + damageFeePerMonth;

  // Total estimated rental cost over duration
  // NOTE: Refundable security deposit is NOT consumed expense if returned per policy.
  const totalRentalCost = totalRentalPayments + deliveryFee + (damageFeePerMonth * safeTenureMonths);

  // 3. BUYING FINANCIALS
  // Upfront cash required to buy on Day 1
  const upfrontCashBuying = safeRetailPrice;

  // Total estimated buying cost over duration (Retail + upkeep - resale)
  const totalBuyingCost = Math.max(0, safeRetailPrice + safeMaintenance - safeResale);

  // 4. COMPARISON METRICS
  // A. Estimated Upfront Cash Saved (Immediate Liquidity retained)
  const upfrontCashSaved = upfrontCashBuying - upfrontCashRenting;

  // Percentage of upfront cash saved
  const upfrontSavingsPercentage = upfrontCashBuying > 0 && upfrontCashSaved > 0
    ? Math.min(99, Math.round((upfrontCashSaved / upfrontCashBuying) * 100))
    : 0;

  // B. Total Cost Difference over selected period
  // Positive = renting costs less overall; Negative = buying has lower estimated net cost
  const totalCostDifference = totalBuyingCost - totalRentalCost;

  return {
    // Inputs & parameters
    baseMonthlyRent: safeMonthlyRent,
    effectiveMonthlyRent,
    discountPercent,
    retailPrice: safeRetailPrice,
    tenureMonths: safeTenureMonths,
    securityDeposit: safeDeposit,
    damageProtectionOptIn,
    damageFeePerMonth,
    maintenanceCost: safeMaintenance,
    resaleValue: safeResale,

    // Renting breakdown
    totalRentalPayments,
    upfrontCashRenting,
    totalRentalCost,

    // Buying breakdown
    upfrontCashBuying,
    totalBuyingCost,

    // Savings & comparison
    upfrontCashSaved,
    upfrontSavingsPercentage,
    totalCostDifference,

    // Interpretation helpers
    isRentingCheaperUpfront: upfrontCashSaved > 0,
    isRentingCheaperOverall: totalCostDifference > 0,
    isCostEqual: totalCostDifference === 0,
  };
};

/**
 * Currency formatter for Indian Rupees (₹)
 */
export const formatINR = (val) => {
  const num = Math.round(Number(val) || 0);
  return `₹${num.toLocaleString('en-IN')}`;
};

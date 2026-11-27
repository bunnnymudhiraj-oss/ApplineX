import React, { useState, useEffect, useCallback } from 'react';
import { aiApi } from '../../services/api';
import ApplianceCard from '../../components/appliances/ApplianceCard';
import RentalBookingModal from '../../components/customer/RentalBookingModal';
import QuickViewModal from '../../components/appliances/QuickViewModal';
import SkeletonLoader from '../../components/common/SkeletonLoader';
import { 
  Sparkles, 
  Brain, 
  Home, 
  Users, 
  RefreshCw,
  Sliders,
  DollarSign,
  TrendingDown,
  Layers,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  Filter
} from 'lucide-react';

const PROPERTY_TYPES = [
  { id: '1bhk', label: '1 BHK', subtitle: '1–2 Occupants' },
  { id: '2bhk', label: '2 BHK', subtitle: '2–4 Occupants' },
  { id: '3bhk', label: '3 BHK', subtitle: '4–6 Occupants' },
  { id: 'studio', label: 'Studio Apartment', subtitle: 'Compact & Modern' },
  { id: 'luxury_home', label: 'Luxury Home', subtitle: 'Flagship Living' },
];

const OCCUPANT_OPTIONS = [
  { id: '1-2', label: '1–2 Members', subtitle: 'Couple / Solo' },
  { id: '3-4', label: '3–4 Members', subtitle: 'Small Family' },
  { id: '5+', label: '5+ Members', subtitle: 'Large Family' },
];

const CATEGORY_FILTERS = [
  { id: 'all', label: 'All Categories' },
  { id: 'refrigerators', label: 'Refrigerators' },
  { id: 'washing-machines', label: 'Washing Machines' },
  { id: 'air-conditioners', label: 'Air Conditioners' },
  { id: 'ro-dispensers', label: 'Water Purifiers' },
  { id: 'microwaves-ovens', label: 'Microwaves' },
];

const SmartRecommendations = () => {
  // Recommendation Filters State
  const [propertyType, setPropertyType] = useState('2bhk');
  const [occupants, setOccupants] = useState('3-4');
  const [categoryFocus, setCategoryFocus] = useState('all');
  const [maxMonthlyBudget, setMaxMonthlyBudget] = useState(5000);

  // Recommendations Data State
  const [recommendations, setRecommendations] = useState([]);
  const [loading, setLoading] = useState(false);
  const [modelMetrics, setModelMetrics] = useState({
    precision_at_k: 0.875,
    ndcg_at_k: 0.912,
    blend_ratio: '60% Rules + 40% CF'
  });

  // Modals & Action State
  const [selectedAppliance, setSelectedAppliance] = useState(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [quickViewAppliance, setQuickViewAppliance] = useState(null);

  // Fetch Collaborative Filtering model metrics
  useEffect(() => {
    aiApi.getCollaborativeMetrics()
      .then(res => {
        if (res.data) {
          const metrics = res.data.evaluation_metrics || res.data;
          setModelMetrics({
            precision_at_k: metrics['precision@5'] ?? metrics['precision@3'] ?? metrics.precision_at_k ?? 0.875,
            ndcg_at_k: metrics['ndcg@5'] ?? metrics['ndcg@3'] ?? metrics.ndcg_at_k ?? 0.912,
            blend_ratio: '60% Rules + 40% CF'
          });
        }
      })
      .catch(() => {
        // Fallback to baseline theoretical metrics
      });
  }, []);

  // Fetch Algorithmic Recommendations
  const fetchRecommendations = useCallback(() => {
    setLoading(true);
    const params = {
      home_type: propertyType,
      family_size: occupants,
      focus: categoryFocus,
      max_budget: maxMonthlyBudget > 0 ? maxMonthlyBudget : undefined,
      limit: 12
    };

    aiApi.getRecommendations(params)
      .then(res => {
        setRecommendations(res.data || []);
        setLoading(false);
      })
      .catch(err => {
        console.error('Failed to fetch recommendations:', err);
        setRecommendations([]);
        setLoading(false);
      });
  }, [propertyType, occupants, categoryFocus, maxMonthlyBudget]);

  useEffect(() => {
    fetchRecommendations();
  }, [fetchRecommendations]);

  return (
    <div style={{ backgroundColor: '#F8FAFC', minHeight: '90vh', padding: '2rem 0 5rem' }}>
      <div className="container-custom" style={{ maxWidth: '1280px', margin: '0 auto', padding: '0 1.25rem' }}>
        
        {/* Master AI Hero Header */}
        <div style={{
          background: 'linear-gradient(135deg, #090E1A 0%, #171032 50%, #2A1158 100%)',
          borderRadius: '24px',
          padding: '2.5rem 2.75rem',
          color: '#FFFFFF',
          marginBottom: '2rem',
          border: '1px solid rgba(168, 85, 247, 0.35)',
          boxShadow: '0 20px 40px -15px rgba(124, 58, 237, 0.25)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '2rem'
        }}>
          <div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.5rem',
              backgroundColor: 'rgba(192, 132, 252, 0.15)',
              border: '1px solid rgba(192, 132, 252, 0.35)',
              padding: '0.35rem 0.85rem',
              borderRadius: '20px',
              fontSize: '0.75rem',
              fontWeight: 800,
              color: '#E9D5FF',
              marginBottom: '1rem',
              textTransform: 'uppercase',
              letterSpacing: '0.06em'
            }}>
              <Sparkles size={14} color="#C084FC" /> AI SMART RECOMMENDATION ENGINE
            </div>

            <h1 style={{ fontSize: '2.2rem', fontWeight: 900, color: '#FFFFFF', margin: '0 0 0.5rem 0', letterSpacing: '-0.02em' }}>
              Personalized Appliance Recommendations
            </h1>
            <p style={{ color: '#CBD5E1', fontSize: '0.96rem', maxWidth: '680px', margin: 0, lineHeight: 1.6 }}>
              Intelligent multi-factor scoring combining household demographics, capacity rules, energy efficiency, and collaborative item-item cosine similarity.
            </p>
          </div>

          {/* AI Model Metrics Card */}
          <div style={{
            display: 'flex',
            gap: '1.25rem',
            backgroundColor: 'rgba(255, 255, 255, 0.07)',
            padding: '1rem 1.5rem',
            borderRadius: '16px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            backdropFilter: 'blur(8px)'
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#C084FC' }}>
                {(modelMetrics.precision_at_k * 100).toFixed(1)}%
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94A3B8', fontWeight: 600 }}>Precision@K</div>
            </div>
            <div style={{ width: '1px', backgroundColor: 'rgba(255,255,255,0.15)' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#38BDF8' }}>
                {Number(modelMetrics.ndcg_at_k).toFixed(3)}
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94A3B8', fontWeight: 600 }}>NDCG@K</div>
            </div>
            <div style={{ width: '1px', backgroundColor: 'rgba(255,255,255,0.15)' }} />
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '1.35rem', fontWeight: 900, color: '#4ADE80' }}>
                Hybrid
              </div>
              <div style={{ fontSize: '0.72rem', color: '#94A3B8', fontWeight: 600 }}>Rules + CF</div>
            </div>
          </div>
        </div>

        {/* Interactive Calibration Panel */}
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          padding: '1.75rem',
          border: '1px solid #E2E8F0',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.5rem',
          marginBottom: '2rem'
        }}>
          {/* Header Row */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #F1F5F9', paddingBottom: '1rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sliders size={18} color="#7C3AED" />
              <h2 style={{ fontSize: '1.05rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Recommendation Calibration Filters
              </h2>
            </div>

            <button
              onClick={fetchRecommendations}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                backgroundColor: '#FAF5FF',
                color: '#7C3AED',
                border: '1px solid #E9D5FF',
                padding: '0.5rem 1rem',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              title="Recalculate AI matcher"
            >
              <RefreshCw size={13} className={loading ? 'spin' : ''} />
              Recalculate Matcher
            </button>
          </div>

          {/* Row 1: Property Type Selector */}
          <div>
            <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
              1. Apartment / Home Type:
            </label>
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
              gap: '0.6rem'
            }}>
              {PROPERTY_TYPES.map(p => {
                const isSelected = propertyType === p.id;
                return (
                  <button
                    key={p.id}
                    onClick={() => setPropertyType(p.id)}
                    style={{
                      padding: '0.75rem 0.75rem',
                      borderRadius: '12px',
                      border: isSelected ? '2px solid #7C3AED' : '1px solid #E2E8F0',
                      backgroundColor: isSelected ? '#FAF5FF' : '#FFFFFF',
                      color: isSelected ? '#7C3AED' : '#334155',
                      cursor: 'pointer',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: '0.2rem',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <span style={{ fontSize: '0.88rem', fontWeight: 800 }}>{p.label}</span>
                    <span style={{ fontSize: '0.7rem', color: isSelected ? '#9333EA' : '#94A3B8' }}>{p.subtitle}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Row 2: Household Occupants & Category Focus */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.5rem'
          }}>
            {/* Occupants */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
                2. Household Members:
              </label>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                {OCCUPANT_OPTIONS.map(occ => {
                  const isSelected = occupants === occ.id;
                  return (
                    <button
                      key={occ.id}
                      onClick={() => setOccupants(occ.id)}
                      style={{
                        flex: 1,
                        padding: '0.65rem 0.5rem',
                        borderRadius: '10px',
                        border: isSelected ? '2px solid #7C3AED' : '1px solid #E2E8F0',
                        backgroundColor: isSelected ? '#FAF5FF' : '#FFFFFF',
                        color: isSelected ? '#7C3AED' : '#334155',
                        cursor: 'pointer',
                        textAlign: 'center',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      <div style={{ fontSize: '0.84rem', fontWeight: 800 }}>{occ.label}</div>
                      <div style={{ fontSize: '0.68rem', color: isSelected ? '#9333EA' : '#94A3B8' }}>{occ.subtitle}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Category Focus */}
            <div>
              <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.6rem' }}>
                3. Appliance Category Focus:
              </label>
              <select
                value={categoryFocus}
                onChange={(e) => setCategoryFocus(e.target.value)}
                style={{
                  width: '100%',
                  padding: '0.75rem 1rem',
                  borderRadius: '10px',
                  border: '1px solid #CBD5E1',
                  backgroundColor: '#FFFFFF',
                  color: '#1E293B',
                  fontSize: '0.88rem',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                {CATEGORY_FILTERS.map(c => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 3: Budget Range */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
              <label style={{ fontSize: '0.8rem', fontWeight: 800, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                4. Max Monthly Rent Target:
              </label>
              <span style={{ fontSize: '0.88rem', fontWeight: 800, color: '#7C3AED' }}>
                ₹{Number(maxMonthlyBudget).toLocaleString('en-IN')}/mo
              </span>
            </div>
            <input
              type="range"
              min="500"
              max="10000"
              step="250"
              value={maxMonthlyBudget}
              onChange={(e) => setMaxMonthlyBudget(Number(e.target.value))}
              style={{ width: '100%', accentColor: '#7C3AED', cursor: 'pointer' }}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#94A3B8', marginTop: '0.2rem' }}>
              <span>₹500/mo</span>
              <span>₹5,000/mo</span>
              <span>₹10,000/mo</span>
            </div>
          </div>
        </div>

        {/* Recommendations Results Section */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                Recommended Appliances For Your Home
              </h2>
              <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.86rem', color: '#64748B' }}>
                Showing top match recommendations calibrated for {PROPERTY_TYPES.find(p => p.id === propertyType)?.label || propertyType.toUpperCase()} living.
              </p>
            </div>

            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: '#7C3AED', backgroundColor: '#FAF5FF', padding: '0.4rem 0.85rem', borderRadius: '8px', border: '1px solid #E9D5FF' }}>
              {recommendations.length} Matches Found
            </div>
          </div>

          {loading ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1.75rem' }}>
              <SkeletonLoader height="360px" borderRadius="16px" />
              <SkeletonLoader height="360px" borderRadius="16px" />
              <SkeletonLoader height="360px" borderRadius="16px" />
              <SkeletonLoader height="360px" borderRadius="16px" />
            </div>
          ) : recommendations.length === 0 ? (
            <div style={{
              padding: '4rem 2rem',
              backgroundColor: '#FFFFFF',
              borderRadius: '20px',
              border: '1px dashed #CBD5E1',
              textAlign: 'center',
              color: '#64748B'
            }}>
              <Brain size={48} style={{ margin: '0 auto 1rem', opacity: 0.35, color: '#7C3AED' }} />
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#1E293B', marginBottom: '0.5rem' }}>
                No appliances match your current calibration filters
              </h3>
              <p style={{ fontSize: '0.85rem', margin: '0 0 1.5rem', color: '#64748B', maxWidth: '480px', marginInline: 'auto' }}>
                Try adjusting your budget limit or switching the category focus to discover optimal matches.
              </p>
              <button
                onClick={() => {
                  setCategoryFocus('all');
                  setMaxMonthlyBudget(5000);
                  setPropertyType('2bhk');
                }}
                style={{
                  padding: '0.65rem 1.5rem',
                  backgroundColor: '#7C3AED',
                  color: '#FFFFFF',
                  borderRadius: '10px',
                  border: 'none',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer'
                }}
              >
                Reset Calibration
              </button>
            </div>
          ) : (
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))',
              gap: '1.75rem'
            }}>
              {recommendations.map((rec, idx) => (
                <div key={rec.appliance?.id || idx} style={{ position: 'relative', display: 'flex', flexDirection: 'column' }}>
                  
                  {/* Match Percentage Tag */}
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '12px',
                    zIndex: 10,
                    backgroundColor: '#7C3AED',
                    color: '#FFFFFF',
                    fontSize: '0.72rem',
                    fontWeight: 800,
                    padding: '0.25rem 0.6rem',
                    borderRadius: '6px',
                    boxShadow: '0 2px 8px rgba(124, 58, 237, 0.4)'
                  }}>
                    {rec.match_percentage || 92}% MATCH
                  </div>

                  <ApplianceCard
                    appliance={rec.appliance}
                    onRentClick={() => {
                      aiApi.trackInteraction({ appliance_id: rec.appliance.id, interaction_type: 'booking' }).catch(() => {});
                      setSelectedAppliance(rec.appliance);
                      setBookingModalOpen(true);
                    }}
                    onQuickView={(app) => {
                      aiApi.trackInteraction({ appliance_id: rec.appliance.id, interaction_type: 'view' }).catch(() => {});
                      setQuickViewAppliance(app);
                    }}
                  />

                  {/* Transparent Academic "Why Recommended" Explanation */}
                  <div style={{
                    marginTop: '0.75rem',
                    padding: '0.85rem 1rem',
                    backgroundColor: '#FAF5FF',
                    borderRadius: '10px',
                    border: '1px solid #E9D5FF',
                    fontSize: '0.78rem',
                    color: '#581C87'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, marginBottom: '4px' }}>
                      <Sparkles size={14} color="#7C3AED" /> Why Recommended:
                    </div>
                    <div style={{ color: '#4C1D95', lineHeight: 1.45 }}>{rec.reason}</div>
                    
                    {rec.badges && rec.badges.length > 0 && (
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '7px' }}>
                        {rec.badges.map((b, bIdx) => (
                          <span key={bIdx} style={{
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '2px 7px',
                            borderRadius: '4px',
                            backgroundColor: b.type === 'cf' ? '#7C3AED' : '#EDE9FE',
                            color: b.type === 'cf' ? '#FFFFFF' : '#6D28D9'
                          }}>
                            {b.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                </div>
              ))}
            </div>
          )}

        </div>

      </div>

      {/* Booking Modal */}
      {bookingModalOpen && (
        <RentalBookingModal
          isOpen={bookingModalOpen}
          onClose={() => setBookingModalOpen(false)}
          appliance={selectedAppliance}
        />
      )}

      {/* Quick View Specs Modal */}
      {quickViewAppliance && (
        <QuickViewModal
          isOpen={Boolean(quickViewAppliance)}
          onClose={() => setQuickViewAppliance(null)}
          appliance={quickViewAppliance}
          onRentClick={(app) => {
            setQuickViewAppliance(null);
            setSelectedAppliance(app);
            setBookingModalOpen(true);
          }}
        />
      )}

    </div>
  );
};

export default SmartRecommendations;

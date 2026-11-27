import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { appliancesApi, aiApi } from '../../services/api';
import ApplianceCard from '../../components/appliances/ApplianceCard';
import RentalBookingModal from '../../components/customer/RentalBookingModal';
import QuickViewModal from '../../components/appliances/QuickViewModal';
import ApplianceComparisonDrawer from '../../components/appliances/ApplianceComparisonDrawer';
import RentVsBuyCalculator from '../../components/appliances/RentVsBuyCalculator';
import StarRating from '../../components/common/StarRating';
import { 
  ArrowRight,
  Bot, 
  ShieldCheck, 
  Sparkles, 
  Brain,
  Cpu, 
  Truck, 
  Wrench, 
  RefreshCw, 
  CheckCircle2, 
  Star, 
  Zap, 
  Box, 
  Users, 
  TrendingUp, 
  Sliders,
  Layers,
  Calculator,
  Laptop,
  PackageCheck,
  Volume2,
  Coffee,
  Tv,
  Wind,
  Droplets,
  Flame,
  Activity,
  Fan,
  Thermometer,
  Disc,
  Feather,
  Shirt
} from 'lucide-react';

const LandingPage = () => {
  const [featuredAppliances, setFeaturedAppliances] = useState([]);
  const [categories, setCategories] = useState([]);
  const [aiRecommendations, setAiRecommendations] = useState([]);
  const [selectedAppliance, setSelectedAppliance] = useState(null);
  const [bookingModalOpen, setBookingModalOpen] = useState(false);
  const [quickViewAppliance, setQuickViewAppliance] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    // 1. Fetch categories
    appliancesApi.getCategories()
      .then((res) => setCategories(res.data))
      .catch((err) => console.error(err));

    // 2. Fetch featured appliances and AI recommendations with strict cross-section deduplication
    appliancesApi.getAppliances({ featured: 'true' })
      .then((featuredRes) => {
        const rawFeatured = featuredRes.data || [];
        const seenIds = new Set();
        const seenModels = new Set();
        const seenNames = new Set();

        const normalize = (str) => (str || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');

        // A. Extract 6 completely unique featured appliances
        const uniqueFeatured = [];
        for (const item of rawFeatured) {
          if (!item || !item.id) continue;
          const normName = normalize(item.name);
          const normModel = normalize(item.model_number);

          if (seenIds.has(item.id)) continue;
          if (normModel && seenModels.has(normModel)) continue;
          if (normName && seenNames.has(normName)) continue;

          seenIds.add(item.id);
          if (normModel) seenModels.add(normModel);
          if (normName) seenNames.add(normName);

          uniqueFeatured.push(item);
          if (uniqueFeatured.length >= 6) break;
        }
        setFeaturedAppliances(uniqueFeatured);

        // B. Fetch AI recommendations excluding all featured IDs to guarantee zero duplicates across homepage
        const excludeList = Array.from(seenIds).join(',');
        return aiApi.getRecommendations({ limit: 16, exclude: excludeList })
          .then((aiRes) => {
            const rawAi = aiRes.data || [];
            const uniqueAi = [];
            for (const rec of rawAi) {
              const item = rec.appliance;
              if (!item || !item.id) continue;
              const normName = normalize(item.name);
              const normModel = normalize(item.model_number);

              if (seenIds.has(item.id)) continue;
              if (normModel && seenModels.has(normModel)) continue;
              if (normName && seenNames.has(normName)) continue;

              seenIds.add(item.id);
              if (normModel) seenModels.add(normModel);
              if (normName) seenNames.add(normName);

              uniqueAi.push(rec);
              if (uniqueAi.length >= 4) break;
            }
            setAiRecommendations(uniqueAi);
          });
      })
      .catch((err) => console.error('Error loading homepage appliances:', err));
  }, []);

  const handleRentClick = (appliance) => {
    aiApi.trackInteraction({ appliance_id: appliance.id, interaction_type: 'booking' }).catch(() => {});
    setSelectedAppliance(appliance);
    setBookingModalOpen(true);
  };

  const [activeHeroIdx, setActiveHeroIdx] = useState(0);
  const heroAppliances = [
    {
      id: 'fridge',
      title: 'EcoCool Double Door Refrigerator',
      category: 'Refrigerators',
      icon: Wind,
      buyPrice: '₹38,000',
      rentPrice: '₹489/mo',
      savings: 'Save ₹32,000+ upfront',
      badge: '🔥 Family Favorite',
      perk: 'Frost-Free Dual Inverter • Free Installation'
    },
    {
      id: 'tv',
      title: 'CrystalVision 55" 4K Smart UHD TV',
      category: 'Smart TVs',
      icon: Tv,
      buyPrice: '₹48,000',
      rentPrice: '₹499/mo',
      savings: 'Save ₹42,000+ upfront',
      badge: '⭐ 4.9 Top Rated',
      perk: 'Dolby Vision & Atmos • Free Wall Mount'
    },
    {
      id: 'washing',
      title: 'SmartClean 8kg Front Load Washer',
      category: 'Washing Machines',
      icon: Shirt,
      buyPrice: '₹36,000',
      rentPrice: '₹449/mo',
      savings: 'Save ₹30,000+ upfront',
      badge: '⚡ Best Value',
      perk: 'In-built Heater • 100% Free Breakdown Repair'
    },
    {
      id: 'ac',
      title: 'FrostMaster 1.5 Ton 5-Star Inverter AC',
      category: 'Air Conditioners',
      icon: Fan,
      buyPrice: '₹44,000',
      rentPrice: '₹699/mo',
      savings: 'Save ₹35,000+ upfront',
      badge: '❄️ Summer Essential',
      perk: 'Copper Condenser • Free Annual Gas Top-Up'
    },
    {
      id: 'purifier',
      title: 'HydroPure Mineral RO + UV Purifier',
      category: 'Water Purifiers',
      icon: Droplets,
      buyPrice: '₹22,000',
      rentPrice: '₹349/mo',
      savings: 'Save ₹17,500+ upfront',
      badge: '🌿 Health & Pure',
      perk: '100% Free Filter Replacements • ₹0 Service'
    }
  ];

  const currentHeroItem = heroAppliances[activeHeroIdx];
  const CurrentIcon = currentHeroItem.icon;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%' }}>
      
      {/* 1. HERO SECTION - EXACT REPLICA OF APPLINEX REFERENCE DESIGN */}
      <section style={{
        background: 'radial-gradient(ellipse at 85% 20%, rgba(22, 139, 255, 0.16) 0%, transparent 55%), radial-gradient(ellipse at 15% 65%, rgba(168, 85, 247, 0.14) 0%, transparent 55%), #050B1D',
        color: '#FFFFFF',
        padding: '1.25rem 0 2rem',
        position: 'relative',
        overflow: 'hidden'
      }}>
        
        <div style={{ width: '100%', maxWidth: '1440px', margin: '0 auto', padding: '0 1.5rem', position: 'relative' }}>
          
          {/* Main Hero Container: Left Content + Right Living Room & Appliance Scene */}
          <div style={{
            position: 'relative',
            width: '100%',
            minHeight: '390px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '0.85rem'
          }}>
            
            {/* Left Column: Heading, Subtitle, and Action Buttons */}
            <div style={{
              width: '100%',
              maxWidth: '520px',
              position: 'relative',
              zIndex: 2,
              paddingTop: '0.25rem'
            }}>
              {/* Star Pill Badge */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.55rem',
                backgroundColor: 'rgba(16, 27, 53, 0.88)',
                border: '1px solid rgba(0, 217, 255, 0.45)',
                padding: '0.42rem 1.15rem',
                borderRadius: '9999px',
                color: '#00D9FF',
                fontSize: '0.78rem',
                fontWeight: 700,
                letterSpacing: '0.04em',
                marginBottom: '1.15rem',
                boxShadow: '0 0 18px rgba(0, 217, 255, 0.25)',
                backdropFilter: 'blur(10px)'
              }}>
                <span style={{ color: '#F59E0B', fontSize: '0.92rem' }}>★</span>
                <span>SMART LIVING – ZERO DOWNTIME, ZERO HASSLE</span>
              </div>

              {/* Main Headline */}
              <h1 style={{
                fontSize: 'clamp(2.4rem, 4.2vw, 3.8rem)',
                fontWeight: 900,
                color: '#FFFFFF',
                lineHeight: 1.12,
                marginBottom: '1.15rem',
                letterSpacing: '-0.025em'
              }}>
                Rent Household <br />
                Appliances <br />
                <span style={{
                  background: 'linear-gradient(135deg, #00D9FF 0%, #A855F7 50%, #D946EF 100%)',
                  WebkitBackgroundClip: 'text',
                  WebkitTextFillColor: 'transparent',
                  filter: 'drop-shadow(0 0 25px rgba(0, 217, 255, 0.35))'
                }}>
                  Easily, Smartly &amp; Flexibly
                </span>
              </h1>

              {/* Subheading */}
              <p style={{
                fontSize: '0.98rem',
                color: '#A9B8D0',
                lineHeight: 1.6,
                marginBottom: '1.85rem',
                maxWidth: '480px',
                fontWeight: 400
              }}>
                Experience premium smart living without high upfront purchase costs. Enjoy flexible 3–24 month tenures, 
                <strong style={{ color: '#FFFFFF' }}> 100% free doorstep maintenance</strong>, 
                <strong style={{ color: '#FFFFFF' }}> zero repair charges</strong>, and instant digital approvals.
              </p>

              {/* Hero Action Buttons */}
              <div style={{ display: 'flex', gap: '0.9rem', flexWrap: 'wrap', alignItems: 'center' }}>
                <Link 
                  to="/appliances" 
                  style={{ 
                    textDecoration: 'none', 
                    padding: '0.82rem 1.85rem',
                    fontSize: '0.96rem',
                    fontWeight: 700,
                    color: '#FFFFFF',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    borderRadius: '9999px',
                    background: 'linear-gradient(135deg, #168BFF 0%, #8B5CF6 60%, #D946EF 100%)',
                    boxShadow: '0 0 25px rgba(217, 70, 239, 0.55)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    transition: 'all 0.25s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = '0 0 35px rgba(217, 70, 239, 0.75)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'none';
                    e.currentTarget.style.boxShadow = '0 0 25px rgba(217, 70, 239, 0.55)';
                  }}
                >
                  <span>🚀</span>
                  <span>Browse All Appliances →</span>
                </Link>

                <Link 
                  to="/register" 
                  style={{ 
                    backgroundColor: 'rgba(16, 27, 53, 0.85)', 
                    color: '#FFFFFF', 
                    border: '1px solid rgba(255, 255, 255, 0.22)',
                    textDecoration: 'none',
                    padding: '0.82rem 1.65rem',
                    fontSize: '0.96rem',
                    fontWeight: 600,
                    borderRadius: '9999px',
                    backdropFilter: 'blur(10px)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.3)',
                    transition: 'all 0.25s ease'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = '#00D9FF';
                    e.currentTarget.style.transform = 'translateY(-2px)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.22)';
                    e.currentTarget.style.transform = 'none';
                  }}
                >
                  <span>🎁</span>
                  <span>Get Started Free</span>
                </Link>
              </div>
            </div>

            {/* Right Living Room & Smart Appliances Scene (Seamless Edge-to-Edge) */}
            <div 
              className="desktop-hero-scene"
              style={{
                position: 'absolute',
                right: 0,
                top: '-15px',
                bottom: '-5px',
                width: '62%',
                maxWidth: '860px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                pointerEvents: 'none',
                zIndex: 1
              }}
            >
              <img 
                src="/images/hero-living-room-clean.png"
                alt="ApplineX Smart Living Family and Appliances"
                style={{
                  width: '100%',
                  height: '100%',
                  maxHeight: '410px',
                  objectFit: 'contain',
                  objectPosition: 'right center',
                  filter: 'drop-shadow(0 15px 35px rgba(0, 0, 0, 0.65))'
                }}
              />
            </div>

          </div>

          {/* 5-Pillar Value Proposition Strip (Matching Reference Pill) */}
          <div style={{
            width: '100%',
            maxWidth: '1020px',
            margin: '0.65rem auto 1.5rem',
            backgroundColor: 'rgba(13, 24, 48, 0.86)',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            borderRadius: '24px',
            padding: '0.85rem 1.85rem',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            boxShadow: '0 12px 35px rgba(0, 0, 0, 0.45)',
            position: 'relative',
            zIndex: 3
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '1.25rem',
              flexWrap: 'wrap'
            }}>
              
              {/* 1. Save Up to 50% */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(0, 217, 255, 0.15)',
                  border: '1px solid rgba(0, 217, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#00D9FF'
                }}>
                  <TrendingUp size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.76rem', color: '#A9B8D0' }}>Save Up to</div>
                  <div style={{ fontSize: '1.2rem', fontWeight: 900, color: '#00D9FF', lineHeight: 1.1 }}>50%</div>
                </div>
              </div>

              {/* 2. 100% Free Maintenance */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(0, 217, 255, 0.15)',
                  border: '1px solid rgba(0, 217, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#00D9FF'
                }}>
                  <Wrench size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#FFFFFF', lineHeight: 1.1 }}>100% Free</div>
                  <div style={{ fontSize: '0.76rem', color: '#A9B8D0' }}>Maintenance</div>
                </div>
              </div>

              {/* 3. Zero Repair Charges */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(0, 217, 255, 0.15)',
                  border: '1px solid rgba(0, 217, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#00D9FF'
                }}>
                  <ShieldCheck size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#FFFFFF', lineHeight: 1.1 }}>Zero</div>
                  <div style={{ fontSize: '0.76rem', color: '#A9B8D0' }}>Repair Charges</div>
                </div>
              </div>

              {/* 4. Instant Approval */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#F59E0B'
                }}>
                  <Zap size={22} fill="#F59E0B" />
                </div>
                <div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#FFFFFF', lineHeight: 1.1 }}>Instant</div>
                  <div style={{ fontSize: '0.76rem', color: '#A9B8D0' }}>Approval</div>
                </div>
              </div>

              {/* 5. Promote Circular Economy */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  width: '42px',
                  height: '42px',
                  borderRadius: '12px',
                  backgroundColor: 'rgba(0, 217, 255, 0.15)',
                  border: '1px solid rgba(0, 217, 255, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#00D9FF'
                }}>
                  <RefreshCw size={22} />
                </div>
                <div>
                  <div style={{ fontSize: '0.76rem', color: '#A9B8D0' }}>Promote</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 900, color: '#00D9FF', lineHeight: 1.1 }}>Circular Economy</div>
                </div>
              </div>

            </div>
          </div>

          {/* Popular Categories & Trust Strip (Bottom Row of Hero) */}
          <div style={{
            display: 'flex',
            gap: '1.25rem',
            alignItems: 'stretch',
            width: '100%',
            position: 'relative',
            zIndex: 3
          }}>
            {/* Left: Popular Categories */}
            <div style={{
              flex: '1 1 700px',
              backgroundColor: 'rgba(13, 24, 48, 0.86)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '20px',
              padding: '0.85rem 1.25rem',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)'
            }}>
              <div style={{
                fontSize: '0.86rem',
                fontWeight: 700,
                color: '#FFFFFF',
                marginBottom: '0.65rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem'
              }}>
                <span style={{ color: '#00D9FF' }}>✦</span>
                <span>Popular Categories</span>
              </div>

              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '0.45rem',
                overflowX: 'auto',
                paddingBottom: '2px'
              }}>
                {[
                  { name: 'AC & Coolers', img: '/images/mockup-cats/cat_ac.png', slug: 'air-conditioners' },
                  { name: 'Refrigerator', img: '/images/mockup-cats/cat_fridge.png', slug: 'refrigerators' },
                  { name: 'Washing Machine', img: '/images/mockup-cats/cat_washer.png', slug: 'washing-machines' },
                  { name: 'TV', img: '/images/mockup-cats/cat_tv.png', slug: 'smart-tvs' },
                  { name: 'Geyser', img: '/images/mockup-cats/cat_geyser.png', slug: 'water-heaters' },
                  { name: 'Air Purifier', img: '/images/mockup-cats/cat_purifier.png', slug: 'air-purifiers' },
                  { name: 'RO & Dispensers', img: '/images/mockup-cats/cat_ro.png', slug: 'ro-dispensers' },
                  { name: 'Dishwasher', img: '/images/mockup-cats/cat_dishwasher.png', slug: 'dishwashers' },
                ].map((item, idx) => (
                  <Link
                    key={idx}
                    to={`/appliances?category=${item.slug}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      textDecoration: 'none',
                      borderRadius: '12px',
                      overflow: 'hidden',
                      transition: 'all 0.2s ease',
                      flexShrink: 0
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-3px)';
                      e.currentTarget.style.filter = 'brightness(1.15)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'none';
                      e.currentTarget.style.filter = 'none';
                    }}
                  >
                    <img
                      src={item.img}
                      alt={item.name}
                      style={{
                        width: '66px',
                        height: '66px',
                        display: 'block',
                        borderRadius: '12px',
                        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)'
                      }}
                    />
                  </Link>
                ))}

                {/* + More Button */}
                <Link
                  to="/appliances"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    textDecoration: 'none',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    transition: 'all 0.2s ease',
                    flexShrink: 0
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-3px)';
                    e.currentTarget.style.filter = 'brightness(1.15)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'none';
                    e.currentTarget.style.filter = 'none';
                  }}
                >
                  <img
                    src="/images/mockup-cats/cat_more.png"
                    alt="+ More"
                    style={{
                      width: '56px',
                      height: '66px',
                      display: 'block',
                      borderRadius: '12px',
                      boxShadow: '0 4px 12px rgba(168, 85, 247, 0.4)'
                    }}
                  />
                </Link>
              </div>
            </div>

            {/* Right: Trust & Go Green Badges */}
            <div style={{
              flex: '0 0 auto',
              minWidth: '280px',
              backgroundColor: 'rgba(13, 24, 48, 0.86)',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              borderRadius: '20px',
              padding: '0.65rem 1rem',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-around',
              gap: '0.75rem'
            }}>
              <Link 
                to="/appliances" 
                style={{ 
                  textDecoration: 'none', 
                  display: 'flex', 
                  alignItems: 'center',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.filter = 'brightness(1.15)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.filter = 'none';
                }}
              >
                <img 
                  src="/images/mockup-cats/badge_trust.png" 
                  alt="Trusted by 1L+ Happy Customers" 
                  style={{ height: '70px', width: 'auto', objectFit: 'contain' }}
                />
              </Link>

              <div style={{ width: '1px', height: '52px', backgroundColor: 'rgba(255, 255, 255, 0.12)' }} />

              <Link 
                to="/appliances" 
                style={{ 
                  textDecoration: 'none', 
                  display: 'flex', 
                  alignItems: 'center',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.filter = 'brightness(1.15)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'none';
                  e.currentTarget.style.filter = 'none';
                }}
              >
                <img 
                  src="/images/mockup-cats/badge_eco.png" 
                  alt="Go Green Rent Smart" 
                  style={{ height: '70px', width: 'auto', objectFit: 'contain' }}
                />
              </Link>
            </div>
          </div>

        </div>

        {/* Floating AI Concierge Pills (Bottom Left) */}
        <div style={{
          position: 'fixed',
          bottom: '24px',
          left: '24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
          zIndex: 9999
        }}>
          {/* Ask AI anything top bubble */}
          <button
            onClick={() => navigate('/ai-assistant')}
            style={{
              backgroundColor: 'rgba(16, 27, 53, 0.88)',
              border: '1px solid rgba(168, 85, 247, 0.45)',
              borderRadius: '9999px',
              padding: '0.4rem 0.95rem',
              color: '#E2E8F0',
              fontSize: '0.78rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              boxShadow: '0 4px 15px rgba(0, 0, 0, 0.4)',
              backdropFilter: 'blur(12px)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
              alignSelf: 'flex-start'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = '#00D9FF';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'rgba(168, 85, 247, 0.45)';
              e.currentTarget.style.transform = 'none';
            }}
          >
            <Sparkles size={13} color="#C084FC" />
            <span>Ask AI anything</span>
          </button>

          {/* Main AI Concierge button with LIVE badge */}
          <button
            onClick={() => {
              if (window.dispatchEvent) {
                window.dispatchEvent(new CustomEvent('open-ai-concierge'));
              }
              navigate('/ai-assistant');
            }}
            style={{
              backgroundColor: 'rgba(22, 139, 255, 0.22)',
              border: '1px solid #168BFF',
              borderRadius: '9999px',
              padding: '0.55rem 1.15rem',
              color: '#FFFFFF',
              fontSize: '0.85rem',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '0.55rem',
              boxShadow: '0 0 25px rgba(22, 139, 255, 0.45)',
              backdropFilter: 'blur(12px)',
              cursor: 'pointer',
              transition: 'all 0.2s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(22, 139, 255, 0.35)';
              e.currentTarget.style.boxShadow = '0 0 30px rgba(0, 217, 255, 0.7)';
              e.currentTarget.style.transform = 'translateY(-2px)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'rgba(22, 139, 255, 0.22)';
              e.currentTarget.style.boxShadow = '0 0 25px rgba(22, 139, 255, 0.45)';
              e.currentTarget.style.transform = 'none';
            }}
          >
            <Bot size={16} color="#00D9FF" />
            <span>AI Concierge</span>
            <span style={{
              backgroundColor: '#10B981',
              color: '#050B1D',
              fontSize: '0.62rem',
              fontWeight: 900,
              padding: '1px 6px',
              borderRadius: '9999px',
              letterSpacing: '0.04em'
            }}>
              LIVE
            </span>
          </button>
        </div>

      </section>

      {/* 2. CATEGORIES SECTION */}
      <section style={{ padding: '4.5rem 0', backgroundColor: '#FFFFFF', borderBottom: '1px solid var(--border-light)' }}>
        <div className="container-custom">
          
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
              EXPLORE OUR RANGE
            </div>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
              Appliance Categories
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.5rem' }}>
              Choose from top-tier brands and models tailored for modern, comfortable living.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '1.5rem'
          }}>
            {categories.map((cat) => {
              const getCategoryStyle = (slug) => {
                switch(slug) {
                  case 'refrigerators':
                    return { icon: <Box size={26} />, bg: '#EFF6FF', color: '#1D4ED8' };
                  case 'washing-machines':
                    return { icon: <Shirt size={26} />, bg: '#F0FDF4', color: '#15803D' };
                  case 'air-conditioners':
                    return { icon: <Wind size={26} />, bg: '#E0F2FE', color: '#0284C7' };
                  case 'smart-tvs':
                    return { icon: <Tv size={26} />, bg: '#EEF2FF', color: '#4F46E5' };
                  case 'ro-dispensers':
                    return { icon: <Droplets size={26} />, bg: '#ECFEFF', color: '#0891B2' };
                  case 'microwaves-ovens':
                    return { icon: <Flame size={26} />, bg: '#FFF1F2', color: '#E11D48' };
                  case 'induction-cooktops':
                    return { icon: <Zap size={26} />, bg: '#FEF3C7', color: '#D97706' };
                  case 'air-purifiers':
                    return { icon: <Activity size={26} />, bg: '#DCFCE7', color: '#16A34A' };
                  case 'air-coolers':
                    return { icon: <Fan size={26} />, bg: '#E0F7FA', color: '#00838F' };
                  case 'vacuum-cleaners':
                    return { icon: <Sparkles size={26} />, bg: '#FAF5FF', color: '#7E22CE' };
                  case 'dishwashers':
                    return { icon: <Sparkles size={26} />, bg: '#F1F5F9', color: '#475569' };
                  case 'water-heaters':
                    return { icon: <Thermometer size={26} />, bg: '#FFF7ED', color: '#C2410C' };
                  case 'small-kitchen':
                    return { icon: <Coffee size={26} />, bg: '#FFEDD5', color: '#EA580C' };
                  case 'fans':
                    return { icon: <Disc size={26} />, bg: '#F3F4F6', color: '#374151' };
                  case 'irons-steamers':
                    return { icon: <Feather size={26} />, bg: '#FDF2F8', color: '#BE185D' };
                  case 'soundbars-audio':
                    return { icon: <Volume2 size={26} />, bg: '#F3E8FF', color: '#9333EA' };
                  case 'laptops-wfh':
                    return { icon: <Laptop size={26} />, bg: '#EFF6FF', color: '#2563EB' };
                  default:
                    return { icon: <Box size={26} />, bg: 'var(--blue-subtle)', color: 'var(--blue-primary)' };
                }
              };

              const style = getCategoryStyle(cat.slug);

              return (
                <Link
                  key={cat.id}
                  to={`/appliances?category=${cat.slug}`}
                  className="app-card app-card-hover"
                  style={{
                    padding: '1.5rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '1.25rem',
                    textDecoration: 'none',
                    color: 'inherit',
                    borderRadius: '16px',
                    transition: 'all 0.25s ease'
                  }}
                >
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '14px',
                    backgroundColor: style.bg,
                    color: style.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    {style.icon}
                  </div>
                  <div>
                    <h3 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '3px' }}>
                      {cat.name}
                    </h3>
                    <div style={{ fontSize: '0.8rem', color: '#64748B', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                      <span>{cat.appliances_count || 4} Models</span>
                      <span>•</span>
                      <span style={{ color: 'var(--blue-primary)', fontWeight: 600 }}>Explore →</span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

        </div>
      </section>

      {/* 3. FEATURED APPLIANCES SECTION */}
      <section style={{ padding: '4.5rem 0', backgroundColor: 'var(--bg-main)' }}>
        <div className="container-custom">
          
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
                TOP RENTALS
              </div>
              <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
                Featured Appliances
              </h2>
            </div>
            <Link to="/appliances" style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.92rem' }}>
              View All Appliances <ArrowRight size={16} />
            </Link>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '1.75rem'
          }}>
            {featuredAppliances.map((appliance) => (
              <ApplianceCard
                key={appliance.id}
                appliance={appliance}
                onRentClick={handleRentClick}
                onQuickView={(app) => setQuickViewAppliance(app)}
              />
            ))}
          </div>

        </div>
      </section>

      {/* 3.5 SMART AI HOME RECOMMENDATIONS SHOWCASE */}
      {aiRecommendations && aiRecommendations.length > 0 && (
        <section style={{ 
          padding: '4.5rem 0', 
          background: 'linear-gradient(180deg, #F8FAFC 0%, #F5F3FF 100%)',
          borderTop: '1px solid #DDD6FE',
          borderBottom: '1px solid #DDD6FE'
        }}>
          <div className="container-custom">
            
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '2.5rem', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ 
                  display: 'inline-flex', 
                  alignItems: 'center', 
                  gap: '0.4rem', 
                  backgroundColor: '#FAF5FF', 
                  border: '1px solid #DDD6FE',
                  color: 'var(--ai-purple)', 
                  fontSize: '0.78rem', 
                  fontWeight: 700, 
                  padding: '3px 10px', 
                  borderRadius: '9999px',
                  marginBottom: '0.5rem'
                }}>
                  <Sparkles size={13} /> INTELLIGENT MATCHING
                </div>
                <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)', margin: 0 }}>
                  Smart AI Recommendations For Your Home
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.4rem', maxWidth: '620px' }}>
                  Calibrated across apartment layout, household occupants, energy savings, and cross-category lifestyle compatibility.
                </p>
              </div>

              <Link 
                to="/recommendations" 
                className="btn btn-ai btn-sm"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', padding: '0.6rem 1.15rem', textDecoration: 'none' }}
              >
                <Brain size={16} /> AI Smart Recommendations <ArrowRight size={16} />
              </Link>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
              gap: '1.75rem'
            }}>
              {aiRecommendations.map((item, idx) => (
                <ApplianceCard
                  key={item.appliance?.id || idx}
                  appliance={item.appliance}
                  onRentClick={handleRentClick}
                  onQuickView={(app) => setQuickViewAppliance(app)}
                  isAiRecommended={true}
                  matchScore={item.match_percentage || 95}
                  aiReason={item.reason}
                  aiTags={item.tags}
                />
              ))}
            </div>

          </div>
        </section>
      )}

      {/* 4. WHY APPLINEX & VALUE PROPOSITION */}
      <section id="why-applinex" style={{ padding: '5rem 0', backgroundColor: '#FFFFFF', borderTop: '1px solid var(--border-light)', borderBottom: '1px solid var(--border-light)' }}>
        <div className="container-custom">
          
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3.5rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
              THE APPLINEX ADVANTAGE
            </div>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
              Why Choose APPLINEX?
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.5rem' }}>
              Renting smart appliances gives you maximum freedom, financial flexibility, and zero depreciation burden.
            </p>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
            gap: '2rem'
          }}>
            
            <div className="app-card" style={{ padding: '2rem 1.75rem' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'var(--blue-subtle)', color: 'var(--blue-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
                <Wrench size={24} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.6rem' }}>
                100% Free Maintenance
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.6 }}>
                Full warranty coverage with free routine servicing, gas charging, filter replacements, and breakdown fixes.
              </p>
            </div>

            <div className="app-card" style={{ padding: '2rem 1.75rem' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'var(--cyan-subtle)', color: '#00ACDF', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
                <Truck size={24} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.6rem' }}>
                Free Doorstep Installation
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.6 }}>
                Certified technicians deliver, unpack, install, and test your appliance to perfection at your convenient slot.
              </p>
            </div>

            <div className="app-card" style={{ padding: '2rem 1.75rem' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'var(--ai-purple-subtle)', color: 'var(--ai-purple)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
                <Sparkles size={24} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.6rem' }}>
                AI Demand & Smart Upgrades
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.6 }}>
                Easily upgrade to newest flagship models whenever your needs change without locking up your capital.
              </p>
            </div>

            <div className="app-card" style={{ padding: '2rem 1.75rem' }}>
              <div style={{ width: '48px', height: '48px', borderRadius: '12px', backgroundColor: 'var(--success-subtle)', color: 'var(--success-green)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
                <ShieldCheck size={24} />
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.6rem' }}>
                Flexible Tenures & Returns
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.6 }}>
                Rent from 1 to 12 months with up to 15% tier discounts. Simple hassle-free returns with full deposit refund.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* 4.5. INTERACTIVE RENT VS BUY SAVINGS CALCULATOR */}
      <section style={{ padding: '4.5rem 0', backgroundColor: 'var(--bg-main)' }}>
        <div className="container-custom" style={{ maxWidth: '960px' }}>
          <div style={{ textAlign: 'center', marginBottom: '2.5rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
              TRANSPARENT FINANCIAL INTELLIGENCE
            </div>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
              Calculate Your Rent vs. Buy Savings
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.4rem' }}>
              See in real-time how much money and hassle you save renting with ApplineX.
            </p>
          </div>

          <RentVsBuyCalculator defaultMonthlyRent={1499} defaultApplianceName="Samsung Inverter 340L Refrigerator" />
        </div>
      </section>



      {/* 6. HOW APPLINEX WORKS (3 SIMPLE STEPS) */}
      <section style={{ padding: '4.5rem 0', backgroundColor: '#FFFFFF' }}>
        <div className="container-custom">
          
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3.5rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
              SIMPLE 3-STEP PROCESS
            </div>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
              How APPLINEX Works
            </h2>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
            gap: '2rem'
          }}>
            
            <div style={{ textAlign: 'center', padding: '1.5rem' }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                backgroundColor: 'var(--blue-subtle)',
                color: 'var(--blue-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.25rem',
                fontSize: '1.5rem',
                fontWeight: 800,
                boxShadow: '0 4px 12px rgba(30, 96, 213, 0.2)'
              }}>
                1
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.5rem' }}>
                Select Your Appliance
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.5 }}>
                Browse our catalog of verified smart refrigerators, washers, ACs, and kitchen tech.
              </p>
            </div>

            <div style={{ textAlign: 'center', padding: '1.5rem' }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                backgroundColor: 'var(--cyan-subtle)',
                color: '#00ACDF',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.25rem',
                fontSize: '1.5rem',
                fontWeight: 800,
                boxShadow: '0 4px 12px rgba(0, 196, 255, 0.2)'
              }}>
                2
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.5rem' }}>
                Choose Tenure & Dates
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.5 }}>
                Select your rental duration (1 to 12 months) with transparent automatic tier discount calculation.
              </p>
            </div>

            <div style={{ textAlign: 'center', padding: '1.5rem' }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '50%',
                backgroundColor: 'var(--success-subtle)',
                color: 'var(--success-green)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 1.25rem',
                fontSize: '1.5rem',
                fontWeight: 800,
                boxShadow: '0 4px 12px rgba(16, 185, 129, 0.2)'
              }}>
                3
              </div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--navy-primary)', marginBottom: '0.5rem' }}>
                Doorstep Delivery & Setup
              </h3>
              <p style={{ fontSize: '0.88rem', color: '#64748B', lineHeight: 1.5 }}>
                Our team delivers, sets up, and verifies operation. Track everything live in your dashboard.
              </p>
            </div>

          </div>

        </div>
      </section>

      {/* 7. CUSTOMER REVIEWS & TESTIMONIALS */}
      <section style={{ padding: '4.5rem 0', backgroundColor: 'var(--bg-main)' }}>
        <div className="container-custom">
          
          <div style={{ textAlign: 'center', maxWidth: '650px', margin: '0 auto 3rem' }}>
            <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.35rem' }}>
              CUSTOMER SATISFACTION
            </div>
            <h2 style={{ fontSize: '2.1rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
              Trusted by 15,000+ Renters
            </h2>
          </div>

          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: '1.75rem'
          }}>
            
            <div className="app-card" style={{ padding: '1.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <img
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&auto=format&fit=crop&q=80"
                    alt="John Doe"
                    style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--navy-primary)' }}>John Doe</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B' }}>Indiranagar, Bangalore</div>
                  </div>
                </div>
                <StarRating rating={5} size={15} />
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                "Renting the Samsung 340L Refrigerator was effortless. Technician delivered on time and set it up smoothly. Cooling is superb!"
              </p>
              <div style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--blue-primary)', fontWeight: 600 }}>
                Rented: Samsung Smart Refrigerator 340L
              </div>
            </div>

            <div className="app-card" style={{ padding: '1.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <img
                    src="https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&auto=format&fit=crop&q=80"
                    alt="Priya Sharma"
                    style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--navy-primary)' }}>Priya Sharma</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B' }}>Koramangala, Bangalore</div>
                  </div>
                </div>
                <StarRating rating={5} size={15} />
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                "The LG AI Direct Drive washer has saved us so much time and effort. Zero maintenance worries and transparent monthly billing."
              </p>
              <div style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--blue-primary)', fontWeight: 600 }}>
                Rented: LG Front Load Smart Washer 8kg
              </div>
            </div>

            <div className="app-card" style={{ padding: '1.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <img
                    src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&auto=format&fit=crop&q=80"
                    alt="Rahul Verma"
                    style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover' }}
                  />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--navy-primary)' }}>Rahul Verma</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748B' }}>Whitefield, Bangalore</div>
                  </div>
                </div>
                <StarRating rating={5} size={15} />
              </div>
              <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                "Daikin 1.5 Ton AC saved us through peak summer heat. Excellent cooling and customer support answered our ticket in 10 minutes."
              </p>
              <div style={{ marginTop: '1rem', fontSize: '0.75rem', color: 'var(--blue-primary)', fontWeight: 600 }}>
                Rented: Daikin 1.5 Ton Split Inverter AC
              </div>
            </div>

          </div>

        </div>
      </section>

      {/* 8. CALL TO ACTION STRIP */}
      <section style={{
        background: 'linear-gradient(135deg, #1E60D5 0%, #0F223D 100%)',
        color: '#FFFFFF',
        padding: '3.5rem 0',
        textAlign: 'center'
      }}>
        <div className="container-custom" style={{ maxWidth: '750px' }}>
          <h2 style={{ fontSize: '2.2rem', fontWeight: 800, color: '#FFFFFF', marginBottom: '0.75rem' }}>
            Ready to Upgrade Your Living Space?
          </h2>
          <p style={{ fontSize: '1.05rem', color: '#CBD5E1', marginBottom: '1.75rem' }}>
            Join thousands of smart renters who enjoy high-end appliances with complete peace of mind.
          </p>
          <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            <Link to="/appliances" className="btn btn-lg" style={{ backgroundColor: '#00C4FF', color: 'var(--navy-primary)', fontWeight: 700, textDecoration: 'none', boxShadow: '0 4px 15px rgba(0, 196, 255, 0.4)' }}>
              Explore Catalog Now
            </Link>
            <Link to="/register" className="btn btn-lg" style={{ backgroundColor: '#FFFFFF', color: '#0B192C', fontWeight: 700, border: '2px solid #FFFFFF', textDecoration: 'none', boxShadow: '0 4px 15px rgba(0, 0, 0, 0.2)' }}>
              Create Free Account
            </Link>
          </div>
        </div>
      </section>


      {/* Quick View Modal */}
      {quickViewAppliance && (
        <QuickViewModal
          appliance={quickViewAppliance}
          isOpen={Boolean(quickViewAppliance)}
          onClose={() => setQuickViewAppliance(null)}
          onRentClick={handleRentClick}
        />
      )}

      {/* Interactive Booking Modal */}
      {selectedAppliance && (
        <RentalBookingModal
          isOpen={bookingModalOpen}
          onClose={() => {
            setBookingModalOpen(false);
            setSelectedAppliance(null);
          }}
          appliance={selectedAppliance}
          onBookingComplete={() => {
            // refresh data if needed
          }}
        />
      )}

    </div>
  );
};

export default LandingPage;

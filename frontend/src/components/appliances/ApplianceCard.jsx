import React from 'react';
import { Link } from 'react-router-dom';
import { Star, ShieldCheck, Zap, ArrowRight, Heart, Eye, Layers, Sparkles } from 'lucide-react';
import StatusBadge from '../common/StatusBadge';
import { useWishlist } from '../../context/WishlistContext';

const ApplianceCard = ({ appliance, onRentClick, onQuickView, isAiRecommended = false, matchScore, aiReason, aiTags }) => {
  const { toggleWishlist, isInWishlist, toggleCompare, isInCompare } = useWishlist();

  if (!appliance) return null;
  const isAvailable = appliance.status === 'available';
  const isOutOfStock = appliance.status === 'out_of_stock' || appliance.status === 'rented';

  const inWishlist = isInWishlist(appliance.id);
  const inCompare = isInCompare(appliance.id);

  return (
    <div 
      className={`app-card app-card-hover ${isAiRecommended ? 'app-card-ai' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* Top badges bar */}
      <div style={{
        position: 'absolute',
        top: '12px',
        left: '12px',
        right: '12px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        zIndex: 3
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flexWrap: 'wrap' }}>
          <StatusBadge status={appliance.status} />
          
          {/* Low Stock Badge on top left (< 3 units) */}
          {isAvailable && appliance.available_units_count === 1 && (
            <span style={{
              backgroundColor: '#DC2626',
              color: '#FFFFFF',
              fontSize: '0.68rem',
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: '9999px',
              boxShadow: '0 2px 8px rgba(220, 38, 38, 0.4)',
              letterSpacing: '0.02em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px'
            }}>
              🔥 Only 1 Left!
            </span>
          )}
          {isAvailable && appliance.available_units_count === 2 && (
            <span style={{
              backgroundColor: '#D97706',
              color: '#FFFFFF',
              fontSize: '0.68rem',
              fontWeight: 800,
              padding: '2px 7px',
              borderRadius: '9999px',
              boxShadow: '0 2px 8px rgba(217, 119, 6, 0.4)',
              letterSpacing: '0.02em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px'
            }}>
              ⚡ Only 2 Left!
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          {isAiRecommended && matchScore && (
            <span style={{
              background: 'linear-gradient(135deg, #7C3AED 0%, #00C4FF 100%)',
              color: '#FFFFFF',
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: '9999px',
              boxShadow: '0 2px 8px rgba(124, 58, 237, 0.4)'
            }}>
              {matchScore}% Match
            </span>
          )}

          {appliance.featured && !isAiRecommended && (
            <span style={{
              backgroundColor: '#1E60D5',
              color: '#FFFFFF',
              fontSize: '0.72rem',
              fontWeight: 700,
              padding: '3px 8px',
              borderRadius: '9999px'
            }}>
              Popular
            </span>
          )}

          {/* Wishlist Heart Button */}
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              toggleWishlist(appliance);
            }}
            style={{
              backgroundColor: inWishlist ? '#FEF2F2' : 'rgba(255, 255, 255, 0.85)',
              border: inWishlist ? '1px solid #FECACA' : '1px solid var(--border-light)',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: inWishlist ? '#EF4444' : '#64748B',
              boxShadow: 'var(--shadow-xs)',
              transition: 'transform 0.15s ease'
            }}
            title={inWishlist ? "Remove from wishlist" : "Add to wishlist"}
            onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.1)')}
            onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
          >
            <Heart size={16} fill={inWishlist ? '#EF4444' : 'none'} />
          </button>
        </div>
      </div>

      {/* Image Container with hover zoom & Quick View overlay */}
      <div style={{ position: 'relative' }}>
        <Link to={`/appliances/${appliance.id}`} style={{ textDecoration: 'none', display: 'block', overflow: 'hidden' }}>
          <div style={{
            height: '210px',
            width: '100%',
            backgroundColor: '#F8FAFC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
            borderBottom: '1px solid var(--border-light)',
            position: 'relative'
          }}>
            <img
              src={appliance.image_url || '/images/products/french_door_fridge_clean.jpg'}
              onError={(e) => {
                e.target.onerror = null;
                e.target.src = '/images/products/french_door_fridge_clean.jpg';
              }}
              alt={appliance.name}
              loading="lazy"
              style={{
                maxHeight: '100%',
                maxWidth: '100%',
                objectFit: 'contain',
                transition: 'transform var(--transition-normal)',
                filter: isOutOfStock ? 'grayscale(15%)' : 'none'
              }}
              onMouseOver={(e) => (e.currentTarget.style.transform = 'scale(1.06)')}
              onMouseOut={(e) => (e.currentTarget.style.transform = 'scale(1)')}
            />
          </div>
        </Link>

        {/* Out of Stock Banner Overlay (matching Rentomojo figure) */}
        {isOutOfStock && (
          <div style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            right: '12px',
            backgroundColor: 'rgba(15, 23, 42, 0.85)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            color: '#FFFFFF',
            padding: '8px 12px',
            borderRadius: '8px',
            textAlign: 'center',
            zIndex: 4,
            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.35)',
            pointerEvents: 'none'
          }}>
            <div style={{
              fontWeight: 800,
              fontSize: '0.85rem',
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
              color: '#FFFFFF',
              lineHeight: 1.2
            }}>
              OUT OF STOCK
            </div>
            <div style={{
              fontSize: '0.72rem',
              color: '#CBD5E1',
              marginTop: '2px',
              fontWeight: 500
            }}>
              It will be available soon
            </div>
          </div>
        )}

        {/* Quick View Button on Image Bottom (visible when in stock) */}
        {!isOutOfStock && (
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onQuickView ? onQuickView(appliance) : onRentClick && onRentClick(appliance);
            }}
            style={{
              position: 'absolute',
              bottom: '8px',
              right: '8px',
              backgroundColor: 'rgba(11, 25, 44, 0.8)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 8px',
              fontSize: '0.72rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              cursor: 'pointer',
              backdropFilter: 'blur(4px)',
              opacity: 0.85
            }}
            title="Quick View Specs"
          >
            <Eye size={12} /> Quick View
          </button>
        )}
      </div>

      {/* Card Content Area */}
      <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', flex: 1 }}>
        
        {/* Category & Brand info */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {appliance.brand} • {appliance.category_name}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '3px', color: '#F59E0B', fontSize: '0.8rem', fontWeight: 700 }}>
            <Star size={13} fill="#F59E0B" />
            <span>{parseFloat(appliance.rating).toFixed(1)}</span>
            <span style={{ color: '#94A3B8', fontWeight: 400, fontSize: '0.72rem' }}>({appliance.reviews_count})</span>
          </div>
        </div>

        {/* Appliance Name */}
        <Link to={`/appliances/${appliance.id}`} style={{ textDecoration: 'none' }}>
          <h4 style={{
            fontSize: '0.98rem',
            fontWeight: 700,
            color: 'var(--navy-primary)',
            lineHeight: 1.35,
            marginBottom: '0.6rem',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
            minHeight: '2.7rem'
          }}>
            {appliance.name}
          </h4>
        </Link>

        {/* Feature Pills & Compare Switch */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.4rem' }}>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {appliance.capacity && (
              <span style={{ fontSize: '0.72rem', backgroundColor: '#F1F5F9', color: '#475569', padding: '2px 7px', borderRadius: '4px', fontWeight: 500 }}>
                {appliance.capacity}
              </span>
            )}
            {appliance.energy_rating && (
              <span style={{ fontSize: '0.72rem', backgroundColor: '#ECFDF5', color: '#059669', padding: '2px 7px', borderRadius: '4px', fontWeight: 500 }}>
                {appliance.energy_rating}
              </span>
            )}
          </div>

          <button
            onClick={() => toggleCompare(appliance)}
            style={{
              background: 'none',
              border: 'none',
              color: inCompare ? 'var(--blue-primary)' : '#94A3B8',
              fontSize: '0.72rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '3px',
              cursor: 'pointer'
            }}
          >
            <Layers size={13} /> {inCompare ? 'Comparing' : '+ Compare'}
          </button>
        </div>

        {/* AI Insight Box (when recommended) */}
        {isAiRecommended && (aiReason || (aiTags && aiTags.length > 0)) && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(124, 58, 237, 0.08) 0%, rgba(0, 196, 255, 0.08) 100%)',
            border: '1px solid rgba(124, 58, 237, 0.22)',
            borderRadius: '8px',
            padding: '0.55rem 0.7rem',
            marginBottom: '0.85rem'
          }}>
            {aiReason && (
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem', fontSize: '0.75rem', color: '#334155', lineHeight: 1.35 }}>
                <Sparkles size={13} color="#7C3AED" style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{aiReason}</span>
              </div>
            )}
            {aiTags && aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '3px', marginTop: aiReason ? '0.4rem' : '0' }}>
                {aiTags.map((tag, tIdx) => (
                  <span key={tIdx} style={{
                    fontSize: '0.66rem',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    backgroundColor: 'rgba(124, 58, 237, 0.12)',
                    color: '#6D28D9',
                    fontWeight: 600
                  }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Low Stock Urgency Banner (only 1 or 2 left) */}
        {isAvailable && (appliance.available_units_count === 1 || appliance.available_units_count === 2) && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            fontSize: '0.74rem',
            fontWeight: 700,
            color: appliance.available_units_count === 1 ? '#DC2626' : '#B45309',
            backgroundColor: appliance.available_units_count === 1 ? '#FEF2F2' : '#FFFBEB',
            border: appliance.available_units_count === 1 ? '1px solid #FECACA' : '1px solid #FDE68A',
            padding: '4px 8px',
            borderRadius: '6px',
            marginBottom: '0.65rem'
          }}>
            <span>
              {appliance.available_units_count === 1 ? '🔥 Hurry! Only 1 unit left in stock' : '⚡ High demand! Only 2 units left'}
            </span>
            <span style={{ fontSize: '0.66rem', opacity: 0.85, fontWeight: 600 }}>Fast Dispatch</span>
          </div>
        )}

        {/* Price & Action Section */}
        <div style={{
          marginTop: 'auto',
          paddingTop: '0.85rem',
          borderTop: '1px solid var(--border-light)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem'
        }}>
          <div>
            <div style={{ fontSize: '0.68rem', color: '#94A3B8', textTransform: 'uppercase', fontWeight: 600 }}>Rent from</div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: '2px' }}>
              <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--navy-primary)' }}>
                ₹{parseInt(appliance.monthly_price).toLocaleString()}
              </span>
              <span style={{ fontSize: '0.75rem', color: '#64748B' }}>/mo</span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.35rem' }}>
            <Link 
              to={`/appliances/${appliance.id}`} 
              className="btn btn-secondary btn-sm"
              style={{ textDecoration: 'none', padding: '0.45rem 0.65rem' }}
            >
              Details
            </Link>
            <button
              onClick={() => onRentClick && onRentClick(appliance)}
              disabled={!isAvailable}
              className={`btn btn-sm ${isAvailable ? (isAiRecommended ? 'btn-ai' : 'btn-primary') : 'btn-secondary'}`}
              style={{
                opacity: isAvailable ? 1 : 0.65,
                cursor: isAvailable ? 'pointer' : 'not-allowed',
                padding: '0.45rem 0.85rem'
              }}
            >
              {isAvailable ? 'Rent Now' : (isOutOfStock ? 'Out of Stock' : 'Unavailable')}
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

export default ApplianceCard;

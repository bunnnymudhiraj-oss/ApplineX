import React, { useState, useEffect } from 'react';
import { 
  X, 
  Copy, 
  Check, 
  Share2, 
  Mail, 
  MessageSquare, 
  ExternalLink,
  Sparkles
} from 'lucide-react';
import { useNotification } from '../../context/NotificationContext';

/**
 * Social Platform SVG Icons
 */
const WhatsAppIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M17.5 14.4c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1-.2.3-.8.9-1 .1-.2.2-.4.2-.7.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.8-1.7-2.1-.2-.3 0-.5.1-.7.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5-.1-.1-.7-1.7-1-2.3-.3-.6-.6-.5-.8-.5h-.7c-.2 0-.7.1-1.1.5-.4.4-1.5 1.5-1.5 3.6s1.5 4.2 1.7 4.5c.2.3 3 4.6 7.3 6.4 1 .4 1.8.7 2.4.9 1 .3 2 .3 2.7.2.8-.1 2.5-1 2.8-2 .4-1 .4-1.8.3-2-.1-.2-.3-.3-.6-.4z"/>
    <path d="M12 2C6.5 2 2 6.5 2 12c0 1.8.5 3.5 1.4 5L2 22l5.2-1.4c1.5.8 3.1 1.3 4.8 1.3 5.5 0 10-4.5 10-10S17.5 2 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.2.8.8-3.1-.2-.3c-.9-1.4-1.4-3-1.4-4.7 0-4.7 3.8-8.5 8.5-8.5s8.5 3.8 8.5 8.5-3.8 8.7-8.4 8.7z"/>
  </svg>
);

const TelegramIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.75-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/>
  </svg>
);

const FacebookIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H7.5v-3H10V9.5C10 7.01 11.49 5.64 13.76 5.64c1.09 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56V12h2.77l-.44 3h-2.33v6.8c4.56-.93 8-4.96 8-9.8z"/>
  </svg>
);

const InstagramIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/>
  </svg>
);

const ProductShareModal = ({ isOpen, onClose, appliance }) => {
  const { addToast } = useNotification();
  const [copied, setCopied] = useState(false);
  const [hasNativeShare, setHasNativeShare] = useState(false);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && !!navigator.share) {
      setHasNativeShare(true);
    }
  }, []);

  // Keyboard navigation & body overflow lock
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };

    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'auto';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen || !appliance) return null;

  // Resolve Canonical/Full Product URL
  const productUrl = typeof window !== 'undefined' 
    ? `${window.location.origin}/appliances/${appliance.id}`
    : `/appliances/${appliance.id}`;

  const brandName = appliance.brand || '';
  const applianceName = appliance.name || 'Appliance';
  const monthlyPrice = appliance.monthly_price 
    ? `₹${parseInt(appliance.monthly_price).toLocaleString()}/month` 
    : 'affordable monthly rent';
  const depositText = appliance.security_deposit 
    ? ` (100% Refundable Deposit: ₹${parseInt(appliance.security_deposit).toLocaleString()})`
    : '';

  // Dynamic share messages
  const shareTitle = `${brandName ? brandName + ' ' : ''}${applianceName} on ApplineX`;
  const shareSummary = `Check out this ${brandName ? brandName + ' ' : ''}${applianceName} on ApplineX! Rental price: ${monthlyPrice}${depositText}. Includes ₹0 doorstep maintenance & fast delivery.`;
  const shareMessageFull = `${shareSummary} View product details: ${productUrl}`;

  // Copy Link handler with fallback
  const handleCopyLink = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(productUrl);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = productUrl;
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        document.execCommand('copy');
        document.body.removeChild(textArea);
      }
      setCopied(true);
      addToast('Product link copied successfully!', 'success');
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy link:', err);
      addToast('Could not copy link to clipboard. Please copy manually.', 'error');
    }
  };

  // 1. Native Device Sharing
  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareSummary,
          url: productUrl
        });
        addToast('Shared successfully!', 'success');
        onClose();
      } catch (err) {
        if (err.name !== 'AbortError') {
          console.warn('Native share failed:', err);
        }
      }
    } else {
      handleCopyLink();
    }
  };

  // 2. WhatsApp
  const handleWhatsApp = () => {
    const waUrl = `https://wa.me/?text=${encodeURIComponent(shareMessageFull)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // 3. Telegram
  const handleTelegram = () => {
    const tgUrl = `https://t.me/share/url?url=${encodeURIComponent(productUrl)}&text=${encodeURIComponent(shareSummary)}`;
    window.open(tgUrl, '_blank', 'noopener,noreferrer');
  };

  // 4. Facebook
  const handleFacebook = () => {
    const fbUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(productUrl)}`;
    window.open(fbUrl, '_blank', 'noopener,noreferrer,width=620,height=540');
  };

  // 5. Gmail / Email
  const handleGmail = () => {
    const emailSubject = `Rent ${brandName} ${applianceName} on ApplineX`;
    const emailBody = `Hi,\n\nI wanted to share this appliance rental I found on ApplineX:\n\n${applianceName}\nBrand: ${brandName || 'ApplineX'}\nMonthly Rental: ${monthlyPrice}\n${depositText ? depositText.trim() + '\n' : ''}\nHighlights:\n• ₹0 Maintenance & Free Servicing\n• 100% Refundable Security Deposit\n• Doorstep Technician Delivery & Installation\n\nView complete product details and tenure plans here:\n${productUrl}\n\nShared via ApplineX`;
    const mailtoUrl = `mailto:?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(emailBody)}`;
    window.location.href = mailtoUrl;
  };

  // 6. SMS Messages
  const handleSMS = () => {
    const smsText = `Check out this ${applianceName} on ApplineX for ${monthlyPrice}: ${productUrl}`;
    const smsUrl = `sms:?&body=${encodeURIComponent(smsText)}`;
    window.location.href = smsUrl;
  };

  // 7. Instagram
  const handleInstagram = async () => {
    // If native share is supported, native sheet lets users pick Instagram
    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareSummary,
          url: productUrl
        });
        return;
      } catch (err) {
        if (err.name === 'AbortError') return;
      }
    }

    // Desktop/web fallback: Instagram web does not accept URL parameters for direct posting.
    // We copy link + caption to clipboard and open Instagram.
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(`${shareSummary} ${productUrl}`);
      }
      addToast('Product caption & link copied! Opening Instagram...', 'info');
      setTimeout(() => {
        window.open('https://www.instagram.com/', '_blank', 'noopener,noreferrer');
      }, 700);
    } catch {
      handleCopyLink();
    }
  };

  const shareChannels = [
    {
      id: 'whatsapp',
      name: 'WhatsApp',
      description: 'Chat & Status',
      color: '#25D366',
      bgColor: '#F0FDF4',
      borderColor: '#BBF7D0',
      icon: <WhatsAppIcon />,
      action: handleWhatsApp
    },
    {
      id: 'telegram',
      name: 'Telegram',
      description: 'Direct & Groups',
      color: '#229ED9',
      bgColor: '#F0F9FF',
      borderColor: '#BAE6FD',
      icon: <TelegramIcon />,
      action: handleTelegram
    },
    {
      id: 'facebook',
      name: 'Facebook',
      description: 'Feed & Messenger',
      color: '#1877F2',
      bgColor: '#EFF6FF',
      borderColor: '#BFDBFE',
      icon: <FacebookIcon />,
      action: handleFacebook
    },
    {
      id: 'instagram',
      name: 'Instagram',
      description: 'Story & Direct',
      color: '#E1306C',
      bgColor: '#FDF2F8',
      borderColor: '#FBCFE8',
      icon: <InstagramIcon />,
      action: handleInstagram
    },
    {
      id: 'gmail',
      name: 'Gmail / Email',
      description: 'Prefilled email',
      color: '#EA4335',
      bgColor: '#FEF2F2',
      borderColor: '#FECACA',
      icon: <Mail size={22} color="#EA4335" />,
      action: handleGmail
    },
    {
      id: 'sms',
      name: 'SMS Text',
      description: 'Mobile messages',
      color: '#059669',
      bgColor: '#ECFDF5',
      borderColor: '#A7F3D0',
      icon: <MessageSquare size={22} color="#059669" />,
      action: handleSMS
    }
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 11, 20, 0.65)',
        backdropFilter: 'blur(5px)',
        WebkitBackdropFilter: 'blur(5px)',
        zIndex: 99995,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'fadeIn 0.15s ease-out'
      }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '20px',
          maxWidth: '520px',
          width: '100%',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.3), 0 0 0 1px rgba(226, 232, 240, 0.8)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          animation: 'slideUp 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        {/* Header */}
        <div style={{
          padding: '1.25rem 1.5rem',
          borderBottom: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: '#FFFFFF'
        }}>
          <div>
            <h2
              id="share-modal-title"
              style={{
                fontSize: '1.2rem',
                fontWeight: 800,
                color: 'var(--navy-primary)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '0.45rem'
              }}
            >
              <Share2 size={20} color="var(--blue-primary)" />
              Share this Appliance
            </h2>
            <p style={{ fontSize: '0.8rem', color: '#64748B', margin: '3px 0 0 0' }}>
              Send to friends, family, or room-mates
            </p>
          </div>

          <button
            onClick={onClose}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '50%',
              backgroundColor: '#F1F5F9',
              border: 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#64748B',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#E2E8F0';
              e.currentTarget.style.color = '#0F172A';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#F1F5F9';
              e.currentTarget.style.color = '#64748B';
            }}
            aria-label="Close Share Modal"
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          
          {/* Dynamic Product Snippet Card */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
            padding: '0.85rem',
            backgroundColor: '#F8FAFC',
            borderRadius: '14px',
            border: '1px solid #E2E8F0'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '10px',
              backgroundColor: '#FFFFFF',
              border: '1px solid #E2E8F0',
              padding: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <img
                src={appliance.image_url}
                alt={appliance.name}
                style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
              />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--blue-primary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                {brandName} • {appliance.category_name || 'Appliance'}
              </div>
              <div style={{
                fontSize: '0.92rem',
                fontWeight: 700,
                color: 'var(--navy-primary)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                marginTop: '1px'
              }}>
                {applianceName}
              </div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', marginTop: '2px' }}>
                <span style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--blue-primary)' }}>
                  ₹{parseInt(appliance.monthly_price || 0).toLocaleString()}
                </span>
                <span style={{ fontSize: '0.72rem', color: '#64748B' }}>/mo</span>
                {appliance.security_deposit && (
                  <span style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 600, marginLeft: 'auto' }}>
                    Deposit: ₹{parseInt(appliance.security_deposit).toLocaleString()}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Social Platforms Grid */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.75rem' }}>
              Share directly via
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '0.75rem'
            }}>
              {shareChannels.map((channel) => (
                <button
                  key={channel.id}
                  onClick={channel.action}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    padding: '0.85rem 0.5rem',
                    backgroundColor: channel.bgColor,
                    border: `1px solid ${channel.borderColor}`,
                    borderRadius: '12px',
                    cursor: 'pointer',
                    color: channel.color,
                    transition: 'all 0.15s ease',
                    gap: '0.35rem'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-2px)';
                    e.currentTarget.style.boxShadow = `0 6px 16px ${channel.color}25`;
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                  aria-label={`Share on ${channel.name}`}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {channel.icon}
                  </div>
                  <span style={{ fontSize: '0.78rem', fontWeight: 700, color: '#1E293B' }}>
                    {channel.name}
                  </span>
                  <span style={{ fontSize: '0.66rem', color: '#64748B', fontWeight: 500 }}>
                    {channel.description}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Device Native Share Option (if supported) */}
          {hasNativeShare && (
            <button
              onClick={handleNativeShare}
              style={{
                width: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.5rem',
                padding: '0.7rem 1rem',
                backgroundColor: '#EFF6FF',
                border: '1.5px dashed #93C5FD',
                borderRadius: '12px',
                color: 'var(--blue-primary)',
                fontSize: '0.82rem',
                fontWeight: 700,
                cursor: 'pointer',
                transition: 'all 0.15s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#DBEAFE';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#EFF6FF';
              }}
            >
              <Share2 size={16} /> More Options (Installed Apps on Device)
            </button>
          )}

          {/* Copy Link Section */}
          <div>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: '0.45rem' }}>
              Or Copy Page Link
            </div>
            
            <div style={{
              display: 'flex',
              alignItems: 'center',
              backgroundColor: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderRadius: '10px',
              padding: '0.35rem 0.4rem 0.35rem 0.85rem',
              gap: '0.5rem'
            }}>
              <input
                type="text"
                readOnly
                value={productUrl}
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  fontSize: '0.8rem',
                  color: '#475569',
                  fontFamily: 'monospace',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
                onClick={(e) => e.target.select()}
                aria-label="Product Link"
              />

              <button
                type="button"
                onClick={handleCopyLink}
                className={copied ? "btn btn-success btn-sm" : "btn btn-primary btn-sm"}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  padding: '0.45rem 0.9rem',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  borderRadius: '8px',
                  backgroundColor: copied ? '#10B981' : 'var(--blue-primary)',
                  borderColor: copied ? '#10B981' : 'var(--blue-primary)',
                  color: '#FFFFFF',
                  flexShrink: 0,
                  transition: 'all 0.2s ease'
                }}
              >
                {copied ? (
                  <>
                    <Check size={14} /> Copied!
                  </>
                ) : (
                  <>
                    <Copy size={14} /> Copy Link
                  </>
                )}
              </button>
            </div>
          </div>

        </div>

        {/* Footer Note */}
        <div style={{
          padding: '0.85rem 1.5rem',
          backgroundColor: '#F8FAFC',
          borderTop: '1px solid #E2E8F0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '0.74rem',
          color: '#64748B'
        }}>
          <span>All ApplineX rentals include ₹0 maintenance & free delivery</span>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--blue-primary)',
              fontWeight: 700,
              cursor: 'pointer',
              padding: 0
            }}
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

export default ProductShareModal;

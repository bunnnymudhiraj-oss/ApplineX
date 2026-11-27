import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import ProductShareModal from './ProductShareModal';

/**
 * ProductShareButton Component
 * Reusable button for sharing appliance details across social platforms,
 * email, SMS, native share sheet, or copying link.
 */
const ProductShareButton = ({ 
  appliance, 
  className = "btn btn-secondary btn-sm", 
  style = {},
  showText = true,
  iconSize = 16,
  title = "Share Appliance"
}) => {
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  if (!appliance) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsShareModalOpen(true)}
        className={className}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.4rem',
          padding: '0.65rem 1rem',
          borderRadius: '10px',
          cursor: 'pointer',
          fontWeight: 600,
          transition: 'all 0.15s ease',
          ...style
        }}
        title={title}
        aria-label={`Share ${appliance.name || 'Appliance'}`}
      >
        <Share2 size={iconSize} />
        {showText && <span>Share</span>}
      </button>

      {/* Product Share Modal */}
      <ProductShareModal
        isOpen={isShareModalOpen}
        onClose={() => setIsShareModalOpen(false)}
        appliance={appliance}
      />
    </>
  );
};

export default ProductShareButton;

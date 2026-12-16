import React, { useState } from 'react';
import { CMR_LOGO_URL } from '../utils/i18n';

interface BrandLogoProps {
  className?: string;
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  className = 'h-7 w-auto object-contain',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`${className} inline-flex items-center justify-center bg-light-primary text-light-on-primary font-headline font-bold px-2.5 py-1 rounded-sm text-xs tracking-wide whitespace-nowrap`}
        aria-label="CMR Infrastructure Pvt. Ltd."
      >
        {compact ? 'CMR' : 'CMR Infrastructure Pvt. Ltd.'}
      </div>
    );
  }

  return (
    <img
      src={CMR_LOGO_URL}
      alt="CMR Infrastructure Pvt. Ltd. Logo"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

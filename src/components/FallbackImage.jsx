import { useState } from 'react';

/**
 * Renders an image with a declarative fallback when the source is empty or fails to load.
 */
export default function FallbackImage({
  src,
  alt = '',
  className = '',
  fallback,
  fallbackClassName = '',
  onError,
  ...imgProps
}) {
  const normalizedSrc = typeof src === 'string' ? src.trim() : '';
  const [failedSrc, setFailedSrc] = useState(null);
  const showFallback = !normalizedSrc || failedSrc === normalizedSrc;

  if (showFallback) {
    const hasAlt = typeof alt === 'string' ? alt.trim().length > 0 : Boolean(alt);
    return (
      <div
        className={fallbackClassName}
        {...(hasAlt
          ? { role: 'img', 'aria-label': alt }
          : { 'aria-hidden': 'true' })}
      >
        {fallback}
      </div>
    );
  }

  return (
    <img
      src={normalizedSrc}
      alt={alt}
      className={className}
      {...imgProps}
      onError={(e) => {
        setFailedSrc(normalizedSrc);
        onError?.(e);
      }}
    />
  );
}

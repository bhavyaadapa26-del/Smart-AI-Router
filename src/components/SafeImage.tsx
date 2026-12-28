import { useState } from 'react';
import { Compass } from 'lucide-react';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  accentGradient?: string;
}

export function SafeImage({
  src,
  alt,
  className = 'w-full h-full object-cover',
  fallbackTitle,
  fallbackSubtitle,
  accentGradient = 'from-[#144C3B] to-[#1F2D27]',
}: SafeImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`w-full h-full bg-gradient-to-br ${accentGradient} flex flex-col justify-end p-5 text-white relative overflow-hidden`}
        role="img"
        aria-label={alt}
      >
        <div
          className="absolute inset-0 opacity-15 pointer-events-none"
          style={{
            backgroundImage:
              'radial-gradient(circle at 80% 20%, rgba(255,255,255,0.45) 0%, transparent 55%)',
          }}
        />
        <Compass className="w-7 h-7 text-white/75 mb-3 relative z-10" />
        {fallbackTitle && (
          <div className="font-display text-lg font-semibold leading-tight relative z-10">
            {fallbackTitle}
          </div>
        )}
        {fallbackSubtitle && (
          <div className="text-xs text-white/75 mt-1 relative z-10">{fallbackSubtitle}</div>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
}

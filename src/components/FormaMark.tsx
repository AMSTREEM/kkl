import { useId, useRef } from 'react';
import { ANIME_EASE, useAnimeSvgDraw } from '../lib/animeMotion';
import { cn } from '../lib/utils';

export interface FormaMarkProps {
  className?: string;
  variant?: 'default' | 'chrome';
  isDark?: boolean;
}

/**
 * Original 3-stroke architectural Folio monogram for FORMA.
 * Use variant="chrome" on landing surfaces for a subtle liquid-metal sheen.
 */
export function FormaMark({
  className = 'w-5 h-5',
  variant = 'default',
  isDark = true,
}: FormaMarkProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `forma-chrome-${uid}`;
  const sheenId = `forma-chrome-sheen-${uid}`;
  const svgRef = useRef<SVGSVGElement>(null);

  useAnimeSvgDraw(svgRef, [variant], {
    selector: '[data-forma-stroke]',
    duration: variant === 'chrome' ? 680 : 480,
    staggerMs: variant === 'chrome' ? 110 : 75,
    delay: 20,
    ease: ANIME_EASE.outExpo,
  });

  if (variant === 'chrome') {
    const strokeUrl = `url(#${gradId})`;
    return (
      <svg
        ref={svgRef}
        viewBox="0 0 24 24"
        fill="none"
        className={cn('forma-liquid-chrome-mark shrink-0', className)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
            {isDark ? (
              <>
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="32%" stopColor="#60A5FA" />
                <stop offset="62%" stopColor="#F5F5F3" />
                <stop offset="100%" stopColor="#34D399" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#0B0B0C" />
                <stop offset="36%" stopColor="#2563EB" />
                <stop offset="72%" stopColor="#0B0B0C" />
                <stop offset="100%" stopColor="#059669" />
              </>
            )}
          </linearGradient>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#3B82F6' : '#2563EB'} stopOpacity="0" />
            <stop offset="48%" stopColor={isDark ? '#FFFFFF' : '#3B82F6'} stopOpacity={isDark ? '0.92' : '0.68'} />
            <stop offset="100%" stopColor={isDark ? '#10B981' : '#059669'} stopOpacity="0" />
          </linearGradient>
        </defs>

        <rect
          data-forma-stroke=""
          x="3"
          y="3"
          width="18"
          height="18"
          rx="2.4"
          stroke={strokeUrl}
          strokeWidth="1.75"
        />
        <line data-forma-stroke="" x1="9.5" y1="3" x2="9.5" y2="21" stroke={strokeUrl} strokeWidth="1.75" />
        <line data-forma-stroke="" x1="9.5" y1="10.5" x2="21" y2="10.5" stroke={strokeUrl} strokeWidth="1.75" />

        {/* Subtle animated liquid-chrome specular sweep */}
        <g className="forma-liquid-chrome-sweep" opacity={isDark ? '0.85' : '0.55'}>
          <rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="2.4"
            stroke={`url(#${sheenId})`}
            strokeWidth="1.2"
          />
          <line x1="9.5" y1="3" x2="9.5" y2="21" stroke={`url(#${sheenId})`} strokeWidth="1.2" />
          <line x1="9.5" y1="10.5" x2="21" y2="10.5" stroke={`url(#${sheenId})`} strokeWidth="1.2" />
        </g>
      </svg>
    );
  }

  return (
    <svg
      ref={svgRef}
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <rect
        data-forma-stroke=""
        x="3"
        y="3"
        width="18"
        height="18"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <line data-forma-stroke="" x1="9.5" y1="3" x2="9.5" y2="21" stroke="currentColor" strokeWidth="1.6" />
      <line data-forma-stroke="" x1="9.5" y1="10.5" x2="21" y2="10.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

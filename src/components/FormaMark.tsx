import { useId, useRef } from 'react';
import { ANIME_EASE, useAnimeSvgDraw } from '../lib/animeMotion';
import { cn } from '../lib/utils';

export interface FormaMarkProps {
  className?: string;
  variant?: 'default' | 'chrome';
  isDark?: boolean;
}

/**
 * Bespoke interlocking F + A architectural monogram exclusive to FORMA by Amstreem.
 * Vertical F spine & cantilevered upper rail interlock through a shared precision
 * crossbar into the soaring A apex chevron.
 */
export function FormaMark({
  className = 'w-5 h-5',
  variant = 'default',
  isDark = true,
}: FormaMarkProps) {
  const uid = useId().replace(/:/g, '');
  const gradId = `fa-chrome-${uid}`;
  const accentId = `fa-accent-${uid}`;
  const sheenId = `fa-sheen-${uid}`;
  const svgRef = useRef<SVGSVGElement>(null);

  useAnimeSvgDraw(svgRef, [variant], {
    selector: '[data-forma-stroke]',
    duration: variant === 'chrome' ? 720 : 500,
    staggerMs: variant === 'chrome' ? 115 : 80,
    delay: 20,
    ease: ANIME_EASE.outExpo,
  });

  if (variant === 'chrome') {
    const strokeUrl = `url(#${gradId})`;
    const bridgeUrl = `url(#${accentId})`;
    return (
      <svg
        ref={svgRef}
        viewBox="0 0 24 24"
        fill="none"
        className={cn('forma-liquid-chrome-mark shrink-0', className)}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="3" y1="3" x2="21" y2="21" gradientUnits="userSpaceOnUse">
            {isDark ? (
              <>
                <stop offset="0%" stopColor="#FFFFFF" />
                <stop offset="38%" stopColor="#93C5FD" />
                <stop offset="70%" stopColor="#F5F5F3" />
                <stop offset="100%" stopColor="#34D399" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#0B0B0C" />
                <stop offset="42%" stopColor="#2563EB" />
                <stop offset="76%" stopColor="#0B0B0C" />
                <stop offset="100%" stopColor="#059669" />
              </>
            )}
          </linearGradient>
          <linearGradient id={accentId} x1="4" y1="12.5" x2="18.5" y2="12.5" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isDark ? '#3B82F6' : '#2563EB'} />
            <stop offset="100%" stopColor={isDark ? '#10B981' : '#059669'} />
          </linearGradient>
          <linearGradient id={sheenId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isDark ? '#3B82F6' : '#2563EB'} stopOpacity="0" />
            <stop offset="48%" stopColor={isDark ? '#FFFFFF' : '#3B82F6'} stopOpacity={isDark ? '0.94' : '0.72'} />
            <stop offset="100%" stopColor={isDark ? '#10B981' : '#059669'} stopOpacity="0" />
          </linearGradient>
        </defs>

        {/* F vertical spine + upper rail */}
        <path
          data-forma-stroke=""
          d="M 4.2 19.8 V 4.4 H 12.2"
          stroke={strokeUrl}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* A soaring architectural chevron */}
        <path
          data-forma-stroke=""
          d="M 9.2 19.8 L 15.0 4.0 L 20.4 19.8"
          stroke={strokeUrl}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Shared interlocking F-arm & A-crossbar */}
        <path
          data-forma-stroke=""
          d="M 4.2 12.5 H 17.8"
          stroke={bridgeUrl}
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        {/* Precision keystone terminal */}
        <circle
          cx="15.0"
          cy="4.0"
          r="1.1"
          fill={isDark ? '#34D399' : '#2563EB'}
        />

        {/* Animated liquid-chrome specular sweep */}
        <g className="forma-liquid-chrome-sweep" opacity={isDark ? '0.85' : '0.58'}>
          <path
            d="M 4.2 19.8 V 4.4 H 12.2"
            stroke={`url(#${sheenId})`}
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 9.2 19.8 L 15.0 4.0 L 20.4 19.8"
            stroke={`url(#${sheenId})`}
            strokeWidth="1.15"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M 4.2 12.5 H 17.8"
            stroke={`url(#${sheenId})`}
            strokeWidth="1.15"
            strokeLinecap="round"
          />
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
      <path
        data-forma-stroke=""
        d="M 4.2 19.8 V 4.4 H 12.2"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        data-forma-stroke=""
        d="M 9.2 19.8 L 15.0 4.0 L 20.4 19.8"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        data-forma-stroke=""
        d="M 4.2 12.5 H 17.8"
        stroke="currentColor"
        strokeWidth="1.85"
        strokeLinecap="round"
      />
    </svg>
  );
}

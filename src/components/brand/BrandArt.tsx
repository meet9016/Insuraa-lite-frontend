/**
 * Brand artwork drawn as SVG (sharp at any size, no image files, same in light and dark):
 *   BrandMark       the shield-with-check mark used by the sign-in screens.
 *   BrandLockup     mark + "Insuraa Lite" wordmark.
 *   AuthIllustration  shield in front of an insurance policy document, with an orbit ring.
 * Colours are the teal brand ramp plus a deep navy, fixed so the artwork looks the same in both themes.
 */
import React, { useId } from 'react';

export const BrandMark = ({ size = 40, className = '' }: { size?: number; className?: string }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}g`} x1="8" y1="4" x2="40" y2="44" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3cc2b5" />
          <stop offset="1" stopColor="#0b6f69" />
        </linearGradient>
      </defs>
      <path d="M24 3.5 41 9.6v12.6c0 10.6-7 19.4-17 22.8-10-3.4-17-12.2-17-22.8V9.6L24 3.5Z" fill={`url(#${id}g)`} />
      <path d="M24 3.5v41.5c-10-3.4-17-12.2-17-22.8V9.6L24 3.5Z" fill="#fff" fillOpacity=".12" />
      <path d="m15.5 24.2 6 6 11.3-12.4" stroke="#fff" strokeWidth="4.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
};

export const BrandLockup = ({ size = 40, className = '' }: { size?: number; className?: string }) => (
  <span className={`inline-flex items-center gap-2.5 ${className}`}>
    <BrandMark size={size} />
    <span className="font-semibold tracking-tight text-slate-900" style={{ fontSize: Math.round(size * 0.58) }}>
      Insuraa <span className="text-primary-600">Lite</span>
    </span>
  </span>
);

export const AuthIllustration = ({ className = '' }: { className?: string }) => {
  const id = useId().replace(/:/g, '');
  return (
    <svg viewBox="40 44 440 320" fill="none" role="img" aria-label="A shield in front of an insurance policy" className={className}>
      <defs>
        <linearGradient id={`${id}s`} x1="150" y1="110" x2="290" y2="330" gradientUnits="userSpaceOnUse">
          <stop stopColor="#4fd1c2" />
          <stop offset=".55" stopColor="#13877f" />
          <stop offset="1" stopColor="#0a5752" />
        </linearGradient>
        <linearGradient id={`${id}r`} x1="40" y1="250" x2="420" y2="170" gradientUnits="userSpaceOnUse">
          <stop stopColor="#13877f" stopOpacity=".15" />
          <stop offset=".5" stopColor="#3cc2b5" />
          <stop offset="1" stopColor="#13877f" stopOpacity=".2" />
        </linearGradient>
        <linearGradient id={`${id}d`} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#eef4fb" />
        </linearGradient>
        <radialGradient id={`${id}glow`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(225 205) rotate(90) scale(170 200)">
          <stop stopColor="#3cc2b5" stopOpacity=".28" />
          <stop offset="1" stopColor="#3cc2b5" stopOpacity="0" />
        </radialGradient>
        <filter id={`${id}sh`} x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="18" stdDeviation="16" floodColor="#0b2f4a" floodOpacity=".22" />
        </filter>
      </defs>

      <ellipse cx="225" cy="205" rx="200" ry="170" fill={`url(#${id}glow)`} />
      <ellipse cx="250" cy="338" rx="170" ry="16" fill="#0b2f4a" opacity=".12" />

      {/* Back of the orbit ring */}
      <path d="M58 240c-10-34 70-84 180-100s200 6 202 42" stroke={`url(#${id}r)`} strokeWidth="5" strokeLinecap="round" />

      {/* Policy documents */}
      <g filter={`url(#${id}sh)`} transform="translate(46 -6) rotate(9 300 170)">
        <rect x="214" y="58" width="150" height="196" rx="14" fill="#1f3a5f" />
        <rect x="232" y="72" width="168" height="214" rx="14" fill={`url(#${id}d)`} stroke="#d6e2ef" />
        <text x="252" y="112" fill="#1f3a5f" fontSize="17" fontWeight="700" letterSpacing="1">INSURANCE</text>
        <text x="252" y="134" fill="#1f3a5f" fontSize="17" fontWeight="800" letterSpacing="1">POLICY</text>
        <rect x="252" y="150" width="120" height="7" rx="3.5" fill="#c9d6e6" />
        <rect x="252" y="168" width="128" height="7" rx="3.5" fill="#dbe4ef" />
        <rect x="252" y="186" width="104" height="7" rx="3.5" fill="#dbe4ef" />
        <rect x="252" y="204" width="122" height="7" rx="3.5" fill="#dbe4ef" />
        <rect x="252" y="230" width="70" height="7" rx="3.5" fill="#c9d6e6" />
        <circle cx="362" cy="252" r="13" fill="#3cc2b5" fillOpacity=".18" />
        <path d="m356 252 4.5 4.5 8-9" stroke="#13877f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Shield */}
      <g filter={`url(#${id}sh)`}>
        <path d="M200 98 290 130v62c0 54-38 98-90 116-52-18-90-62-90-116v-62l90-32Z" fill={`url(#${id}s)`} />
        <path d="M200 98v210c-52-18-90-62-90-116v-62l90-32Z" fill="#fff" fillOpacity=".14" />
        <path d="M200 120 270 145v48c0 43-29 78-70 94-41-16-70-51-70-94v-48l70-25Z" stroke="#fff" strokeOpacity=".35" strokeWidth="3" />
        <path d="m160 200 28 28 54-60" stroke="#fff" strokeWidth="17" strokeLinecap="round" strokeLinejoin="round" />
      </g>

      {/* Front of the orbit ring */}
      <path d="M440 182c4 36-82 84-196 100S54 276 58 240" stroke={`url(#${id}r)`} strokeWidth="5" strokeLinecap="round" />
      <circle cx="438" cy="178" r="6" fill="#3cc2b5" />
      <circle cx="72" cy="262" r="4" fill="#3cc2b5" fillOpacity=".7" />
    </svg>
  );
};

/**
 * Next.js configuration for the client panel: React strict mode and security headers.
 *
 * Headers on every page:
 * - X-Frame-Options / CSP frame-ancestors: only this site may frame its pages (no clickjacking).
 *   The app's own PDF previews (blob: URLs in an iframe) are unaffected.
 * - CSP object-src / base-uri / form-action: no plugins, no <base> hijacking, forms post only here.
 * - nosniff, a strict Referrer-Policy (tokens in links such as reset-password never leak to other
 *   sites), no camera / microphone / location, and HSTS (browsers keep using HTTPS).
 */
import type { NextConfig } from 'next';

const securityHeaders = [
  { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
  { key: 'Content-Security-Policy', value: "frame-ancestors 'self'; object-src 'none'; base-uri 'self'; form-action 'self'" },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;

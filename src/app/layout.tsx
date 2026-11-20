/**
 * Root layout for the client panel: page metadata, global CSS, the font, the theme and the
 * ToastProvider and AuthProvider that wrap every page (toasts work on sign-in pages too).
 *
 * Theme: a tiny inline script sets data-theme on <html> before first paint from the saved choice
 * (light / dark / system), so a reload never flashes the wrong colours (src/lib/themeBoot.ts).
 */
import type { Metadata, Viewport } from 'next';
import { Urbanist } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../components/ui/Toast';
import { ConfirmProvider } from '../components/ui/ConfirmDialog';
import { THEME_BOOT_SCRIPT } from '../lib/themeBoot';

// Open-source typeface (SIL Open Font License), self-hosted by Next.js at build time.
const sans = Urbanist({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-sans', display: 'swap' });

export const metadata: Metadata = {
  title: 'Insuraa Lite — Insurance Management System',
  description: 'Clean, fast, and modern insurance management platform for agents and administrators.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f6f2' },
    { media: '(prefers-color-scheme: dark)', color: '#111514' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable} data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="antialiased">
        <ToastProvider>
          <ConfirmProvider>
            <AuthProvider>{children}</AuthProvider>
          </ConfirmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}

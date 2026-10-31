/**
 * Root layout for the client panel: page metadata, global CSS and the AuthProvider that wraps every page.
 */
import type { Metadata } from 'next';
import './globals.css';
import { AuthProvider } from '../context/AuthContext';

export const metadata: Metadata = {
  title: 'Insuraa Lite — Insurance Management System',
  description: 'Clean, fast, and modern insurance management platform for agents and administrators.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}


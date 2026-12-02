/**
 * Customer website (/customer/*): the customer session wraps every page. Staff pages are not affected.
 */
import type { Metadata } from 'next';
import { CustomerAuthProvider } from '../../context/CustomerAuthContext';

export const metadata: Metadata = { title: 'Insuraa — My insurance', description: 'Your policies, family, documents and requests with your insurance agency.' };

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return <CustomerAuthProvider>{children}</CustomerAuthProvider>;
}

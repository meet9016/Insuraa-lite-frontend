/** Invitation link emailed to customers (<CLIENT_URL>/app-invite/<token>): opens the customer sign-up. */
import { AuthShell } from '../../../components/layout/AuthShell';
import { CustomerAuthProvider } from '../../../context/CustomerAuthContext';

export default function AppInviteLayout({ children }: { children: React.ReactNode }) {
  return (
    <CustomerAuthProvider>
      <AuthShell>{children}</AuthShell>
    </CustomerAuthProvider>
  );
}

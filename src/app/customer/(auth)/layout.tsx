/** Frame for the customer sign-in screens (same look as the staff sign-in). */
import { AuthShell } from '../../../components/layout/AuthShell';

export default function CustomerAuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}

/** Older /auth/login and /auth/register addresses: same frame as the (auth) screens. */
import { AuthShell } from '../../components/layout/AuthShell';

export default function LegacyAuthLayout({ children }: { children: React.ReactNode }) {
  return <AuthShell>{children}</AuthShell>;
}

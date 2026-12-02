/** The invitation link emailed to customers (/app-invite/<token>). */
'use client';

import { use } from 'react';
import { InvitationFlow } from '../../../components/customer/InvitationFlow';

export default function AppInvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = use(params);
  return <InvitationFlow token={decodeURIComponent(token)} />;
}

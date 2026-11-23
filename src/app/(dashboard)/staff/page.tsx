/** The Staff directory is now part of Staff and Team: old links keep working. */
import { redirect } from 'next/navigation';

export default function StaffPage() {
  redirect('/team');
}

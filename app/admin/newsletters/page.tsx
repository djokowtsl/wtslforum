import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import AdminNewsletterManager from '@/components/AdminNewsletterManager';

export const dynamic = 'force-dynamic';

export default async function AdminNewsletters() {
  const user = await getSession();
  if (!user) redirect('/api/auth/discord');
  if (!user.isAdmin) redirect('/');
  return <main><AdminNewsletterManager /></main>;
}

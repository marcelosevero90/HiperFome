import { redirect } from 'next/navigation';
import { requireSuperAdmin } from '@/lib/auth';
import AdminClient from '@/components/AdminClient';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const ctx = await requireSuperAdmin();
  if (!ctx) {
    redirect('/painel');
  }
  return <AdminClient />;
}

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import AdminShell from './AdminShell';
import { verifyToken } from '@/lib/auth';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: "Admin Dashboard | Avinash Platform",
  robots: "noindex, nofollow",
};

export default async function AdminLayout({ children }) {
  const cookieStore = await cookies();
  const token = cookieStore.get('asg_token')?.value;

  if (!token) {
    redirect('/login?redirect=/admin');
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.userId) {
    redirect('/login?redirect=/admin');
  }

  await connectToDatabase();
  const user = await User.findById(decoded.userId).select('role').lean();

  if (!user) {
    redirect('/login?redirect=/admin');
  }

  if (user.role !== 'admin') {
    redirect('/');
  }

  return <AdminShell>{children}</AdminShell>;
}

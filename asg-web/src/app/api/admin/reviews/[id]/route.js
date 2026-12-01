import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Review from '@/models/Review';
import { requireAdmin } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function DELETE(req, { params }) {
  try {
    const auth = await requireAdmin(req);
    if (auth.error) return auth.error;
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: 'Review ID required' }, { status: 400 });
    }

    await connectToDatabase();

    const deleted = await Review.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json({ error: 'Review not found' }, { status: 404 });
    }

    return NextResponse.json({ message: 'Review deleted successfully' }, { status: 200 });

  } catch (error) {
    console.error('Admin review DELETE error:', error);
    return NextResponse.json({ error: 'Failed to delete review' }, { status: 500 });
  }
}

import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import Seminar from '@/models/Seminar';

export async function GET() {
  try {
    await connectToDatabase();
    const seminars = await Seminar.find({}).sort({ date: 1 }).lean();
    return NextResponse.json(seminars, { status: 200 });
  } catch (error) {
    return NextResponse.json({ error: 'Failed to fetch seminars' }, { status: 500 });
  }
}

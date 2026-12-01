import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';
import { authenticateApi, getTokenFromRequest } from '@/lib/auth';

export async function GET(req) {
  try {
    const decoded = authenticateApi(req);
    if (!decoded || !decoded.userId) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('name email role').lean();

    if (!user) {
      return NextResponse.json({ authenticated: false, user: null }, { status: 401 });
    }

    const response = NextResponse.json(
      {
        authenticated: true,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 200 }
    );

    // Sync HttpOnly cookie if authenticated via Authorization header without cookie yet
    const hasCookie = Boolean(req.cookies?.get('asg_token')?.value);
    const token = getTokenFromRequest(req);
    if (!hasCookie && token) {
      response.cookies.set('asg_token', token, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
      });
    }

    return response;
  } catch (error) {
    console.error('Session Verification Error:', error);
    return NextResponse.json({ authenticated: false, user: null }, { status: 500 });
  }
}

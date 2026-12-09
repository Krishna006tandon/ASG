import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';
import {
  authenticateApi,
  getTokenFromRequest,
  signToken,
  getAuthCookieOptions,
} from '@/lib/auth';

const REFRESH_THRESHOLD_SECONDS = 60 * 60 * 24; // Refresh token once every 24h

export async function GET(req) {
  try {
    const decoded = authenticateApi(req);
    if (!decoded || !decoded.userId) {
      const unauthRes = NextResponse.json({ authenticated: false, user: null }, { status: 401 });
      if (req.cookies?.get('asg_token')?.value) {
        unauthRes.cookies.set('asg_token', '', getAuthCookieOptions(0));
      }
      return unauthRes;
    }

    await connectToDatabase();
    const user = await User.findById(decoded.userId).select('name email role').lean();

    if (!user) {
      const unauthRes = NextResponse.json({ authenticated: false, user: null }, { status: 401 });
      if (req.cookies?.get('asg_token')?.value) {
        unauthRes.cookies.set('asg_token', '', getAuthCookieOptions(0));
      }
      return unauthRes;
    }

    const existingToken = getTokenFromRequest(req);
    const cookieToken = req.cookies?.get('asg_token')?.value;
    const nowSeconds = Math.floor(Date.now() / 1000);
    const tokenAgeSeconds = decoded.iat ? nowSeconds - decoded.iat : Infinity;
    const roleChanged = decoded.role !== user.role;
    const shouldRotate = !existingToken || tokenAgeSeconds >= REFRESH_THRESHOLD_SECONDS || roleChanged;

    const activeToken = shouldRotate
      ? signToken({
          userId: user._id.toString(),
          email: user.email,
          name: user.name,
          role: user.role,
        })
      : existingToken;

    const response = NextResponse.json(
      {
        authenticated: true,
        token: activeToken,
        user: {
          id: user._id.toString(),
          name: user.name,
          email: user.email,
          role: user.role,
        },
      },
      { status: 200 }
    );

    if (shouldRotate || cookieToken !== activeToken) {
      response.cookies.set('asg_token', activeToken, getAuthCookieOptions());
    }

    return response;
  } catch (error) {
    console.error('Session Verification Error:', error);
    return NextResponse.json({ authenticated: false, user: null }, { status: 500 });
  }
}

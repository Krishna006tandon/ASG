import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-for-dev';
export const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days
export const SESSION_EXPIRES_IN = '30d';

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: SESSION_EXPIRES_IN });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

export function getAuthCookieOptions(maxAge = SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge,
  };
}

function getCleanToken(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  return trimmed;
}

export function getTokenFromRequest(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = getCleanToken(authHeader.slice(7));
    if (bearer && verifyToken(bearer)) {
      return bearer;
    }
  }

  const cookieToken = getCleanToken(req.cookies?.get('asg_token')?.value);
  if (cookieToken) {
    return cookieToken;
  }

  return null;
}

export function authenticateApi(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = getCleanToken(authHeader.slice(7));
    if (bearer) {
      const decoded = verifyToken(bearer);
      if (decoded) return decoded;
    }
  }

  const cookieToken = getCleanToken(req.cookies?.get('asg_token')?.value);
  if (cookieToken) {
    return verifyToken(cookieToken);
  }

  return null;
}

export async function requireAdmin(req) {
  const decoded = authenticateApi(req);
  if (!decoded || !decoded.userId) {
    return {
      error: NextResponse.json(
        { error: 'Unauthorized. Admin authentication required.' },
        { status: 401 }
      )
    };
  }

  await connectToDatabase();
  const user = await User.findById(decoded.userId).select('name email role').lean();

  if (!user || user.role !== 'admin') {
    return {
      error: NextResponse.json(
        { error: 'Forbidden: Admin access only.' },
        { status: 403 }
      )
    };
  }

  return { user, decoded };
}

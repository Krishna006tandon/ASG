import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import connectToDatabase from '@/lib/mongodb';
import User from '@/models/User';

const JWT_SECRET = process.env.JWT_SECRET || 'fallback-secret-for-dev';

export function signToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (error) {
    return null;
  }
}

export function getTokenFromRequest(req) {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.split(' ')[1]?.trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') {
      return bearer;
    }
  }

  const cookieToken = req.cookies?.get('asg_token')?.value;
  if (cookieToken && cookieToken !== 'null' && cookieToken !== 'undefined') {
    return cookieToken;
  }

  return null;
}

export function authenticateApi(req) {
  const token = getTokenFromRequest(req);
  if (!token) return null;
  return verifyToken(token);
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

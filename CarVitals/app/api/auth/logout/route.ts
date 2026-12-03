import { NextResponse } from 'next/server';
import { COOKIE_NAME } from '@/lib/auth';
import { withLoggedRoute } from '@/lib/logger';

export const dynamic = 'force-dynamic';

export const POST = withLoggedRoute(
  'AUTH_LOGOUT',
  async () => {
    const response = NextResponse.json({ success: true, message: '已成功登出' });
    response.cookies.set({
      name: COOKIE_NAME,
      value: '',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 0,
      path: '/',
    });
    return response;
  },
  { source: 'auth', target: 'auth/logout' }
);


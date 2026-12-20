import { NextRequest, NextResponse } from 'next/server';

export function middleware(request: NextRequest) {
  const isMaintenance =
    process.env.MAINTENANCE_MODE !== 'false' &&
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE !== 'false';

  if (!isMaintenance) {
    return NextResponse.next();
  }

  const { pathname } = request.nextUrl;
  if (
    pathname === '/maintenance' ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname === '/favicon.ico'
  ) {
    return NextResponse.next();
  }

  const maintenanceUrl = new URL('/maintenance', request.url);
  return NextResponse.rewrite(maintenanceUrl);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

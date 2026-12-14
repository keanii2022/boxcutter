import type { NextRequest } from 'next/server';

// A route, not a static file: on iPhone the home-screen app doesn't share Safari's storage, so an invite has to
// ride along in the address the app opens at, or the gift is lost at install.
export function GET(request: NextRequest) {
  const invited = request.nextUrl.searchParams.get('invite') === 'founding-gift';
  const manifest = {
    name: 'BoxCutter',
    short_name: 'BoxCutter',
    start_url: invited ? '/portal/sign-in?invite=founding-gift' : '/portal',
    scope: '/portal',
    display: 'standalone',
    background_color: '#07080b',
    theme_color: '#07080b',
    icons: [
      { src: '/portal/apple-icon', sizes: '180x180', type: 'image/png', purpose: 'any' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { 'content-type': 'application/manifest+json' } });
}

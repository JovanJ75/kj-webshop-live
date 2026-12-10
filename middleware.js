// Site-wide access code (HTTP Basic Auth). Set SITE_PASSWORD in Vercel → Settings → Environment Variables.
import { next } from '@vercel/functions';

export const config = { matcher: '/:path*' };

export default function middleware(request) {
  const pass = process.env.SITE_PASSWORD;
  if (!pass) return new Response('SITE_PASSWORD nije podešen u Vercel podešavanjima.', { status: 503 });
  const h = request.headers.get('authorization') || '';
  if (h.startsWith('Basic ')) {
    try {
      const [, pw] = atob(h.slice(6)).split(':');
      if (pw === pass) return next();
    } catch (e) { /* fall through */ }
  }
  return new Response('Potreban je pristupni kod.', {
    status: 401,
    headers: { 'WWW-Authenticate': 'Basic realm="Keramika Jovanovic webshop", charset="UTF-8"' },
  });
}

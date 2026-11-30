import { clearSessionCookie, json } from './_shared/auth.mjs';
import { getStore } from '@netlify/blobs';
const store = getStore({ name: 'maslo-vpn-auth', region: 'eu-central-1' });
export default async (request) => {
  if (request.method !== 'POST') return json({ error: 'Метод не поддерживается.' }, 405, { Allow: 'POST' });
  const raw = request.headers.get('cookie') || '';
  const token = raw.split(';').map(x => x.trim()).find(x => x.startsWith('maslo_session='))?.slice('maslo_session='.length);
  if (token) {
    try { await store.delete(`session:${decodeURIComponent(token)}`); } catch (error) { console.error('MASLO logout:', error); }
  }
  return json({ ok: true }, 200, { 'Set-Cookie': clearSessionCookie() });
};
export const config = { path: '/api/auth/logout' };

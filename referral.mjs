import { json, referralCookie } from './_shared/auth.mjs';
import { getStore } from '@netlify/blobs';
const store = getStore({ name: 'maslo-vpn-auth', region: 'eu-central-1' });
export default async (_request, context) => {
  const code = String(context.params.code || '').toUpperCase();
  if (!/^[A-F0-9]{10}$/.test(code)) return Response.redirect(new URL('/#account', _request.url), 302);
  const inviterId = await store.get(`ref:${code}`);
  const headers = { Location: '/#account', 'Cache-Control': 'no-store' };
  if (inviterId) headers['Set-Cookie'] = referralCookie(code);
  return new Response(null, { status: 302, headers });
};
export const config = { path: '/ref/:code' };

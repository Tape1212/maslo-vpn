import crypto from 'node:crypto';
import { getStore } from '@netlify/blobs';

export const store = getStore({ name: 'maslo-vpn-auth', region: 'eu-central-1' });
export const BOT_USERNAME = (process.env.TELEGRAM_BOT_USERNAME || 'Button_vpnbot').replace(/^@/, '');
const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || '';
const SESSION_COOKIE = 'maslo_session';
const REF_COOKIE = 'maslo_referral';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;

export function json(data, status = 200, headers = {}) {
  const responseHeaders = new Headers({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  for (const [key, value] of Object.entries(headers)) {
    if (Array.isArray(value)) value.forEach((item) => responseHeaders.append(key, item));
    else responseHeaders.set(key, value);
  }
  return new Response(JSON.stringify(data), { status, headers: responseHeaders });
}

function cookieValue(request, name) {
  const raw = request.headers.get('cookie') || '';
  for (const part of raw.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    if (part.slice(0, index).trim() === name) {
      try { return decodeURIComponent(part.slice(index + 1).trim()); } catch { return ''; }
    }
  }
  return '';
}

const cookieBase = 'Path=/; HttpOnly; Secure; SameSite=Lax';
export function sessionCookie(token) {
  return `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${cookieBase}; Max-Age=${SESSION_TTL_SECONDS}`;
}
export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; ${cookieBase}; Max-Age=0`;
}
export function referralCookie(code) {
  return `${REF_COOKIE}=${encodeURIComponent(code)}; ${cookieBase}; Max-Age=${SESSION_TTL_SECONDS}`;
}
export function clearReferralCookie() {
  return `${REF_COOKIE}=; ${cookieBase}; Max-Age=0`;
}

export function verifyTelegramLogin(data) {
  if (!BOT_TOKEN || !data || typeof data !== 'object' || !data.hash || !data.id || !data.auth_date) return false;
  const authDate = Number(data.auth_date);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(authDate) || authDate > now + 60 || now - authDate > 86400) return false;
  const checkString = Object.keys(data)
    .filter((key) => key !== 'hash' && data[key] !== undefined && data[key] !== null)
    .sort()
    .map((key) => `${key}=${data[key]}`)
    .join('\n');
  const secretKey = crypto.createHash('sha256').update(BOT_TOKEN).digest();
  const calculated = crypto.createHmac('sha256', secretKey).update(checkString).digest();
  let received;
  try { received = Buffer.from(String(data.hash), 'hex'); } catch { return false; }
  return received.length === calculated.length && crypto.timingSafeEqual(received, calculated);
}

export async function getCurrentUser(request) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (!token || token.length < 40) return null;
  const session = await store.get(`session:${token}`, { type: 'json' });
  if (!session || !session.userId || session.expiresAt < Date.now()) {
    if (session) await store.delete(`session:${token}`);
    return null;
  }
  return await store.get(`user:${session.userId}`, { type: 'json' });
}

export async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expiresAt = Date.now() + SESSION_TTL_SECONDS * 1000;
  await store.setJSON(`session:${token}`, { userId: String(userId), expiresAt });
  return token;
}

export async function createOrUpdateUser(data, referralCode) {
  const telegramId = String(data.id);
  const existing = await store.get(`user:${telegramId}`, { type: 'json' });
  if (existing) {
    const updated = {
      ...existing,
      username: data.username ? String(data.username).slice(0, 64) : null,
      firstName: data.first_name ? String(data.first_name).slice(0, 128) : existing.firstName,
      updatedAt: new Date().toISOString()
    };
    await store.setJSON(`user:${telegramId}`, updated);
    return updated;
  }

  let referredBy = null;
  const code = String(referralCode || '').toUpperCase();
  if (code) {
    const inviterId = await store.get(`ref:${code}`);
    if (inviterId && String(inviterId) !== telegramId) referredBy = String(inviterId);
  }

  let referral;
  for (let attempt = 0; attempt < 12; attempt += 1) {
    referral = crypto.randomBytes(5).toString('hex').toUpperCase();
    const result = await store.set(`ref:${referral}`, telegramId, { onlyIfNew: true });
    if (result.modified) break;
    referral = null;
  }
  if (!referral) throw new Error('Не удалось создать уникальную реферальную ссылку.');

  const user = {
    id: telegramId,
    telegramId,
    username: data.username ? String(data.username).slice(0, 64) : null,
    firstName: data.first_name ? String(data.first_name).slice(0, 128) : 'Пользователь',
    referralCode: referral,
    referredBy,
    bonusDays: 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  const saved = await store.setJSON(`user:${telegramId}`, user, { onlyIfNew: true });
  if (!saved.modified) {
    await store.delete(`ref:${referral}`);
    const raced = await store.get(`user:${telegramId}`, { type: 'json' });
    return raced || user;
  }
  return user;
}

export async function referralStats(userId) {
  const result = await store.list({ prefix: 'user:' });
  let invited = 0;
  let paidInvited = 0;
  for (const entry of (result.blobs || [])) {
    const candidate = await store.get(entry.key, { type: 'json' });
    if (candidate?.referredBy === String(userId)) {
      invited += 1;
      if (candidate.firstPaidAt) paidInvited += 1;
    }
  }
  return { invited, paidInvited };
}

export function referralCodeFromRequest(request) {
  return cookieValue(request, REF_COOKIE).toUpperCase();
}

export function siteUrl() {
  return (process.env.URL || process.env.DEPLOY_PRIME_URL || 'https://example.netlify.app').replace(/\/$/, '');
}

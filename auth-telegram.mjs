import {
  clearReferralCookie, createOrUpdateUser, createSession, json,
  referralCodeFromRequest, sessionCookie, verifyTelegramLogin
} from './_shared/auth.mjs';

export default async (request) => {
  if (request.method !== 'POST') return json({ error: 'Метод не поддерживается.' }, 405, { Allow: 'POST' });
  if (!process.env.TELEGRAM_BOT_TOKEN) return json({ error: 'Вход через Telegram ещё не настроен. Добавьте TELEGRAM_BOT_TOKEN в Netlify.' }, 503);
  try {
    const data = await request.json();
    if (!verifyTelegramLogin(data)) return json({ error: 'Не удалось проверить вход Telegram. Откройте виджет и попробуйте ещё раз.' }, 401);
    const user = await createOrUpdateUser(data, referralCodeFromRequest(request));
    const token = await createSession(user.id);
    return json({ ok: true }, 200, {
      'Set-Cookie': [sessionCookie(token), clearReferralCookie()]
    });
  } catch (error) {
    console.error('MASLO Telegram auth:', error);
    return json({ error: 'Не удалось выполнить вход. Попробуйте позже.' }, 500);
  }
};
export const config = { path: '/api/auth/telegram' };

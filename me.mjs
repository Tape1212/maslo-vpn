import { getCurrentUser, json, referralStats, siteUrl } from './_shared/auth.mjs';
export default async (request) => {
  if (request.method !== 'GET') return json({ error: 'Метод не поддерживается.' }, 405, { Allow: 'GET' });
  try {
    const user = await getCurrentUser(request);
    if (!user) return json({ error: 'Требуется вход через Telegram.' }, 401);
    const stats = await referralStats(user.id);
    return json({
      id: user.id,
      firstName: user.firstName,
      username: user.username,
      referralCode: user.referralCode,
      referralUrl: `${siteUrl()}/ref/${user.referralCode}`,
      invited: stats.invited,
      paidInvited: stats.paidInvited,
      bonusDays: user.bonusDays || 0,
      rewards: { inviterDays: 7, invitedDays: 3 }
    });
  } catch (error) {
    console.error('MASLO account lookup:', error);
    return json({ error: 'Не удалось загрузить личный кабинет.' }, 500);
  }
};
export const config = { path: '/api/me' };

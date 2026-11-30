import { BOT_USERNAME, json } from './_shared/auth.mjs';
export default async () => json({
  telegramBotUsername: BOT_USERNAME,
  telegramLoginEnabled: Boolean(process.env.TELEGRAM_BOT_TOKEN)
});
export const config = { path: '/api/config' };

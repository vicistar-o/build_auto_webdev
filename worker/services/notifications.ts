import type { AppEnv, PlatformConfigRow } from '../types';

export async function sendTelegramAlert(
  config: PlatformConfigRow,
  env: AppEnv,
  title: string,
  lines: string[]
): Promise<void> {
  const token = (config.telegram_bot_token || env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (config.telegram_chat_id || env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chatId) return;

  const text = [`<b>${escapeHtml(title)}</b>`, '', ...lines.map((l) => escapeHtml(l))].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
    });
    if (!res.ok) {
      const body = await res.text();
      console.error(JSON.stringify({ message: 'telegram alert failed', status: res.status, body }));
    }
  } catch (err) {
    console.error(
      JSON.stringify({
        message: 'telegram alert exception',
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

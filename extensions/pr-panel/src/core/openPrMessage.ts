/** HQ のホーム。一覧のページ（/prs）とつながるかを見る先（/api/prs）を持つ */
export const HOME_ORIGIN = 'http://127.0.0.1:8787';

export interface OpenPrRequest {
  url: string;
  newTab: boolean;
}

/**
 * /prs の行を押したときに iframe から届く postMessage を読む。
 * ホームから来た、type が hq-open-pr で、URL が https://github.com/ で始まるものだけ受ける。
 */
export function readOpenPrMessage(origin: string, data: unknown): OpenPrRequest | null {
  if (origin !== HOME_ORIGIN) return null;
  if (typeof data !== 'object' || data === null) return null;
  const d = data as { type?: unknown; url?: unknown; newTab?: unknown };
  if (d.type !== 'hq-open-pr') return null;
  if (typeof d.url !== 'string' || !d.url.startsWith('https://github.com/')) return null;
  return { url: d.url, newTab: Boolean(d.newTab) };
}

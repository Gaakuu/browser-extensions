import { getStorageItem, setStorageItem } from '@browser-extensions/shared';

/** 固定タブが重なる原因を調べるための記録。新しい順ではなく古い順で、最後の MAX_ENTRIES 件だけ残す */
export const DEBUG_LOG_KEY = 'debugLog';
export const MAX_ENTRIES = 100;

export async function debugLog(event: string, detail: Record<string, unknown> = {}): Promise<void> {
  try {
    const entry = { at: new Date().toISOString(), event, ...detail };
    console.info('[tab-manager]', entry);
    const log = await getStorageItem<unknown[]>(DEBUG_LOG_KEY, []);
    await setStorageItem(DEBUG_LOG_KEY, [...log, entry].slice(-MAX_ENTRIES));
  } catch {
    // 記録できなくても本来の処理は止めない
  }
}

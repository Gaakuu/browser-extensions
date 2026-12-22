import { urlsToPin } from '../core/alwaysPinned';
import { loadSettings } from '../core/settings';
import { wasAttachedWindow } from './attachedWindows';
import { debugLog } from './debugLog';
import { dedupePinnedTabs, seedPinnedList } from './pinnedTabSync';
import { deleteSlots, setSlots } from './slotMap';
import { isSyncTarget } from './syncWindow';

/**
 * ウィンドウが開いた直後はタブがまだそろっていない（起動時の復元など）ので、少し待ってから見る。
 * Service Worker はイベントのあと 30 秒ほど動いているので、この程度なら待てる。
 */
export const SETTLE_MS = 1500;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** 新しいふつうのウィンドウに、設定した固定タブを開く。開いた数を返す */
export async function fillAlwaysPinnedTabs(
  win: chrome.windows.Window,
  wait: () => Promise<void> = () => sleep(SETTLE_MS),
): Promise<number> {
  if (win.id == null || !isSyncTarget(win)) return 0;
  if (!(await loadSettings()).syncPinnedTabs) return 0;

  await wait();
  // 開いた直後には分からないことがあるので、待ったあとにもう一度ウィンドウの種類を見る
  try {
    if (!isSyncTarget(await chrome.windows.get(win.id))) return 0;
  } catch {
    return 0; // 待っている間にウィンドウが閉じられた
  }
  let tabs: chrome.tabs.Tab[];
  try {
    tabs = await chrome.tabs.query({ windowId: win.id });
  } catch {
    return 0; // 待っている間にウィンドウが閉じられた
  }
  // 閉じられたウィンドウでは query がエラーにならず空を返すことがある。ふつうに開いたウィンドウには
  // 必ず1つはタブがあるので、空なら何もしない
  if (tabs.length === 0) return 0;
  // タブをドラッグして外へ出したウィンドウには足さない（ドラッグのたびに固定タブが1組ずつ増えるため）
  if (await wasAttachedWindow(win.id)) {
    await debugLog('fill-skipped-attached', { windowId: win.id, tabsInWindow: tabs.length });
    return 0;
  }
  // 一覧が空なら、ほかのウィンドウで今開いている固定タブを使う
  const alwaysPinnedUrls = await seedPinnedList(win.id);
  if (alwaysPinnedUrls.length === 0) return 0;

  const urls = urlsToPin(alwaysPinnedUrls, tabs);
  await debugLog('fill', {
    windowId: win.id,
    tabsInWindow: tabs.length,
    pinnedInWindow: tabs.filter((t) => t.pinned).length,
    opening: urls.length,
  });
  const createdIds: number[] = [];
  for (const url of urls) {
    // 固定タブは左端の固定タブの並びの後ろに入るので、順に作れば設定の並びになる
    const created: chrome.tabs.Tab = await chrome.tabs.create({
      windowId: win.id,
      url,
      pinned: true,
      active: false,
    });
    // タブを置けないウィンドウ（Meet の小窓など）だと、Chrome は別のウィンドウに開く。それは閉じて終える
    if (created?.id != null && created.windowId != null && created.windowId !== win.id) {
      await debugLog('fill-landed-elsewhere', { windowId: win.id, landedIn: created.windowId });
      await chrome.tabs.remove(created.id);
      if (createdIds.length > 0) {
        await deleteSlots(createdIds);
        await chrome.tabs.remove(createdIds);
      }
      return 0;
    }
    // どの slot のタブかを覚えておく（固定を外したときに、ほかのウィンドウからも閉じるため）
    if (created?.id != null) {
      createdIds.push(created.id);
      await setSlots([[created.id, url]]);
    }
  }
  if (createdIds.length > 0) await removeLateRestoredDuplicates(win.id, createdIds, wait);
  await dedupePinnedTabs(win.id);
  return urls.length;
}

const originOf = (url: string | undefined): string | undefined => {
  try {
    return url ? new URL(url).origin : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Chrome の起動時は、前回の固定タブの復元が最初の待ち時間より遅れることがある。
 * その場合、足した固定タブと復元された固定タブが二重になるので、もう一度待ってから、
 * 復元されたものと同じサイトの足したタブを閉じる。
 */
async function removeLateRestoredDuplicates(
  windowId: number,
  createdIds: number[],
  wait: () => Promise<void>,
): Promise<void> {
  await wait();
  let tabs: chrome.tabs.Tab[];
  try {
    tabs = await chrome.tabs.query({ windowId, pinned: true });
  } catch {
    return;
  }
  const restoredOrigins = new Set(
    tabs
      .filter((tab) => tab.id != null && !createdIds.includes(tab.id))
      .map((tab) => originOf(tab.url || tab.pendingUrl)),
  );
  const duplicateIds = tabs
    .filter((tab) => tab.id != null && createdIds.includes(tab.id))
    .filter((tab) => restoredOrigins.has(originOf(tab.url || tab.pendingUrl)))
    .map((tab) => tab.id as number);
  if (duplicateIds.length === 0) return;
  await debugLog('fill-removed-late-duplicates', { windowId, count: duplicateIds.length });
  await deleteSlots(duplicateIds);
  await chrome.tabs.remove(duplicateIds);
}

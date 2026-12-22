import { loadArchive } from '../core/ArchiveStore';
import { escapeOmniboxText, searchArchive } from '../core/searchArchive';
import type { BackgroundMessage } from '../types';
import { archiveIdleTabs } from './archiveIdleTabs';
import { forgetAttachedWindow, markAttachedWindow } from './attachedWindows';
import { debugLog } from './debugLog';
import { fillAlwaysPinnedTabs } from './fillAlwaysPinnedTabs';
import {
  dedupePinnedTabsEverywhere,
  enqueue,
  forgetLastSeen,
  handleActivated,
  handleMoved,
  handlePinned,
  handleRemoved,
  handleUnpinned,
  resetActivePinnedTab,
  seedPinnedList,
} from './pinnedTabSync';

export const ALARM_NAME = 'tab-archive-sweep';
/** 何分ごとに見回るか */
export const SWEEP_PERIOD_MINUTES = 10;
const OMNIBOX_SUGGESTIONS = 8;
export const COMMAND_RESET_PINNED_TAB = 'reset-pinned-tab';

function ensureAlarm(): void {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: SWEEP_PERIOD_MINUTES });
}

export function registerBackground(): void {
  chrome.runtime.onInstalled.addListener(ensureAlarm);
  chrome.runtime.onStartup.addListener(ensureAlarm);
  // 入れた・更新したとき、Chrome を起動したとき、登録一覧が空なら今の固定タブで埋める
  const seed = () => void enqueue(async () => void (await seedPinnedList()));
  chrome.runtime.onInstalled.addListener(seed);
  chrome.runtime.onStartup.addListener(seed);
  // 固定タブが重なって増えていたら1組に戻す。起動の少し後（復元が終わるころ）と、見回りのたび
  const dedupe = () => void enqueue(dedupePinnedTabsEverywhere);
  chrome.runtime.onStartup.addListener(() => {
    void debugLog('startup');
    setTimeout(dedupe, 5000);
  });

  // 新しいウィンドウにも、設定した固定タブを出す
  chrome.windows.onCreated.addListener((win) => {
    void debugLog('window-created', {
      windowId: win.id,
      type: win.type,
      incognito: win.incognito,
      alwaysOnTop: win.alwaysOnTop,
    });
    void enqueue(async () => void (await fillAlwaysPinnedTabs(win)));
  });
  // タブをドラッグして外へ出したウィンドウを覚える（そこには固定タブを足さない）。
  // 新しいウィンドウの処理は列の中で少し待ってから見るので、ここは列に入れずにすぐ記録する
  chrome.tabs.onAttached.addListener((tabId, { newWindowId }) => {
    void debugLog('tab-attached', { tabId, windowId: newWindowId });
    void markAttachedWindow(newWindowId);
  });
  chrome.windows.onRemoved.addListener((windowId) => {
    void forgetAttachedWindow(windowId);
  });

  // 固定タブをウィンドウ間でそろえる（設定でオフにできる）
  chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
    if (changeInfo.pinned === true) void enqueue(() => handlePinned(tab));
    if (changeInfo.pinned === false) void enqueue(() => handleUnpinned(tab));
  });
  chrome.tabs.onMoved.addListener((tabId) => {
    void enqueue(() => handleMoved(tabId));
  });
  chrome.tabs.onRemoved.addListener((tabId) => {
    void enqueue(() => handleRemoved(tabId));
    void enqueue(() => forgetLastSeen(tabId));
  });

  // しばらく見ていなかった固定タブに戻ってきたら、登録した URL に戻す
  chrome.tabs.onActivated.addListener(({ tabId, windowId }) => {
    void enqueue(async () => void (await handleActivated(tabId, windowId)));
  });

  // 固定タブを登録したときの URL に戻す（既定 ⌥⇧R）
  chrome.commands.onCommand.addListener((command) => {
    if (command === COMMAND_RESET_PINNED_TAB)
      void enqueue(async () => void (await resetActivePinnedTab()));
  });

  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM_NAME) {
      void archiveIdleTabs();
      dedupe();
    }
  });

  chrome.runtime.onMessage.addListener((message: BackgroundMessage, _sender, sendResponse) => {
    if (message?.type === 'ARCHIVE_NOW') {
      archiveIdleTabs().then((count) => sendResponse({ count }));
      return true;
    }
    return undefined;
  });

  // アドレスバーで「ar」+ スペースのあとに打つと、アーカイブから探せる
  chrome.omnibox.onInputChanged.addListener(async (text, suggest) => {
    const matches = searchArchive(await loadArchive(), text).slice(0, OMNIBOX_SUGGESTIONS);
    suggest(
      matches.map((entry) => ({
        content: entry.url,
        description: `${escapeOmniboxText(entry.title)} <url>${escapeOmniboxText(entry.url)}</url>`,
      })),
    );
  });

  chrome.omnibox.onInputEntered.addListener(async (text, disposition) => {
    // 候補を選んだときは URL、そのまま Enter したときは一番上の候補を開く
    const url = /^(https?|file):\/\//i.test(text)
      ? text
      : searchArchive(await loadArchive(), text)[0]?.url;
    if (!url) return;
    if (disposition === 'currentTab') {
      await chrome.tabs.update({ url });
    } else {
      await chrome.tabs.create({ url, active: disposition === 'newForegroundTab' });
    }
  });
}

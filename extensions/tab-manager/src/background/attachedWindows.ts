/**
 * ほかのウィンドウからタブが移ってきた（tabs.onAttached）ウィンドウの記録。
 * タブをドラッグしてウィンドウの外へ出すと、Chrome はまず新しいウィンドウを作り（windows.onCreated）、
 * そこへタブを移す（tabs.onAttached）。このウィンドウは、ドラッグ中はカーソルについて動き、
 * 別のウィンドウの上で離すと閉じられる。ここに固定タブを足すと、ドラッグのたびに固定タブが1組ずつ増える。
 * Service Worker が止まっても消えないよう storage.session に置く。
 */
const ATTACHED_KEY = 'attachedWindowIds';

async function load(): Promise<number[]> {
  const result = await chrome.storage.session.get(ATTACHED_KEY);
  return (result[ATTACHED_KEY] as number[] | undefined) ?? [];
}

/*
 * 固定タブの同期の列（enqueue）には入れない。新しいウィンドウの処理が列の中で待っている間に、
 * この記録を済ませておく必要があるため。読み書きが食い違わないよう、ここだけの列で順に流す。
 */
let chain: Promise<void> = Promise.resolve();
const serial = (task: () => Promise<void>): Promise<void> => {
  chain = chain.then(task).catch(() => undefined);
  return chain;
};

/** タブが移ってきたウィンドウを覚える */
export function markAttachedWindow(windowId: number): Promise<void> {
  return serial(async () => {
    const ids = await load();
    if (ids.includes(windowId)) return;
    await chrome.storage.session.set({ [ATTACHED_KEY]: [...ids, windowId] });
  });
}

/** ほかのウィンドウからタブが移ってきたウィンドウか */
export async function wasAttachedWindow(windowId: number): Promise<boolean> {
  return (await load()).includes(windowId);
}

/** 閉じたウィンドウを記録から消す */
export function forgetAttachedWindow(windowId: number): Promise<void> {
  return serial(async () => {
    const ids = await load();
    if (!ids.includes(windowId)) return;
    await chrome.storage.session.set({ [ATTACHED_KEY]: ids.filter((id) => id !== windowId) });
  });
}

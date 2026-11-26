import { HOME_ORIGIN, readOpenPrMessage } from '../../core/openPrMessage';

// 横のパネルに HQ のホームの /prs を開く。ホームが動いていなければ、動かし方を出す
const frame = document.getElementById('frame') as HTMLIFrameElement;
const down = document.getElementById('down') as HTMLDivElement;

async function show(): Promise<void> {
  try {
    // 中身は読まない。つながるかだけ見る
    await fetch(`${HOME_ORIGIN}/api/prs`, { mode: 'no-cors', cache: 'no-store' });
    down.hidden = true;
    frame.hidden = false;
    frame.src = `${HOME_ORIGIN}/prs`;
  } catch {
    frame.hidden = true;
    down.hidden = false;
  }
}

async function openPr(url: string, newTab: boolean): Promise<void> {
  if (newTab) {
    await chrome.tabs.create({ url });
    return;
  }
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (tab?.id != null) await chrome.tabs.update(tab.id, { url });
  else await chrome.tabs.create({ url });
}

// /prs の行を押したら、GitHub の PR を今のタブか新しいタブで開く
window.addEventListener('message', (ev) => {
  if (ev.source !== frame.contentWindow) return;
  const req = readOpenPrMessage(ev.origin, ev.data);
  if (req) void openPr(req.url, req.newTab);
});

document.getElementById('retry')?.addEventListener('click', () => void show());
void show();

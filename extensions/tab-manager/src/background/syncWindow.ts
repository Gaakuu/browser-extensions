/**
 * 固定タブをそろえる対象のウィンドウか。ふつうのウィンドウで、シークレットでも、常に手前でもないもの。
 * Google Meet の小窓（ピクチャーインピクチャー）は常に手前に出るウィンドウで、type が normal で
 * 届くことがある。小窓にはタブを置けないので、そこへ tabs.create すると Chrome は別のふつうの
 * ウィンドウにタブを開く。だから常に手前のウィンドウは対象にしない。
 */
export function isSyncTarget(win: chrome.windows.Window): boolean {
  return win.type === 'normal' && !win.incognito && !win.alwaysOnTop;
}

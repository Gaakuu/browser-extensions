export default defineBackground(() => {
  // 拡張機能のアイコンを押したら、横のパネルを開く
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
});

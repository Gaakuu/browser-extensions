import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  imports: {
    dirsScanOptions: {
      fileFilter: (file) => !/\.(stories|test|spec)\.(ts|tsx)$/.test(file),
    },
  },
  manifest: {
    name: 'HQ PR パネル',
    description:
      '自分に関係する GitHub の PR（レビューするもの・自分のPR）を横のパネルに出す。中身は HQ のホーム（127.0.0.1:8787/prs）。',
    // sidePanel: 横のパネルを開く。GitHub のトークンは持たず、一覧は HQ のホームが作る
    permissions: ['sidePanel'],
    action: {
      default_title: '自分に関係する PR',
    },
  },
});

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SETTINGS_KEY } from '../core/settings';
import { dedupePinnedTabs } from './pinnedTabSync';

let storage: Record<string, unknown>;
let session: Record<string, unknown>;
const query = vi.fn();
const remove = vi.fn();

beforeEach(() => {
  storage = {
    [SETTINGS_KEY]: { alwaysPinnedUrls: ['https://mail.example/', 'https://cal.example/'] },
  };
  session = {};
  query.mockReset();
  remove.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal('chrome', {
    storage: {
      local: {
        get: (key: string, cb: (r: Record<string, unknown>) => void) => cb({ [key]: storage[key] }),
        set: (items: Record<string, unknown>, cb: () => void) => {
          Object.assign(storage, items);
          cb();
        },
      },
      session: {
        get: async (key: string) => ({ [key]: session[key] }),
        set: async (items: Record<string, unknown>) => {
          Object.assign(session, items);
        },
      },
    },
    windows: { get: async () => ({ type: 'normal', incognito: false }) },
    tabs: { query, remove },
  });
});

const tab = (id: number, index: number, url: string) => ({ id, index, pinned: true, url });

describe('dedupePinnedTabs', () => {
  it('同じサイトの余りの固定タブを閉じ、いちばん左を残す', async () => {
    query.mockResolvedValue([
      tab(1, 0, 'https://mail.example/inbox'),
      tab(2, 1, 'https://cal.example/'),
      tab(3, 2, 'https://mail.example/'),
      tab(4, 3, 'https://cal.example/week'),
    ]);

    await expect(dedupePinnedTabs(10)).resolves.toBe(2);
    expect(remove).toHaveBeenCalledWith([3, 4]);
  });

  it('二重になっていなければ何も閉じない', async () => {
    query.mockResolvedValue([
      tab(1, 0, 'https://mail.example/'),
      tab(2, 1, 'https://cal.example/'),
    ]);

    await expect(dedupePinnedTabs(10)).resolves.toBe(0);
    expect(remove).not.toHaveBeenCalled();
  });

  it('登録に無いサイトの固定タブは閉じない', async () => {
    query.mockResolvedValue([
      tab(1, 0, 'https://mail.example/'),
      tab(2, 1, 'https://other.example/'),
    ]);

    await expect(dedupePinnedTabs(10)).resolves.toBe(0);
  });
});

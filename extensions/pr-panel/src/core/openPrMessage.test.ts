import { describe, expect, it } from 'vitest';
import { HOME_ORIGIN, readOpenPrMessage } from './openPrMessage';

const PR = 'https://github.com/owner/repo/pull/1';

describe('readOpenPrMessage', () => {
  it('ホームから来た hq-open-pr を受ける', () => {
    expect(readOpenPrMessage(HOME_ORIGIN, { type: 'hq-open-pr', url: PR })).toEqual({
      url: PR,
      newTab: false,
    });
    expect(readOpenPrMessage(HOME_ORIGIN, { type: 'hq-open-pr', url: PR, newTab: true })).toEqual({
      url: PR,
      newTab: true,
    });
  });

  it('ホーム以外から来たものは受けない', () => {
    expect(readOpenPrMessage('http://localhost:8787', { type: 'hq-open-pr', url: PR })).toBeNull();
    expect(readOpenPrMessage('https://evil.example', { type: 'hq-open-pr', url: PR })).toBeNull();
  });

  it('github.com 以外の URL は受けない', () => {
    for (const url of [
      'https://github.com.evil.example/x',
      'javascript:alert(1)',
      'http://github.com/x',
    ]) {
      expect(readOpenPrMessage(HOME_ORIGIN, { type: 'hq-open-pr', url })).toBeNull();
    }
  });

  it('type が違う・形が違うものは受けない', () => {
    expect(readOpenPrMessage(HOME_ORIGIN, { type: 'other', url: PR })).toBeNull();
    expect(readOpenPrMessage(HOME_ORIGIN, { type: 'hq-open-pr', url: 1 })).toBeNull();
    expect(readOpenPrMessage(HOME_ORIGIN, null)).toBeNull();
    expect(readOpenPrMessage(HOME_ORIGIN, 'hq-open-pr')).toBeNull();
  });
});

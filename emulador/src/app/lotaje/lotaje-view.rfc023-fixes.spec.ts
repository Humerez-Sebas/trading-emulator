import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { INITIAL_ACCOUNTS, type AccountsState } from './accounts-model';
import { LOTAJE_ACCOUNTS_STORAGE_KEY } from './accounts-persistence';
import { mount, unmount } from './lotaje-view';
import { LOTAJE_STORAGE_KEY } from './persistence';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/**
 * RFC-023 fix wave (final audit #1, L-5): the page decides «is this a restored
 * context?» to pick the initial focus. In $ the account size is optional
 * (D.23.2), so a stored $ context with an empty size is restored all the same
 * and must open on the question (the stop), not on «Tamaño de cuenta».
 * The % rule is today's and stays pinned here next to it.
 */
describe('lotaje-view: initial focus follows the primary risk unit (RFC-023 L-5)', () => {
  const frames: HTMLIFrameElement[] = [];

  function scrubStorage(): void {
    window.localStorage.removeItem(LOTAJE_STORAGE_KEY);
    window.localStorage.removeItem(LOTAJE_ACCOUNTS_STORAGE_KEY);
  }

  beforeEach(scrubStorage);

  afterEach(() => {
    try {
      unmount();
    } finally {
      for (const frame of frames.splice(0)) frame.remove();
      vi.restoreAllMocks();
      scrubStorage();
    }
  });

  const STATE: LotajeState = {
    ...INITIAL_STATE,
    balanceText: '10000',
    riskPctText: '1',
    symbolText: 'US30',
    method: 'distance',
    distanceText: '178.9',
  };
  const IN_USD: AccountsState = {
    ...INITIAL_ACCOUNTS,
    primaryRiskUnit: 'usd',
    primaryRiskUsdText: '100',
  };

  function mountPage(state: LotajeState, accounts: AccountsState): Document {
    const frame = document.createElement('iframe');
    document.body.append(frame);
    frames.push(frame);
    const doc = frame.contentDocument!;
    mount(doc, {} as Window, state, accounts);
    return doc;
  }

  it('in %, a stored context with size and risk opens on the stop (today)', () => {
    const doc = mountPage(STATE, INITIAL_ACCOUNTS);
    expect(doc.activeElement).toBe(doc.querySelector('#lotaje-distance'));
  });

  it('in %, an empty size still opens on «Tamaño de cuenta» (today)', () => {
    const doc = mountPage({ ...STATE, balanceText: '' }, INITIAL_ACCOUNTS);
    expect(doc.activeElement).toBe(doc.querySelector('#lotaje-balance'));
  });

  it('in $, a stored risk amount with an empty size is restored: opens on the stop', () => {
    const doc = mountPage({ ...STATE, balanceText: '' }, IN_USD);
    expect(doc.activeElement).toBe(doc.querySelector('#lotaje-distance'));
  });

  it('in $ with a size, a stored risk amount opens on the stop as well', () => {
    const doc = mountPage(STATE, IN_USD);
    expect(doc.activeElement).toBe(doc.querySelector('#lotaje-distance'));
  });
});

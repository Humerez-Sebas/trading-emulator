import { describe, expect, it } from 'vitest';
import {
  INITIAL_ACCOUNTS,
  PRIMARY_ACCOUNT_ID,
  deriveAccounts,
  type AccountsState,
  type ExtraAccount,
} from './accounts-model';
import {
  applyQuickEdit,
  canSaveQuickEdit,
  draftRiskText,
  startQuickEdit,
  stepRisk,
  updateDraft,
  withRiskText,
  type QuickEdit,
  type QuickEditKind,
} from './quick-edit-model';
import { INITIAL_STATE, type LotajeState } from './sizing-view-model';

/** RFC-024 D.24.9 — the draft of a quick edit: what it opens with, how it steps, what it saves. */
describe('quick-edit-model', () => {
  const STATE: LotajeState = { ...INITIAL_STATE, balanceText: '100000', riskPctText: '1' };
  const EXTRA: ExtraAccount = {
    id: 'a1',
    name: 'The5ers 50k',
    balanceText: '50000',
    riskPctText: '0.5',
    enabled: true,
    broker: 'five-percent-online',
  };
  const PER_ACCOUNT: AccountsState = {
    ...INITIAL_ACCOUNTS,
    riskMode: 'per-account',
    primaryName: 'FTMO 100k',
    primaryBroker: 'ftmo',
    extras: [EXTRA],
  };
  const SHARED: AccountsState = { ...PER_ACCOUNT, riskMode: 'shared' };

  function start(
    kind: QuickEditKind,
    id: string,
    accounts = PER_ACCOUNT,
    state = STATE,
  ): QuickEdit {
    const edit = startQuickEdit(state, accounts, kind, id);
    if (!edit) throw new Error('nothing to edit');
    return edit;
  }

  describe('startQuickEdit', () => {
    it('drafts account 1 from the two places that hold it', () => {
      expect(start('account', PRIMARY_ACCOUNT_ID).draft).toEqual({
        name: 'FTMO 100k',
        broker: 'ftmo',
        balanceText: '100000',
        riskUnit: 'pct',
        riskPctText: '1',
        riskUsdText: '',
      });
    });

    it('drafts an added account with its own fields', () => {
      const accounts = {
        ...PER_ACCOUNT,
        extras: [{ ...EXTRA, riskUnit: 'usd', riskUsdText: '150' }],
      };
      const edit = start('risk', 'a1', accounts as AccountsState);
      expect(edit.draft).toMatchObject({
        name: 'The5ers 50k',
        riskUnit: 'usd',
        riskUsdText: '150',
      });
      expect(draftRiskText(edit.draft)).toBe('150');
    });

    it('the common risk is always account 1’s', () => {
      expect(start('common', 'a1', SHARED).accountId).toBe(PRIMARY_ACCOUNT_ID);
    });

    it.each(['risk', 'account'] as const)(
      'while the risk is shared, «%s» opens on the common value, not on the account’s own',
      (kind) => {
        expect(draftRiskText(start(kind, 'a1', SHARED).draft)).toBe('1');
        const inDollars: AccountsState = {
          ...SHARED,
          primaryRiskUnit: 'usd',
          primaryRiskUsdText: '400',
        };
        expect(start(kind, 'a1', inDollars).draft).toMatchObject({
          riskUnit: 'usd',
          riskUsdText: '400',
        });
      },
    );

    it.each<[string, AccountsState, QuickEditKind, string]>([
      ['a single account', INITIAL_ACCOUNTS, 'account', PRIMARY_ACCOUNT_ID],
      ['an account that is not there', PER_ACCOUNT, 'account', 'a9'],
      ['a common risk while each account has its own', PER_ACCOUNT, 'common', PRIMARY_ACCOUNT_ID],
    ])('offers nothing for %s', (_label, accounts, kind, id) => {
      expect(startQuickEdit(STATE, accounts, kind, id)).toBeNull();
    });
  });

  describe('risk', () => {
    it('steps by 0.25 % and by $25, without binary residue', () => {
      let edit = withRiskText(start('risk', 'a1'), '0.1');
      edit = stepRisk(stepRisk(edit, 1), 1);
      expect(edit.draft.riskPctText).toBe('0.6');
      const usd = withRiskText(updateDraft(edit, { riskUnit: 'usd' }), '150');
      expect(stepRisk(usd, 1).draft.riskUsdText).toBe('175');
      expect(stepRisk(usd, -1).draft.riskUsdText).toBe('125');
    });

    it('reads a decimal comma', () => {
      expect(stepRisk(withRiskText(start('risk', 'a1'), '0,5'), 1).draft.riskPctText).toBe('0.75');
    });

    it('never steps down to zero or below', () => {
      const edit = withRiskText(start('risk', 'a1'), '0.25');
      expect(stepRisk(edit, -1)).toBe(edit);
    });

    it('steps up from an empty or invalid text', () => {
      expect(stepRisk(withRiskText(start('risk', 'a1'), ''), 1).draft.riskPctText).toBe('0.25');
      expect(stepRisk(withRiskText(start('risk', 'a1'), 'x'), 1).draft.riskPctText).toBe('0.25');
    });

    it('switching unit keeps both texts', () => {
      let edit = withRiskText(start('risk', 'a1'), '0.75');
      edit = withRiskText(updateDraft(edit, { riskUnit: 'usd' }), '300');
      edit = updateDraft(edit, { riskUnit: 'pct' });
      expect(draftRiskText(edit.draft)).toBe('0.75');
      expect(edit.draft.riskUsdText).toBe('300');
    });

    it.each(['', '0', '-1', 'x'])('a risk of «%s» cannot be saved on its own', (text) => {
      expect(canSaveQuickEdit(withRiskText(start('risk', 'a1'), text))).toBe(false);
      expect(
        canSaveQuickEdit(withRiskText(start('common', PRIMARY_ACCOUNT_ID, SHARED), text)),
      ).toBe(false);
      // The full form saves like the accounts table does: a name can change on its own.
      expect(canSaveQuickEdit(withRiskText(start('account', 'a1'), text))).toBe(true);
    });
  });

  describe('applyQuickEdit', () => {
    it('an untouched draft returns the same references', () => {
      for (const id of [PRIMARY_ACCOUNT_ID, 'a1']) {
        const next = applyQuickEdit(STATE, PER_ACCOUNT, start('account', id));
        expect(next.state).toBe(STATE);
        expect(next.accounts).toBe(PER_ACCOUNT);
      }
    });

    it('a risk-only edit of an added account changes only its risk', () => {
      const edit = withRiskText(start('risk', 'a1'), '0.75');
      const next = applyQuickEdit(STATE, PER_ACCOUNT, edit);
      expect(next.state).toBe(STATE);
      expect(next.accounts).toEqual({
        ...PER_ACCOUNT,
        extras: [{ ...EXTRA, riskPctText: '0.75' }],
      });
    });

    it('account 1’s % goes to the state and leaves the accounts alone', () => {
      const next = applyQuickEdit(
        STATE,
        PER_ACCOUNT,
        withRiskText(start('risk', PRIMARY_ACCOUNT_ID), '2'),
      );
      expect(next.state).toEqual({ ...STATE, riskPctText: '2' });
      expect(next.accounts).toBe(PER_ACCOUNT);
    });

    it('account 1’s name, broker, unit and $ go to the accounts; its size to the state', () => {
      const edit = updateDraft(start('account', PRIMARY_ACCOUNT_ID), {
        name: 'Fondeo',
        broker: 'exness',
        balanceText: '80000',
        riskUnit: 'usd',
        riskUsdText: '400',
      });
      const next = applyQuickEdit(STATE, PER_ACCOUNT, edit);
      expect(next.state).toEqual({ ...STATE, balanceText: '80000' });
      expect(next.accounts).toMatchObject({
        primaryName: 'Fondeo',
        primaryBroker: 'exness',
        primaryRiskUnit: 'usd',
        primaryRiskUsdText: '400',
      });
      expect(next.accounts.extras).toBe(PER_ACCOUNT.extras);
    });

    it('a risk-only edit can never carry a name, a broker or a size', () => {
      const edit = updateDraft(start('risk', 'a1'), {
        name: 'Otra',
        broker: null,
        balanceText: '1',
      });
      expect(applyQuickEdit(STATE, PER_ACCOUNT, edit).accounts).toBe(PER_ACCOUNT);
    });

    it('with a common risk, a new name or size leaves it common and keeps the account’s own text', () => {
      const edit = updateDraft(start('account', 'a1', SHARED), { name: 'Otra' });
      expect(applyQuickEdit(STATE, SHARED, edit).accounts).toEqual({
        ...SHARED,
        extras: [{ ...EXTRA, name: 'Otra' }],
      });
    });

    describe('one account’s risk while all share one', () => {
      const SECOND: ExtraAccount = { ...EXTRA, id: 'a2', name: 'Exness', riskPctText: '3' };
      const THREE: AccountsState = { ...SHARED, extras: [EXTRA, SECOND] };
      const risks = ({ state, accounts }: ReturnType<typeof applyQuickEdit>) =>
        deriveAccounts(state, accounts).rows.map((row) => row.derived.requestedRiskUsd);

      it.each(['risk', 'account'] as const)(
        '«%s»: it gets its own, and the others keep exactly the risk they had',
        (kind) => {
          expect(risks({ state: STATE, accounts: THREE })).toEqual([1000, 500, 500]);
          const edit = withRiskText(start(kind, 'a1', THREE), '0.5');
          const next = applyQuickEdit(STATE, THREE, edit);
          expect(next.accounts.riskMode).toBe('per-account');
          expect(risks(next)).toEqual([1000, 250, 500]);
          expect(next.state).toBe(STATE);
        },
      );

      it('account 1 changing its own leaves the others on the old common value', () => {
        const edit = withRiskText(start('risk', PRIMARY_ACCOUNT_ID, THREE), '2');
        const next = applyQuickEdit(STATE, THREE, edit);
        expect(next.accounts.riskMode).toBe('per-account');
        expect(risks(next)).toEqual([2000, 500, 500]);
      });

      it('a common risk in dollars is what the others keep', () => {
        const inDollars: AccountsState = {
          ...THREE,
          primaryRiskUnit: 'usd',
          primaryRiskUsdText: '400',
        };
        const edit = withRiskText(start('risk', 'a1', inDollars), '150');
        expect(risks(applyQuickEdit(STATE, inDollars, edit))).toEqual([400, 150, 400]);
      });

      it('going back to the common value before saving changes nothing', () => {
        const opened = start('risk', 'a1', THREE);
        const edit = stepRisk(stepRisk(opened, 1), -1);
        expect(applyQuickEdit(STATE, THREE, edit).accounts).toBe(THREE);
      });
    });

    it('the common risk is saved as account 1’s', () => {
      const edit = withRiskText(start('common', PRIMARY_ACCOUNT_ID, SHARED), '0.5');
      const next = applyQuickEdit(STATE, SHARED, edit);
      expect(next.state.riskPctText).toBe('0.5');
      expect(next.accounts).toBe(SHARED);
    });
  });
});

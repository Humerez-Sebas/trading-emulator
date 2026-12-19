import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ACCOUNT_SIZING,
  INITIAL_STATE,
  MSG_NON_POSITIVE,
  MSG_SL_EQUALS_ENTRY,
  deriveLots,
  msgNoBrokerData,
  type AccountSizing,
  type LotajeState,
} from './sizing-view-model';
import { calculatorBrokerLabel, isCalculatorBrokerId } from './brokers';

/**
 * RFC-023 T1 (D.23.1-D.23.4). The owner's cases, through `deriveLots`. Broker
 * ids are written as literals here (specs are the one allowed place).
 */
const us30Pts = (distanceText: string, extra: Partial<LotajeState> = {}): LotajeState => ({
  ...INITIAL_STATE,
  balanceText: '10000',
  riskPctText: '1',
  symbolText: 'US30',
  method: 'distance',
  distanceText,
  ...extra,
});

const exness: AccountSizing = { ...DEFAULT_ACCOUNT_SIZING, broker: 'exness' };
const fundednext: AccountSizing = { ...DEFAULT_ACCOUNT_SIZING, broker: 'fundednext' };
const usd = (broker: AccountSizing['broker'], riskUsdText: string): AccountSizing => ({
  broker,
  riskUnit: 'usd',
  riskUsdText,
});

describe('brokers helpers (RFC-023 D.23.1)', () => {
  it('isCalculatorBrokerId accepts the five ids and nothing else', () => {
    for (const id of ['five-percent-online', 'ftmo', 'fundednext', 'audacity', 'exness']) {
      expect(isCalculatorBrokerId(id), id).toBe(true);
    }
    for (const bad of ['EXNESS', 'unknown', '', 42, null, undefined, {}]) {
      expect(isCalculatorBrokerId(bad), String(bad)).toBe(false);
    }
  });

  it('calculatorBrokerLabel returns the selector label', () => {
    expect(calculatorBrokerLabel('exness')).toBe('Exness');
    expect(calculatorBrokerLabel('five-percent-online')).toBe('The5ers');
    expect(calculatorBrokerLabel('fundednext')).toBe('FundedNext');
  });
});

describe('deriveLots with default sizing is exactly today (D.23.3)', () => {
  const states: readonly LotajeState[] = [
    INITIAL_STATE,
    us30Pts('178.9'),
    us30Pts('0'),
    us30Pts('', { balanceText: '' }),
    us30Pts('50', { riskPctText: '-1' }),
    us30Pts('3999', { symbolText: 'XAUUSD', balanceText: '1000' }),
    us30Pts('3000', { symbolText: 'EURUSD' }),
    us30Pts('100', { symbolText: 'ZZZZZZ' }),
    us30Pts('', {
      method: 'prices',
      entryText: '48446.7',
      slText: '48346.1',
      balanceText: '503000',
    }),
    us30Pts('', { method: 'prices', entryText: '40000', slText: '40000' }),
    us30Pts('', { method: 'prices', entryText: '0', slText: '-1' }),
    us30Pts('', { symbolText: 'XAUUSD', method: 'prices', entryText: '2000', slText: '1999.99' }),
  ];

  it('omitted, default and explicit-default arguments give identical results', () => {
    for (const s of states) {
      const base = deriveLots(s);
      expect(deriveLots(s, DEFAULT_ACCOUNT_SIZING)).toEqual(base);
      expect(deriveLots(s, { broker: null, riskUnit: 'pct', riskUsdText: '9999' })).toEqual(base);
    }
  });

  it('every pre-existing field keeps its value and the new ones are neutral', () => {
    for (const s of states) {
      const d = deriveLots(s);
      expect(d.broker).toBeNull();
      expect(d.brokerSymbol).toBeNull();
      expect(d.volumeMin).toBe(0.01);
      expect(d.riskUnit).toBe('pct');
    }
  });

  it('the default min-lot warning string is byte-identical to today', () => {
    const d = deriveLots(us30Pts('', { symbolText: 'XAUUSD', distanceText: '3999' }));
    expect(d.lots).toBe(0.01);
    expect(d.minLotWarning).toBe(
      `El mínimo de 0.01 lotes arriesga $${d.actualRiskUsd.toFixed(2)}, por encima de los $100.00 solicitados.`,
    );
  });
});

describe('deriveLots with a broker (D.23.1, D.23.4)', () => {
  it('Exness US30, 1 % of 10 000, 178.9 pts -> 0.56', () => {
    const d = deriveLots(us30Pts('178.9'), exness);
    expect(d.lots).toBe(0.56);
    expect(d.contractSize).toBe(1);
    expect(d.broker).toBe('exness');
    expect(d.brokerSymbol).toBe('US30m');
    expect(d.volumeMin).toBe(0.05);
    expect(d.invalidReason).toBeNull();
  });

  it('FundedNext US30, same -> 0.06 (contract 10)', () => {
    const d = deriveLots(us30Pts('178.9'), fundednext);
    expect(d.lots).toBe(0.06);
    expect(d.contractSize).toBe(10);
    expect(d.brokerSymbol).toBe('US30');
  });

  it('prices 48446.7 / 48346.1 at 1 % of 503 000 -> 50 lots, $5 030.00, with and without Exness', () => {
    const s = us30Pts('', {
      method: 'prices',
      entryText: '48446.7',
      slText: '48346.1',
      balanceText: '503000',
    });
    for (const acct of [DEFAULT_ACCOUNT_SIZING, exness]) {
      const d = deriveLots(s, acct);
      expect(d.lots).toBe(50);
      expect(d.actualRiskUsd.toFixed(2)).toBe('5030.00');
      expect(d.minLotWarning).toBeNull();
    }
  });

  it('Exness lifts a lot below the broker minimum and warns with the real risk', () => {
    const d = deriveLots(us30Pts('178.9'), usd('exness', '5'));
    expect(d.lots).toBe(0.05);
    expect(d.minLotWarning).toBe(
      'El mínimo de 0.05 lotes arriesga $8.95, por encima de los $5.00 solicitados.',
    );
  });

  it('Exness SP500 below 0.14 -> 0.14 and its warning', () => {
    const d = deriveLots(us30Pts('1000', { symbolText: 'SP500', riskPctText: '0.1' }), exness);
    // 10 USD over 1000 points at contract 1 -> 0.01 lots from the kernel.
    expect(d.lots).toBe(0.14);
    expect(d.volumeMin).toBe(0.14);
    expect(d.brokerSymbol).toBe('US500m');
    expect(d.minLotWarning).toBe(
      'El mínimo de 0.14 lotes arriesga $140.00, por encima de los $10.00 solicitados.',
    );
  });

  it('fails closed when the broker has no data for the asset', () => {
    const d = deriveLots(us30Pts('30', { symbolText: 'EURUSD' }), exness);
    expect(d.lots).toBe(0);
    expect(d.invalidReason).toBe('Exness no tiene datos de EURUSD.');
    expect(d.invalidReason).toBe(msgNoBrokerData('Exness', 'EURUSD'));
    expect(d.minLotWarning).toBeNull();
  });

  it('a broker with an empty symbol is ignored entirely', () => {
    for (const s of [us30Pts('178.9', { symbolText: '' }), us30Pts('', { symbolText: '   ' })]) {
      expect(deriveLots(s, exness)).toEqual(deriveLots(s));
    }
  });
});

describe('deriveLots with risk in USD (D.23.2, D.23.3)', () => {
  it('Exness US30, USD 1000, 50 pts -> 20.00', () => {
    const d = deriveLots(us30Pts('50'), usd('exness', '1000'));
    expect(d.lots).toBe(20);
    expect(d.requestedRiskUsd).toBe(1000);
    expect(d.riskUnit).toBe('usd');
    expect(d.invalidReason).toBeNull();
  });

  it('prices 48446.7 / 48346.1, USD 5030 -> 50.00', () => {
    const s = us30Pts('', { method: 'prices', entryText: '48446.7', slText: '48346.1' });
    expect(deriveLots(s, usd(null, '5030')).lots).toBe(50);
    expect(deriveLots(s, usd('exness', '5030')).lots).toBe(50);
  });

  it('does not need the balance', () => {
    const d = deriveLots(us30Pts('50', { balanceText: '' }), usd('exness', '1000'));
    expect(d.lots).toBe(20);
    expect(d.invalidReason).toBeNull();
  });

  it('0, -5 and abc are not a valid USD risk', () => {
    for (const text of ['0', '-5', 'abc', '']) {
      const d = deriveLots(us30Pts('50'), usd('exness', text));
      expect(d.invalidReason, text).toBe(MSG_NON_POSITIVE);
      expect(d.lots, text).toBe(0);
    }
  });

  it('SL equal to entry still wins over the USD check', () => {
    const s = us30Pts('', { method: 'prices', entryText: '40000', slText: '40000' });
    expect(deriveLots(s, usd(null, '100')).invalidReason).toBe(MSG_SL_EQUALS_ENTRY);
  });

  it('a stale % text is ignored while the unit is usd', () => {
    const d = deriveLots(us30Pts('50', { riskPctText: '99' }), usd(null, '100'));
    expect(d.requestedRiskUsd).toBe(100);
    expect(d.lots).toBe(2);
  });
});

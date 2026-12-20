/**
 * RFC-023 D.23.1 — the brokers a calculator account can declare.
 *
 * Wave 0 scaffold (the list and its type) plus the two helpers of Task T1
 * (`isCalculatorBrokerId`,
 * `calculatorBrokerLabel`).
 *
 * This is the ONLY file under `lotaje/` (specs aside) that writes a broker id.
 * Everything else receives the id as data and hands it to the kernel
 * (`brokerSpec`, `toBrokerSymbol`): the calculation never branches on a broker
 * (RFC-020 §7.1-2 as amended by RFC-023). The final audit greps for it.
 *
 * Each id is a kernel broker id with a terminal export (kernel 1.5.0); the
 * contract spec `state/trading/sizing-kernel.contract.spec.ts` pins that all
 * five exist and the figures the calculator reads from them.
 *
 * Framework-free like every sibling under `lotaje/` (RFC-020 §7.1 item 6).
 */
import { isBrokerId, toBrokerSymbol } from '@humerez-sebas/sizing-kernel';

export type CalculatorBrokerId =
  | 'five-percent-online'
  | 'ftmo'
  | 'fundednext'
  | 'audacity'
  | 'exness';

export interface CalculatorBroker {
  readonly id: CalculatorBrokerId;
  /** What the selector shows. */
  readonly label: string;
}

/** Selector order (owner's brief, 2026-12-18). «Sin broker» is not in the list: it is `null`. */
export const CALCULATOR_BROKERS: readonly CalculatorBroker[] = [
  { id: 'five-percent-online', label: 'The5ers' },
  { id: 'ftmo', label: 'FTMO' },
  { id: 'fundednext', label: 'FundedNext' },
  { id: 'audacity', label: 'Audacity' },
  { id: 'exness', label: 'Exness' },
];

/** The selector's first option: no broker, so the registry (`resolveAsset`) as today. */
export const NO_BROKER_LABEL = 'Sin broker';

/**
 * True only for an id this calculator lists AND the kernel knows. Used to
 * guard stored data (PHILOSOPHY §2.4: parse, don't trust).
 */
export function isCalculatorBrokerId(value: unknown): value is CalculatorBrokerId {
  return (
    typeof value === 'string' && isBrokerId(value) && CALCULATOR_BROKERS.some((b) => b.id === value)
  );
}

/** What the selector and the answer rows show for a broker. */
export function calculatorBrokerLabel(id: CalculatorBrokerId): string {
  return CALCULATOR_BROKERS.find((b) => b.id === id)?.label ?? id;
}

/**
 * RFC-024 D.24.5 — the editor's option text: «FTMO · US30.cash». The symbol is the kernel's
 * name for the CURRENT asset on that broker (`toBrokerSymbol`), never a contract size. Without
 * an asset, or when the broker has no symbol for it, the broker shows alone.
 */
export function calculatorBrokerOptionLabel(
  id: CalculatorBrokerId,
  canonicalSymbol: string,
): string {
  const label = calculatorBrokerLabel(id);
  const symbol = canonicalSymbol === '' ? null : toBrokerSymbol(id, canonicalSymbol);
  return symbol === null ? label : `${label} · ${symbol}`;
}

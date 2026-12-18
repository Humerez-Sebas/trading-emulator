/**
 * RFC-023 D.23.1 — the brokers a calculator account can declare.
 *
 * CONTRACT SCAFFOLD (Wave 0, orchestrator): the list and its type only. Task T1
 * adds the two helpers named in the plan (`isCalculatorBrokerId`,
 * `calculatorBrokerLabel`) to this file.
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

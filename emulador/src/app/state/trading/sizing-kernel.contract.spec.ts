import { describe, expect, it } from 'vitest';
import {
  GENERATED_ASSETS,
  brokerSpec,
  contractSizeFor as kernelContractSizeFor,
  isBrokerId,
  lotsForRisk as kernelLotsForRisk,
  lotsForRiskDistance,
  pipSizeFor,
  priceDistance,
  resolveAsset,
  riskUsdFor,
  toBrokerSymbol,
} from '@humerez-sebas/sizing-kernel';
import { contractSizeFor, lotsForRisk } from './trading.models';

/**
 * Contrato del emulador con `@humerez-sebas/sizing-kernel` (RFC-021).
 *
 * El kernel de dimensionado ya no vive en este repo: sus specs propios y sus
 * vectores dorados corren en el repo del kernel. Lo que este archivo fija es
 * lo que el EMULADOR necesita del paquete, para que un cambio de versión que
 * lo rompa falle aquí y no en una operación del replay.
 *
 * Regla STOP (PHILOSOPHY §5.7): si un test de este archivo se pone rojo tras
 * subir la versión del paquete, es un cambio real de comportamiento o de
 * datos. Se escala; no se edita el literal esperado para acomodarlo.
 *
 * ---- Las dos listas de símbolos no pueden divergir (RFC-020 C2, RFC-021 §4) ----
 * El registro debe ser el conjunto exacto de instrumentos con velas en R2. La
 * línea marcada de abajo es el eslabón entre los dos lados:
 *   - `pipeline/tests/test_harvest_registry_contract.py` exige que el valor por
 *     defecto de `HARVEST_SYMBOLS` en `fill_r2.py` / `update_r2.py` sea igual a
 *     esta línea;
 *   - el primer test de este archivo exige que esta línea sea igual a las
 *     claves de `GENERATED_ASSETS` del paquete.
 * Cambiar una lista sin la otra rompe CI. No reformatear la línea marcada.
 */
// HARVEST_SYMBOLS_CONTRACT: US30,NAS100,SP500,XAUUSD
const HARVEST_SYMBOLS_CONTRACT = 'US30,NAS100,SP500,XAUUSD';

const CURADOS = HARVEST_SYMBOLS_CONTRACT.split(',');

describe('sizing-kernel — el registro es el conjunto de instrumentos cosechados', () => {
  it('las claves de GENERATED_ASSETS son exactamente HARVEST_SYMBOLS_CONTRACT', () => {
    expect(Object.keys(GENERATED_ASSETS).sort()).toEqual([...CURADOS].sort());
  });

  it('los símbolos cosechados resuelven desde el registro MT5, nunca desde la heurística', () => {
    for (const symbol of CURADOS) {
      const spec = resolveAsset(symbol);
      expect(spec.source).not.toBe('heuristic');
      expect(spec.source).not.toBe('manual');
      expect(spec.currency).toBe('USD');
    }
  });
});

describe('sizing-kernel — trading.models es un re-export puro del paquete (RFC-020 §4.1)', () => {
  it('contractSizeFor y lotsForRisk son las mismas funciones, no copias', () => {
    expect(contractSizeFor).toBe(kernelContractSizeFor);
    expect(lotsForRisk).toBe(kernelLotsForRisk);
  });
});

describe('sizing-kernel — pines de valor literal que el replay da por hechos', () => {
  it('contractSize de los cuatro curados', () => {
    expect(contractSizeFor('US30')).toBe(1);
    expect(contractSizeFor('NAS100')).toBe(1);
    expect(contractSizeFor('SP500')).toBe(1);
    expect(contractSizeFor('XAUUSD')).toBe(100);
  });

  it('los cuatro curados se miden en puntos (pipSize null, D.20.3)', () => {
    for (const symbol of CURADOS) {
      expect(pipSizeFor(symbol)).toBeNull();
    }
  });

  it('lotsForRisk: caso de aceptación, piso de 0.01 y guardas propias', () => {
    expect(lotsForRisk(10000, 1, 4000, 3990, 100)).toBe(0.1);
    expect(lotsForRisk(10000, 1, 4000, 1, 100)).toBe(0.01);
    expect(lotsForRisk(-10000, -1, 4000, 3990, 100)).toBe(0);
    expect(lotsForRisk(5000, 1, 40000, 39950, 1)).toBe(1);
  });

  // La calculadora (`lotaje/`) usa estas tres directamente. Sus specs comparan
  // contra las funciones del propio paquete, así que solo un literal aquí
  // detecta que una versión nueva del kernel las cambie (auditoría RFC-021, L1).
  // Los valores son los del spec anterior a la extracción.
  it('lotsForRiskDistance, riskUsdFor y priceDistance: literales de la calculadora', () => {
    expect(lotsForRiskDistance(100, 10, 100)).toBe(0.1);
    expect(lotsForRiskDistance(100, 3999, 100)).toBe(0.01);
    expect(lotsForRiskDistance(100, 0, 100)).toBe(0);
    expect(lotsForRiskDistance(0, 10, 100)).toBe(0);
    expect(lotsForRiskDistance(-50, 10, 100)).toBe(0);
    expect(riskUsdFor(5000, 1)).toBe(50);
    expect(riskUsdFor(-10000, -1)).toBe(100);
    expect(priceDistance(40000, 39950)).toBe(50);
    expect(priceDistance(39950, 40000)).toBe(50);
    expect(priceDistance(40000, 40000)).toBe(0);
  });

  it('heurística fuera del registro: forex de 6 letras y metales', () => {
    expect(contractSizeFor('EURUSD')).toBe(100000);
    expect(contractSizeFor('XAGUSD')).toBe(5000);
    expect(pipSizeFor('GBPJPY')).toBe(0.01);
    expect(pipSizeFor('EURUSD')).toBe(0.0001);
  });
});

/**
 * RFC-023: la calculadora toma el contrato y el lote mínimo de cada cuenta de
 * `brokerSpec(broker, canónico)`. Estos literales vienen de las exportaciones
 * de terminal del kernel (1.1.0 ftmo y five-percent-online, 1.2.0 fundednext,
 * 1.4.0 audacity, 1.5.0 exness). Si una versión nueva los cambia, el tamaño de
 * lote de esas cuentas cambia: se escala, no se edita el literal (regla STOP).
 */
describe('sizing-kernel — datos de broker que la calculadora da por hechos (RFC-023)', () => {
  const BROKERS_CALCULADORA = ['five-percent-online', 'ftmo', 'fundednext', 'audacity', 'exness'];

  it('los cinco brokers de la calculadora existen en el paquete', () => {
    for (const id of BROKERS_CALCULADORA) {
      expect(isBrokerId(id), id).toBe(true);
    }
  });

  it('contrato de los índices: 1 en five-percent-online, ftmo y exness; 10 en fundednext y audacity', () => {
    const contrato: Record<string, number> = {
      'five-percent-online': 1,
      ftmo: 1,
      exness: 1,
      fundednext: 10,
      audacity: 10,
    };
    for (const id of BROKERS_CALCULADORA) {
      for (const indice of ['US30', 'NAS100', 'SP500']) {
        expect(brokerSpec(id, indice)?.contractSize, `${id} ${indice}`).toBe(contrato[id]);
      }
      expect(brokerSpec(id, 'XAUUSD')?.contractSize, `${id} XAUUSD`).toBe(100);
    }
  });

  it('lote mínimo: 0.05 / 0.05 / 0.14 en exness, 0.01 en el resto; paso 0.01 en todos', () => {
    expect(brokerSpec('exness', 'US30')?.volumeMin).toBe(0.05);
    expect(brokerSpec('exness', 'NAS100')?.volumeMin).toBe(0.05);
    expect(brokerSpec('exness', 'SP500')?.volumeMin).toBe(0.14);
    expect(brokerSpec('exness', 'XAUUSD')?.volumeMin).toBe(0.01);
    for (const id of BROKERS_CALCULADORA) {
      for (const simbolo of CURADOS) {
        expect(brokerSpec(id, simbolo)?.volumeStep, `${id} ${simbolo}`).toBe(0.01);
        if (id !== 'exness') {
          expect(brokerSpec(id, simbolo)?.volumeMin, `${id} ${simbolo}`).toBe(0.01);
        }
      }
    }
  });

  it('nombres del broker que muestra cada fila', () => {
    expect(toBrokerSymbol('exness', 'US30')).toBe('US30m');
    expect(toBrokerSymbol('exness', 'NAS100')).toBe('USTECm');
    expect(toBrokerSymbol('exness', 'SP500')).toBe('US500m');
    expect(toBrokerSymbol('exness', 'XAUUSD')).toBe('XAUUSDm');
    expect(toBrokerSymbol('ftmo', 'US30')).toBe('US30.cash');
    expect(toBrokerSymbol('fundednext', 'NAS100')).toBe('NDX100');
    expect(toBrokerSymbol('audacity', 'US30')).toBe('DJ30');
    expect(toBrokerSymbol('five-percent-online', 'US30')).toBe('US30');
  });

  it('casos del owner (18 dic 2026): Exness US30 y FundedNext US30 con el mismo riesgo', () => {
    const exness = brokerSpec('exness', 'US30')?.contractSize ?? 0;
    const fundednext = brokerSpec('fundednext', 'US30')?.contractSize ?? 0;
    expect(lotsForRiskDistance(100, 178.9, exness)).toBe(0.56);
    expect(lotsForRiskDistance(100, 178.9, fundednext)).toBe(0.06);
    expect(lotsForRiskDistance(1000, 50, exness)).toBe(20);
    expect(lotsForRiskDistance(5030, priceDistance(48446.7, 48346.1), exness)).toBe(50);
  });
});

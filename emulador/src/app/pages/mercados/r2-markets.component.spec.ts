import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { R2MarketsComponent } from './r2-markets.component';
import { ManifestService } from '../../services/market-data/manifest.service';
import { DataOnboardingService } from '../../services/market-data/data-onboarding.service';
import { StorageManagerService } from '../storage-manager/storage-manager.service';
import { DialogService } from '../../components/ui/dialog.service';

describe('R2MarketsComponent — refresh on download completion', () => {
  const busy = signal<string | null>(null);

  function setup() {
    const manifest = { fetchManifest: vi.fn(() => Promise.resolve({ version: 1, symbols: {} })) };
    const storage = {
      listDatasets: vi.fn(() => Promise.resolve([])),
      totalBytes: vi.fn(() => 0),
    };
    const onboarding = {
      busySymbol: busy.asReadonly(),
      progress: signal(null).asReadonly(),
      runJobs: vi.fn(() => Promise.resolve()),
    };
    TestBed.configureTestingModule({
      providers: [
        R2MarketsComponent,
        { provide: ManifestService, useValue: manifest },
        { provide: StorageManagerService, useValue: storage },
        { provide: DataOnboardingService, useValue: onboarding },
        { provide: DialogService, useValue: {} },
      ],
    });
    const cmp = TestBed.inject(R2MarketsComponent);
    return { cmp, storage };
  }

  beforeEach(() => busy.set(null));

  it('reloads datasets when busySymbol returns to null', async () => {
    const { storage } = setup();
    TestBed.tick(); // run the initial effect + constructor load()
    await Promise.resolve();
    const callsAfterMount = storage.listDatasets.mock.calls.length;

    busy.set('US30'); // a download starts
    TestBed.tick();
    busy.set(null); // …and finishes
    TestBed.tick();
    await Promise.resolve();

    expect(storage.listDatasets.mock.calls.length).toBeGreaterThan(callsAfterMount);
  });
});

describe('R2MarketsComponent — partition rows (DOM)', () => {
  const entry = (etag: string) => ({ size: 1, etag, updatedAt: '2026-12-20T00:00:00Z' });
  const record = (tf: string, year: string, etag: string) => ({
    id: `US30|${tf}|${year}`,
    symbol: 'US30',
    timeframe: tf,
    year,
    size: 1,
    etag,
    updatedAt: '',
  });
  const manifest = {
    version: 1,
    symbols: {
      US30: { m1: { '2025': entry('new'), '2026': entry('new') }, h1: { all: entry('new') } },
    },
  };

  async function render(datasets: ReturnType<typeof record>[]) {
    const confirm = vi.fn(() => Promise.resolve(false));
    TestBed.configureTestingModule({
      imports: [R2MarketsComponent],
      providers: [
        {
          provide: ManifestService,
          useValue: { fetchManifest: vi.fn(() => Promise.resolve(manifest)) },
        },
        {
          provide: StorageManagerService,
          useValue: {
            listDatasets: vi.fn(() => Promise.resolve(datasets)),
            totalBytes: vi.fn(() => 0),
          },
        },
        {
          provide: DataOnboardingService,
          useValue: {
            busySymbol: signal(null).asReadonly(),
            progress: signal(null).asReadonly(),
            runJobs: vi.fn(() => Promise.resolve()),
          },
        },
        { provide: DialogService, useValue: { confirm } },
      ],
    });
    const fixture = TestBed.createComponent(R2MarketsComponent);
    fixture.detectChanges();
    for (let i = 0; i < 5; i++) {
      await new Promise((r) => setTimeout(r, 0));
      fixture.detectChanges();
    }
    const el = fixture.nativeElement as HTMLElement;
    const row = (tf: string, key: string) =>
      [...el.querySelectorAll<HTMLElement>('.part')].find(
        (li) =>
          li.querySelector('.part-tf')?.textContent?.trim() === tf &&
          li.querySelector('.part-key')?.textContent?.trim() === key,
      )!;
    return { el, row, confirm, fixture };
  }

  it('a stale row says «Datos nuevos» under its period, not a long badge', async () => {
    const { row } = await render([record('M1', '2026', 'old')]);

    const r = row('M1', '2026');
    expect(r.querySelector('.part-status')?.textContent?.trim()).toBe('Datos nuevos');
    expect(r.textContent).not.toContain('Actualización disponible');
  });

  it('a stale row offers a contextual «Actualizar» and an icon-only delete', async () => {
    const { row } = await render([record('M1', '2026', 'old')]);

    const r = row('M1', '2026');
    const update = r.querySelector<HTMLButtonElement>(
      'button[aria-label="Actualizar M1 2026 de US30"]',
    );
    expect(update?.textContent?.trim()).toBe('Actualizar');
    const del = r.querySelector<HTMLButtonElement>('button[aria-label="Eliminar M1 2026 de US30"]');
    expect(del).not.toBeNull();
    expect(del!.textContent?.trim()).toBe('');
    expect(del!.querySelector('app-trash-icon')).not.toBeNull();
  });

  it('a current downloaded row shows «Descargado» and only the delete icon', async () => {
    const { row } = await render([record('M1', '2025', 'new')]);

    const r = row('M1', '2025');
    expect(r.querySelector('.part-status')?.textContent?.trim()).toBe('Descargado');
    const buttons = [...r.querySelectorAll('button')];
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Eliminar M1 2025 de US30']);
  });

  it('a missing row shows «Disponible» and a contextual «Descargar»', async () => {
    const { row } = await render([]);

    const r = row('H1', 'Todo');
    expect(r.querySelector('.part-status')?.textContent?.trim()).toBe('Disponible');
    const download = r.querySelector('button[aria-label="Descargar H1 Todo de US30"]');
    expect(download?.textContent?.trim()).toBe('Descargar');
  });

  it('the card offers «Actualizar todo» when everything is downloaded but some is stale', async () => {
    const { el } = await render([
      record('M1', '2025', 'new'),
      record('M1', '2026', 'old'),
      record('H1', 'all', 'old'),
    ]);

    const head = el.querySelector('.card-head button');
    expect(head?.textContent?.trim()).toBe('Actualizar todo');
  });

  it('the card keeps «Descargar lo que falta» while something is missing', async () => {
    const { el } = await render([record('M1', '2026', 'old')]);

    const head = el.querySelector('.card-head button');
    expect(head?.textContent?.trim()).toBe('Descargar lo que falta');
  });

  it('the delete icon still asks for confirmation before deleting', async () => {
    const { row, confirm, fixture } = await render([record('M1', '2025', 'new')]);

    row('M1', '2025').querySelector<HTMLButtonElement>('button[aria-label^="Eliminar"]')!.click();
    fixture.detectChanges();

    expect(confirm).toHaveBeenCalledTimes(1);
  });
});

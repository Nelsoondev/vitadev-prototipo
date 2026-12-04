import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { SlotStatus } from '../../core/models';
import { Toasts } from '../../core/toast';
import { FORMAT, isoDate, parseDate } from '../../shared/format';
import { UI } from '../../shared/ui';
import { ProviderStatusBanner } from './provider-status-banner';

interface Slot {
  id: string;
  date: string;
  start: string;
  end: string;
  status: SlotStatus;
  visit: { id: string; code: string; activityName: string; district: string } | null;
}

interface Availability {
  status: string;
  districts: string[];
  from: string;
  to: string;
  slots: Slot[];
}

/** P12 · HU08: disponibilidad por días, horarios y distritos. */
@Component({
  selector: 'app-availability',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, ProviderStatusBanner],
  template: `
    <app-page-header screen="P12 · HU08" eyebrow="Agenda" title="Disponibilidad"
      subtitle="Marca las franjas en las que puedes atender en los próximos 14 días. Las franjas con visitas no pueden publicarse como libres.">
      <button class="btn-primary" [disabled]="!approved() || saving() || !dirty()" (click)="save()">
        <app-icon name="check" [size]="16" /> Guardar disponibilidad
      </button>
    </app-page-header>

    <app-provider-status-banner />
    <app-error [error]="loadError()" />

    @if (data.value(); as d) {
      <fieldset [disabled]="!approved()" class="space-y-5 disabled:opacity-60">
        <div class="card card-pad">
          <h3 class="h-section">Distritos que cubres</h3>
          <div class="mt-3 flex flex-wrap gap-2">
            @for (di of allDistricts(); track di) {
              <button type="button" class="chip" [class.on]="districts().includes(di)" (click)="toggleDistrict(di)">
                <app-icon name="map-pin" [size]="14" /> {{ di }}
              </button>
            }
          </div>
        </div>

        <div class="card overflow-hidden">
          <div class="flex flex-wrap items-center gap-4 border-b border-slate-100 px-5 py-3 text-xs dark:border-slate-800">
            <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-brand-500"></span> Libre</span>
            <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-sky-400"></span> Reservada (pendiente de aceptación)</span>
            <span class="flex items-center gap-1.5"><span class="size-3 rounded bg-rose-500"></span> Ocupada (visita aceptada)</span>
            <span class="flex items-center gap-1.5"><span class="size-3 rounded border border-dashed border-slate-300 dark:border-slate-600"></span> No disponible</span>
            <span class="ml-auto muted">Haz clic para alternar</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full min-w-[640px] text-sm">
              <thead>
                <tr>
                  <th class="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide muted">Día</th>
                  @for (b of blocks(); track b.start) {
                    <th class="px-2 py-3 text-center text-xs font-semibold muted">{{ b.start | ftime }}–{{ b.end | ftime }}</th>
                  }
                </tr>
              </thead>
              <tbody>
                @for (day of days(); track day) {
                  <tr class="border-t border-slate-100 dark:border-slate-800" [class]="isSunday(day) ? 'bg-slate-50/70 dark:bg-slate-900/60' : ''">
                    <td class="px-4 py-2 font-medium whitespace-nowrap">{{ day | fdate }}</td>
                    @for (b of blocks(); track b.start) {
                      @let st = cell(day, b.start);
                      <td class="px-2 py-1.5">
                        <button type="button" class="flex h-11 w-full items-center justify-center gap-1 rounded-xl text-xs font-semibold transition"
                          [class]="cellClass(st)" (click)="toggle(day, b.start)" [title]="st | status">
                          @switch (st) {
                            @case ('Occupied') { <app-icon name="lock" [size]="13" /> Ocupada }
                            @case ('Reserved') { <app-icon name="clock" [size]="13" /> Reservada }
                            @case ('Free') { <app-icon name="check" [size]="13" /> Libre }
                          }
                        </button>
                      </td>
                    }
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </fieldset>
    } @else if (!loadError()) {
      <app-spinner />
    }

    <app-modal [open]="!!locked()" (closed)="locked.set(null)" [title]="locked()?.status === 'Occupied' ? 'Franja ocupada' : 'Franja reservada'"
      subtitle="Esta franja tiene una visita asociada.">
      @if (locked(); as s) {
        <div class="rounded-2xl bg-slate-50 p-4 text-sm dark:bg-slate-800/50">
          <p class="font-semibold">{{ s.visit?.activityName }}</p>
          <p class="muted">{{ s.visit?.code }} · {{ s.date | fdate }} {{ s.start | ftime }} · {{ s.visit?.district }}</p>
        </div>
        <app-error class="mt-4 block" [error]="lockError()" />
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn-secondary" (click)="locked.set(null)">Cerrar</button>
          <button class="btn-secondary" (click)="publishFree(s)"><app-icon name="alert" [size]="16" /> Publicar como libre</button>
        </div>
      }
    </app-modal>
  `,
})
export class AvailabilityPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private toasts = inject(Toasts);

  protected data = this.api.resource<Availability>(() => '/api/providers/me/availability', ['availability']);
  protected loadError = computed(() => errorOf(this.data));
  protected approved = computed(() => this.auth.me()?.provider?.status === 'Approved');
  protected allDistricts = computed(() => this.auth.catalog()?.districts ?? []);
  protected blocks = computed(() => this.auth.catalog()?.blocks ?? []);
  protected districts = signal<string[]>([]);
  /** Franjas libres deseadas (clave fecha|hora). */
  protected wanted = signal<Set<string>>(new Set());
  protected dirty = signal(false);
  protected saving = signal(false);
  protected locked = signal<Slot | null>(null);
  protected lockError = signal<ApiError | null>(null);

  protected slotMap = computed(() => new Map((this.data.value()?.slots ?? []).map((s) => [`${s.date}|${s.start}`, s])));
  protected days = computed(() => {
    const d = this.data.value();
    if (!d) return [];
    const out: string[] = [];
    const cur = parseDate(d.from);
    for (let i = 0; i <= 14; i++) {
      out.push(isoDate(cur));
      cur.setDate(cur.getDate() + 1);
    }
    return out;
  });

  constructor() {
    effect(() => {
      const d = this.data.value();
      if (!d) return;
      untracked(() => {
        this.districts.set([...d.districts]);
        this.wanted.set(new Set(d.slots.filter((s) => s.status === 'Free').map((s) => `${s.date}|${s.start}`)));
        this.dirty.set(false);
      });
    });
  }

  isSunday(day: string) {
    return parseDate(day).getDay() === 0;
  }

  cell(day: string, start: string): SlotStatus | 'None' {
    const s = this.slotMap().get(`${day}|${start}`);
    if (s && s.status !== 'Free') return s.status;
    return this.wanted().has(`${day}|${start}`) ? 'Free' : 'None';
  }

  cellClass(st: SlotStatus | 'None') {
    return {
      Free: 'bg-brand-500 text-white hover:bg-brand-600 shadow-sm shadow-brand-700/20',
      Reserved: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200 cursor-help',
      Occupied: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 cursor-help',
      None: 'border border-dashed border-slate-200 text-slate-300 hover:border-brand-400 hover:text-brand-500 dark:border-slate-700',
    }[st];
  }

  toggle(day: string, start: string) {
    const s = this.slotMap().get(`${day}|${start}`);
    if (s && s.status !== 'Free') {
      this.lockError.set(null);
      this.locked.set(s);
      return;
    }
    const key = `${day}|${start}`;
    const next = new Set(this.wanted());
    if (next.has(key)) next.delete(key);
    else next.add(key);
    this.wanted.set(next);
    this.dirty.set(true);
  }

  toggleDistrict(d: string) {
    this.districts.update((list) => (list.includes(d) ? list.filter((x) => x !== d) : [...list, d]));
    this.dirty.set(true);
  }

  /** HU08-E2: el servidor impide publicar como libre una franja ocupada. */
  async publishFree(s: Slot) {
    try {
      await this.api.post(`/api/slots/${s.id}/publish-free`);
    } catch (e) {
      this.lockError.set(e as ApiError);
    }
  }

  async save() {
    this.saving.set(true);
    try {
      const slots = [...this.wanted()].map((k) => {
        const [date, start] = k.split('|');
        return { date, start };
      });
      await this.api.put('/api/providers/me/availability', { districts: this.districts(), slots });
      this.toasts.success('Disponibilidad actualizada');
      this.data.reload();
    } catch (e) {
      this.toasts.error((e as ApiError).message);
    } finally {
      this.saving.set(false);
    }
  }
}

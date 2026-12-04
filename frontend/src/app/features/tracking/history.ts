import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Api, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { VisitChange } from '../../core/models';
import { DateTimePipe, FORMAT } from '../../shared/format';
import { auditVisual, TimelineItem, UI } from '../../shared/ui';

interface HistoryItem {
  id: string;
  code: string;
  date: string;
  start: string;
  serviceType: string;
  activityName: string;
  providerName: string | null;
  status: string;
  historyStatus: 'Pendiente' | 'Realizada' | 'Cancelada';
  requiresReplacement: boolean;
  changes: VisitChange[];
  replacedProviders: string[];
  record: {
    performedAt: string;
    activity: string;
    observations: string;
    providerName: string;
    bloodPressure: string | null;
    heartRate: number | null;
    temperature: number | null;
    oxygenSaturation: number | null;
  } | null;
}

interface History {
  items: HistoryItem[];
  events: { id: string; action: string; description: string; actorName: string; createdAt: string }[];
}

/** P19 · HU13: historial de atenciones (Pendiente / Realizada / Cancelada) con trazabilidad. */
@Component({
  selector: 'app-history',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT],
  template: `
    <app-page-header screen="P19 · HU13" eyebrow="Seguimiento" title="Historial de atenciones" [subtitle]="auth.currentPatient()?.fullName ?? auth.me()?.displayName" />

    <app-error [error]="error()" />

    @if (data.value(); as d) {
      <div class="mb-4 flex flex-wrap gap-2">
        @for (f of filters; track f) {
          <button class="chip" [class.on]="filter() === f" (click)="filter.set(f)">{{ f }} <span class="text-xs opacity-60">{{ count(d.items, f) }}</span></button>
        }
      </div>

      <div class="grid gap-6 lg:grid-cols-3">
        <div class="space-y-3 lg:col-span-2">
          @for (i of filtered(); track i.id) {
            <details class="card group overflow-hidden animate-fade-up" [open]="$first && i.record">
              <summary class="flex cursor-pointer list-none items-center gap-4 p-4">
                <span class="grid size-11 shrink-0 place-items-center rounded-xl"
                  [class]="i.historyStatus === 'Realizada' ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950 dark:text-emerald-300' : i.historyStatus === 'Cancelada' ? 'bg-slate-100 text-slate-500 dark:bg-slate-800' : 'bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300'">
                  <app-icon [name]="i.historyStatus === 'Realizada' ? 'clipboard-check' : i.historyStatus === 'Cancelada' ? 'x-circle' : 'clock'" />
                </span>
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold">{{ i.activityName }}</p>
                  <p class="text-xs muted">{{ i.date | fdate }} · {{ i.start | ftime }} · {{ i.serviceType }} · {{ i.providerName ?? 'Sin asignar' }}</p>
                </div>
                <app-status [value]="i.historyStatus" />
                <app-icon name="chevron-down" [size]="16" class="text-slate-400 transition group-open:rotate-180" />
              </summary>
              <div class="border-t border-slate-100 px-4 py-4 text-sm dark:border-slate-800">
                <p class="text-xs muted">Visita {{ i.code }}</p>
                @if (i.record; as r) {
                  <p class="mt-2"><span class="muted">Atendido por</span> <strong>{{ r.providerName }}</strong> · {{ r.performedAt | fdatetime }}</p>
                  <p class="mt-2">{{ r.observations }}</p>
                  @if (r.bloodPressure || r.heartRate) {
                    <div class="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      @if (r.bloodPressure) { <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] muted">Presión</p><p class="font-bold">{{ r.bloodPressure }}</p></div> }
                      @if (r.heartRate) { <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] muted">Frec. cardiaca</p><p class="font-bold">{{ r.heartRate }} lpm</p></div> }
                      @if (r.temperature) { <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] muted">Temperatura</p><p class="font-bold">{{ r.temperature }} °C</p></div> }
                      @if (r.oxygenSaturation) { <div class="rounded-xl bg-slate-50 p-2.5 dark:bg-slate-800/50"><p class="text-[11px] muted">SpO₂</p><p class="font-bold">{{ r.oxygenSaturation }} %</p></div> }
                    </div>
                  }
                } @else {
                  <p class="mt-2 muted">Estado actual: {{ i.status | status }}</p>
                }
                @if (i.changes.length || i.replacedProviders.length) {
                  <div class="mt-4 rounded-xl border border-violet-200 bg-violet-50/60 p-3 dark:border-violet-900 dark:bg-violet-950/30">
                    <p class="text-xs font-bold text-violet-800 dark:text-violet-300">Cambios registrados</p>
                    @for (c of i.changes; track c.id) {
                      <p class="mt-1 text-xs">
                        {{ c.type === 'Reschedule' ? 'Reprogramación' : 'Reemplazo' }} · <app-status [value]="c.status" /> ·
                        original {{ c.originalDate | fdate }} {{ c.originalStart | ftime }} con {{ c.originalProviderName }}
                        → {{ c.proposedDate | fdate }} {{ c.proposedStart | ftime }} con {{ c.newProviderName }} ({{ c.reason }})
                      </p>
                    }
                  </div>
                }
              </div>
            </details>
          } @empty {
            <app-empty icon="history" title="Sin atenciones en esta categoría" />
          }
        </div>

        <div class="card card-pad h-fit">
          <h3 class="h-section mb-5">Trazabilidad</h3>
          <app-timeline [items]="timeline()" />
        </div>
      </div>
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class HistoryPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private dt = new DateTimePipe();
  protected filters = ['Todas', 'Pendiente', 'Realizada', 'Cancelada'];
  protected filter = signal('Todas');
  protected pid = computed(() => this.auth.patientId());
  protected data = this.api.resource<History>(() => (this.pid() ? `/api/patients/${this.pid()}/history` : undefined), ['history', 'visits', 'plans']);
  protected error = computed(() => errorOf(this.data));
  protected filtered = computed(() => (this.data.value()?.items ?? []).filter((i) => this.filter() === 'Todas' || i.historyStatus === this.filter()));
  protected timeline = computed<TimelineItem[]>(() =>
    (this.data.value()?.events ?? []).slice(0, 14).map((e) => ({
      title: e.description,
      meta: `${e.actorName} · ${this.dt.transform(e.createdAt)}`,
      ...auditVisual(e.action),
    })),
  );

  count(items: HistoryItem[], f: string) {
    return f === 'Todas' ? items.length : items.filter((i) => i.historyStatus === f).length;
  }
}

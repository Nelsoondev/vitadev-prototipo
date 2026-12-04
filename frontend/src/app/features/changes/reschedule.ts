import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { Toasts } from '../../core/toast';
import { FORMAT, isoDate, parseDate } from '../../shared/format';
import { UI } from '../../shared/ui';
import { VisitDetail } from '../tracking/visit-detail';

interface Options {
  date: string;
  providerName: string;
  slots: { id: string; date: string; start: string; end: string }[];
}

/** P20 · HU15: reprogramación conservando fecha y horario originales. */
@Component({
  selector: 'app-reschedule',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule],
  template: `
    <app-error [error]="loadError()" />
    @if (visit.value(); as d) {
      <app-page-header screen="P20 · HU15" [eyebrow]="'Visita ' + d.visit.code" title="Reprogramar visita" [back]="'/coordinador/visitas/' + id()"
        subtitle="El prestador debe confirmar la nueva fecha. Hasta entonces se conserva la fecha original." />

      <div class="grid gap-5 lg:grid-cols-2">
        <div class="card card-pad">
          <p class="text-[11px] font-bold uppercase tracking-wider muted">Fecha original</p>
          <p class="mt-2 text-2xl font-extrabold">{{ d.visit.date | fdate: 'long' }}</p>
          <p class="text-lg font-semibold text-brand-700 dark:text-brand-300">{{ d.visit.start | ftime }} – {{ d.visit.end | ftime }}</p>
          <p class="mt-3 text-sm muted">{{ d.visit.activityName }}</p>
          <p class="text-sm muted">{{ d.visit.providerName }} · {{ d.patient?.fullName }}</p>
          @if (d.visit.requiresReplacement) { <p class="mt-3 text-xs font-semibold text-amber-600">Ausencia registrada: {{ d.visit.absenceReason }}</p> }
        </div>

        <div class="card card-pad">
          <p class="text-[11px] font-bold uppercase tracking-wider muted">Fecha propuesta</p>
          <app-error [error]="error()" />
          <div class="mt-3 grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label">Nueva fecha *</label>
              <input type="date" class="input" [min]="today()" [ngModel]="date()" (ngModelChange)="date.set($event); slotId.set(null)" />
            </div>
            <div>
              <label class="label">Disponibilidad de {{ d.visit.providerName }}</label>
              @if (options.isLoading()) {
                <p class="py-2 text-sm muted">Consultando…</p>
              } @else if ((options.value()?.slots ?? []).length === 0) {
                <p class="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Sin franjas libres ese día.</p>
              }
            </div>
          </div>
          <div class="mt-3 flex flex-wrap gap-2">
            @for (s of options.value()?.slots ?? []; track s.id) {
              <button class="chip" [class.on]="slotId() === s.id" (click)="slotId.set(s.id)"><app-icon name="clock" [size]="14" /> {{ s.start | ftime }}–{{ s.end | ftime }}</button>
            }
          </div>
          <label class="label mt-5">Motivo *</label>
          <textarea class="input" rows="2" [(ngModel)]="reason" placeholder="Ej.: ausencia del prestador, pedido de la familia…"></textarea>
          <div class="mt-5 flex justify-end">
            <button class="btn-primary" [disabled]="busy()" (click)="submit()"><app-icon name="calendar-clock" [size]="16" /> Proponer reprogramación</button>
          </div>
        </div>
      </div>
      <p class="mt-4 flex items-center gap-2 text-sm muted"><app-icon name="info" [size]="16" /> Si no hay disponibilidad, el sistema lo informa y mantiene la referencia a la visita original.</p>
    } @else if (!loadError()) {
      <app-spinner />
    }
  `,
})
export class ReschedulePage {
  private api = inject(Api);
  private auth = inject(Auth);
  private router = inject(Router);
  private toasts = inject(Toasts);

  readonly id = input.required<string>();
  protected visit = this.api.resource<VisitDetail>(() => `/api/visits/${this.id()}`, ['visits']);
  protected loadError = computed(() => errorOf(this.visit));
  protected today = computed(() => this.auth.catalog()?.today ?? isoDate(new Date()));
  protected date = signal('');
  protected options = this.api.resource<Options>(() => (this.date() ? `/api/visits/${this.id()}/reschedule-options?date=${this.date()}` : undefined), ['availability']);
  protected slotId = signal<string | null>(null);
  protected reason = '';
  protected busy = signal(false);
  protected error = signal<ApiError | null>(null);

  constructor() {
    effect(() => {
      const v = this.visit.value();
      if (v && !untracked(this.date)) {
        const d = parseDate(v.visit.date);
        d.setDate(d.getDate() + 2);
        if (d.getDay() === 0) d.setDate(d.getDate() + 1);
        untracked(() => this.date.set(isoDate(d)));
      }
    });
  }

  async submit() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post(`/api/visits/${this.id()}/reschedule`, { slotId: this.slotId(), date: this.date(), reason: this.reason });
      this.toasts.success('Reprogramación propuesta', 'Queda Pendiente de confirmación por el prestador.');
      await this.router.navigateByUrl('/coordinador/visitas/' + this.id());
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.busy.set(false);
    }
  }
}

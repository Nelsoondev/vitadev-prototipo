import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { VisitDetail } from './visit-detail';

/** P18 · HU12: registro de la atención por el profesional asignado. */
@Component({
  selector: 'app-care-record',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule],
  template: `
    <app-error [error]="loadError()" />
    @if (data.value(); as d) {
      <app-page-header screen="P18 · HU12" eyebrow="Registro de atención" [title]="d.visit.activityName" [back]="'/prestador/visitas/' + id()"
        [subtitle]="d.patient?.fullName + ' · ' + d.visit.address + ', ' + d.visit.district" />

      <div class="grid gap-5 lg:grid-cols-3">
        <form class="card card-pad space-y-5 lg:col-span-2" (ngSubmit)="save()">
          <app-error [error]="error()" />
          <div class="grid gap-4 sm:grid-cols-2">
            <div>
              <label class="label">Fecha y hora de la atención *</label>
              <input type="datetime-local" class="input" [class.invalid]="err('performedAt')" [(ngModel)]="f.performedAt" name="performedAt" />
              @if (err('performedAt'); as e) { <p class="field-error">{{ e }}</p> }
            </div>
            <div>
              <label class="label">Actividad realizada *</label>
              <input class="input" [class.invalid]="err('activity')" [(ngModel)]="f.activity" name="activity" />
              @if (err('activity'); as e) { <p class="field-error">{{ e }}</p> }
            </div>
          </div>
          <div>
            <label class="label">Observaciones *</label>
            <textarea class="input" rows="5" [class.invalid]="err('observations')" [(ngModel)]="f.observations" name="observations"
              placeholder="Estado del paciente, procedimiento realizado, indicaciones a la familia…"></textarea>
            @if (err('observations'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <fieldset>
            <legend class="label">Signos vitales (opcional)</legend>
            <div class="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div><span class="hint !mt-0">Presión arterial</span><input class="input mt-1" [(ngModel)]="f.bloodPressure" name="bp" placeholder="120/80" /></div>
              <div><span class="hint !mt-0">Frec. cardiaca</span><input type="number" class="input mt-1" [(ngModel)]="f.heartRate" name="hr" placeholder="lpm" /></div>
              <div><span class="hint !mt-0">Temperatura</span><input type="number" step="0.1" class="input mt-1" [(ngModel)]="f.temperature" name="t" placeholder="°C" /></div>
              <div><span class="hint !mt-0">SpO₂</span><input type="number" class="input mt-1" [(ngModel)]="f.oxygenSaturation" name="o2" placeholder="%" /></div>
            </div>
          </fieldset>
          <div class="flex justify-end gap-2 border-t border-slate-100 pt-5 dark:border-slate-800">
            <button type="button" class="btn-secondary" (click)="router.navigateByUrl('/prestador/visitas/' + id())">Cancelar</button>
            <button class="btn-primary" [disabled]="saving()"><app-icon name="clipboard-check" [size]="16" /> Registrar atención</button>
          </div>
        </form>

        <div class="card card-pad h-fit">
          <h3 class="h-section">Visita</h3>
          <dl class="mt-4 space-y-3 text-sm">
            <div><dt class="muted">Código</dt><dd class="font-semibold">{{ d.visit.code }}</dd></div>
            <div><dt class="muted">Programada</dt><dd class="font-semibold">{{ d.visit.date | fdate: 'long' }} · {{ d.visit.start | ftime }}</dd></div>
            <div><dt class="muted">Profesional asignado</dt><dd class="font-semibold">{{ d.visit.providerName }}</dd></div>
            <div><dt class="muted">Estado</dt><dd><app-status [value]="d.visit.status" /></dd></div>
            @if (d.patient?.diagnosis) { <div><dt class="muted">Motivo del alta</dt><dd>{{ d.patient?.diagnosis }}</dd></div> }
            @if (d.activity?.observations) { <div><dt class="muted">Indicaciones del plan</dt><dd>{{ d.activity?.observations }}</dd></div> }
          </dl>
          <p class="mt-5 rounded-xl bg-slate-50 p-3 text-xs muted dark:bg-slate-800/50">Al registrar, la sesión del plan pasa a <strong>Realizada</strong> y aparece en el historial del paciente. Solo el profesional asignado puede hacerlo.</p>
        </div>
      </div>
    } @else if (!loadError()) {
      <app-spinner />
    }
  `,
})
export class CareRecordPage {
  private api = inject(Api);
  private toasts = inject(Toasts);
  protected router = inject(Router);

  readonly id = input.required<string>();
  protected data = this.api.resource<VisitDetail>(() => `/api/visits/${this.id()}`, ['visits']);
  protected loadError = computed(() => errorOf(this.data));
  protected error = signal<ApiError | null>(null);
  protected saving = signal(false);
  protected f = { performedAt: '', activity: '', observations: '', bloodPressure: '', heartRate: null as number | null, temperature: null as number | null, oxygenSaturation: null as number | null };

  constructor() {
    effect(() => {
      const d = this.data.value();
      if (d && !this.f.activity)
        untracked(() => {
          this.f.activity = d.activity?.name ?? d.visit.activityName;
          this.f.performedAt = `${d.visit.date}T${d.visit.start.slice(0, 5)}`;
        });
    });
  }

  err(field: string) {
    return this.error()?.fieldErrors[field];
  }

  async save() {
    this.saving.set(true);
    this.error.set(null);
    try {
      // La hora ingresada es hora de Lima (UTC-5).
      const performedAt = this.f.performedAt ? new Date(`${this.f.performedAt}:00-05:00`).toISOString() : null;
      await this.api.post(`/api/visits/${this.id()}/care-record`, { ...this.f, performedAt, bloodPressure: this.f.bloodPressure || null });
      this.toasts.success('Atención registrada', 'La actividad quedó Realizada en el plan y el historial.');
      await this.router.navigateByUrl('/prestador/visitas/' + this.id());
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.saving.set(false);
    }
  }
}

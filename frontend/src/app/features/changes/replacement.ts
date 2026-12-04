import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Candidates } from '../../core/models';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { CandidateList } from '../coordinator/candidate-list';
import { VisitDetail } from '../tracking/visit-detail';

/** P21 · HU16: reemplazo de prestador conservando la asignación anterior. */
@Component({
  selector: 'app-replacement',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule, CandidateList],
  template: `
    <app-error [error]="loadError()" />
    @if (visit.value(); as d) {
      <app-page-header screen="P21 · HU16" [eyebrow]="'Visita ' + d.visit.code" title="Reemplazar prestador" [back]="'/coordinador/visitas/' + id()"
        subtitle="Candidatos aprobados y compatibles en la misma franja. La visita se reasigna cuando el sustituto acepta." />

      <div class="grid gap-5 lg:grid-cols-3">
        <div class="space-y-4">
          <div class="card card-pad">
            <p class="text-[11px] font-bold uppercase tracking-wider muted">Prestador ausente</p>
            <div class="mt-3 flex items-center gap-3">
              <app-avatar [name]="d.visit.providerName ?? '?'" [size]="44" />
              <div>
                <p class="font-semibold">{{ d.visit.providerName }}</p>
                <p class="text-xs muted">{{ d.visit.date | fdate }} · {{ d.visit.start | ftime }} · {{ d.visit.district }}</p>
              </div>
            </div>
            @if (d.visit.absenceReason) { <p class="mt-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">{{ d.visit.absenceReason }}</p> }
          </div>
          <div class="card card-pad">
            <label class="label">Motivo *</label>
            <textarea class="input" rows="3" [(ngModel)]="reason" [placeholder]="d.visit.absenceReason ?? 'Ej.: el prestador no podrá asistir'"></textarea>
            <app-error class="mt-3 block" [error]="error()" />
            <button class="btn-primary mt-4 w-full" [disabled]="!selection() || busy()" (click)="submit()">
              <app-icon name="swap" [size]="16" /> Proponer reemplazo
            </button>
            <p class="mt-3 text-xs muted">La asignación de {{ d.visit.providerName }} quedará registrada como “Reemplazada” en el historial.</p>
          </div>
        </div>
        <div class="lg:col-span-2">
          <h3 class="h-section mb-3">Candidatos compatibles · {{ d.visit.serviceType }} · {{ d.visit.district }}</h3>
          @if (candidates.value(); as c) {
            <app-candidate-list [data]="c" [(selection)]="selection" emptyTitle="No hay reemplazos compatibles disponibles"
              emptyText="La atención continúa pendiente sin perder el registro original. Puedes reprogramarla a otra fecha." />
          } @else {
            <app-spinner />
          }
        </div>
      </div>
    } @else if (!loadError()) {
      <app-spinner />
    }
  `,
})
export class ReplacementPage {
  private api = inject(Api);
  private router = inject(Router);
  private toasts = inject(Toasts);

  readonly id = input.required<string>();
  protected visit = this.api.resource<VisitDetail>(() => `/api/visits/${this.id()}`, ['visits']);
  protected candidates = this.api.resource<Candidates>(() => `/api/visits/${this.id()}/replacement-candidates`, ['availability']);
  protected loadError = computed(() => errorOf(this.visit));
  protected selection = signal<{ providerId: string; slotId: string; providerName: string } | null>(null);
  protected reason = '';
  protected busy = signal(false);
  protected error = signal<ApiError | null>(null);

  async submit() {
    const s = this.selection();
    if (!s) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post(`/api/visits/${this.id()}/replacement`, { providerId: s.providerId, slotId: s.slotId, reason: this.reason });
      this.toasts.success('Reemplazo propuesto', `${s.providerName} debe aceptar para que la visita quede reasignada.`);
      await this.router.navigateByUrl('/coordinador/visitas/' + this.id());
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.busy.set(false);
    }
  }
}

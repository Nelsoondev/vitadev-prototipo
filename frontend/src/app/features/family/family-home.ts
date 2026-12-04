import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { VisitSummary } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

interface PatientProfile {
  id: string;
  fullName: string;
  age: number;
  district: string;
  address: string;
  diagnosis: string | null;
  plan: { status: string; total: number; done: number; confirmedByName: string | null } | null;
}

/** P03 · Panel del familiar: solo pacientes con autorización vigente. */
@Component({
  selector: 'app-family-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P03" eyebrow="Panel del familiar" title="Acompaña el cuidado en casa"
      subtitle="Consulta el plan, solicita atenciones y revisa el historial de los pacientes que te autorizaron." />

    <div class="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      @for (p of auth.patients(); track p.id) {
        <button class="card flex items-center gap-3 p-4 text-left transition hover:-translate-y-0.5 hover:shadow-lg"
          [class.!border-brand-500]="p.id === auth.patientId()" [class.ring-4]="p.id === auth.patientId()" [class.ring-brand-500/10]="p.id === auth.patientId()"
          (click)="auth.selectPatient(p.id)">
          <app-avatar [name]="p.fullName" [size]="42" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-semibold">{{ p.fullName }}</span>
            <span class="block text-xs muted">{{ p.authorization?.relationship }} · {{ p.age }} años · {{ p.district }}</span>
          </span>
          <app-status [value]="p.authorization?.status" />
        </button>
      } @empty {
        <app-empty class="sm:col-span-3" icon="shield" title="Sin pacientes vinculados" text="Un paciente debe autorizarte para que puedas consultar su información." />
      }
    </div>

    <app-error [error]="error()" />

    @if (profile.value(); as p) {
      <div class="grid gap-5 lg:grid-cols-3">
        <div class="card card-pad lg:col-span-2 animate-fade-up">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p class="eyebrow">Paciente</p>
              <h2 class="mt-1 text-xl font-bold">{{ p.fullName }}</h2>
              <p class="text-sm muted">{{ p.address }} · {{ p.district }}</p>
              @if (p.diagnosis) { <p class="mt-2 text-sm"><span class="muted">Motivo del alta:</span>&nbsp;<span class="font-medium">{{ p.diagnosis }}</span></p> }
            </div>
            @if (p.plan) { <app-status [value]="'Plan' + p.plan.status" /> }
          </div>
          @if (p.plan; as plan) {
            <div class="mt-6">
              <div class="flex justify-between text-sm"><span class="font-semibold">Avance del plan</span><span class="muted">{{ plan.done }} de {{ plan.total }} sesiones</span></div>
              <div class="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div class="h-full rounded-full bg-gradient-to-r from-brand-500 to-emerald-400 transition-all" [style.width.%]="plan.total ? (plan.done / plan.total) * 100 : 0"></div>
              </div>
            </div>
          } @else {
            <p class="mt-5 rounded-xl bg-slate-50 p-4 text-sm muted dark:bg-slate-800/50">Todavía no existe un plan domiciliario para este paciente.</p>
          }
          <div class="mt-6 grid gap-2 sm:grid-cols-3">
            <a routerLink="/familiar/plan" class="btn-secondary"><app-icon name="clipboard" [size]="16" /> Ver plan</a>
            <a routerLink="/familiar/solicitar" class="btn-primary"><app-icon name="calendar-plus" [size]="16" /> Solicitar atención</a>
            <a routerLink="/familiar/historial" class="btn-secondary"><app-icon name="history" [size]="16" /> Historial</a>
          </div>
        </div>

        <div class="card card-pad animate-fade-up">
          <div class="flex items-center justify-between">
            <h3 class="h-section">Próximas visitas</h3>
            <a routerLink="/familiar/visitas" class="text-sm font-semibold text-brand-700 dark:text-brand-300">Ver todas</a>
          </div>
          <div class="mt-4 space-y-3">
            @for (v of upcoming(); track v.id) {
              <div class="rounded-xl border border-slate-100 p-3 dark:border-slate-800">
                <div class="flex items-center justify-between gap-2">
                  <p class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ v.date | fdate }} · {{ v.start | ftime }}</p>
                  <app-status [value]="v.status" />
                </div>
                <p class="mt-1 text-sm font-medium">{{ v.activityName }}</p>
                <p class="text-xs muted">{{ v.providerName ?? 'Por asignar' }}</p>
                @if (v.requiresReplacement) {
                  <p class="mt-2 text-xs font-semibold text-amber-600">Prestador no disponible · gestionando cambio</p>
                }
              </div>
            } @empty {
              <p class="text-sm muted">No hay visitas próximas.</p>
            }
          </div>
        </div>
      </div>
    } @else if (!error() && auth.patientId()) {
      <app-spinner />
    }
  `,
})
export class FamilyHomePage {
  protected auth = inject(Auth);
  private api = inject(Api);
  protected profile = this.api.resource<PatientProfile>(() => (this.auth.patientId() ? `/api/patients/${this.auth.patientId()}` : undefined), ['plans', 'authorizations']);
  protected visits = this.api.resource<VisitSummary[]>(
    () => (this.auth.patientId() && !this.error() ? `/api/visits?scope=upcoming&patientId=${this.auth.patientId()}` : undefined),
    ['visits'],
  );
  protected error = computed(() => errorOf(this.profile));
  protected upcoming = computed(() => (this.visits.value() ?? []).slice(0, 3));
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth, ROLE_HOME } from '../../core/auth';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

export interface PlanSessionDto {
  id: string;
  sequence: number;
  status: 'Pending' | 'Requested' | 'Scheduled' | 'Done' | 'Cancelled';
  completedAt: string | null;
  completedBy: string | null;
  visit: { id: string; code: string; date: string; start: string; providerName: string | null; status: string } | null;
  request: { id: string; code: string; status: string; preferredDate: string; preferredStart: string } | null;
}

export interface PlanDto {
  id: string;
  patientId: string;
  status: 'Draft' | 'Confirmed';
  diagnosis: string;
  notes: string;
  startDate: string | null;
  confirmedByName: string | null;
  confirmedAt: string | null;
  updatedAt: string;
  activities: {
    id: string;
    order: number;
    serviceType: string;
    name: string;
    frequency: string;
    durationMinutes: number;
    totalSessions: number;
    responsible: string;
    observations: string;
    done: number;
    sessions: PlanSessionDto[];
  }[];
}

/** P09 · HU05: consulta del plan, distinguiendo actividades Pendientes y Realizadas. */
@Component({
  selector: 'app-plan-view',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P09 · HU05" eyebrow="Plan domiciliario" title="Plan de cuidados"
      [subtitle]="auth.currentPatient()?.fullName ?? auth.me()?.displayName" />

    <app-error [error]="error()" />

    @if (data.value(); as d) {
      @if (d.plan; as plan) {
        <div class="card card-pad mb-5 animate-fade-up">
          <div class="flex flex-wrap items-start justify-between gap-4">
            <div class="min-w-0">
              <p class="text-sm muted">Diagnóstico / motivo del alta</p>
              <p class="text-lg font-bold">{{ plan.diagnosis }}</p>
              @if (plan.notes) { <p class="mt-2 max-w-2xl text-sm muted">{{ plan.notes }}</p> }
            </div>
            <div class="text-right">
              <app-status [value]="'Plan' + plan.status" />
              @if (plan.confirmedByName) {
                <p class="mt-2 flex items-center justify-end gap-1.5 text-xs muted">
                  <app-icon name="shield-check" [size]="14" class="text-emerald-600" /> {{ plan.confirmedByName }}
                </p>
                <p class="text-xs muted">{{ plan.confirmedAt | fdatetime }}</p>
              }
            </div>
          </div>
          <div class="mt-5 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span class="flex items-center gap-2"><span class="size-2.5 rounded-full bg-emerald-500"></span> Realizadas: <strong>{{ totals().done }}</strong></span>
            <span class="flex items-center gap-2"><span class="size-2.5 rounded-full bg-amber-500"></span> Pendientes: <strong>{{ totals().pending }}</strong></span>
            @if (plan.startDate) { <span class="muted">Inicio: {{ plan.startDate | fdate: 'long' }}</span> }
          </div>
        </div>

        <div class="space-y-4">
          @for (a of plan.activities; track a.id) {
            <div class="card card-pad animate-fade-up">
              <div class="flex flex-wrap items-start justify-between gap-4">
                <div class="min-w-0">
                  <span class="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-2 py-0.5 text-xs font-semibold text-brand-800 dark:bg-brand-950 dark:text-brand-200">
                    <app-icon [name]="serviceIcon(a.serviceType)" [size]="13" /> {{ a.serviceType }}
                  </span>
                  <h3 class="mt-2 text-base font-bold">{{ a.name }}</h3>
                  <p class="mt-1 text-sm muted">{{ a.frequency }} · {{ a.durationMinutes }} min por sesión · Responsable: {{ a.responsible }}</p>
                  @if (a.observations) { <p class="mt-1 text-sm muted italic">{{ a.observations }}</p> }
                </div>
                <div class="text-right">
                  <p class="text-2xl font-extrabold">{{ a.done }}<span class="text-base font-semibold muted">/{{ a.totalSessions }}</span></p>
                  <p class="text-xs muted">realizadas</p>
                </div>
              </div>

              <div class="mt-5 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                @for (s of a.sessions; track s.id) {
                  <div class="rounded-xl border p-3" [class]="s.status === 'Done' ? 'border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-700'">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-bold muted">Sesión {{ s.sequence }}</span>
                      <app-status [value]="s.status" [label]="sessionLabel(s)" />
                    </div>
                    @if (s.status === 'Done') {
                      <p class="mt-2 text-xs">{{ s.completedAt | fdatetime }}</p>
                      <p class="text-xs muted">{{ s.completedBy }}</p>
                    } @else if (s.visit) {
                      <p class="mt-2 text-xs">{{ s.visit.date | fdate }} · {{ s.visit.start | ftime }}</p>
                      <p class="text-xs muted">{{ s.visit.providerName ?? 'Por asignar' }}</p>
                    } @else if (s.request) {
                      <p class="mt-2 text-xs">Solicitada para {{ s.request.preferredDate | fdate }}</p>
                      <p class="text-xs muted">{{ s.request.status | status }}</p>
                    } @else {
                      <p class="mt-2 text-xs muted">Sin solicitar</p>
                    }
                  </div>
                }
              </div>

              @if (canRequest() && plan.status === 'Confirmed' && hasPending(a.sessions)) {
                <div class="mt-4 flex justify-end">
                  <a [routerLink]="base() + '/solicitar'" [queryParams]="{ actividad: a.id }" class="btn-primary btn-sm">
                    <app-icon name="calendar-plus" [size]="14" /> Solicitar atención
                  </a>
                </div>
              }
            </div>
          }
        </div>
      } @else {
        <app-empty icon="clipboard" title="Todavía no existe un plan domiciliario"
          text="Este paciente aún no tiene un plan registrado. El profesional tratante lo registrará y confirmará después del alta." />
      }
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class PlanViewPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  protected pid = computed(() => this.auth.patientId());
  protected data = this.api.resource<{ plan: PlanDto | null }>(() => (this.pid() ? `/api/patients/${this.pid()}/plan` : undefined), ['plans']);
  protected error = computed(() => errorOf(this.data));
  protected base = computed(() => ROLE_HOME[this.auth.role() ?? 'Family']);
  protected canRequest = computed(() => this.auth.role() === 'Patient' || this.auth.currentPatient()?.authorization?.canRequestServices !== false);
  protected totals = computed(() => {
    const sessions = this.data.value()?.plan?.activities.flatMap((a) => a.sessions) ?? [];
    const done = sessions.filter((s) => s.status === 'Done').length;
    return { done, pending: sessions.filter((s) => s.status !== 'Done' && s.status !== 'Cancelled').length };
  });

  hasPending(sessions: PlanSessionDto[]) {
    return sessions.some((s) => s.status === 'Pending');
  }

  sessionLabel(s: PlanSessionDto) {
    return s.status === 'Done' ? 'Realizada' : s.status === 'Cancelled' ? 'Cancelada' : s.status === 'Pending' ? 'Pendiente' : s.status === 'Scheduled' ? 'Programada' : 'Solicitada';
  }

  serviceIcon(s: string) {
    return ({ Enfermería: 'heart-pulse', Rehabilitación: 'activity', Medicina: 'stethoscope', Laboratorio: 'flask', Nutrición: 'heart' } as Record<string, string>)[s] ?? 'clipboard';
  }
}

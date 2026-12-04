import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth, ROLE_HOME } from '../../core/auth';
import { VisitSummary } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

interface RequestRow {
  id: string;
  code: string;
  patientId: string;
  activityName: string;
  preferredDate: string;
  preferredStart: string;
  status: string;
  requestedByName: string;
  providerName: string | null;
}

/** P17 · Próximas visitas del paciente (vista según permisos). */
@Component({
  selector: 'app-upcoming',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P17" eyebrow="Seguimiento" title="Próximas visitas" [subtitle]="auth.currentPatient()?.fullName ?? auth.me()?.displayName">
      <a [routerLink]="base() + '/solicitar'" class="btn-primary"><app-icon name="calendar-plus" [size]="16" /> Nueva solicitud</a>
    </app-page-header>

    <app-error [error]="error()" />

    @if (!error()) {
      @if (pendingRequests().length) {
        <h2 class="h-section mb-3">Solicitudes en curso</h2>
        <div class="mb-8 grid gap-3 md:grid-cols-2">
          @for (r of pendingRequests(); track r.id) {
            <div class="card flex items-center gap-4 p-4">
              <span class="grid size-11 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950 dark:text-amber-300"><app-icon name="send" /></span>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold">{{ r.activityName }}</p>
                <p class="text-xs muted">{{ r.code }} · preferencia {{ r.preferredDate | fdate }} {{ r.preferredStart | ftime }}</p>
              </div>
              <app-status [value]="r.status" />
            </div>
          }
        </div>
      }

      <h2 class="h-section mb-3">Agenda</h2>
      <div class="space-y-3">
        @for (v of visits.value() ?? []; track v.id) {
          <div class="card flex flex-col gap-4 p-4 sm:flex-row sm:items-center animate-fade-up">
            <div class="flex w-20 shrink-0 flex-col items-center rounded-2xl bg-brand-50 py-2 text-brand-800 dark:bg-brand-950 dark:text-brand-200">
              <span class="text-[11px] font-semibold uppercase">{{ month(v.date) }}</span>
              <span class="text-2xl font-extrabold leading-none">{{ day(v.date) }}</span>
              <span class="text-[11px] font-medium">{{ v.start | ftime }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{{ v.activityName }}</p>
              <p class="mt-0.5 text-sm muted">{{ v.code }} · {{ v.providerName ?? 'Prestador por asignar' }}</p>
              @if (v.requiresReplacement) {
                <p class="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-amber-600"><app-icon name="alert" [size]="13" /> El prestador no podrá asistir · el coordinador gestiona un reemplazo o reprogramación</p>
              }
              @if (v.pendingChange; as c) {
                <p class="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-sky-600">
                  <app-icon name="calendar-clock" [size]="13" />
                  {{ c.type === 'Reschedule' ? 'Reprogramación propuesta para ' + (c.proposedDate | fdate) + ' ' + (c.proposedStart | ftime) : 'Reemplazo propuesto: ' + c.newProviderName }} · pendiente de confirmación
                </p>
              }
            </div>
            <app-status [value]="v.status" />
          </div>
        } @empty {
          @if (visits.isLoading()) { <app-spinner /> } @else {
            <app-empty icon="calendar" title="No hay visitas próximas" text="Cuando un prestador acepte una solicitud, aparecerá aquí." />
          }
        }
      </div>
    }
  `,
})
export class UpcomingPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  protected pid = computed(() => this.auth.patientId());
  protected visits = this.api.resource<VisitSummary[]>(() => (this.pid() ? `/api/visits?scope=upcoming&patientId=${this.pid()}` : undefined), ['visits']);
  protected requests = this.api.resource<RequestRow[]>(() => (this.pid() && !this.error() ? '/api/requests' : undefined), ['requests']);
  protected error = computed(() => errorOf(this.visits));
  protected base = computed(() => ROLE_HOME[this.auth.role() ?? 'Family']);
  protected pendingRequests = computed(() =>
    (this.requests.value() ?? []).filter((r) => r.patientId === this.pid() && (r.status === 'PendingAssignment' || r.status === 'PendingAcceptance')),
  );

  month(d: string) {
    return new Date(d + 'T12:00:00').toLocaleDateString('es-PE', { month: 'short' }).replace('.', '');
  }
  day(d: string) {
    return Number(d.slice(8, 10));
  }
}

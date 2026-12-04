import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { Auth } from '../../core/auth';
import { VisitSummary } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { ProviderStatusBanner } from './provider-status-banner';

/** P04 · Panel del profesional/prestador. */
@Component({
  selector: 'app-provider-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink, ProviderStatusBanner],
  template: `
    <app-page-header screen="P04" eyebrow="Panel profesional" [title]="'Hola, ' + name()"
      subtitle="Tu registro, disponibilidad, visitas por responder y atenciones por registrar." />

    <app-provider-status-banner />

    <div class="mb-6 grid gap-4 sm:grid-cols-3">
      <app-stat label="Por responder" [value]="awaiting().length" icon="bell" tone="bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" hint="Visitas y cambios propuestos" />
      <app-stat label="Agenda confirmada" [value]="confirmed().length" icon="calendar" hint="Visitas por atender" />
      <app-stat label="Atenciones realizadas" [value]="done().length" icon="clipboard-check" tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" />
    </div>

    <div class="grid gap-5 lg:grid-cols-2">
      <div class="card card-pad">
        <div class="flex items-center justify-between">
          <h3 class="h-section">Requieren tu respuesta</h3>
          <a routerLink="/prestador/visitas" class="text-sm font-semibold text-brand-700 dark:text-brand-300">Ver visitas</a>
        </div>
        <div class="mt-4 space-y-3">
          @for (v of awaiting(); track v.id) {
            <a [routerLink]="['/prestador/visitas', v.id]" class="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50/50 p-3 transition hover:bg-sky-50 dark:border-sky-900 dark:bg-sky-950/30">
              <app-icon [name]="v.pendingChange ? 'calendar-clock' : 'bell'" class="text-sky-600" />
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold">{{ v.pendingChange ? (v.pendingChange.type === 'Reschedule' ? 'Reprogramación' : 'Reemplazo') + ' · ' : '' }}{{ v.activityName }}</p>
                <p class="text-xs muted">{{ v.patientName }} · {{ (v.pendingChange?.proposedDate ?? v.date) | fdate }} {{ (v.pendingChange?.proposedStart ?? v.start) | ftime }}</p>
              </div>
              <app-icon name="chevron-right" [size]="16" class="text-slate-400" />
            </a>
          } @empty {
            <p class="text-sm muted">No tienes pendientes por responder.</p>
          }
        </div>
      </div>

      <div class="card card-pad">
        <h3 class="h-section">Próximas atenciones</h3>
        <div class="mt-4 space-y-3">
          @for (v of confirmed().slice(0, 4); track v.id) {
            <a [routerLink]="['/prestador/visitas', v.id]" class="flex items-center gap-3 rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50">
              <div class="w-14 text-center">
                <p class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ v.date | fdate }}</p>
                <p class="text-sm font-bold">{{ v.start | ftime }}</p>
              </div>
              <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold">{{ v.activityName }}</p>
                <p class="text-xs muted">{{ v.patientName }} · {{ v.district }}</p>
              </div>
              <span class="btn-secondary btn-sm">Registrar</span>
            </a>
          } @empty {
            <p class="text-sm muted">Sin atenciones confirmadas.</p>
          }
        </div>
      </div>

      @if (auth.me()?.provider?.canConfirmPlans) {
        <div class="card card-pad overflow-hidden lg:col-span-2 bg-gradient-to-br from-brand-700 to-brand-900 !border-0 text-white">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p class="text-xs font-semibold uppercase tracking-wider text-brand-200">Profesional autorizado</p>
              <h3 class="mt-1 text-lg font-bold">Registra y confirma planes domiciliarios</h3>
              <p class="mt-1 text-sm text-brand-100">Tu nombre y la fecha quedarán registrados al confirmar cada plan.</p>
            </div>
            <a routerLink="/prestador/planes" class="btn bg-white text-brand-800 hover:bg-brand-50"><app-icon name="clipboard-check" [size]="16" /> Ir a planes</a>
          </div>
        </div>
      }
    </div>
  `,
})
export class ProviderHomePage {
  protected auth = inject(Auth);
  private api = inject(Api);
  protected visits = this.api.resource<VisitSummary[]>(() => '/api/visits', ['visits']);
  protected name = computed(() => this.auth.me()?.displayName.replace(/^(Lic\.|Dr\.|Tec\.)\s*/, '').split(' ')[0] ?? '');
  protected awaiting = computed(() => (this.visits.value() ?? []).filter((v) => v.awaitingMe));
  protected confirmed = computed(() => (this.visits.value() ?? []).filter((v) => v.status === 'Confirmed' && v.providerId === this.auth.me()?.providerId && !v.pendingChange));
  protected done = computed(() => (this.visits.value() ?? []).filter((v) => v.status === 'Done' && v.providerId === this.auth.me()?.providerId));
}

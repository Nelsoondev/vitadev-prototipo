import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

interface PatientProfile {
  id: string;
  fullName: string;
  documentNumber: string;
  birthDate: string;
  age: number;
  phone: string;
  address: string;
  district: string;
  diagnosis: string | null;
  plan: { id: string; status: string; confirmedByName: string | null; confirmedAt: string | null; total: number; done: number } | null;
  nextVisit: { id: string; code: string; date: string; start: string; activityName: string; providerName: string | null; status: string } | null;
}

interface Authorization {
  id: string;
  relationship: string;
  status: 'Active' | 'Revoked';
  familyMember: { fullName: string };
}

/** P02 · Panel del paciente: perfil, familiares autorizados y estado del plan. */
@Component({
  selector: 'app-patient-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P02" eyebrow="Panel del paciente" [title]="'Hola, ' + firstName()" subtitle="Tu perfil, las personas que autorizaste y el avance de tu plan de cuidados en casa." />
    <app-error [error]="error()" />

    @if (profile.value(); as p) {
      <div class="grid gap-5 lg:grid-cols-3">
        <div class="card card-pad lg:col-span-2 animate-fade-up">
          <div class="flex items-start justify-between gap-4">
            <div class="flex items-center gap-4">
              <app-avatar [name]="p.fullName" [size]="56" />
              <div>
                <h2 class="text-lg font-bold">{{ p.fullName }}</h2>
                <p class="text-sm muted">{{ p.age }} años · DNI {{ p.documentNumber }}</p>
              </div>
            </div>
            <span class="sim-badge !bg-slate-100 !text-slate-600 dark:!bg-slate-800 dark:!text-slate-300">Datos ficticios</span>
          </div>
          <dl class="mt-5 grid gap-4 text-sm sm:grid-cols-3">
            <div><dt class="muted">Teléfono</dt><dd class="font-semibold">{{ p.phone }}</dd></div>
            <div><dt class="muted">Distrito</dt><dd class="font-semibold">{{ p.district }}</dd></div>
            <div><dt class="muted">Dirección</dt><dd class="font-semibold">{{ p.address }}</dd></div>
            @if (p.diagnosis) {
              <div class="sm:col-span-3"><dt class="muted">Motivo del alta</dt><dd class="font-semibold">{{ p.diagnosis }}</dd></div>
            }
          </dl>
        </div>

        <div class="card card-pad animate-fade-up">
          <div class="flex items-center justify-between">
            <h3 class="h-section">Plan de cuidados</h3>
            @if (p.plan) { <app-status [value]="'Plan' + p.plan.status" /> }
          </div>
          @if (p.plan; as plan) {
            <div class="mt-5 flex items-center gap-4">
              <div class="relative size-20">
                <svg viewBox="0 0 36 36" class="size-20 -rotate-90">
                  <circle cx="18" cy="18" r="15.5" fill="none" class="stroke-slate-100 dark:stroke-slate-800" stroke-width="4" />
                  <circle cx="18" cy="18" r="15.5" fill="none" class="stroke-brand-600" stroke-width="4" stroke-linecap="round"
                    [attr.stroke-dasharray]="(plan.total ? (plan.done / plan.total) * 97.4 : 0) + ' 97.4'" />
                </svg>
                <span class="absolute inset-0 grid place-items-center text-sm font-bold">{{ plan.done }}/{{ plan.total }}</span>
              </div>
              <div class="text-sm">
                <p class="font-semibold">Sesiones realizadas</p>
                @if (plan.confirmedByName) {
                  <p class="mt-1 text-xs muted">Confirmado por {{ plan.confirmedByName }} · {{ plan.confirmedAt | fdatetime }}</p>
                }
              </div>
            </div>
            <a routerLink="/paciente/plan" class="btn-secondary btn-sm mt-5 w-full">Ver plan completo</a>
          } @else {
            <p class="mt-4 text-sm muted">Aún no tienes un plan domiciliario registrado. Lo registrará tu profesional tratante.</p>
          }
        </div>

        <div class="card card-pad lg:col-span-2 animate-fade-up">
          <div class="flex items-center justify-between">
            <h3 class="h-section">Familiares autorizados</h3>
            <a routerLink="/paciente/autorizaciones" class="btn-primary btn-sm"><app-icon name="user-plus" [size]="14" /> Gestionar</a>
          </div>
          <div class="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            @for (a of auths.value() ?? []; track a.id) {
              <div class="flex items-center gap-3 py-3">
                <app-avatar [name]="a.familyMember.fullName" [size]="34" />
                <div class="min-w-0 flex-1">
                  <p class="truncate text-sm font-semibold">{{ a.familyMember.fullName }}</p>
                  <p class="text-xs muted">{{ a.relationship }}</p>
                </div>
                <app-status [value]="a.status" />
              </div>
            } @empty {
              <p class="py-4 text-sm muted">Todavía no autorizaste a ningún familiar.</p>
            }
          </div>
        </div>

        <div class="card card-pad animate-fade-up">
          <h3 class="h-section">Próxima visita</h3>
          @if (p.nextVisit; as v) {
            <div class="mt-4 rounded-2xl bg-brand-50 p-4 dark:bg-brand-950/50">
              <p class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ v.date | fdate: 'long' }} · {{ v.start | ftime }}</p>
              <p class="mt-1 text-sm font-semibold">{{ v.activityName }}</p>
              <p class="mt-1 text-xs muted">{{ v.providerName }}</p>
              <app-status class="mt-3" [value]="v.status" />
            </div>
          } @else {
            <p class="mt-4 text-sm muted">No hay visitas programadas.</p>
          }
          <a routerLink="/paciente/visitas" class="btn-ghost btn-sm mt-4 w-full">Ver todas</a>
        </div>
      </div>
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class PatientHomePage {
  private api = inject(Api);
  private auth = inject(Auth);
  protected id = computed(() => this.auth.me()?.patientId);
  protected profile = this.api.resource<PatientProfile>(() => (this.id() ? `/api/patients/${this.id()}` : undefined), ['plans', 'visits', 'patients']);
  protected auths = this.api.resource<Authorization[]>(() => (this.id() ? `/api/patients/${this.id()}/authorizations` : undefined), ['authorizations']);
  protected error = computed(() => errorOf(this.profile));
  protected firstName = computed(() => this.auth.me()?.displayName.split(' ')[0] ?? '');
}

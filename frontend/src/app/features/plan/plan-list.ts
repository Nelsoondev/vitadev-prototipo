import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { PatientOption } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

/** P08 · Selección de paciente para registrar/confirmar su plan. */
@Component({
  selector: 'app-plan-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P08 · HU04" eyebrow="Planes domiciliarios" title="Planes de cuidado"
      subtitle="Selecciona un paciente para registrar su plan. Solo un profesional autorizado puede confirmarlo." />

    @if (!auth.me()?.provider?.canConfirmPlans) {
      <div class="mb-5 flex gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 text-sm dark:border-slate-700 dark:bg-slate-800/50">
        <app-icon name="lock" class="text-slate-500" />
        <p>Tu perfil no cuenta con la autorización profesional para confirmar planes clínicos. Solo ves pacientes de visitas asignadas a ti.</p>
      </div>
    }
    <app-error [error]="error()" />

    <div class="grid gap-3 md:grid-cols-2">
      @for (p of patients.value() ?? []; track p.id) {
        <a [routerLink]="['/prestador/planes', p.id]" class="card flex items-center gap-4 p-4 transition hover:-translate-y-0.5 hover:shadow-lg">
          <app-avatar [name]="p.fullName" [size]="44" />
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ p.fullName }}</p>
            <p class="text-xs muted">{{ p.age }} años · {{ p.district }}</p>
          </div>
          @if (p.planStatus) {
            <app-status [value]="'Plan' + p.planStatus" />
          } @else {
            <span class="rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">Sin plan</span>
          }
          <app-icon name="chevron-right" [size]="16" class="text-slate-400" />
        </a>
      } @empty {
        @if (patients.isLoading()) { <app-spinner class="md:col-span-2" /> } @else {
          <app-empty class="md:col-span-2" icon="users" title="Sin pacientes disponibles" />
        }
      }
    </div>
  `,
})
export class PlanListPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  protected patients = this.api.resource<PatientOption[]>(() => '/api/patients', ['plans', 'patients']);
  protected error = computed(() => errorOf(this.patients));
}

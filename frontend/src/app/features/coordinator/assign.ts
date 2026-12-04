import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Candidates } from '../../core/models';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { CandidateList } from './candidate-list';

interface RequestDetail {
  id: string;
  code: string;
  patientName: string;
  serviceType: string;
  activityName: string;
  district: string;
  address: string;
  preferredDate: string;
  preferredStart: string;
  status: string;
  requestedByName: string;
  notes: string;
  assignments: { providerName: string; status: string; reason: string | null; createdAt: string }[];
}

/** P15 · HU10: asignar un prestador aprobado, compatible y disponible. */
@Component({
  selector: 'app-assign',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, CandidateList],
  template: `
    <app-error [error]="error()" />
    @if (req.value(); as r) {
      <app-page-header screen="P15 · HU10" [eyebrow]="'Solicitud ' + r.code" title="Asignar prestador" back="/coordinador/solicitudes">
        <button class="btn-primary" [disabled]="!selection() || busy() || r.status !== 'PendingAssignment'" (click)="assign()">
          <app-icon name="user-check" [size]="16" /> Asignar prestador
        </button>
      </app-page-header>

      <div class="grid gap-5 lg:grid-cols-3">
        <div class="card card-pad h-fit">
          <div class="flex items-center justify-between"><h3 class="h-section">Solicitud</h3><app-status [value]="r.status" /></div>
          <dl class="mt-4 space-y-3 text-sm">
            <div><dt class="muted">Paciente</dt><dd class="font-semibold">{{ r.patientName }}</dd></div>
            <div><dt class="muted">Actividad</dt><dd class="font-semibold">{{ r.activityName }}</dd></div>
            <div><dt class="muted">Servicio</dt><dd class="font-semibold">{{ r.serviceType }}</dd></div>
            <div><dt class="muted">Domicilio</dt><dd>{{ r.address }} · {{ r.district }}</dd></div>
            <div><dt class="muted">Preferencia</dt><dd class="font-semibold">{{ r.preferredDate | fdate: 'long' }} · {{ r.preferredStart | ftime }}</dd></div>
            <div><dt class="muted">Solicitada por</dt><dd>{{ r.requestedByName }}</dd></div>
            @if (r.notes) { <div><dt class="muted">Indicaciones</dt><dd>{{ r.notes }}</dd></div> }
          </dl>
          @if (r.assignments.length) {
            <h4 class="mt-5 text-sm font-bold">Asignaciones anteriores</h4>
            <ul class="mt-2 space-y-2 text-xs">
              @for (a of r.assignments; track $index) {
                <li class="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/50">{{ a.providerName }} · <app-status [value]="a.status" /> @if (a.reason) { <span class="muted">· {{ a.reason }}</span> }</li>
              }
            </ul>
          }
        </div>

        <div class="lg:col-span-2">
          <h3 class="h-section mb-3">Prestadores elegibles para el {{ r.preferredDate | fdate }}</h3>
          @if (candidates.value(); as c) {
            <app-candidate-list [data]="c" [(selection)]="selection"
              emptyText="La solicitud permanece Pendiente de asignación. Puedes coordinar otra fecha con la familia o esperar nueva disponibilidad." />
          } @else {
            <app-spinner />
          }
        </div>
      </div>
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class AssignPage {
  private api = inject(Api);
  private router = inject(Router);
  private toasts = inject(Toasts);

  readonly id = input.required<string>();
  protected req = this.api.resource<RequestDetail>(() => `/api/requests/${this.id()}`, ['requests']);
  protected candidates = this.api.resource<Candidates>(() => `/api/requests/${this.id()}/candidates`, ['availability', 'providers']);
  protected error = computed(() => errorOf(this.req));
  protected selection = signal<{ providerId: string; slotId: string; providerName: string } | null>(null);
  protected busy = signal(false);

  async assign() {
    const s = this.selection();
    if (!s) return;
    this.busy.set(true);
    try {
      await this.api.post(`/api/requests/${this.id()}/assign`, { providerId: s.providerId, slotId: s.slotId });
      this.toasts.success('Prestador asignado', `${s.providerName} debe aceptar la visita. Estado: Pendiente de aceptación.`);
      await this.router.navigateByUrl('/coordinador/solicitudes');
    } catch (e) {
      this.toasts.error((e as ApiError).message);
      this.candidates.reload();
    } finally {
      this.busy.set(false);
    }
  }
}

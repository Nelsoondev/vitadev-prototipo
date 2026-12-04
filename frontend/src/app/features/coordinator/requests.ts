import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

export interface RequestRow {
  id: string;
  code: string;
  patientId: string;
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
  createdAt: string;
  visitId: string | null;
  providerName: string | null;
  rejections: number;
}

/** P14 · HU10: bandeja de solicitudes con filtro por estado. */
@Component({
  selector: 'app-requests',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P14 · HU10" eyebrow="Programación" title="Solicitudes de atención"
      subtitle="Asigna cada solicitud a un prestador aprobado, compatible y disponible." />

    <div class="mb-5 flex flex-wrap gap-2">
      @for (f of filters; track f.key) {
        <button class="chip" [class.on]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }} <span class="text-xs opacity-60">{{ count(f.key) }}</span></button>
      }
    </div>

    <div class="card overflow-hidden">
      <div class="overflow-x-auto">
        <table class="table min-w-[820px]">
          <thead class="bg-slate-50/80 dark:bg-slate-800/40">
            <tr><th>Solicitud</th><th>Paciente</th><th>Servicio</th><th>Distrito</th><th>Preferencia</th><th>Estado</th><th></th></tr>
          </thead>
          <tbody>
            @for (r of visible(); track r.id) {
              <tr>
                <td>
                  <p class="font-mono text-xs font-semibold">{{ r.code }}</p>
                  <p class="text-xs muted">{{ r.createdAt | ago }}</p>
                </td>
                <td>
                  <p class="font-medium">{{ r.patientName }}</p>
                  <p class="text-xs muted">por {{ r.requestedByName }}</p>
                </td>
                <td>
                  <p class="font-medium">{{ r.serviceType }}</p>
                  <p class="max-w-56 truncate text-xs muted" [title]="r.activityName">{{ r.activityName }}</p>
                </td>
                <td>{{ r.district }}</td>
                <td class="whitespace-nowrap">{{ r.preferredDate | fdate }} · {{ r.preferredStart | ftime }}</td>
                <td>
                  <app-status [value]="r.status" />
                  @if (r.rejections > 0 && r.status === 'PendingAssignment') { <p class="mt-1 text-[11px] font-semibold text-rose-600">Rechazada {{ r.rejections }}× · reasignar</p> }
                  @if (r.providerName && r.status !== 'PendingAssignment') { <p class="mt-1 text-[11px] muted">{{ r.providerName }}</p> }
                </td>
                <td class="text-right">
                  @if (r.status === 'PendingAssignment') {
                    <a [routerLink]="['/coordinador/solicitudes', r.id]" class="btn-primary btn-sm">Asignar</a>
                  } @else if (r.visitId) {
                    <a [routerLink]="['/coordinador/visitas', r.visitId]" class="btn-ghost btn-sm">Ver visita</a>
                  }
                </td>
              </tr>
            } @empty {
              <tr><td colspan="7" class="py-12 text-center muted">{{ list.isLoading() ? 'Cargando…' : 'No hay solicitudes en este filtro.' }}</td></tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class RequestsPage {
  private api = inject(Api);
  protected filters = [
    { key: 'PendingAssignment', label: 'Pendientes de asignación' },
    { key: 'PendingAcceptance', label: 'Pendientes de aceptación' },
    { key: 'Confirmed', label: 'Confirmadas' },
    { key: 'all', label: 'Todas' },
  ];
  protected filter = signal('PendingAssignment');
  protected list = this.api.resource<RequestRow[]>(() => '/api/requests', ['requests']);
  protected visible = computed(() => (this.list.value() ?? []).filter((r) => this.filter() === 'all' || r.status === this.filter()));
  count(f: string) {
    return (this.list.value() ?? []).filter((r) => f === 'all' || r.status === f).length;
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { VisitSummary } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

/** P17 (vista coordinador) · acceso a reprogramación (P20) y reemplazo (P21). */
@Component({
  selector: 'app-coordinator-visits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P17 · P20 · P21" eyebrow="Seguimiento" title="Visitas y cambios"
      subtitle="Simula una ausencia, reprograma o reemplaza al prestador conservando la trazabilidad de la visita original." />

    <div class="mb-5 flex flex-wrap gap-2">
      @for (f of filters; track f.key) {
        <button class="chip" [class.on]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }} <span class="text-xs opacity-60">{{ count(f.key) }}</span></button>
      }
    </div>

    <div class="space-y-3">
      @for (v of visible(); track v.id) {
        <a [routerLink]="['/coordinador/visitas', v.id]" class="card flex flex-col gap-3 p-4 transition hover:shadow-lg sm:flex-row sm:items-center animate-fade-up"
          [class.!border-amber-300]="v.requiresReplacement" [class.!border-sky-300]="!!v.pendingChange">
          <div class="w-28 shrink-0">
            <p class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ v.date | fdate }}</p>
            <p class="text-lg font-extrabold">{{ v.start | ftime }}</p>
            <p class="font-mono text-[11px] muted">{{ v.code }}</p>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate font-semibold">{{ v.activityName }}</p>
            <p class="text-sm muted">{{ v.patientName }} · {{ v.district }} · {{ v.providerName ?? 'Sin prestador' }}</p>
            @if (v.requiresReplacement) { <p class="mt-1 text-xs font-semibold text-amber-600">Ausencia registrada · requiere reemplazo o reprogramación</p> }
            @if (v.pendingChange; as c) { <p class="mt-1 text-xs font-semibold text-sky-600">{{ c.type === 'Reschedule' ? 'Reprogramación' : 'Reemplazo con ' + c.newProviderName }} pendiente de confirmación</p> }
          </div>
          <app-status [value]="v.status" />
          <app-icon name="chevron-right" [size]="16" class="hidden text-slate-400 sm:block" />
        </a>
      } @empty {
        @if (list.isLoading()) { <app-spinner /> } @else { <app-empty icon="calendar" title="No hay visitas en este filtro" /> }
      }
    </div>
  `,
})
export class CoordinatorVisitsPage {
  private api = inject(Api);
  protected filters = [
    { key: 'attention', label: 'Requieren atención' },
    { key: 'Confirmed', label: 'Confirmadas' },
    { key: 'PendingAcceptance', label: 'Pendientes de aceptación' },
    { key: 'Done', label: 'Realizadas' },
    { key: 'all', label: 'Todas' },
  ];
  protected filter = signal('Confirmed');
  protected list = this.api.resource<VisitSummary[]>(() => '/api/visits', ['visits']);
  protected visible = computed(() => (this.list.value() ?? []).filter((v) => this.match(v, this.filter())));

  private match(v: VisitSummary, f: string) {
    if (f === 'all') return true;
    if (f === 'attention') return v.requiresReplacement || !!v.pendingChange;
    return v.status === f;
  }
  count(f: string) {
    return (this.list.value() ?? []).filter((v) => this.match(v, f)).length;
  }
}

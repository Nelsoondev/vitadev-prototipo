import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { Candidates } from '../../core/models';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

/** Lista de candidatos elegibles (con franjas) y no elegibles con su motivo. Usada en P15 y P21. */
@Component({
  selector: 'app-candidate-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT],
  template: `
    @if (data(); as c) {
      <div class="space-y-3">
        @for (p of c.eligible; track p.id) {
          <div class="card p-4 transition" [class.!border-brand-500]="selection()?.providerId === p.id" [class.ring-4]="selection()?.providerId === p.id" [class.ring-brand-500/10]="selection()?.providerId === p.id">
            <div class="flex flex-wrap items-center gap-3">
              <app-avatar [name]="p.fullName" [size]="42" />
              <div class="min-w-0 flex-1">
                <p class="font-semibold">{{ p.fullName }}</p>
                <p class="text-xs muted">{{ p.specialty }} · tarifa {{ p.visitFee | money }}</p>
              </div>
              <div class="flex flex-wrap gap-1.5">
                <span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><app-icon name="check" [size]="11" /> Aprobado</span>
                <span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><app-icon name="check" [size]="11" /> {{ c.service }}</span>
                <span class="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300"><app-icon name="check" [size]="11" /> {{ c.district }}</span>
                @if (p.matchesPreferred) {
                  <span class="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-brand-300"><app-icon name="sparkles" [size]="11" /> Horario preferido</span>
                }
              </div>
            </div>
            <div class="mt-3 flex flex-wrap gap-2">
              @for (s of p.slots; track s.id) {
                <button class="chip" [class.on]="selection()?.slotId === s.id" (click)="selection.set({ providerId: p.id, slotId: s.id, providerName: p.fullName })">
                  <app-icon name="clock" [size]="14" /> {{ s.start | ftime }}–{{ s.end | ftime }}
                  @if (s.preferred) { <span class="size-1.5 rounded-full bg-brand-500"></span> }
                </button>
              }
            </div>
          </div>
        } @empty {
          <div class="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <app-icon name="alert" class="text-amber-600" />
            <div>
              <p class="font-semibold">{{ emptyTitle() }}</p>
              <p>{{ emptyText() }}</p>
            </div>
          </div>
        }

        @if (c.ineligible.length) {
          <details class="rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <summary class="cursor-pointer text-sm font-semibold muted">No elegibles ({{ c.ineligible.length }})</summary>
            <ul class="mt-3 space-y-2">
              @for (i of c.ineligible; track i.id) {
                <li class="flex items-center gap-3 text-sm">
                  <app-avatar [name]="i.fullName" [size]="28" />
                  <span class="flex-1">{{ i.fullName }}</span>
                  <span class="text-xs font-medium text-rose-600">{{ i.reason }}</span>
                </li>
              }
            </ul>
          </details>
        }
      </div>
    }
  `,
})
export class CandidateList {
  readonly data = input<Candidates | undefined>();
  readonly selection = model<{ providerId: string; slotId: string; providerName: string } | null>(null);
  readonly emptyTitle = input('No hay prestadores compatibles disponibles');
  readonly emptyText = input('');
}

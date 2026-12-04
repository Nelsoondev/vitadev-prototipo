import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, ApiError } from '../../core/api';
import { Auth } from '../../core/auth';
import { VisitSummary } from '../../core/models';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

/** P16 · P17 · HU11: visitas del prestador; aceptar o rechazar con motivo. */
@Component({
  selector: 'app-provider-visits',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink, FormsModule],
  template: `
    <app-page-header screen="P16 · P17 · HU11" eyebrow="Mis visitas" title="Visitas asignadas"
      subtitle="Acepta o rechaza las visitas propuestas por el coordinador. Al aceptar, la franja queda ocupada en tu disponibilidad." />

    <div class="mb-5 flex flex-wrap gap-2">
      @for (t of tabs; track t.key) {
        <button class="chip" [class.on]="tab() === t.key" (click)="tab.set(t.key)">{{ t.label }} <span class="text-xs opacity-60">{{ groups()[t.key].length }}</span></button>
      }
    </div>

    <div class="space-y-3">
      @for (v of groups()[tab()]; track v.id) {
        <div class="card p-4 sm:p-5 animate-fade-up" [class.!border-sky-300]="v.awaitingMe">
          <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div class="flex w-full shrink-0 items-center gap-3 sm:w-28 sm:flex-col sm:items-start">
              <span class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ (v.pendingChange?.proposedDate ?? v.date) | fdate }}</span>
              <span class="text-xl font-extrabold">{{ (v.pendingChange?.proposedStart ?? v.start) | ftime }}</span>
            </div>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <app-status [value]="v.status" />
                @if (v.pendingChange; as c) {
                  <span class="rounded-full bg-violet-100 px-2.5 py-0.5 text-xs font-semibold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                    {{ c.type === 'Reschedule' ? 'Reprogramación propuesta' : (c.newProviderId === auth.me()?.providerId ? 'Te proponen como reemplazo' : 'Reemplazo en curso') }}
                  </span>
                }
                <span class="font-mono text-xs muted">{{ v.code }}</span>
              </div>
              <p class="mt-2 font-semibold">{{ v.activityName }}</p>
              <p class="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm muted">
                <span class="inline-flex items-center gap-1"><app-icon name="user" [size]="14" /> {{ v.patientName }}</span>
                <span class="inline-flex items-center gap-1"><app-icon name="map-pin" [size]="14" /> {{ v.address }}, {{ v.district }}</span>
              </p>
              @if (v.pendingChange; as c) {
                <p class="mt-2 text-xs muted">Original: {{ c.originalDate | fdate }} {{ c.originalStart | ftime }} · {{ c.originalProviderName }} — Motivo: {{ c.reason }}</p>
              }
            </div>
            <div class="flex shrink-0 flex-wrap gap-2 sm:flex-col">
              @if (v.awaitingMe) {
                @if (v.pendingChange; as c) {
                  <button class="btn-primary btn-sm" [disabled]="busy()" (click)="acceptChange(c.id)"><app-icon name="check" [size]="14" /> Aceptar cambio</button>
                  <button class="btn-secondary btn-sm" (click)="rejecting.set({ kind: 'change', id: c.id })">Rechazar</button>
                } @else {
                  <button class="btn-primary btn-sm" [disabled]="busy()" (click)="accept(v)"><app-icon name="check" [size]="14" /> Aceptar</button>
                  <button class="btn-secondary btn-sm" (click)="rejecting.set({ kind: 'visit', id: v.id })">Rechazar</button>
                }
              } @else if (v.status === 'Confirmed' && v.providerId === auth.me()?.providerId) {
                <a [routerLink]="['/prestador/visitas', v.id, 'atencion']" class="btn-primary btn-sm"><app-icon name="clipboard-check" [size]="14" /> Registrar atención</a>
              }
              <a [routerLink]="['/prestador/visitas', v.id]" class="btn-ghost btn-sm">Detalle</a>
            </div>
          </div>
        </div>
      } @empty {
        @if (visits.isLoading()) { <app-spinner /> } @else {
          <app-empty icon="calendar" title="Nada por aquí" text="No hay visitas en esta sección." />
        }
      }
    </div>

    <app-modal [open]="!!rejecting()" (closed)="rejecting.set(null)" title="Rechazar" subtitle="El motivo es obligatorio. La solicitud vuelve al coordinador para una nueva asignación.">
      <app-error [error]="error()" />
      <label class="label mt-2">Motivo *</label>
      <textarea class="input" rows="3" [(ngModel)]="reason" placeholder="Ej.: cruce con otra atención, fuera de mi ruta…"></textarea>
      <div class="mt-5 flex justify-end gap-2">
        <button class="btn-secondary" (click)="rejecting.set(null)">Cancelar</button>
        <button class="btn-danger" [disabled]="busy()" (click)="reject()">Rechazar</button>
      </div>
    </app-modal>
  `,
})
export class ProviderVisitsPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private toasts = inject(Toasts);

  protected tabs = [
    { key: 'awaiting', label: 'Por responder' },
    { key: 'agenda', label: 'Agenda' },
    { key: 'done', label: 'Realizadas' },
    { key: 'other', label: 'Reasignadas' },
  ] as const;
  protected tab = signal<'awaiting' | 'agenda' | 'done' | 'other'>('awaiting');
  protected visits = this.api.resource<VisitSummary[]>(() => '/api/visits', ['visits']);
  protected busy = signal(false);
  protected rejecting = signal<{ kind: 'visit' | 'change'; id: string } | null>(null);
  protected reason = '';
  protected error = signal<ApiError | null>(null);

  protected groups = computed(() => {
    const me = this.auth.me()?.providerId;
    const all = this.visits.value() ?? [];
    return {
      awaiting: all.filter((v) => v.awaitingMe),
      agenda: all.filter((v) => !v.awaitingMe && v.providerId === me && v.status === 'Confirmed'),
      done: all.filter((v) => v.providerId === me && v.status === 'Done').reverse(),
      other: all.filter((v) => !v.awaitingMe && v.providerId !== me),
    };
  });

  async accept(v: VisitSummary) {
    await this.run(() => this.api.post(`/api/visits/${v.id}/accept`), 'Visita aceptada', 'La franja quedó ocupada en tu disponibilidad.');
  }

  async acceptChange(id: string) {
    await this.run(() => this.api.post(`/api/changes/${id}/accept`), 'Cambio confirmado', 'La visita se actualizó conservando el historial original.');
  }

  async reject() {
    const r = this.rejecting();
    if (!r) return;
    this.error.set(null);
    const path = r.kind === 'visit' ? `/api/visits/${r.id}/reject` : `/api/changes/${r.id}/reject`;
    const ok = await this.run(() => this.api.post(path, { reason: this.reason }), 'Rechazo registrado', 'El coordinador fue notificado.', true);
    if (ok) {
      this.rejecting.set(null);
      this.reason = '';
    }
  }

  private async run(fn: () => Promise<unknown>, title: string, body: string, inModal = false) {
    this.busy.set(true);
    try {
      await fn();
      this.toasts.success(title, body);
      this.visits.reload();
      return true;
    } catch (e) {
      if (inModal) this.error.set(e as ApiError);
      else this.toasts.error((e as ApiError).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }
}

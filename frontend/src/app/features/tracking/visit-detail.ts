import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth, ROLE_HOME } from '../../core/auth';
import { VisitChange, VisitSummary } from '../../core/models';
import { Toasts } from '../../core/toast';
import { DateTimePipe, FORMAT } from '../../shared/format';
import { auditVisual, TimelineItem, UI } from '../../shared/ui';

export interface VisitDetail {
  visit: VisitSummary;
  patient: { id: string; fullName: string; address: string; district: string; phone: string; diagnosis: string | null } | null;
  activity: { name: string; durationMinutes: number; observations: string; frequency: string } | null;
  assignments: { id: string; providerName: string; kind: string; status: string; reason: string | null; date: string; start: string; createdAt: string; respondedAt: string | null }[];
  changes: VisitChange[];
  careRecord: { performedAt: string; activity: string; observations: string; providerName: string; bloodPressure: string | null; heartRate: number | null; temperature: number | null; oxygenSaturation: number | null } | null;
  timeline: { id: string; action: string; description: string; actorName: string; actorRole: string; createdAt: string }[];
}

/** Detalle de visita con trazabilidad completa (prestador y coordinador). */
@Component({
  selector: 'app-visit-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink, FormsModule],
  template: `
    <app-error [error]="error()" />
    @if (data.value(); as d) {
      <app-page-header [screen]="isCoordinator() ? 'P17 · P20 · P21' : 'P16 · P18'" [eyebrow]="'Visita ' + d.visit.code" [title]="d.visit.activityName" [back]="base() + '/visitas'">
        @if (isCoordinator() && d.visit.status === 'Confirmed' && !d.visit.pendingChange) {
          @if (!d.visit.requiresReplacement) {
            <button class="btn-secondary" (click)="absenceOpen.set(true)"><app-icon name="user-x" [size]="16" /> Simular ausencia</button>
          }
          <a [routerLink]="[base(), 'visitas', d.visit.id, 'reprogramar']" class="btn-secondary"><app-icon name="calendar-clock" [size]="16" /> Reprogramar</a>
          <a [routerLink]="[base(), 'visitas', d.visit.id, 'reemplazar']" class="btn-primary"><app-icon name="swap" [size]="16" /> Buscar reemplazo</a>
        }
        @if (!isCoordinator() && d.visit.status === 'Confirmed' && d.visit.providerId === auth.me()?.providerId && !d.visit.pendingChange) {
          <a [routerLink]="['/prestador/visitas', d.visit.id, 'atencion']" class="btn-primary"><app-icon name="clipboard-check" [size]="16" /> Registrar atención</a>
        }
        @if (d.visit.awaitingMe && !d.visit.pendingChange) {
          <button class="btn-primary" (click)="act('/api/visits/' + d.visit.id + '/accept', 'Visita aceptada')"><app-icon name="check" [size]="16" /> Aceptar</button>
        }
        @if (d.visit.awaitingMe && d.visit.pendingChange) {
          <button class="btn-primary" (click)="act('/api/changes/' + d.visit.pendingChange.id + '/accept', 'Cambio confirmado')"><app-icon name="check" [size]="16" /> Aceptar cambio</button>
        }
      </app-page-header>

      @if (d.visit.requiresReplacement) {
        <div class="mb-5 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <app-icon name="user-x" class="text-amber-600" />
          <div><p class="font-semibold">Ausencia registrada de {{ d.visit.providerName }}</p><p>{{ d.visit.absenceReason }} · La visita conserva su registro original hasta confirmar un reemplazo o reprogramación.</p></div>
        </div>
      }
      @if (d.visit.pendingChange; as c) {
        <div class="mb-5 flex gap-3 rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-900 dark:border-sky-900 dark:bg-sky-950/40 dark:text-sky-200">
          <app-icon name="calendar-clock" class="text-sky-600" />
          <div>
            <p class="font-semibold">{{ c.type === 'Reschedule' ? 'Reprogramación' : 'Reemplazo' }} pendiente de confirmación</p>
            <p>{{ c.originalDate | fdate }} {{ c.originalStart | ftime }} · {{ c.originalProviderName }} → {{ c.proposedDate | fdate }} {{ c.proposedStart | ftime }} · {{ c.newProviderName }}</p>
          </div>
        </div>
      }

      <div class="grid gap-5 lg:grid-cols-3">
        <div class="space-y-5 lg:col-span-2">
          <div class="card card-pad">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <h3 class="h-section">Datos de la visita</h3>
              <app-status [value]="d.visit.status" />
            </div>
            <dl class="mt-4 grid gap-4 text-sm sm:grid-cols-2">
              <div><dt class="muted">Fecha y hora</dt><dd class="font-semibold">{{ d.visit.date | fdate: 'long' }} · {{ d.visit.start | ftime }}–{{ d.visit.end | ftime }}</dd></div>
              <div><dt class="muted">Prestador</dt><dd class="font-semibold">{{ d.visit.providerName ?? 'Por asignar' }}</dd></div>
              <div><dt class="muted">Paciente</dt><dd class="font-semibold">{{ d.patient?.fullName }}</dd></div>
              <div><dt class="muted">Domicilio</dt><dd class="font-semibold">{{ d.visit.address }} · {{ d.visit.district }}</dd></div>
              @if (d.activity) {
                <div><dt class="muted">Duración</dt><dd class="font-semibold">{{ d.activity.durationMinutes }} min · {{ d.activity.frequency }}</dd></div>
                <div><dt class="muted">Indicaciones del plan</dt><dd>{{ d.activity.observations || '—' }}</dd></div>
              }
            </dl>
          </div>

          @if (d.careRecord; as r) {
            <div class="card card-pad border-emerald-200 dark:border-emerald-900">
              <div class="flex items-center gap-2"><app-icon name="clipboard-check" class="text-emerald-600" /><h3 class="h-section">Atención registrada</h3></div>
              <p class="mt-2 text-sm muted">{{ r.providerName }} · {{ r.performedAt | fdatetime }}</p>
              <p class="mt-3 text-sm">{{ r.observations }}</p>
            </div>
          }

          <div class="card card-pad">
            <h3 class="h-section">Historial de asignaciones</h3>
            <div class="mt-4 overflow-x-auto">
              <table class="table">
                <thead><tr><th>Prestador</th><th>Tipo</th><th>Franja</th><th>Estado</th><th>Motivo</th></tr></thead>
                <tbody>
                  @for (a of d.assignments; track a.id) {
                    <tr>
                      <td class="font-medium">{{ a.providerName }}</td>
                      <td class="text-xs">{{ a.kind === 'Replacement' ? 'Reemplazo' : 'Inicial' }}</td>
                      <td class="text-xs">{{ a.date | fdate }} {{ a.start | ftime }}</td>
                      <td><app-status [value]="a.status" /></td>
                      <td class="text-xs muted">{{ a.reason ?? '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>

          @if (d.changes.length) {
            <div class="card card-pad">
              <h3 class="h-section">Cambios de la visita</h3>
              <div class="mt-4 space-y-3">
                @for (c of d.changes; track c.id) {
                  <div class="grid gap-3 rounded-2xl border border-slate-100 p-4 sm:grid-cols-[1fr_auto_1fr] sm:items-center dark:border-slate-800">
                    <div>
                      <p class="text-[11px] font-bold uppercase tracking-wide muted">Original</p>
                      <p class="text-sm font-semibold">{{ c.originalDate | fdate }} · {{ c.originalStart | ftime }}</p>
                      <p class="text-xs muted">{{ c.originalProviderName }}</p>
                    </div>
                    <app-icon name="arrow-right" class="hidden text-slate-300 sm:block" />
                    <div>
                      <p class="text-[11px] font-bold uppercase tracking-wide muted">{{ c.type === 'Reschedule' ? 'Reprogramada' : 'Reemplazo' }}</p>
                      <p class="text-sm font-semibold">{{ c.proposedDate | fdate }} · {{ c.proposedStart | ftime }}</p>
                      <p class="text-xs muted">{{ c.newProviderName }}</p>
                    </div>
                    <div class="flex flex-wrap items-center gap-2 text-xs sm:col-span-3">
                      <app-status [value]="c.status" /> <span class="muted">Motivo: {{ c.reason }} · por {{ c.createdBy }}</span>
                      @if (c.rejectReason) { <span class="text-rose-600">Rechazo: {{ c.rejectReason }}</span> }
                    </div>
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <div class="card card-pad h-fit">
          <h3 class="h-section mb-5">Trazabilidad</h3>
          <app-timeline [items]="timeline()" />
        </div>
      </div>

      <app-modal [(open)]="absenceOpen" title="Simular ausencia del prestador" subtitle="La visita quedará pendiente de reemplazo o reprogramación, sin perder su registro original.">
        <app-error [error]="actionError()" />
        <label class="label mt-2">Motivo *</label>
        <textarea class="input" rows="3" [(ngModel)]="reason" placeholder="Ej.: descanso médico, emergencia familiar…"></textarea>
        <div class="mt-5 flex justify-end gap-2">
          <button class="btn-secondary" (click)="absenceOpen.set(false)">Cancelar</button>
          <button class="btn-primary" (click)="absence(d.visit.id)">Registrar ausencia</button>
        </div>
      </app-modal>
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class VisitDetailPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private toasts = inject(Toasts);
  private dt = new DateTimePipe();

  readonly id = input.required<string>();
  protected data = this.api.resource<VisitDetail>(() => `/api/visits/${this.id()}`, ['visits']);
  protected error = computed(() => errorOf(this.data));
  protected isCoordinator = computed(() => this.auth.role() === 'Coordinator');
  protected base = computed(() => ROLE_HOME[this.auth.role() ?? 'Provider']);
  protected absenceOpen = signal(false);
  protected actionError = signal<ApiError | null>(null);
  protected reason = '';
  protected timeline = computed<TimelineItem[]>(() =>
    [...(this.data.value()?.timeline ?? [])].reverse().map((e) => ({ title: e.description, meta: `${e.actorName} · ${this.dt.transform(e.createdAt)}`, ...auditVisual(e.action) })),
  );

  async act(path: string, title: string) {
    try {
      await this.api.post(path);
      this.toasts.success(title);
      this.data.reload();
    } catch (e) {
      this.toasts.error((e as ApiError).message);
    }
  }

  async absence(id: string) {
    this.actionError.set(null);
    try {
      await this.api.post(`/api/visits/${id}/absence`, { reason: this.reason });
      this.absenceOpen.set(false);
      this.reason = '';
      this.toasts.success('Ausencia registrada', 'Ahora puedes reprogramar o buscar un reemplazo.');
      this.data.reload();
    } catch (e) {
      this.actionError.set(e as ApiError);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth, ROLE_HOME } from '../../core/auth';
import { Toasts } from '../../core/toast';
import { FORMAT, isoDate, parseDate } from '../../shared/format';
import { UI } from '../../shared/ui';

interface Requestable {
  hasPlan: boolean;
  confirmed: boolean;
  address?: string;
  district?: string;
  activities: {
    id: string;
    name: string;
    serviceType: string;
    frequency: string;
    durationMinutes: number;
    totalSessions: number;
    nextSession: { id: string; sequence: number } | null;
  }[];
}

/** P13 · HU09: solicitud de atención vinculada a una actividad pendiente del plan. */
@Component({
  selector: 'app-request-service',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule, RouterLink],
  template: `
    <app-page-header screen="P13 · HU09" eyebrow="Solicitud de atención" title="Solicitar una visita domiciliaria"
      [subtitle]="'Para ' + (auth.currentPatient()?.fullName ?? auth.me()?.displayName) + '. Solo se pueden solicitar actividades pendientes del plan confirmado.'" />

    <app-error [error]="loadError()" />

    @if (data.value(); as d) {
      @if (!d.confirmed) {
        <div class="card card-pad">
          <app-empty icon="clipboard" title="No hay actividades del plan aptas para solicitar"
            [text]="d.hasPlan ? 'El plan aún no está confirmado por un profesional autorizado.' : 'El paciente no tiene un plan domiciliario. No se pueden crear solicitudes desvinculadas del plan.'" />
        </div>
      } @else {
        <!-- Pasos -->
        <ol class="mb-6 flex items-center gap-2 text-sm">
          @for (s of steps; track s; let i = $index) {
            <li class="flex items-center gap-2" [class]="step() >= i ? 'text-brand-700 dark:text-brand-300 font-semibold' : 'muted'">
              <span class="grid size-7 place-items-center rounded-full text-xs font-bold" [class]="step() > i ? 'bg-brand-600 text-white' : step() === i ? 'bg-brand-100 text-brand-800 ring-2 ring-brand-500 dark:bg-brand-950 dark:text-brand-200' : 'bg-slate-100 dark:bg-slate-800'">
                @if (step() > i) { <app-icon name="check" [size]="14" /> } @else { {{ i + 1 }} }
              </span>
              <span class="hidden sm:inline">{{ s }}</span>
              @if (i < steps.length - 1) { <span class="mx-1 h-px w-6 bg-slate-200 sm:w-12 dark:bg-slate-700"></span> }
            </li>
          }
        </ol>

        <div class="card card-pad">
          <app-error [error]="error()" />

          @switch (step()) {
            @case (0) {
              <h2 class="h-section mb-4">¿Qué actividad del plan necesitas?</h2>
              <div class="grid gap-3 md:grid-cols-2">
                @for (a of d.activities; track a.id) {
                  <button class="rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-50"
                    [class]="activityId() === a.id ? 'border-brand-600 bg-brand-50 ring-4 ring-brand-500/10 dark:bg-brand-950/50' : 'border-slate-200 hover:border-brand-300 dark:border-slate-700'"
                    [disabled]="!a.nextSession" (click)="activityId.set(a.id)">
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-semibold text-brand-700 dark:text-brand-300">{{ a.serviceType }}</span>
                      @if (a.nextSession) {
                        <span class="text-xs muted">Sesión {{ a.nextSession.sequence }} de {{ a.totalSessions }}</span>
                      } @else {
                        <span class="text-xs muted">Sin sesiones pendientes</span>
                      }
                    </div>
                    <p class="mt-1.5 font-semibold">{{ a.name }}</p>
                    <p class="mt-1 text-xs muted">{{ a.frequency }} · {{ a.durationMinutes }} min</p>
                  </button>
                }
              </div>
              @if (noPending()) {
                <p class="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Todas las sesiones del plan ya fueron solicitadas o realizadas.</p>
              }
            }
            @case (1) {
              <h2 class="h-section mb-4">¿Cuándo prefieres la visita?</h2>
              <div class="grid gap-5 md:grid-cols-2">
                <div>
                  <label class="label">Fecha *</label>
                  <input type="date" class="input" [min]="today()" [ngModel]="date()" (ngModelChange)="date.set($event)" />
                  @if (isSunday()) { <p class="hint">Los domingos hay poca disponibilidad de prestadores.</p> }
                </div>
                <div>
                  <label class="label">Domicilio</label>
                  <div class="input !bg-slate-50 dark:!bg-slate-800/60">{{ d.address }} · {{ d.district }}</div>
                  <p class="hint">Se usa el domicilio registrado del paciente.</p>
                </div>
              </div>
              <label class="label mt-5">Preferencia horaria *</label>
              <div class="flex flex-wrap gap-2">
                @for (b of blocks(); track b.start) {
                  <button type="button" class="chip" [class.on]="block() === b.start" (click)="block.set(b.start)">
                    <app-icon name="clock" [size]="14" /> {{ b.start | ftime }} – {{ b.end | ftime }}
                  </button>
                }
              </div>
              <label class="label mt-5">Indicaciones para el prestador</label>
              <textarea class="input" rows="3" [(ngModel)]="notes" placeholder="Ej.: tocar el intercomunicador del 302."></textarea>
            }
            @case (2) {
              <h2 class="h-section mb-4">Revisa el resumen</h2>
              <dl class="grid gap-4 rounded-2xl bg-slate-50 p-5 text-sm sm:grid-cols-2 dark:bg-slate-800/50">
                <div><dt class="muted">Paciente</dt><dd class="font-semibold">{{ auth.currentPatient()?.fullName ?? auth.me()?.displayName }}</dd></div>
                <div><dt class="muted">Actividad del plan</dt><dd class="font-semibold">{{ activity()?.name }} · sesión {{ activity()?.nextSession?.sequence }}</dd></div>
                <div><dt class="muted">Fecha</dt><dd class="font-semibold">{{ date() | fdate: 'long' }}</dd></div>
                <div><dt class="muted">Franja</dt><dd class="font-semibold">{{ block() | ftime }}</dd></div>
                <div class="sm:col-span-2"><dt class="muted">Domicilio</dt><dd class="font-semibold">{{ d.address }} · {{ d.district }}</dd></div>
                @if (notes) { <div class="sm:col-span-2"><dt class="muted">Indicaciones</dt><dd>{{ notes }}</dd></div> }
              </dl>
              <p class="mt-4 flex items-center gap-2 text-sm muted"><app-icon name="info" [size]="16" /> La solicitud quedará <strong>Pendiente de asignación</strong> hasta que el coordinador elija un prestador.</p>
            }
          }

          <div class="mt-6 flex justify-between border-t border-slate-100 pt-5 dark:border-slate-800">
            @if (step() > 0) {
              <button class="btn-secondary" (click)="step.set(step() - 1)">Atrás</button>
            } @else {
              <a [routerLink]="base() + '/plan'" class="btn-ghost">Ver plan</a>
            }
            @if (step() < 2) {
              <button class="btn-primary" [disabled]="!canNext()" (click)="step.set(step() + 1)">{{ step() === 1 ? 'Revisar resumen' : 'Continuar' }} <app-icon name="arrow-right" [size]="16" /></button>
            } @else {
              <button class="btn-primary" [disabled]="saving()" (click)="submit()"><app-icon name="send" [size]="16" /> Confirmar solicitud</button>
            }
          </div>
        </div>
      }
    } @else if (!loadError()) {
      <app-spinner />
    }
  `,
})
export class RequestServicePage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private router = inject(Router);
  private toasts = inject(Toasts);

  readonly actividad = input<string>();
  protected steps = ['Actividad', 'Fecha y horario', 'Resumen'];
  protected step = signal(0);
  protected activityId = signal<string | null>(null);
  protected date = signal('');
  protected block = signal('');
  protected notes = '';
  protected saving = signal(false);
  protected error = signal<ApiError | null>(null);

  protected pid = computed(() => this.auth.patientId());
  protected data = this.api.resource<Requestable>(() => (this.pid() ? `/api/patients/${this.pid()}/requestable` : undefined), ['plans']);
  protected loadError = computed(() => errorOf(this.data));
  protected base = computed(() => ROLE_HOME[this.auth.role() ?? 'Family']);
  protected activity = computed(() => this.data.value()?.activities.find((a) => a.id === this.activityId()));
  protected noPending = computed(() => (this.data.value()?.activities ?? []).every((a) => !a.nextSession));
  protected today = computed(() => this.auth.catalog()?.today ?? isoDate(new Date()));
  protected blocks = computed(() => this.auth.catalog()?.blocks ?? []);
  protected isSunday = computed(() => !!this.date() && parseDate(this.date()).getDay() === 0);
  protected canNext = computed(() => (this.step() === 0 ? !!this.activity()?.nextSession : !!this.date() && !!this.block() && this.date() >= this.today()));

  constructor() {
    effect(() => {
      const pre = this.actividad();
      const list = this.data.value()?.activities;
      if (pre && list?.some((a) => a.id === pre && a.nextSession)) untracked(() => this.activityId.set(pre));
    });
    effect(() => {
      // Fecha sugerida: mañana.
      const t = this.today();
      if (t && !untracked(this.date)) {
        const d = parseDate(t);
        d.setDate(d.getDate() + 1);
        untracked(() => this.date.set(isoDate(d)));
      }
    });
  }

  async submit() {
    this.saving.set(true);
    this.error.set(null);
    try {
      const r = await this.api.post<{ code: string }>('/api/requests', {
        patientId: this.pid(),
        sessionId: this.activity()?.nextSession?.id,
        preferredDate: this.date(),
        preferredStart: this.block(),
        notes: this.notes,
      });
      this.toasts.success(`Solicitud ${r.code} enviada`, 'Quedó Pendiente de asignación. Te avisaremos cuando un prestador la acepte.');
      await this.router.navigateByUrl(this.base() + '/visitas');
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.saving.set(false);
    }
  }
}

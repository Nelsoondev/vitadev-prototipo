import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { PatientOption } from '../../core/models';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

interface Incident {
  id: string;
  code: string;
  patientId: string;
  patientName: string;
  category: string;
  severity: string;
  description: string;
  reportedBy: string;
  status: string;
  resolution: string | null;
  createdAt: string;
}
interface LabOrder { id: string; code: string; tests: string; laboratory: string; scheduledDate: string | null; status: string; resultSummary: string | null; createdAt: string }
interface Delivery { id: string; code: string; prescriptionCode: string; prescribedBy: string; items: string; pharmacy: string; status: string; estimatedDate: string | null }
interface Payment { id: string; code: string; concept: string; amount: number; status: string; method: string | null; receiptNumber: string | null; paidBy: string | null; paidAt: string | null; createdAt: string }
interface Settlement { providerId: string; providerName: string; period: string; visits: number; fee: number; gross: number; commission: number; net: number; status: string; detail: { code: string; date: string; activityName: string }[] }

const LAB_STEPS = ['Requested', 'Scheduled', 'SampleTaken', 'ResultAvailable'];
const MED_STEPS = ['Requested', 'Preparing', 'OnTheWay', 'Delivered'];

@Component({
  selector: 'app-sim-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI],
  template: `<div class="mb-6 flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50/70 p-4 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200">
    <span class="sim-badge mt-0.5">Simulación</span>
    <p><ng-content /></p>
  </div>`,
})
export class SimNote {}

@Component({
  selector: 'app-steps',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT],
  template: `
    <div class="flex items-center gap-1">
      @for (s of steps(); track s; let i = $index; let last = $last) {
        <div class="flex flex-1 flex-col items-center gap-1 text-center">
          <span class="grid size-7 place-items-center rounded-full text-[11px] font-bold" [class]="i <= idx() ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-400 dark:bg-slate-800'">
            @if (i < idx()) { <app-icon name="check" [size]="13" /> } @else { {{ i + 1 }} }
          </span>
          <span class="text-[11px] leading-tight" [class]="i <= idx() ? 'font-semibold' : 'muted'">{{ s | status }}</span>
        </div>
        @if (!last) { <span class="mb-5 h-0.5 flex-1 rounded" [class]="i < idx() ? 'bg-brand-500' : 'bg-slate-200 dark:bg-slate-700'"></span> }
      }
    </div>
  `,
})
export class Steps {
  readonly steps = input<string[]>([]);
  readonly current = input('');
  protected idx = computed(() => this.steps().indexOf(this.current()));
}

/** HU14 · HU17 · HU18 (familiar): servicios complementarios e incidencias. */
@Component({
  selector: 'app-family-services',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule, SimNote, Steps],
  template: `
    <app-page-header eyebrow="Complementarias · HU14 · HU17 · HU18" title="Servicios e incidencias" [subtitle]="auth.currentPatient()?.fullName" />
    <app-sim-note>Funcionalidades fuera del alcance de las 15 HU del MVP, representadas de forma secundaria. No hay integración real con laboratorios ni farmacias y las recetas no se modifican.</app-sim-note>
    <app-error [error]="error()" />

    @if (!error()) {
      <div class="grid gap-5 lg:grid-cols-2">
        <div class="card card-pad">
          <div class="flex items-center justify-between">
            <h3 class="h-section flex items-center gap-2"><app-icon name="flask" class="text-brand-600" /> Toma de muestras</h3>
            <button class="btn-secondary btn-sm" (click)="labOpen.set(true)"><app-icon name="plus" [size]="14" /> Solicitar</button>
          </div>
          <div class="mt-4 space-y-4">
            @for (l of labs.value() ?? []; track l.id) {
              <div class="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
                <div class="flex justify-between gap-2"><p class="text-sm font-semibold">{{ l.tests }}</p><span class="font-mono text-xs muted">{{ l.code }}</span></div>
                <p class="mb-3 text-xs muted">{{ l.laboratory }} @if (l.scheduledDate) { · {{ l.scheduledDate | fdate }} }</p>
                <app-steps [steps]="labSteps" [current]="l.status" />
                @if (l.resultSummary) { <p class="mt-3 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">{{ l.resultSummary }}</p> }
              </div>
            } @empty { <p class="text-sm muted">Sin órdenes de laboratorio.</p> }
          </div>
        </div>

        <div class="card card-pad">
          <h3 class="h-section flex items-center gap-2"><app-icon name="pill" class="text-brand-600" /> Entrega de medicamentos</h3>
          <div class="mt-4 space-y-4">
            @for (m of meds.value() ?? []; track m.id) {
              <div class="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
                <div class="flex justify-between gap-2"><p class="text-sm font-semibold">Receta {{ m.prescriptionCode }}</p><span class="font-mono text-xs muted">{{ m.code }}</span></div>
                <p class="text-xs muted">Prescrita por {{ m.prescribedBy }} · {{ m.pharmacy }}</p>
                <pre class="my-3 whitespace-pre-wrap rounded-xl bg-slate-50 p-3 font-sans text-xs dark:bg-slate-800/50">{{ m.items }}</pre>
                <app-steps [steps]="medSteps" [current]="m.status" />
                <p class="mt-2 flex items-center gap-1 text-[11px] muted"><app-icon name="lock" [size]="11" /> Receta de solo lectura</p>
              </div>
            } @empty { <p class="text-sm muted">Sin entregas registradas.</p> }
          </div>
        </div>

        <div class="card card-pad lg:col-span-2">
          <div class="flex items-center justify-between">
            <h3 class="h-section flex items-center gap-2"><app-icon name="alert" class="text-amber-600" /> Incidencias</h3>
            <button class="btn-secondary btn-sm" (click)="incOpen.set(true)"><app-icon name="plus" [size]="14" /> Reportar incidencia</button>
          </div>
          <div class="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            @for (i of incidents.value() ?? []; track i.id) {
              <div class="flex flex-col gap-2 py-3 sm:flex-row sm:items-center">
                <span class="font-mono text-xs muted sm:w-20">{{ i.code }}</span>
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-semibold">{{ i.category }} · <span class="font-normal muted">{{ i.severity }}</span></p>
                  <p class="text-sm muted">{{ i.description }}</p>
                  @if (i.resolution) { <p class="mt-1 text-xs text-emerald-700 dark:text-emerald-300">Resolución: {{ i.resolution }}</p> }
                </div>
                <app-status [value]="i.status" />
              </div>
            } @empty { <p class="py-3 text-sm muted">Sin incidencias reportadas.</p> }
          </div>
        </div>
      </div>
    }

    <app-modal [(open)]="labOpen" title="Solicitar toma de muestra" subtitle="Indica los exámenes según la orden médica (simulado).">
      <app-error [error]="formError()" />
      <label class="label mt-2">Exámenes *</label>
      <input class="input" [(ngModel)]="tests" placeholder="Ej.: Hemograma, glucosa" />
      <div class="mt-5 flex justify-end gap-2"><button class="btn-secondary" (click)="labOpen.set(false)">Cancelar</button><button class="btn-primary" (click)="requestLab()">Solicitar</button></div>
    </app-modal>

    <app-modal [(open)]="incOpen" title="Reportar incidencia">
      <app-error [error]="formError()" />
      <div class="grid gap-4 sm:grid-cols-2">
        <div><label class="label">Categoría</label>
          <select class="input" [(ngModel)]="inc.category">@for (c of categories; track c) { <option>{{ c }}</option> }</select></div>
        <div><label class="label">Severidad</label>
          <select class="input" [(ngModel)]="inc.severity">@for (s of ['Baja', 'Media', 'Alta']; track s) { <option>{{ s }}</option> }</select></div>
      </div>
      <label class="label mt-4">Descripción *</label>
      <textarea class="input" rows="3" [(ngModel)]="inc.description"></textarea>
      <div class="mt-5 flex justify-end gap-2"><button class="btn-secondary" (click)="incOpen.set(false)">Cancelar</button><button class="btn-primary" (click)="reportIncident()">Reportar</button></div>
    </app-modal>
  `,
})
export class FamilyServicesPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private toasts = inject(Toasts);
  protected labSteps = LAB_STEPS;
  protected medSteps = MED_STEPS;
  protected categories = ['Puntualidad', 'Calidad de atención', 'Trato', 'Seguridad', 'Otro'];
  protected pid = computed(() => this.auth.patientId());
  protected labs = this.api.resource<LabOrder[]>(() => (this.pid() ? `/api/patients/${this.pid()}/lab-orders` : undefined), ['lab']);
  protected meds = this.api.resource<Delivery[]>(() => (this.pid() ? `/api/patients/${this.pid()}/medications` : undefined), ['medications']);
  protected incidents = this.api.resource<Incident[]>(() => (this.pid() ? `/api/incidents?patientId=${this.pid()}` : undefined), ['incidents']);
  protected error = computed(() => errorOf(this.labs));
  protected labOpen = signal(false);
  protected incOpen = signal(false);
  protected formError = signal<ApiError | null>(null);
  protected tests = '';
  protected inc = { category: 'Puntualidad', severity: 'Media', description: '' };

  async requestLab() {
    try {
      await this.api.post('/api/lab-orders', { patientId: this.pid(), tests: this.tests });
      this.labOpen.set(false);
      this.tests = '';
      this.toasts.success('Toma de muestra solicitada (simulada)');
      this.labs.reload();
    } catch (e) {
      this.formError.set(e as ApiError);
    }
  }

  async reportIncident() {
    try {
      await this.api.post('/api/incidents', { patientId: this.pid(), ...this.inc });
      this.incOpen.set(false);
      this.inc = { category: 'Puntualidad', severity: 'Media', description: '' };
      this.toasts.success('Incidencia reportada', 'El coordinador fue notificado.');
      this.incidents.reload();
    } catch (e) {
      this.formError.set(e as ApiError);
    }
  }
}

/** HU19 · Pagos ficticios: sin datos bancarios reales. */
@Component({
  selector: 'app-payments',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, SimNote],
  template: `
    <app-page-header eyebrow="Complementaria · HU19" title="Pagos de servicios" [subtitle]="auth.currentPatient()?.fullName ?? auth.me()?.displayName" />
    <app-sim-note>Pagos ficticios: no se solicitan ni almacenan datos bancarios o de tarjeta. Los comprobantes están marcados como SIMULADOS.</app-sim-note>
    <app-error [error]="error()" />

    @if (!error()) {
      <div class="mb-5 grid gap-4 sm:grid-cols-2">
        <app-stat label="Pendiente de pago" [value]="(totals().pending | money)" icon="wallet" tone="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" />
        <app-stat label="Pagado" [value]="(totals().paid | money)" icon="check-circle" tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" />
      </div>
      <div class="card overflow-hidden">
        <div class="overflow-x-auto">
          <table class="table min-w-[640px]">
            <thead class="bg-slate-50/80 dark:bg-slate-800/40"><tr><th>Código</th><th>Concepto</th><th>Monto</th><th>Estado</th><th></th></tr></thead>
            <tbody>
              @for (p of payments.value() ?? []; track p.id) {
                <tr>
                  <td class="font-mono text-xs">{{ p.code }}</td>
                  <td>{{ p.concept }}</td>
                  <td class="font-semibold">{{ p.amount | money }}</td>
                  <td><app-status [value]="p.status" /></td>
                  <td class="text-right">
                    @if (p.status === 'Pending') {
                      <button class="btn-primary btn-sm" [disabled]="busy()" (click)="pay(p)"><app-icon name="card" [size]="14" /> Pagar (simulado)</button>
                    } @else {
                      <button class="btn-ghost btn-sm" (click)="receipt.set(p)">Comprobante</button>
                    }
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="py-10 text-center muted">Los cobros se generan al registrar cada atención.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }

    <app-modal [open]="!!receipt()" (closed)="receipt.set(null)" title="Comprobante">
      @if (receipt(); as r) {
        <div class="relative overflow-hidden rounded-2xl border border-dashed border-slate-300 p-5 dark:border-slate-700">
          <span class="pointer-events-none absolute inset-0 grid place-items-center text-5xl font-black tracking-widest text-violet-500/15 -rotate-12">SIMULADO</span>
          <div class="flex items-center justify-between"><span class="text-lg font-extrabold">Vita<span class="text-brand-600">Dev</span></span><span class="font-mono text-xs">{{ r.receiptNumber }}</span></div>
          <dl class="mt-4 space-y-2 text-sm">
            <div class="flex justify-between"><dt class="muted">Concepto</dt><dd>{{ r.concept }}</dd></div>
            <div class="flex justify-between"><dt class="muted">Pagado por</dt><dd>{{ r.paidBy }}</dd></div>
            <div class="flex justify-between"><dt class="muted">Fecha</dt><dd>{{ r.paidAt | fdatetime }}</dd></div>
            <div class="flex justify-between"><dt class="muted">Método</dt><dd>{{ r.method }}</dd></div>
            <div class="flex justify-between border-t border-slate-100 pt-2 text-base font-bold dark:border-slate-800"><dt>Total</dt><dd>{{ r.amount | money }}</dd></div>
          </dl>
        </div>
      }
    </app-modal>
  `,
})
export class PaymentsPage {
  protected auth = inject(Auth);
  private api = inject(Api);
  private toasts = inject(Toasts);
  protected pid = computed(() => this.auth.patientId());
  protected payments = this.api.resource<Payment[]>(() => (this.pid() ? `/api/patients/${this.pid()}/payments` : undefined), ['payments']);
  protected error = computed(() => errorOf(this.payments));
  protected receipt = signal<Payment | null>(null);
  protected busy = signal(false);
  protected totals = computed(() => {
    const list = this.payments.value() ?? [];
    const sum = (s: string) => list.filter((p) => p.status === s).reduce((a, p) => a + p.amount, 0);
    return { pending: sum('Pending'), paid: sum('Paid') };
  });

  async pay(p: Payment) {
    this.busy.set(true);
    try {
      const r = await this.api.post<Payment>(`/api/payments/${p.id}/pay`);
      this.toasts.success('Pago simulado registrado', r.receiptNumber ?? '');
      this.receipt.set(r);
      this.payments.reload();
    } catch (e) {
      this.toasts.error((e as ApiError).message);
    } finally {
      this.busy.set(false);
    }
  }
}

/** HU20 · Liquidación del prestador (cálculo y estados simulados). */
@Component({
  selector: 'app-settlements',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, SimNote],
  template: `
    <app-page-header eyebrow="Complementaria · HU20" [title]="coordinator() ? 'Liquidaciones de prestadores' : 'Mi liquidación'" subtitle="Cálculo según atenciones realizadas y comisión de plataforma del 15 %." />
    <app-sim-note>Liquidación calculada y con estados simulados (Calculada → Aprobada → Pagada). No se realizan transacciones.</app-sim-note>
    <div class="grid gap-4 md:grid-cols-2">
      @for (s of list.value() ?? []; track s.providerId) {
        <div class="card card-pad">
          <div class="flex items-center justify-between gap-3">
            <div class="flex items-center gap-3"><app-avatar [name]="s.providerName" [size]="40" /><div><p class="font-semibold">{{ s.providerName }}</p><p class="text-xs muted">Periodo {{ s.period }}</p></div></div>
            <app-status [value]="s.status" />
          </div>
          <dl class="mt-5 grid grid-cols-2 gap-3 text-sm">
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><dt class="text-xs muted">Atenciones</dt><dd class="text-lg font-bold">{{ s.visits }} × {{ s.fee | money }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><dt class="text-xs muted">Bruto</dt><dd class="text-lg font-bold">{{ s.gross | money }}</dd></div>
            <div class="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50"><dt class="text-xs muted">Comisión 15 %</dt><dd class="text-lg font-bold text-rose-600">−{{ s.commission | money }}</dd></div>
            <div class="rounded-xl bg-brand-50 p-3 dark:bg-brand-950/50"><dt class="text-xs muted">Neto</dt><dd class="text-lg font-extrabold text-brand-700 dark:text-brand-300">{{ s.net | money }}</dd></div>
          </dl>
          @if (s.detail.length) {
            <details class="mt-4 text-sm"><summary class="cursor-pointer font-semibold muted">Detalle de atenciones</summary>
              <ul class="mt-2 space-y-1 text-xs">@for (d of s.detail; track d.code) { <li>{{ d.code }} · {{ d.date | fdate }} · {{ d.activityName }}</li> }</ul>
            </details>
          }
          @if (coordinator() && s.status !== 'Paid' && s.visits > 0) {
            <button class="btn-primary btn-sm mt-4" (click)="advance(s.providerId)">{{ s.status === 'Calculated' ? 'Aprobar liquidación' : 'Marcar como pagada' }} (simulado)</button>
          }
        </div>
      } @empty {
        @if (list.isLoading()) { <app-spinner /> } @else { <app-empty icon="wallet" title="Sin liquidaciones" /> }
      }
    </div>
  `,
})
export class SettlementsPage {
  private auth = inject(Auth);
  private api = inject(Api);
  private toasts = inject(Toasts);
  protected coordinator = computed(() => this.auth.role() === 'Coordinator');
  protected list = this.api.resource<Settlement[]>(() => '/api/settlements', ['settlements', 'visits']);

  async advance(providerId: string) {
    await this.api.post(`/api/settlements/${providerId}/advance`);
    this.toasts.success('Liquidación actualizada (simulada)');
    this.list.reload();
  }
}

/** HU14 · Gestión de incidencias (coordinador). */
@Component({
  selector: 'app-incidents-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, SimNote],
  template: `
    <app-page-header eyebrow="Complementaria · HU14" title="Incidencias" subtitle="Seguimiento de incidencias reportadas por familias y prestadores." />
    <app-sim-note>Registro y seguimiento de incidencias propuesto para una versión posterior; aquí se representa de forma secundaria.</app-sim-note>
    <div class="space-y-3">
      @for (i of list.value() ?? []; track i.id) {
        <div class="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <span class="font-mono text-xs muted sm:w-20">{{ i.code }}</span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold">{{ i.category }} · <span class="font-normal muted">{{ i.severity }} · {{ i.patientName }}</span></p>
            <p class="text-sm muted">{{ i.description }}</p>
            <p class="text-xs muted">Reportado por {{ i.reportedBy }} · {{ i.createdAt | ago }}</p>
          </div>
          <app-status [value]="i.status" />
          @if (i.status !== 'Resolved') {
            <div class="flex gap-2">
              @if (i.status === 'Open') { <button class="btn-secondary btn-sm" (click)="update(i, 'InProgress')">Atender</button> }
              <button class="btn-primary btn-sm" (click)="update(i, 'Resolved')">Resolver</button>
            </div>
          }
        </div>
      } @empty { <app-empty icon="alert" title="Sin incidencias" /> }
    </div>
  `,
})
export class IncidentsAdminPage {
  private api = inject(Api);
  private toasts = inject(Toasts);
  protected list = this.api.resource<Incident[]>(() => '/api/incidents', ['incidents']);

  async update(i: Incident, status: string) {
    await this.api.patch(`/api/incidents/${i.id}`, { status, resolution: status === 'Resolved' ? 'Resuelta por coordinación (simulado).' : null });
    this.toasts.success(`Incidencia ${i.code} actualizada`);
    this.list.reload();
  }
}

/** HU17 · HU18 · Laboratorio y farmacia (coordinador). */
@Component({
  selector: 'app-services-admin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, SimNote, Steps],
  template: `
    <app-page-header eyebrow="Complementarias · HU17 · HU18" title="Laboratorio y farmacia" subtitle="Avanza los estados simulados de tomas de muestra y entregas de medicamentos." />
    <app-sim-note>Sin integración con laboratorios ni farmacias. Las recetas no se modifican.</app-sim-note>
    <div class="mb-5 flex flex-wrap gap-2">
      @for (p of patients.value() ?? []; track p.id) {
        <button class="chip" [class.on]="pid() === p.id" (click)="selected.set(p.id)">{{ p.fullName }}</button>
      }
    </div>
    <div class="grid gap-5 lg:grid-cols-2">
      <div class="card card-pad">
        <h3 class="h-section flex items-center gap-2"><app-icon name="flask" class="text-brand-600" /> Tomas de muestra</h3>
        <div class="mt-4 space-y-4">
          @for (l of labs.value() ?? []; track l.id) {
            <div class="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
              <div class="mb-3 flex justify-between"><p class="text-sm font-semibold">{{ l.tests }}</p><span class="font-mono text-xs muted">{{ l.code }}</span></div>
              <app-steps [steps]="labSteps" [current]="l.status" />
              @if (l.status !== 'ResultAvailable') { <button class="btn-secondary btn-sm mt-3" (click)="advance('/api/lab-orders/' + l.id + '/advance')">Avanzar estado <app-icon name="arrow-right" [size]="14" /></button> }
            </div>
          } @empty { <p class="text-sm muted">Sin órdenes.</p> }
        </div>
      </div>
      <div class="card card-pad">
        <h3 class="h-section flex items-center gap-2"><app-icon name="pill" class="text-brand-600" /> Entregas de medicamentos</h3>
        <div class="mt-4 space-y-4">
          @for (m of meds.value() ?? []; track m.id) {
            <div class="rounded-2xl border border-slate-100 p-4 dark:border-slate-800">
              <div class="mb-3 flex justify-between"><p class="text-sm font-semibold">{{ m.prescriptionCode }}</p><span class="font-mono text-xs muted">{{ m.code }}</span></div>
              <app-steps [steps]="medSteps" [current]="m.status" />
              @if (m.status !== 'Delivered') { <button class="btn-secondary btn-sm mt-3" (click)="advance('/api/medications/' + m.id + '/advance')">Avanzar estado <app-icon name="arrow-right" [size]="14" /></button> }
            </div>
          } @empty { <p class="text-sm muted">Sin entregas.</p> }
        </div>
      </div>
    </div>
  `,
})
export class ServicesAdminPage {
  private api = inject(Api);
  protected labSteps = LAB_STEPS;
  protected medSteps = MED_STEPS;
  protected patients = this.api.resource<PatientOption[]>(() => '/api/patients', ['patients']);
  protected selected = signal<string | null>(null);
  protected pid = computed(() => this.selected() ?? this.patients.value()?.find((p) => p.planStatus)?.id ?? this.patients.value()?.[0]?.id);
  protected labs = this.api.resource<LabOrder[]>(() => (this.pid() ? `/api/patients/${this.pid()}/lab-orders` : undefined), ['lab']);
  protected meds = this.api.resource<Delivery[]>(() => (this.pid() ? `/api/patients/${this.pid()}/medications` : undefined), ['medications']);

  async advance(path: string) {
    await this.api.post(path);
    this.labs.reload();
    this.meds.reload();
  }
}

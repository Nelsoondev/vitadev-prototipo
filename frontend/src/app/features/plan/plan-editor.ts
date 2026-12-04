import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, ApiError, errorOf } from '../../core/api';
import { Auth } from '../../core/auth';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { PlanDto } from './plan-view';

interface ActivityForm {
  serviceType: string;
  name: string;
  frequency: string;
  durationMinutes: number | null;
  totalSessions: number | null;
  responsible: string;
  observations: string;
}

/** P08 · HU04: registrar y confirmar el plan domiciliario. */
@Component({
  selector: 'app-plan-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule],
  template: `
    <app-page-header screen="P08 · HU04" eyebrow="Plan domiciliario" [title]="patient.value()?.fullName ?? 'Plan de cuidados'" back="/prestador/planes"
      [subtitle]="confirmed() ? 'Plan confirmado: solo lectura.' : 'Completa las actividades. Puedes guardar un borrador y confirmarlo después.'">
      @if (!confirmed()) {
        <button class="btn-secondary" [disabled]="busy()" (click)="saveDraft()"><app-icon name="file" [size]="16" /> Guardar borrador</button>
        <button class="btn-primary" [disabled]="busy()" (click)="confirm()"><app-icon name="shield-check" [size]="16" /> Confirmar plan</button>
      }
    </app-page-header>

    <app-error [error]="loadError()" />
    <app-error [error]="error()" />

    @if (plan.value(); as d) {
      @if (d.plan?.status === 'Confirmed') {
        <div class="mb-5 flex items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 dark:border-emerald-900 dark:bg-emerald-950/40 animate-fade-up">
          <span class="grid size-12 place-items-center rounded-2xl bg-emerald-600 text-white"><app-icon name="shield-check" [size]="24" /></span>
          <div>
            <p class="font-bold text-emerald-900 dark:text-emerald-200">Plan confirmado</p>
            <p class="text-sm text-emerald-800 dark:text-emerald-300">Por {{ d.plan?.confirmedByName }} · {{ d.plan?.confirmedAt | fdatetime }}</p>
          </div>
        </div>
      } @else if (d.plan) {
        <p class="mb-4 text-sm muted">Borrador guardado {{ d.plan.updatedAt | ago }}.</p>
      }

      <fieldset [disabled]="confirmed()" class="space-y-5">
        <div class="card card-pad grid gap-4 sm:grid-cols-3">
          <div class="sm:col-span-2">
            <label class="label">Diagnóstico / motivo del alta *</label>
            <input class="input" [class.invalid]="err('diagnosis')" [(ngModel)]="diagnosis" name="diagnosis" />
            @if (err('diagnosis'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label">Fecha de inicio *</label>
            <input type="date" class="input" [class.invalid]="err('startDate')" [(ngModel)]="startDate" name="startDate" />
            @if (err('startDate'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div class="sm:col-span-3">
            <label class="label">Observaciones generales</label>
            <textarea class="input" rows="2" [(ngModel)]="notes" name="notes"></textarea>
          </div>
        </div>

        @for (a of activities(); track $index; let i = $index) {
          <div class="card card-pad animate-fade-up" [class.!border-rose-300]="err('activities[' + i + ']')">
            <div class="mb-4 flex items-center justify-between">
              <h3 class="h-section">Actividad {{ i + 1 }}</h3>
              @if (!confirmed() && activities().length > 1) {
                <button class="btn-ghost btn-sm text-rose-600" (click)="remove(i)"><app-icon name="trash" [size]="14" /> Quitar</button>
              }
            </div>
            @if (err('activities[' + i + ']'); as e) { <p class="field-error mb-3 !mt-0">{{ e }}</p> }
            <div class="grid gap-4 sm:grid-cols-6">
              <div class="sm:col-span-2">
                <label class="label">Servicio *</label>
                <select class="input" [(ngModel)]="a.serviceType" [name]="'svc' + i">
                  <option value="">Selecciona…</option>
                  @for (s of services(); track s) { <option [value]="s">{{ s }}</option> }
                </select>
              </div>
              <div class="sm:col-span-4">
                <label class="label">Actividad *</label>
                <input class="input" [(ngModel)]="a.name" [name]="'name' + i" placeholder="Ej.: Curación de herida operatoria" />
              </div>
              <div class="sm:col-span-2">
                <label class="label">Frecuencia *</label>
                <input class="input" [(ngModel)]="a.frequency" [name]="'freq' + i" placeholder="2 veces por semana" />
              </div>
              <div>
                <label class="label">Duración *</label>
                <input type="number" min="0" class="input" [(ngModel)]="a.durationMinutes" [name]="'dur' + i" placeholder="min" />
              </div>
              <div>
                <label class="label">Sesiones *</label>
                <input type="number" min="0" class="input" [(ngModel)]="a.totalSessions" [name]="'ses' + i" />
              </div>
              <div class="sm:col-span-2">
                <label class="label">Responsable *</label>
                <input class="input" [(ngModel)]="a.responsible" [name]="'resp' + i" placeholder="Enfermería" />
              </div>
              <div class="sm:col-span-6">
                <label class="label">Observaciones</label>
                <input class="input" [(ngModel)]="a.observations" [name]="'obs' + i" />
              </div>
            </div>
          </div>
        }
        @if (!confirmed()) {
          <button class="btn-secondary w-full !border-dashed" (click)="add()"><app-icon name="plus" [size]="16" /> Añadir actividad</button>
        }
      </fieldset>
    } @else if (!loadError()) {
      <app-spinner />
    }
  `,
})
export class PlanEditorPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private toasts = inject(Toasts);

  readonly patientId = input.required<string>();
  protected plan = this.api.resource<{ plan: PlanDto | null }>(() => `/api/patients/${this.patientId()}/plan`, ['plans']);
  protected patient = this.api.resource<{ fullName: string }>(() => `/api/patients/${this.patientId()}`);
  protected loadError = computed(() => errorOf(this.plan));
  protected services = computed(() => this.auth.catalog()?.services ?? []);
  protected confirmed = computed(() => this.plan.value()?.plan?.status === 'Confirmed');
  protected activities = signal<ActivityForm[]>([]);
  protected diagnosis = '';
  protected notes = '';
  protected startDate = '';
  protected busy = signal(false);
  protected error = signal<ApiError | null>(null);

  constructor() {
    effect(() => {
      const d = this.plan.value();
      if (!d) return;
      untracked(() => {
        const p = d.plan;
        this.diagnosis = p?.diagnosis ?? '';
        this.notes = p?.notes ?? '';
        this.startDate = p?.startDate ?? this.auth.catalog()?.today ?? '';
        this.activities.set(
          p?.activities.length
            ? p.activities.map((a) => ({ serviceType: a.serviceType, name: a.name, frequency: a.frequency, durationMinutes: a.durationMinutes, totalSessions: a.totalSessions, responsible: a.responsible, observations: a.observations }))
            : [this.blank()],
        );
      });
    });
  }

  private blank(): ActivityForm {
    return { serviceType: '', name: '', frequency: '', durationMinutes: null, totalSessions: null, responsible: '', observations: '' };
  }

  err(field: string) {
    return this.error()?.fieldErrors[field];
  }

  add() {
    this.activities.update((l) => [...l, this.blank()]);
  }

  remove(i: number) {
    this.activities.update((l) => l.filter((_, j) => j !== i));
  }

  private body() {
    return {
      diagnosis: this.diagnosis,
      notes: this.notes,
      startDate: this.startDate || null,
      activities: this.activities().map((a) => ({ ...a, durationMinutes: a.durationMinutes ?? 0, totalSessions: a.totalSessions ?? 0 })),
    };
  }

  private async persist(): Promise<string> {
    const existing = this.plan.value()?.plan;
    const saved = existing
      ? await this.api.put<PlanDto>(`/api/plans/${existing.id}`, this.body())
      : await this.api.post<PlanDto>(`/api/patients/${this.patientId()}/plan`, this.body());
    return saved.id;
  }

  async saveDraft() {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.persist();
      this.toasts.success('Borrador guardado');
      this.plan.reload();
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.busy.set(false);
    }
  }

  /** HU04: guarda y confirma; con datos incompletos el servidor indica los campos faltantes. */
  async confirm() {
    this.busy.set(true);
    this.error.set(null);
    try {
      const id = await this.persist();
      await this.api.post(`/api/plans/${id}/confirm`);
      this.toasts.success('Plan confirmado', 'Se registró tu nombre y la fecha de confirmación.');
      this.plan.reload();
    } catch (e) {
      this.error.set(e as ApiError);
      this.plan.reload();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.busy.set(false);
    }
  }
}

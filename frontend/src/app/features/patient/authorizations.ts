import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, ApiError } from '../../core/api';
import { Auth } from '../../core/auth';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';

interface Authorization {
  id: string;
  relationship: string;
  status: 'Active' | 'Revoked';
  grantedAt: string;
  revokedAt: string | null;
  canViewPlan: boolean;
  canViewHistory: boolean;
  canRequestServices: boolean;
  familyMember: { id: string; fullName: string; documentNumber: string; phone: string };
}

/** P07 · HU03: autorizar, ver y revocar el acceso de familiares. */
@Component({
  selector: 'app-authorizations',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule],
  template: `
    <app-page-header screen="P07 · HU03" eyebrow="Privacidad" title="Familiares autorizados"
      subtitle="Tú decides quién puede consultar tu plan e historial. Revocar un acceso bloquea de inmediato sus consultas.">
      <button class="btn-primary" (click)="openForm()"><app-icon name="user-plus" [size]="16" /> Autorizar familiar</button>
    </app-page-header>

    <div class="grid gap-4 md:grid-cols-2">
      @for (a of list.value() ?? []; track a.id) {
        <div class="card card-pad animate-fade-up" [class.opacity-70]="a.status === 'Revoked'">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <app-avatar [name]="a.familyMember.fullName" [size]="44" />
              <div>
                <p class="font-bold">{{ a.familyMember.fullName }}</p>
                <p class="text-sm muted">{{ a.relationship }} · DNI {{ a.familyMember.documentNumber }}</p>
              </div>
            </div>
            <app-status [value]="a.status" />
          </div>
          <div class="mt-4 flex flex-wrap gap-2">
            @for (s of scopes(a); track s.label) {
              <span class="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium"
                [class]="s.on ? 'bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-200' : 'bg-slate-100 text-slate-400 line-through dark:bg-slate-800'">
                <app-icon [name]="s.on ? 'check' : 'x'" [size]="12" /> {{ s.label }}
              </span>
            }
          </div>
          <div class="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-xs muted dark:border-slate-800">
            <span>
              Autorizado {{ a.grantedAt | fdatetime }}
              @if (a.revokedAt) { · revocado {{ a.revokedAt | fdatetime }} }
            </span>
            <div class="flex gap-2">
              <button class="btn-ghost btn-sm" (click)="viewing.set(a)"><app-icon name="eye" [size]="14" /> Ver</button>
              @if (a.status === 'Active') {
                <button class="btn-sm btn bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950 dark:text-rose-300" (click)="revoking.set(a)">
                  <app-icon name="shield-off" [size]="14" /> Revocar
                </button>
              }
            </div>
          </div>
        </div>
      } @empty {
        @if (list.isLoading()) {
          <app-spinner class="md:col-span-2" />
        } @else {
          <app-empty class="md:col-span-2" icon="shield-check" title="Aún no autorizaste a ningún familiar"
            text="Autoriza a un familiar para que pueda consultar tu plan, solicitar atenciones y ver tu historial.">
            <button class="btn-primary" (click)="openForm()">Autorizar familiar</button>
          </app-empty>
        }
      }
    </div>

    <!-- Autorizar -->
    <app-modal [(open)]="formOpen" title="Autorizar a un familiar" subtitle="Indica su identificación, parentesco y el alcance del permiso.">
      <form class="space-y-4" (ngSubmit)="save()">
        <app-error [error]="error()" />
        <div>
          <label class="label">Nombre completo *</label>
          <input class="input" [class.invalid]="err('fullName')" [(ngModel)]="f.fullName" name="fullName" />
          @if (err('fullName'); as e) { <p class="field-error">{{ e }}</p> }
        </div>
        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label">Documento (ficticio) *</label>
            <input class="input" [class.invalid]="err('documentNumber')" [(ngModel)]="f.documentNumber" name="documentNumber" />
            @if (err('documentNumber'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label">Parentesco *</label>
            <select class="input" [class.invalid]="err('relationship')" [(ngModel)]="f.relationship" name="relationship">
              <option value="">Selecciona…</option>
              @for (r of relationships; track r) { <option [value]="r">{{ r }}</option> }
            </select>
            @if (err('relationship'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
        </div>
        <div>
          <label class="label">Teléfono</label>
          <input class="input" [(ngModel)]="f.phone" name="phone" />
        </div>
        <fieldset>
          <legend class="label">Alcance del permiso *</legend>
          <div class="space-y-2">
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <input type="checkbox" class="size-4 accent-brand-600" [(ngModel)]="f.canViewPlan" name="p1" /> <span class="text-sm">Consultar el plan de cuidados</span>
            </label>
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <input type="checkbox" class="size-4 accent-brand-600" [(ngModel)]="f.canViewHistory" name="p2" /> <span class="text-sm">Consultar el historial de atenciones</span>
            </label>
            <label class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <input type="checkbox" class="size-4 accent-brand-600" [(ngModel)]="f.canRequestServices" name="p3" /> <span class="text-sm">Solicitar servicios vinculados al plan</span>
            </label>
          </div>
          @if (err('scope'); as e) { <p class="field-error">{{ e }}</p> }
        </fieldset>
        <div class="flex justify-end gap-2 pt-2">
          <button type="button" class="btn-secondary" (click)="formOpen.set(false)">Cancelar</button>
          <button class="btn-primary" [disabled]="saving()">Autorizar</button>
        </div>
      </form>
    </app-modal>

    <!-- Ver -->
    <app-modal [open]="!!viewing()" (closed)="viewing.set(null)" title="Detalle de la autorización">
      @if (viewing(); as a) {
        <dl class="grid grid-cols-2 gap-4 text-sm">
          <div><dt class="muted">Familiar</dt><dd class="font-semibold">{{ a.familyMember.fullName }}</dd></div>
          <div><dt class="muted">Parentesco</dt><dd class="font-semibold">{{ a.relationship }}</dd></div>
          <div><dt class="muted">Estado</dt><dd><app-status [value]="a.status" /></dd></div>
          <div><dt class="muted">Teléfono</dt><dd class="font-semibold">{{ a.familyMember.phone || '—' }}</dd></div>
          <div><dt class="muted">Otorgada</dt><dd class="font-semibold">{{ a.grantedAt | fdatetime }}</dd></div>
          <div><dt class="muted">Revocada</dt><dd class="font-semibold">{{ a.revokedAt ? (a.revokedAt | fdatetime) : '—' }}</dd></div>
        </dl>
      }
    </app-modal>

    <!-- Revocar -->
    <app-modal [open]="!!revoking()" (closed)="revoking.set(null)" title="¿Revocar el acceso?">
      @if (revoking(); as a) {
        <p class="text-sm muted">{{ a.familyMember.fullName }} ya no podrá consultar tu plan ni tu historial. Podrás volver a autorizarlo después.</p>
        <div class="mt-6 flex justify-end gap-2">
          <button class="btn-secondary" (click)="revoking.set(null)">Cancelar</button>
          <button class="btn-danger" [disabled]="saving()" (click)="revoke(a)"><app-icon name="shield-off" [size]="16" /> Revocar acceso</button>
        </div>
      }
    </app-modal>
  `,
})
export class AuthorizationsPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private toasts = inject(Toasts);

  protected id = computed(() => this.auth.me()?.patientId);
  protected list = this.api.resource<Authorization[]>(() => (this.id() ? `/api/patients/${this.id()}/authorizations` : undefined), ['authorizations']);
  protected relationships = ['Hija', 'Hijo', 'Esposa', 'Esposo', 'Madre', 'Padre', 'Hermana', 'Hermano', 'Otro familiar', 'Cuidador/a'];
  protected formOpen = signal(false);
  protected viewing = signal<Authorization | null>(null);
  protected revoking = signal<Authorization | null>(null);
  protected saving = signal(false);
  protected error = signal<ApiError | null>(null);
  protected f = this.blank();

  private blank() {
    return { fullName: '', documentNumber: '', phone: '', relationship: '', canViewPlan: true, canViewHistory: true, canRequestServices: true };
  }

  scopes(a: Authorization) {
    return [
      { label: 'Plan', on: a.canViewPlan },
      { label: 'Historial', on: a.canViewHistory },
      { label: 'Solicitar servicios', on: a.canRequestServices },
    ];
  }

  err(field: string) {
    return this.error()?.fieldErrors[field];
  }

  openForm() {
    this.f = this.blank();
    this.error.set(null);
    this.formOpen.set(true);
  }

  async save() {
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.api.post(`/api/patients/${this.id()}/authorizations`, this.f);
      this.formOpen.set(false);
      this.toasts.success('Familiar autorizado', `${this.f.fullName} ya puede consultar la información permitida.`);
      this.list.reload();
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.saving.set(false);
    }
  }

  async revoke(a: Authorization) {
    this.saving.set(true);
    try {
      await this.api.post(`/api/authorizations/${a.id}/revoke`);
      this.revoking.set(null);
      this.toasts.success('Acceso revocado', `${a.familyMember.fullName} ya no puede consultar tu información.`);
      this.list.reload();
    } catch (e) {
      this.toasts.error((e as ApiError).message);
    } finally {
      this.saving.set(false);
    }
  }
}

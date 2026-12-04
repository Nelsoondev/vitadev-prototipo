import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Api, ApiError } from '../../core/api';
import { Auth } from '../../core/auth';
import { Me } from '../../core/models';
import { Toasts } from '../../core/toast';
import { Icon } from '../../shared/icon';
import { ErrorBox } from '../../shared/ui';
import { PublicFrame } from '../access/public-frame';

/** P06 · HU02: registro de paciente adulto dentro de la cobertura inicial. */
@Component({
  selector: 'app-register-patient',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PublicFrame, FormsModule, Icon, ErrorBox],
  template: `
    <app-public-frame>
      <div class="mt-4 animate-fade-up">
        <p class="font-mono text-[11px] font-semibold text-slate-400">P06 · HU02</p>
        <h1 class="h-page mt-1">Registro de paciente</h1>
        <p class="mt-1.5 text-sm muted">Para personas de 18 años o más con domicilio en la cobertura inicial. Usa datos ficticios.</p>
      </div>

      <form class="card card-pad mt-6 space-y-5" (ngSubmit)="submit()" novalidate>
        <app-error [error]="error()" />

        <div class="grid gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="fn">Nombres *</label>
            <input id="fn" class="input" [class.invalid]="err('firstNames')" [(ngModel)]="f.firstNames" name="firstNames" autocomplete="off" />
            @if (err('firstNames'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label" for="ln">Apellidos *</label>
            <input id="ln" class="input" [class.invalid]="err('lastNames')" [(ngModel)]="f.lastNames" name="lastNames" autocomplete="off" />
            @if (err('lastNames'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label" for="doc">Documento (ficticio) *</label>
            <input id="doc" class="input" [class.invalid]="err('documentNumber')" [(ngModel)]="f.documentNumber" name="documentNumber" inputmode="numeric" />
            @if (err('documentNumber'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label" for="bd">Fecha de nacimiento *</label>
            <input id="bd" type="date" class="input" [class.invalid]="err('birthDate') || minor()" [ngModel]="birth()" (ngModelChange)="birth.set($event)" name="birthDate" />
            @if (err('birthDate'); as e) { <p class="field-error">{{ e }}</p> }
            @else if (minor()) { <p class="field-error">Tiene {{ age() }} años: VitaDev atiende solo a mayores de 18.</p> }
            @else if (age() !== null) { <p class="hint">{{ age() }} años</p> }
          </div>
          <div>
            <label class="label" for="ph">Teléfono *</label>
            <input id="ph" class="input" [class.invalid]="err('phone')" [(ngModel)]="f.phone" name="phone" inputmode="tel" />
            @if (err('phone'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div>
            <label class="label" for="di">Distrito *</label>
            <select id="di" class="input" [class.invalid]="err('district')" [ngModel]="district()" (ngModelChange)="district.set($event)" name="district">
              <option value="">Selecciona…</option>
              @for (d of districts(); track d) { <option [value]="d">{{ d }}</option> }
              <option value="Callao">Callao (fuera de cobertura)</option>
              <option value="La Molina">La Molina (fuera de cobertura)</option>
            </select>
            @if (err('district'); as e) { <p class="field-error">{{ e }}</p> }
            @else if (outside()) { <p class="field-error">Fuera de la cobertura inicial.</p> }
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="ad">Dirección *</label>
            <input id="ad" class="input" [class.invalid]="err('address')" [(ngModel)]="f.address" name="address" placeholder="Av. Ejemplo 123 (ficticia)" />
            @if (err('address'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5 dark:border-slate-800">
          <button type="button" class="btn-ghost btn-sm" (click)="fillDemo()"><app-icon name="sparkles" [size]="14" /> Autocompletar datos ficticios</button>
          <div class="flex gap-2">
            <button type="button" class="btn-secondary" (click)="cancel()">Cancelar</button>
            <button type="submit" class="btn-primary" [disabled]="saving()">
              @if (saving()) { <span class="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white"></span> }
              Registrar
            </button>
          </div>
        </div>
      </form>
    </app-public-frame>
  `,
})
export class RegisterPatientPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private router = inject(Router);
  private toasts = inject(Toasts);

  protected f = { firstNames: '', lastNames: '', documentNumber: '', phone: '', address: '' };
  protected birth = signal('');
  protected district = signal('');
  protected saving = signal(false);
  protected error = signal<ApiError | null>(null);
  protected districts = computed(() => this.auth.catalog()?.districts ?? ['Santiago de Surco', 'San Borja', 'Surquillo', 'Miraflores']);

  protected age = computed(() => {
    const b = this.birth();
    if (!b) return null;
    const [y, m, d] = b.split('-').map(Number);
    const now = new Date();
    let a = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) a--;
    return a;
  });
  protected minor = computed(() => this.age() !== null && this.age()! < 18);
  protected outside = computed(() => !!this.district() && !this.districts().includes(this.district()));

  err(field: string) {
    return this.error()?.fieldErrors[field];
  }

  fillDemo() {
    this.f = { firstNames: 'Rosa María', lastNames: 'Paredes Lozano', documentNumber: String(70100000 + Math.floor(Math.random() * 9999)), phone: '999 123 456', address: 'Jr. Las Begonias 456 (ficticia)' };
    this.birth.set('1979-04-18');
    this.district.set('San Borja');
  }

  async submit() {
    this.saving.set(true);
    this.error.set(null);
    try {
      const r = await this.api.post<{ token: string; user: Me }>('/api/patients', { ...this.f, birthDate: this.birth() || null, district: this.district() });
      await this.auth.establish(r.token, r.user);
      this.toasts.success('Perfil creado', 'Ahora puedes autorizar a un familiar.');
      await this.router.navigateByUrl('/paciente/autorizaciones');
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.saving.set(false);
    }
  }

  cancel() {
    this.router.navigateByUrl('/');
  }
}

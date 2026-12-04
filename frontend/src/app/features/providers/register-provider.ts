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

/** P10 · HU06: solicitud de incorporación de prestador (estado inicial: Pendiente de revisión). */
@Component({
  selector: 'app-register-provider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PublicFrame, FormsModule, Icon, ErrorBox],
  template: `
    <app-public-frame>
      <div class="mt-4 animate-fade-up">
        <p class="font-mono text-[11px] font-semibold text-slate-400">P10 · HU06</p>
        <h1 class="h-page mt-1">Postula como prestador</h1>
        <p class="mt-1.5 text-sm muted">Tu solicitud quedará <strong>Pendiente de revisión</strong> hasta que el coordinador verifique tu documentación.</p>
      </div>

      <form class="mt-6 space-y-5" (ngSubmit)="submit()" novalidate>
        <app-error [error]="error()" />

        <section class="card card-pad space-y-4">
          <h2 class="h-section">1. Identificación</h2>
          <div class="grid gap-4 sm:grid-cols-2">
            <div class="sm:col-span-2">
              <label class="label">Nombre completo *</label>
              <input class="input" [class.invalid]="err('fullName')" [(ngModel)]="f.fullName" name="fullName" placeholder="Lic. Nombre Apellido" />
              @if (err('fullName'); as e) { <p class="field-error">{{ e }}</p> }
            </div>
            <div>
              <label class="label">Documento (ficticio) *</label>
              <input class="input" [class.invalid]="err('documentNumber')" [(ngModel)]="f.documentNumber" name="documentNumber" />
              @if (err('documentNumber'); as e) { <p class="field-error">{{ e }}</p> }
            </div>
            <div>
              <label class="label">N.º de colegiatura</label>
              <input class="input" [(ngModel)]="f.licenseNumber" name="licenseNumber" />
            </div>
            <div><label class="label">Teléfono</label><input class="input" [(ngModel)]="f.phone" name="phone" /></div>
            <div><label class="label">Correo</label><input class="input" [(ngModel)]="f.email" name="email" type="email" /></div>
          </div>
        </section>

        <section class="card card-pad space-y-4">
          <h2 class="h-section">2. Servicios y cobertura</h2>
          <div>
            <label class="label">Servicios que ofreces *</label>
            <div class="flex flex-wrap gap-2">
              @for (s of services(); track s) {
                <button type="button" class="chip" [class.on]="sel().services.includes(s)" (click)="toggle('services', s)">{{ s }}</button>
              }
            </div>
            @if (err('services'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
          <div class="grid gap-4 sm:grid-cols-2">
            <div><label class="label">Especialidad</label><input class="input" [(ngModel)]="f.specialty" name="specialty" /></div>
            <div><label class="label">Competencias</label><input class="input" [(ngModel)]="f.competencies" name="competencies" placeholder="Ej.: curaciones, vía periférica…" /></div>
          </div>
          <div>
            <label class="label">Distritos de cobertura *</label>
            <div class="flex flex-wrap gap-2">
              @for (d of districts(); track d) {
                <button type="button" class="chip" [class.on]="sel().districts.includes(d)" (click)="toggle('districts', d)"><app-icon name="map-pin" [size]="14" /> {{ d }}</button>
              }
            </div>
            @if (err('districts'); as e) { <p class="field-error">{{ e }}</p> }
          </div>
        </section>

        <section class="card card-pad">
          <h2 class="h-section">3. Documentos obligatorios</h2>
          <p class="mt-1 text-sm muted">Prototipo: se registra solo el nombre del archivo (no se almacenan documentos reales).</p>
          <div class="mt-4 space-y-2">
            @for (d of requiredDocs(); track d) {
              <div class="flex items-center gap-3 rounded-xl border p-3" [class]="docs()[d] ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-700'">
                <app-icon [name]="docs()[d] ? 'file-check' : 'file'" [class]="docs()[d] ? 'text-emerald-600' : 'text-slate-400'" />
                <div class="min-w-0 flex-1">
                  <p class="text-sm font-semibold">{{ d }}</p>
                  <p class="truncate text-xs muted">{{ docs()[d] || 'Sin adjuntar' }}</p>
                </div>
                <label class="btn-secondary btn-sm">
                  <app-icon name="upload" [size]="14" /> {{ docs()[d] ? 'Cambiar' : 'Adjuntar' }}
                  <input type="file" class="hidden" accept=".pdf,.jpg,.png" (change)="attach(d, $event)" />
                </label>
              </div>
            }
          </div>
          @if (error()?.problem?.errors?.['documents']; as msgs) {
            <ul class="mt-3 space-y-1">
              @for (m of msgs; track m) { <li class="field-error !mt-0">{{ m }}</li> }
            </ul>
          }
        </section>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <button type="button" class="btn-ghost btn-sm" (click)="fillDemo()"><app-icon name="sparkles" [size]="14" /> Autocompletar datos ficticios</button>
          <button class="btn-primary" [disabled]="saving()"><app-icon name="send" [size]="16" /> Enviar solicitud</button>
        </div>
      </form>
    </app-public-frame>
  `,
})
export class RegisterProviderPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private router = inject(Router);
  private toasts = inject(Toasts);

  protected f = { fullName: '', documentNumber: '', licenseNumber: '', phone: '', email: '', specialty: '', competencies: '' };
  protected sel = signal<{ services: string[]; districts: string[] }>({ services: [], districts: [] });
  protected docs = signal<Record<string, string>>({});
  protected saving = signal(false);
  protected error = signal<ApiError | null>(null);
  protected services = computed(() => this.auth.catalog()?.services ?? []);
  protected districts = computed(() => this.auth.catalog()?.districts ?? []);
  protected requiredDocs = computed(() => this.auth.catalog()?.requiredDocuments ?? []);

  err(field: string) {
    return this.error()?.fieldErrors[field];
  }

  toggle(key: 'services' | 'districts', v: string) {
    this.sel.update((s) => ({ ...s, [key]: s[key].includes(v) ? s[key].filter((x) => x !== v) : [...s[key], v] }));
  }

  attach(type: string, ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (file) this.docs.update((d) => ({ ...d, [type]: file.name }));
  }

  fillDemo() {
    this.f = {
      fullName: 'Lic. Sofía Herrera Campos', documentNumber: String(40100000 + Math.floor(Math.random() * 9999)),
      licenseNumber: 'CEP 10101 (ficticio)', phone: '988 111 222', email: 'sofia.herrera@demo.vitadev',
      specialty: 'Enfermería comunitaria', competencies: 'Curaciones, control de signos vitales',
    };
    this.sel.set({ services: ['Enfermería'], districts: ['Miraflores', 'Surquillo'] });
    // Se omite intencionalmente un documento para demostrar HU06-E2.
    const req = this.requiredDocs();
    this.docs.set(Object.fromEntries(req.slice(0, req.length - 1).map((d) => [d, `${d.toLowerCase().replace(/ /g, '-')}.pdf`])));
  }

  async submit() {
    this.saving.set(true);
    this.error.set(null);
    try {
      const documents = Object.entries(this.docs()).map(([type, fileName]) => ({ type, fileName }));
      const r = await this.api.post<{ token: string; user: Me }>('/api/providers', { ...this.f, ...this.sel(), documents });
      await this.auth.establish(r.token, r.user);
      this.toasts.success('Solicitud enviada', 'Quedó Pendiente de revisión por el coordinador.');
      await this.router.navigateByUrl('/prestador/registro');
    } catch (e) {
      this.error.set(e as ApiError);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      this.saving.set(false);
    }
  }
}

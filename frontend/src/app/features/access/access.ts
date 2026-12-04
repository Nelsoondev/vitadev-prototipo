import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api, errorOf } from '../../core/api';
import { Auth, ROLE_HOME } from '../../core/auth';
import { Persona, Role } from '../../core/models';
import { Toasts } from '../../core/toast';
import { Icon } from '../../shared/icon';
import { Avatar, ErrorBox, StatusBadge } from '../../shared/ui';

const ROLES: { role: Role; title: string; text: string; icon: string; gradient: string }[] = [
  { role: 'Patient', title: 'Paciente', text: 'Registra tu perfil y decide qué familiares pueden ver tu información.', icon: 'user', gradient: 'from-sky-500 to-sky-700' },
  { role: 'Family', title: 'Familiar autorizado', text: 'Consulta el plan, solicita atenciones y sigue el historial.', icon: 'users', gradient: 'from-violet-500 to-violet-700' },
  { role: 'Provider', title: 'Profesional / Prestador', text: 'Gestiona tu disponibilidad, acepta visitas y registra atenciones.', icon: 'stethoscope', gradient: 'from-brand-500 to-brand-700' },
  { role: 'Coordinator', title: 'Coordinador VitaDev', text: 'Verifica prestadores, asigna visitas y resuelve cambios.', icon: 'route', gradient: 'from-amber-500 to-orange-600' },
];

const FLOW = [
  { icon: 'user-plus', title: 'Registro y autorización', text: 'El paciente se registra y autoriza a un familiar.' },
  { icon: 'clipboard-check', title: 'Plan confirmado', text: 'Un profesional autorizado confirma el plan domiciliario.' },
  { icon: 'calendar-plus', title: 'Solicitud', text: 'El familiar solicita una actividad pendiente del plan.' },
  { icon: 'user-check', title: 'Asignación', text: 'El coordinador elige un prestador aprobado y disponible.' },
  { icon: 'check-circle', title: 'Aceptación', text: 'El prestador acepta y su franja queda ocupada.' },
  { icon: 'heart-pulse', title: 'Atención registrada', text: 'La actividad pasa a Realizada en plan e historial.' },
  { icon: 'swap', title: 'Cambios trazables', text: 'Reprogramaciones y reemplazos conservan la visita original.' },
];

@Component({
  selector: 'app-access',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, Avatar, RouterLink, StatusBadge, ErrorBox],
  template: `
    <div class="relative overflow-hidden">
      <div class="pointer-events-none absolute inset-x-0 -top-40 -z-10 h-[38rem] hero-glow"></div>

      <header class="mx-auto flex max-w-6xl items-center justify-between px-4 py-5 sm:px-8">
        <div class="flex items-center gap-2.5">
          <span class="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-lg shadow-brand-700/30">
            <app-icon name="heart-pulse" [size]="22" />
          </span>
          <span class="text-xl font-extrabold tracking-tight">Vita<span class="text-brand-600">Dev</span></span>
        </div>
        <span class="hidden rounded-full bg-white/70 px-3 py-1 text-xs font-medium text-slate-600 ring-1 ring-slate-200 backdrop-blur sm:inline dark:bg-slate-900/70 dark:text-slate-300 dark:ring-slate-700">
          Prototipo MVP · Agile Project Management · UPC 2026-2
        </span>
      </header>

      <section class="mx-auto max-w-6xl px-4 pt-8 pb-12 text-center sm:px-8 sm:pt-14">
        <span class="inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-800 ring-1 ring-brand-200 dark:bg-brand-950 dark:text-brand-200 dark:ring-brand-800">
          <app-icon name="sparkles" [size]="14" /> Cuidados domiciliarios después del alta hospitalaria
        </span>
        <h1 class="mx-auto mt-5 max-w-3xl text-4xl font-extrabold tracking-tight text-slate-900 sm:text-6xl dark:text-white">
          Todo el equipo de cuidado, <span class="bg-gradient-to-r from-brand-600 to-emerald-500 bg-clip-text text-transparent">coordinado en casa.</span>
        </h1>
        <p class="mx-auto mt-5 max-w-2xl text-base text-slate-600 sm:text-lg dark:text-slate-300">
          Paciente, familia, profesionales y coordinación alrededor de un mismo plan domiciliario, con trazabilidad de cada visita, reprogramación y reemplazo.
        </p>
        <div class="mt-6 flex flex-wrap justify-center gap-2 text-xs">
          @for (d of districts; track d) {
            <span class="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 font-medium text-slate-600 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700">
              <app-icon name="map-pin" [size]="12" class="text-brand-600" /> {{ d }}
            </span>
          }
        </div>
      </section>

      <section class="mx-auto max-w-6xl px-4 pb-10 sm:px-8">
        <div class="mb-5 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <p class="font-mono text-[11px] font-semibold text-slate-400">P01 · HU01</p>
            <h2 class="text-2xl font-bold tracking-tight">Elige un perfil para explorar</h2>
            <p class="mt-1 text-sm muted">Acceso demostrativo con personas ficticias. Cada perfil ve solo las opciones permitidas para su rol.</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <a routerLink="/registro/paciente" class="btn-primary"><app-icon name="user-plus" /> Registrarme como paciente</a>
            <a routerLink="/registro/prestador" class="btn-secondary"><app-icon name="stethoscope" /> Postular como prestador</a>
          </div>
        </div>

        <app-error [error]="loadError()" />

        <div class="grid gap-4 md:grid-cols-2">
          @for (r of roles; track r.role; let i = $index) {
            <div class="card overflow-hidden animate-fade-up" [style.animation-delay.ms]="i * 60">
              <div class="flex items-start gap-4 p-5">
                <span class="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br text-white shadow-lg" [class]="r.gradient">
                  <app-icon [name]="r.icon" [size]="22" />
                </span>
                <div>
                  <h3 class="text-lg font-bold">{{ r.title }}</h3>
                  <p class="text-sm muted">{{ r.text }}</p>
                </div>
              </div>
              <div class="space-y-1 border-t border-slate-100 p-2 dark:border-slate-800">
                @for (p of byRole()[r.role]; track p.id) {
                  <button class="group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition hover:bg-brand-50/70 disabled:opacity-60 dark:hover:bg-slate-800"
                    [disabled]="busy() !== null" (click)="enter(p)">
                    <app-avatar [name]="p.displayName" [size]="36" />
                    <span class="min-w-0 flex-1">
                      <span class="block truncate text-sm font-semibold text-slate-900 dark:text-white">{{ p.displayName }}</span>
                      <span class="block truncate text-xs muted">{{ p.subtitle }}</span>
                    </span>
                    @if (p.providerStatus && p.providerStatus !== 'Approved') {
                      <app-status [value]="p.providerStatus" />
                    }
                    @if (busy() === p.id) {
                      <span class="size-4 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600"></span>
                    } @else {
                      <app-icon name="arrow-right" [size]="16" class="text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-brand-600" />
                    }
                  </button>
                } @empty {
                  <div class="space-y-2 p-2">
                    <div class="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"></div>
                    <div class="h-12 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"></div>
                  </div>
                }
              </div>
            </div>
          }
        </div>
      </section>

      <section class="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
        <div class="card card-pad">
          <p class="eyebrow">Flujo de extremo a extremo</p>
          <h2 class="mt-1 text-xl font-bold">De la indicación clínica a la atención registrada</h2>
          <ol class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-7">
            @for (s of flow; track s.title; let i = $index) {
              <li class="relative rounded-2xl bg-slate-50 p-4 dark:bg-slate-800/50">
                <span class="absolute top-3 right-3 font-mono text-[11px] font-bold text-slate-300 dark:text-slate-600">{{ i + 1 }}</span>
                <span class="grid size-9 place-items-center rounded-xl bg-white text-brand-700 shadow-sm dark:bg-slate-900 dark:text-brand-300">
                  <app-icon [name]="s.icon" [size]="18" />
                </span>
                <p class="mt-3 text-sm font-bold">{{ s.title }}</p>
                <p class="mt-1 text-xs muted">{{ s.text }}</p>
              </li>
            }
          </ol>
        </div>
        <p class="mt-6 text-center text-xs muted">
          Prototipo académico: datos clínicos y personales ficticios; no se prestan servicios de salud reales. La selección de perfil simula el acceso por rol y no constituye autenticación real.
        </p>
      </section>
    </div>
  `,
})
export class AccessPage {
  private api = inject(Api);
  private auth = inject(Auth);
  private toasts = inject(Toasts);

  protected roles = ROLES;
  protected flow = FLOW;
  protected districts = ['Santiago de Surco', 'San Borja', 'Surquillo', 'Miraflores'];
  protected busy = signal<string | null>(null);
  protected personas = this.api.resource<Persona[]>(() => '/api/auth/personas', ['personas']);
  protected loadError = computed(() => errorOf(this.personas));
  protected byRole = computed(() => {
    const out: Record<string, Persona[]> = { Patient: [], Family: [], Provider: [], Coordinator: [] };
    for (const p of this.personas.value() ?? []) out[p.role].push(p);
    return out;
  });

  constructor() {
    // Si ya hay una sesión demo activa, se ofrece volver a su panel.
    const me = this.auth.me();
    if (me) this.toasts.info(`Sesión activa: ${me.displayName}`, 'Puedes continuar o elegir otro perfil.', ROLE_HOME[me.role]);
  }

  async enter(p: Persona) {
    this.busy.set(p.id);
    try {
      await this.auth.loginAs(p.id);
    } catch {
      this.toasts.error('No se pudo ingresar', 'Verifica la conexión con el servidor.');
    } finally {
      this.busy.set(null);
    }
  }
}

import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { Api, storage } from '../core/api';
import { Auth, ROLE_HOME, ROLE_LABEL } from '../core/auth';
import { Persona, Role } from '../core/models';
import { Realtime } from '../core/realtime';
import { Toasts } from '../core/toast';
import { AgoPipe } from '../shared/format';
import { Icon } from '../shared/icon';
import { Avatar } from '../shared/ui';

interface NavItem {
  label: string;
  path: string;
  icon: string;
  screen?: string;
  sim?: boolean;
  exact?: boolean;
}

const NAV: Record<Role, NavItem[]> = {
  Patient: [
    { label: 'Inicio', path: '/paciente', icon: 'home', screen: 'P02', exact: true },
    { label: 'Familiares autorizados', path: '/paciente/autorizaciones', icon: 'shield-check', screen: 'P07' },
    { label: 'Mi plan de cuidados', path: '/paciente/plan', icon: 'clipboard', screen: 'P09' },
    { label: 'Solicitar atención', path: '/paciente/solicitar', icon: 'calendar-plus', screen: 'P13' },
    { label: 'Próximas visitas', path: '/paciente/visitas', icon: 'calendar', screen: 'P17' },
    { label: 'Historial', path: '/paciente/historial', icon: 'history', screen: 'P19' },
    { label: 'Pagos', path: '/paciente/pagos', icon: 'card', sim: true },
  ],
  Family: [
    { label: 'Inicio', path: '/familiar', icon: 'home', screen: 'P03', exact: true },
    { label: 'Plan de cuidados', path: '/familiar/plan', icon: 'clipboard', screen: 'P09' },
    { label: 'Solicitar atención', path: '/familiar/solicitar', icon: 'calendar-plus', screen: 'P13' },
    { label: 'Próximas visitas', path: '/familiar/visitas', icon: 'calendar', screen: 'P17' },
    { label: 'Historial', path: '/familiar/historial', icon: 'history', screen: 'P19' },
    { label: 'Servicios e incidencias', path: '/familiar/servicios', icon: 'layers', sim: true },
    { label: 'Pagos', path: '/familiar/pagos', icon: 'card', sim: true },
  ],
  Provider: [
    { label: 'Inicio', path: '/prestador', icon: 'home', screen: 'P04', exact: true },
    { label: 'Mis visitas', path: '/prestador/visitas', icon: 'calendar', screen: 'P16·P17' },
    { label: 'Disponibilidad', path: '/prestador/disponibilidad', icon: 'calendar-clock', screen: 'P12' },
    { label: 'Planes de cuidado', path: '/prestador/planes', icon: 'clipboard-check', screen: 'P08' },
    { label: 'Mi registro', path: '/prestador/registro', icon: 'file-check', screen: 'P10' },
    { label: 'Liquidación', path: '/prestador/liquidacion', icon: 'wallet', sim: true },
  ],
  Coordinator: [
    { label: 'Panel', path: '/coordinador', icon: 'grid', screen: 'P05', exact: true },
    { label: 'Verificar prestadores', path: '/coordinador/prestadores', icon: 'user-check', screen: 'P11' },
    { label: 'Solicitudes', path: '/coordinador/solicitudes', icon: 'inbox', screen: 'P14·P15' },
    { label: 'Visitas y cambios', path: '/coordinador/visitas', icon: 'route', screen: 'P17·P20·P21' },
    { label: 'Incidencias', path: '/coordinador/incidencias', icon: 'alert', sim: true },
    { label: 'Laboratorio y farmacia', path: '/coordinador/servicios', icon: 'flask', sim: true },
    { label: 'Liquidaciones', path: '/coordinador/liquidaciones', icon: 'wallet', sim: true },
  ],
};

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  link: string | null;
  isRead: boolean;
  createdAt: string;
}

@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, Avatar, AgoPipe],
  template: `
    <div class="min-h-dvh lg:pl-72">
      <!-- Sidebar -->
      <aside class="fixed inset-y-0 left-0 z-40 w-72 -translate-x-full border-r border-slate-200 bg-white transition-transform lg:translate-x-0 dark:border-slate-800 dark:bg-slate-900"
        [class.translate-x-0]="menuOpen()">
        <div class="flex h-full flex-col">
          <a routerLink="/" class="flex items-center gap-2.5 px-6 pt-6 pb-5">
            <span class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-lg shadow-brand-700/30">
              <app-icon name="heart-pulse" [size]="20" />
            </span>
            <span class="text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">Vita<span class="text-brand-600">Dev</span></span>
          </a>

          @if (auth.me(); as me) {
            <div class="mx-4 mb-4 rounded-2xl bg-slate-50 p-3 dark:bg-slate-800/60">
              <div class="flex items-center gap-3">
                <app-avatar [name]="me.displayName" [size]="38" />
                <div class="min-w-0">
                  <p class="truncate text-sm font-bold text-slate-900 dark:text-white">{{ me.displayName }}</p>
                  <p class="truncate text-xs muted">{{ roleLabel() }}</p>
                </div>
              </div>
              @if (me.role === 'Family' && auth.patients().length) {
                <label class="mt-3 block">
                  <span class="text-[11px] font-semibold uppercase tracking-wide muted">Paciente</span>
                  <select class="input mt-1 !py-2" [value]="auth.patientId() ?? ''" (change)="auth.selectPatient($any($event.target).value)">
                    @for (p of auth.patients(); track p.id) {
                      <option [value]="p.id">{{ p.fullName }}{{ p.authorization?.status === 'Revoked' ? ' (revocada)' : '' }}</option>
                    }
                  </select>
                </label>
              }
            </div>
          }

          <nav class="flex-1 space-y-0.5 overflow-y-auto px-3">
            @for (item of nav(); track item.path) {
              <a [routerLink]="item.path" routerLinkActive="!bg-brand-50 !text-brand-800 dark:!bg-brand-950/70 dark:!text-brand-200 [&_.nav-icon]:!text-brand-600"
                [routerLinkActiveOptions]="{ exact: !!item.exact }" (click)="menuOpen.set(false)"
                class="group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">
                <app-icon [name]="item.icon" class="nav-icon text-slate-400 group-hover:text-slate-600" />
                <span class="flex-1 truncate">{{ item.label }}</span>
                @if (item.sim) {
                  <span class="rounded bg-violet-100 px-1.5 py-px text-[10px] font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-300">SIM</span>
                } @else if (item.screen) {
                  <span class="font-mono text-[10px] text-slate-400">{{ item.screen }}</span>
                }
              </a>
            }
          </nav>

          <div class="space-y-2 border-t border-slate-100 p-4 dark:border-slate-800">
            <button class="btn-ghost w-full !justify-start" (click)="resetDemo()">
              <app-icon name="refresh" /> Reiniciar datos demo
            </button>
            <button class="btn-ghost w-full !justify-start" (click)="auth.logout()">
              <app-icon name="logout" /> Salir del acceso demo
            </button>
          </div>
        </div>
      </aside>
      @if (menuOpen()) {
        <div class="fixed inset-0 z-30 bg-slate-950/40 lg:hidden" (click)="menuOpen.set(false)"></div>
      }

      <!-- Topbar -->
      <header class="sticky top-0 z-20 border-b border-slate-200/70 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/80">
        <div class="flex items-center gap-2 px-4 py-2.5 sm:px-8">
          <button class="btn-ghost btn-sm lg:hidden" (click)="menuOpen.set(true)" aria-label="Menú"><app-icon name="menu" [size]="20" /></button>
          <div class="hidden items-center gap-2 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 ring-1 ring-amber-200 sm:flex dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-900">
            <app-icon name="info" [size]="14" /> Acceso demostrativo · datos ficticios · no es autenticación real
          </div>
          <div class="flex-1"></div>

          <span class="hidden items-center gap-1.5 text-xs font-medium sm:flex" [class]="realtime.connected() ? 'text-emerald-600' : 'text-slate-400'"
            [title]="realtime.connected() ? 'Sincronización en tiempo real activa' : 'Sin conexión en tiempo real'">
            <span class="relative flex size-2">
              @if (realtime.connected()) {
                <span class="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60"></span>
              }
              <span class="relative inline-flex size-2 rounded-full" [class]="realtime.connected() ? 'bg-emerald-500' : 'bg-slate-300'"></span>
            </span>
            En vivo
          </span>

          <!-- Cambio rápido de persona -->
          <div class="relative">
            <button class="btn-secondary btn-sm" (click)="togglePersonas()">
              <app-icon name="users" [size]="16" /> <span class="hidden sm:inline">Cambiar perfil</span>
              <app-icon name="chevron-down" [size]="14" />
            </button>
            @if (personasOpen()) {
              <div class="fixed inset-0 z-40" (click)="personasOpen.set(false)"></div>
              <div class="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 animate-fade-up">
                <div class="max-h-[70vh] overflow-y-auto p-2">
                  @for (group of personaGroups(); track group.role) {
                    <p class="px-3 pt-3 pb-1 text-[11px] font-bold uppercase tracking-wider muted">{{ group.label }}</p>
                    @for (p of group.items; track p.id) {
                      <button class="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800"
                        [class.bg-brand-50]="p.id === auth.me()?.id" (click)="switchTo(p)">
                        <app-avatar [name]="p.displayName" [size]="30" />
                        <span class="min-w-0">
                          <span class="block truncate text-sm font-semibold">{{ p.displayName }}</span>
                          <span class="block truncate text-xs muted">{{ p.subtitle }}</span>
                        </span>
                      </button>
                    }
                  }
                </div>
              </div>
            }
          </div>

          <!-- Notificaciones -->
          <div class="relative">
            <button class="btn-ghost btn-sm relative" (click)="toggleNotifications()" aria-label="Notificaciones">
              <app-icon name="bell" [size]="20" />
              @if (unread() > 0) {
                <span class="absolute -top-0.5 -right-0.5 grid min-w-4.5 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">{{ unread() }}</span>
              }
            </button>
            @if (notifOpen()) {
              <div class="fixed inset-0 z-40" (click)="notifOpen.set(false)"></div>
              <div class="absolute right-0 z-50 mt-2 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 animate-fade-up">
                <div class="border-b border-slate-100 px-4 py-3 text-sm font-bold dark:border-slate-800">Notificaciones</div>
                <div class="max-h-96 overflow-y-auto">
                  @for (n of notifications.value() ?? []; track n.id) {
                    <button class="flex w-full gap-3 border-b border-slate-50 px-4 py-3 text-left hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800" (click)="open(n.link)">
                      <span class="mt-1.5 size-2 shrink-0 rounded-full" [class]="n.isRead ? 'bg-transparent' : 'bg-brand-500'"></span>
                      <span class="min-w-0">
                        <span class="block text-sm font-semibold">{{ n.title }}</span>
                        <span class="block text-xs muted">{{ n.body }}</span>
                        <span class="mt-1 block text-[11px] text-slate-400">{{ n.createdAt | ago }}</span>
                      </span>
                    </button>
                  } @empty {
                    <p class="px-4 py-8 text-center text-sm muted">Sin notificaciones por ahora.</p>
                  }
                </div>
              </div>
            }
          </div>

          <button class="btn-ghost btn-sm" (click)="toggleTheme()" aria-label="Cambiar tema">
            <app-icon [name]="dark() ? 'sun' : 'moon'" [size]="18" />
          </button>
        </div>
      </header>

      <main class="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        <router-outlet />
      </main>
    </div>
  `,
})
export class Shell {
  protected auth = inject(Auth);
  protected realtime = inject(Realtime);
  private api = inject(Api);
  private router = inject(Router);
  private toasts = inject(Toasts);

  protected menuOpen = signal(false);
  protected personasOpen = signal(false);
  protected notifOpen = signal(false);
  protected personas = signal<Persona[]>([]);
  protected dark = signal(document.documentElement.classList.contains('dark'));

  protected nav = computed(() => NAV[this.auth.role() ?? 'Patient']);
  protected roleLabel = computed(() => ROLE_LABEL[this.auth.role() ?? 'Patient']);
  protected notifications = this.api.resource<NotificationItem[]>(() => (this.auth.me() ? '/api/notifications' : undefined), ['notifications']);
  protected unread = computed(() => (this.notifications.value() ?? []).filter((n) => !n.isRead).length);
  protected personaGroups = computed(() =>
    (['Patient', 'Family', 'Provider', 'Coordinator'] as Role[])
      .map((role) => ({ role, label: ROLE_LABEL[role], items: this.personas().filter((p) => p.role === role) }))
      .filter((g) => g.items.length),
  );

  constructor() {
    // Notificaciones en vivo → toast con enlace.
    effect(() => {
      const n = this.realtime.lastNotification();
      if (n) untracked(() => this.toasts.info(n.title, n.body, this.resolve(n.link)));
    });
    // Cambios de autorizaciones/perfiles → refrescar contexto del usuario.
    const authTick = this.realtime.tick(['authorizations', 'providers', 'personas']);
    effect(() => {
      if (authTick() > 0)
        untracked(() => {
          this.auth.refreshMe();
          this.auth.loadPatients();
        });
    });
    effect(() => {
      if (this.realtime.resets() > 0) untracked(() => this.toasts.info('Datos de demostración restablecidos'));
    });
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => window.scrollTo({ top: 0 }));
  }

  private resolve(link: string | null) {
    if (!link) return null;
    const home = ROLE_HOME[this.auth.role() ?? 'Patient'];
    return Object.values(ROLE_HOME).some((h) => link.startsWith(h)) ? link : `${home}${link}`;
  }

  async togglePersonas() {
    this.personasOpen.update((v) => !v);
    if (this.personasOpen()) this.personas.set(await this.api.get<Persona[]>('/api/auth/personas'));
  }

  async switchTo(p: Persona) {
    this.personasOpen.set(false);
    await this.auth.loginAs(p.id);
    this.toasts.success(`Ahora navegas como ${p.displayName}`, ROLE_LABEL[p.role]);
  }

  async toggleNotifications() {
    this.notifOpen.update((v) => !v);
    if (!this.notifOpen() && this.unread() > 0) {
      await this.api.post('/api/notifications/read-all');
      this.notifications.reload();
    }
  }

  open(link: string | null) {
    this.toggleNotifications();
    const target = this.resolve(link);
    if (target) this.router.navigateByUrl(target);
  }

  toggleTheme() {
    const dark = !this.dark();
    this.dark.set(dark);
    document.documentElement.classList.toggle('dark', dark);
    storage.set('vitadev.theme', dark ? 'dark' : 'light');
  }

  async resetDemo() {
    if (!confirm('¿Restablecer todos los datos ficticios de la demostración?')) return;
    await this.api.post('/api/demo/reset');
    await this.auth.logout();
  }
}

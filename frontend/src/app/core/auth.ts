import { computed, inject, Injectable, signal } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Api, storage, tokenStore } from './api';
import { Catalog, Me, PatientOption, Role } from './models';
import { Realtime } from './realtime';

export const ROLE_HOME: Record<Role, string> = {
  Patient: '/paciente',
  Family: '/familiar',
  Provider: '/prestador',
  Coordinator: '/coordinador',
};

export const ROLE_LABEL: Record<Role, string> = {
  Patient: 'Paciente',
  Family: 'Familiar autorizado',
  Provider: 'Profesional / Prestador',
  Coordinator: 'Coordinador VitaDev',
};

/** Sesión del acceso demostrativo (no es autenticación real). */
@Injectable({ providedIn: 'root' })
export class Auth {
  private api = inject(Api);
  private realtime = inject(Realtime);
  private router = inject(Router);

  readonly me = signal<Me | null>(null);
  readonly ready = signal(false);
  readonly catalog = signal<Catalog | null>(null);
  readonly role = computed(() => this.me()?.role ?? null);

  /** Paciente seleccionado por el familiar (o el propio paciente). */
  readonly patientId = signal<string | null>(null);
  readonly patients = signal<PatientOption[]>([]);
  readonly currentPatient = computed(() => this.patients().find((p) => p.id === this.patientId()) ?? null);

  async init() {
    this.api.get<Catalog>('/api/catalog').then((c) => this.catalog.set(c)).catch(() => {});
    const token = tokenStore.get();
    if (token) {
      try {
        const me = await this.api.get<Me>('/api/auth/me');
        await this.establish(token, me);
      } catch {
        tokenStore.set(null);
      }
    }
    this.ready.set(true);
  }

  async loginAs(userId: string) {
    const r = await this.api.post<{ token: string; user: Me }>('/api/auth/demo', { userId });
    await this.establish(r.token, r.user);
    await this.router.navigateByUrl(ROLE_HOME[r.user.role]);
  }

  async establish(token: string, me: Me) {
    tokenStore.set(token);
    this.me.set(me);
    this.realtime.connect(token);
    await this.loadPatients();
  }

  async refreshMe() {
    if (!tokenStore.get()) return;
    try {
      this.me.set(await this.api.get<Me>('/api/auth/me'));
    } catch {
      /* ignorar */
    }
  }

  async loadPatients() {
    const me = this.me();
    if (!me || (me.role !== 'Family' && me.role !== 'Patient')) {
      this.patients.set([]);
      this.patientId.set(null);
      return;
    }
    const list = await this.api.get<PatientOption[]>('/api/patients').catch(() => []);
    this.patients.set(list);
    const saved = storage.get(`vitadev.patient.${me.id}`);
    const pick = list.find((p) => p.id === saved) ?? list.find((p) => p.authorization?.status !== 'Revoked') ?? list[0];
    this.patientId.set(me.role === 'Patient' ? me.patientId : (pick?.id ?? null));
  }

  selectPatient(id: string) {
    this.patientId.set(id);
    const me = this.me();
    if (me) storage.set(`vitadev.patient.${me.id}`, id);
  }

  async logout() {
    tokenStore.set(null);
    this.me.set(null);
    this.patients.set([]);
    this.patientId.set(null);
    await this.realtime.disconnect();
    await this.router.navigateByUrl('/');
  }
}

/** HU01: cada sección solo es accesible para su rol; el resto ve "acceso restringido". */
export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(Auth);
    const router = inject(Router);
    const role = auth.role();
    if (!role) return router.createUrlTree(['/']);
    return roles.includes(role) ? true : router.createUrlTree(['/restringido']);
  };
}

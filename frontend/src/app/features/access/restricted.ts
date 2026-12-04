import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth, ROLE_HOME, ROLE_LABEL } from '../../core/auth';
import { Icon } from '../../shared/icon';
import { PublicFrame } from './public-frame';

/** HU01-E2: un rol intenta abrir una sección que no le corresponde. */
@Component({
  selector: 'app-restricted',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PublicFrame, Icon, RouterLink],
  template: `
    <app-public-frame>
      <div class="card card-pad mt-10 text-center animate-fade-up">
        <span class="mx-auto grid size-16 place-items-center rounded-3xl bg-rose-100 text-rose-600 dark:bg-rose-950 dark:text-rose-300">
          <app-icon name="lock" [size]="30" />
        </span>
        <p class="mt-2 font-mono text-[11px] text-slate-400">HU01-E2</p>
        <h1 class="mt-3 text-2xl font-bold">Operación restringida</h1>
        <p class="mx-auto mt-2 max-w-md text-sm muted">
          @if (auth.me(); as me) {
            Tu perfil <strong>{{ role() }}</strong> no tiene permiso para acceder a esta sección. Solo se muestran las opciones permitidas para tu rol.
          } @else {
            Selecciona un perfil de acceso demostrativo para continuar.
          }
        </p>
        <a [routerLink]="home()" class="btn-primary mt-6">Ir a mi panel</a>
      </div>
    </app-public-frame>
  `,
})
export class RestrictedPage {
  protected auth = inject(Auth);
  protected role = computed(() => ROLE_LABEL[this.auth.role() ?? 'Patient']);
  protected home = computed(() => (this.auth.role() ? ROLE_HOME[this.auth.role()!] : '/'));
}

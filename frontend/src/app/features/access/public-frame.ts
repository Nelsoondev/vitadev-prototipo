import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth, ROLE_HOME } from '../../core/auth';
import { Icon } from '../../shared/icon';

/** Marco para pantallas públicas (registro, acceso restringido) fuera del panel. */
@Component({
  selector: 'app-public-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Icon],
  template: `
    <div class="min-h-dvh">
      <div class="hero-glow pointer-events-none fixed inset-x-0 -top-40 -z-10 h-[30rem]"></div>
      <header class="mx-auto flex max-w-3xl items-center justify-between px-4 py-5 sm:px-6">
        <a routerLink="/" class="flex items-center gap-2.5">
          <span class="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-lg shadow-brand-700/30">
            <app-icon name="heart-pulse" [size]="20" />
          </span>
          <span class="text-lg font-extrabold tracking-tight">Vita<span class="text-brand-600">Dev</span></span>
        </a>
        <a [routerLink]="home()" class="btn-ghost btn-sm"><app-icon name="arrow-left" [size]="16" /> {{ auth.me() ? 'Volver a mi panel' : 'Volver al inicio' }}</a>
      </header>
      <main class="mx-auto max-w-3xl px-4 pb-16 sm:px-6"><ng-content /></main>
    </div>
  `,
})
export class PublicFrame {
  protected auth = inject(Auth);
  readonly title = input<string>();
  protected home() {
    const me = this.auth.me();
    return me ? ROLE_HOME[me.role] : '/';
  }
}

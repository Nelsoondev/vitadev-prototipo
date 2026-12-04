import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Auth } from './core/auth';
import { Toasts } from './core/toast';
import { Icon } from './shared/icon';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, Icon],
  template: `
    @if (auth.ready()) {
      <router-outlet />
    } @else {
      <div class="grid min-h-dvh place-items-center">
        <div class="flex flex-col items-center gap-4 text-sm muted">
          <span class="grid size-14 animate-pulse place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-800 text-white shadow-xl shadow-brand-700/30">
            <app-icon name="heart-pulse" [size]="28" />
          </span>
          Conectando con VitaDev…
        </div>
      </div>
    }

    <div class="pointer-events-none fixed bottom-4 right-4 left-4 z-[60] flex flex-col items-end gap-2 sm:left-auto sm:w-96" aria-live="polite">
      @for (t of toasts.items(); track t.id) {
        <div class="pointer-events-auto flex w-full gap-3 rounded-2xl border bg-white p-4 shadow-2xl dark:bg-slate-900 animate-slide-in"
          [class]="borderOf(t.kind)">
          <span class="mt-0.5" [class]="colorOf(t.kind)"><app-icon [name]="iconOf(t.kind)" [size]="20" /></span>
          <div class="min-w-0 flex-1">
            <p class="text-sm font-semibold text-slate-900 dark:text-white">{{ t.title }}</p>
            @if (t.body) {
              <p class="mt-0.5 text-sm muted">{{ t.body }}</p>
            }
            @if (t.link) {
              <button class="mt-2 text-sm font-semibold text-brand-700 hover:underline dark:text-brand-300" (click)="go(t.link, t.id)">Ver detalle →</button>
            }
          </div>
          <button class="text-slate-400 hover:text-slate-600" (click)="toasts.dismiss(t.id)" aria-label="Cerrar"><app-icon name="x" [size]="16" /></button>
        </div>
      }
    </div>
  `,
})
export class App {
  protected auth = inject(Auth);
  protected toasts = inject(Toasts);
  private router = inject(Router);

  iconOf(k: string) {
    return ({ success: 'check-circle', error: 'alert-circle', warning: 'alert', info: 'bell' } as Record<string, string>)[k];
  }
  colorOf(k: string) {
    return ({ success: 'text-emerald-500', error: 'text-rose-500', warning: 'text-amber-500', info: 'text-brand-600' } as Record<string, string>)[k];
  }
  borderOf(k: string) {
    return ({ success: 'border-emerald-200 dark:border-emerald-900', error: 'border-rose-200 dark:border-rose-900', warning: 'border-amber-200', info: 'border-slate-200 dark:border-slate-700' } as Record<string, string>)[k];
  }
  go(link: string, id: number) {
    this.toasts.dismiss(id);
    this.router.navigateByUrl(link);
  }
}

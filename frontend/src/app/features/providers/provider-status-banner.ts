import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../../core/auth';
import { Icon } from '../../shared/icon';

/** Aviso del estado de verificación del prestador (HU06/HU07). */
@Component({
  selector: 'app-provider-status-banner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  template: `
    @switch (auth.me()?.provider?.status) {
      @case ('PendingReview') {
        <div class="mb-6 flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          <app-icon name="clock" class="mt-0.5 text-amber-600" />
          <div class="flex-1"><p class="font-semibold">Tu solicitud está pendiente de revisión</p>
            <p>Mientras no sea aprobada no aparecerás en asignaciones ni podrás publicar disponibilidad.</p></div>
          <a routerLink="/prestador/registro" class="btn-secondary btn-sm self-center">Ver registro</a>
        </div>
      }
      @case ('Observed') {
        <div class="mb-6 flex gap-3 rounded-2xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-200">
          <app-icon name="alert" class="mt-0.5 text-violet-600" />
          <div class="flex-1"><p class="font-semibold">Tu solicitud fue observada</p><p>Revisa el motivo indicado por el coordinador.</p></div>
          <a routerLink="/prestador/registro" class="btn-secondary btn-sm self-center">Ver motivo</a>
        </div>
      }
      @case ('Rejected') {
        <div class="mb-6 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
          <app-icon name="x-circle" class="mt-0.5 text-rose-600" />
          <div class="flex-1"><p class="font-semibold">Tu solicitud fue rechazada</p><p>No podrás recibir asignaciones.</p></div>
          <a routerLink="/prestador/registro" class="btn-secondary btn-sm self-center">Ver motivo</a>
        </div>
      }
    }
  `,
})
export class ProviderStatusBanner {
  protected auth = inject(Auth);
}

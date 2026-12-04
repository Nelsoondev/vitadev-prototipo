import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../../core/api';
import { DateTimePipe, FORMAT } from '../../shared/format';
import { auditVisual, TimelineItem, UI } from '../../shared/ui';

interface Summary {
  pendingProviders: number;
  pendingRequests: number;
  awaitingAcceptance: number;
  confirmedUpcoming: number;
  needsReplacement: number;
  pendingChanges: number;
  doneVisits: number;
  openIncidents: number;
  recent: { id: string; action: string; description: string; actorName: string; actorRole: string; createdAt: string; visitId: string | null; entityType: string }[];
}

/** P05 · Panel del coordinador. */
@Component({
  selector: 'app-coordinator-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, RouterLink],
  template: `
    <app-page-header screen="P05" eyebrow="Coordinación VitaDev" title="Centro de coordinación"
      subtitle="Prestadores por revisar, solicitudes por asignar y cambios de visita, sincronizados en tiempo real." />

    @if (s.value(); as s) {
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <a routerLink="/coordinador/prestadores"><app-stat label="Prestadores por revisar" [value]="s.pendingProviders" icon="user-check" tone="bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300" hint="HU07 · verificación" /></a>
        <a routerLink="/coordinador/solicitudes"><app-stat label="Solicitudes sin asignar" [value]="s.pendingRequests" icon="inbox" tone="bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300" hint="HU10 · asignación" /></a>
        <a routerLink="/coordinador/visitas"><app-stat label="Esperando aceptación" [value]="s.awaitingAcceptance" icon="clock" hint="HU11" /></a>
        <a routerLink="/coordinador/visitas"><app-stat label="Requieren reemplazo" [value]="s.needsReplacement + s.pendingChanges" icon="swap" tone="bg-violet-50 text-violet-700 dark:bg-violet-950 dark:text-violet-300" hint="HU15 · HU16 · ausencias y cambios" /></a>
      </div>

      <div class="mt-5 grid gap-5 lg:grid-cols-3">
        <div class="card card-pad lg:col-span-2">
          <div class="flex items-center justify-between">
            <h3 class="h-section">Actividad reciente</h3>
            <span class="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600"><span class="size-1.5 animate-pulse rounded-full bg-emerald-500"></span> En vivo</span>
          </div>
          <div class="mt-5"><app-timeline [items]="recent()" /></div>
        </div>
        <div class="space-y-4">
          <app-stat label="Visitas confirmadas próximas" [value]="s.confirmedUpcoming" icon="calendar" />
          <app-stat label="Atenciones realizadas" [value]="s.doneVisits" icon="clipboard-check" tone="bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300" />
          <a routerLink="/coordinador/incidencias" class="block"><app-stat label="Incidencias abiertas" [value]="s.openIncidents" icon="alert" tone="bg-rose-50 text-rose-700 dark:bg-rose-950 dark:text-rose-300" hint="Complementaria · simulación" /></a>
        </div>
      </div>
    } @else {
      <app-spinner />
    }
  `,
})
export class CoordinatorHomePage {
  private api = inject(Api);
  private dt = new DateTimePipe();
  protected s = this.api.resource<Summary>(() => '/api/coordinator/summary', ['visits', 'requests', 'providers', 'incidents', 'plans', 'authorizations']);
  protected recent = computed<TimelineItem[]>(() =>
    (this.s.value()?.recent ?? []).map((e) => ({
      title: e.description,
      meta: `${e.actorName} · ${this.dt.transform(e.createdAt)}`,
      ...auditVisual(e.action),
    })),
  );
}

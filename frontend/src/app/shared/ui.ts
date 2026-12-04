import { ChangeDetectionStrategy, Component, computed, input, model, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiError } from '../core/api';
import { initials, statusClass, statusDot, statusLabel } from './format';
import { Icon } from './icon';

@Component({
  selector: 'app-status',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex' },
  template: `<span class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset whitespace-nowrap" [class]="cls()">
    <span class="size-1.5 rounded-full" [class]="dot()"></span>{{ label() || text() }}</span>`,
})
export class StatusBadge {
  readonly value = input<string | null | undefined>();
  readonly label = input<string>();
  protected text = computed(() => statusLabel(this.value()));
  protected cls = computed(() => statusClass(this.value()));
  protected dot = computed(() => statusDot(this.value()));
}

@Component({
  selector: 'app-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex shrink-0' },
  template: `<span class="grid place-items-center rounded-full font-bold text-white" [class]="tone()"
    [style.width.px]="size()" [style.height.px]="size()" [style.font-size.px]="size() * 0.38">{{ letters() }}</span>`,
})
export class Avatar {
  readonly name = input.required<string>();
  readonly size = input(36);
  protected letters = computed(() => initials(this.name()));
  protected tone = computed(() => {
    const tones = ['bg-brand-600', 'bg-sky-600', 'bg-violet-600', 'bg-amber-600', 'bg-rose-600', 'bg-emerald-600', 'bg-indigo-600'];
    const h = [...this.name()].reduce((a, c) => a + c.charCodeAt(0), 0);
    return tones[h % tones.length];
  });
}

@Component({
  selector: 'app-page-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, RouterLink],
  template: `
    <div class="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-fade-up">
      <div class="min-w-0">
        @if (back()) {
          <a [routerLink]="back()" class="mb-3 inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-brand-700 dark:text-slate-400">
            <app-icon name="arrow-left" [size]="16" /> Volver
          </a>
        }
        <div class="flex flex-wrap items-center gap-2">
          @if (screen()) {
            <span class="rounded-md bg-slate-900/5 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-500 dark:bg-white/10 dark:text-slate-400">{{ screen() }}</span>
          }
          @if (eyebrow()) {
            <span class="eyebrow">{{ eyebrow() }}</span>
          }
        </div>
        <h1 class="h-page mt-1">{{ title() }}</h1>
        @if (subtitle()) {
          <p class="mt-1.5 max-w-2xl text-sm muted">{{ subtitle() }}</p>
        }
      </div>
      <div class="flex flex-wrap gap-2"><ng-content /></div>
    </div>
  `,
})
export class PageHeader {
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly eyebrow = input<string>();
  readonly screen = input<string>();
  readonly back = input<string>();
}

@Component({
  selector: 'app-empty',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 px-6 py-12 text-center dark:border-slate-700">
      <div class="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300">
        <app-icon [name]="icon()" [size]="22" />
      </div>
      <p class="mt-4 font-semibold text-slate-900 dark:text-white">{{ title() }}</p>
      @if (text()) {
        <p class="mt-1 max-w-sm text-sm muted">{{ text() }}</p>
      }
      <div class="mt-4"><ng-content /></div>
    </div>
  `,
})
export class EmptyState {
  readonly title = input.required<string>();
  readonly text = input<string>();
  readonly icon = input('inbox');
}

/** Bloque de error/restricción comprensible (HU01-E2, HU13-E2, etc.). */
@Component({
  selector: 'app-error',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (error(); as e) {
      @if (e.status === 403) {
        <div class="flex gap-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 dark:border-rose-900 dark:bg-rose-950/40 animate-fade-up">
          <div class="grid size-11 shrink-0 place-items-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-900/60 dark:text-rose-300">
            <app-icon name="shield-off" [size]="22" />
          </div>
          <div>
            <p class="font-bold text-rose-900 dark:text-rose-200">Acceso restringido</p>
            <p class="mt-0.5 text-sm text-rose-800 dark:text-rose-300">{{ e.message }}</p>
          </div>
        </div>
      } @else {
        <div class="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200 animate-fade-up">
          <app-icon name="alert" [size]="20" class="mt-0.5 text-amber-600" />
          <div>
            <p class="font-semibold">{{ e.message }}</p>
            @if (e.allMessages.length) {
              <ul class="mt-1.5 list-disc space-y-0.5 pl-4">
                @for (m of e.allMessages; track $index) {
                  <li>{{ m }}</li>
                }
              </ul>
            }
          </div>
        </div>
      }
    }
  `,
})
export class ErrorBox {
  readonly error = input<ApiError | null>();
}

@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (open()) {
      <div class="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true">
        <div class="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" (click)="close()"></div>
        <div class="relative w-full rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl dark:bg-slate-900 animate-fade-up max-h-[92dvh] overflow-y-auto" [class]="width()">
          <div class="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4 dark:border-slate-800">
            <div>
              <h2 class="text-lg font-bold text-slate-900 dark:text-white">{{ title() }}</h2>
              @if (subtitle()) {
                <p class="mt-0.5 text-sm muted">{{ subtitle() }}</p>
              }
            </div>
            <button class="btn-ghost btn-sm -mr-2" (click)="close()" aria-label="Cerrar"><app-icon name="x" /></button>
          </div>
          <div class="px-6 py-5"><ng-content /></div>
        </div>
      </div>
    }
  `,
})
export class Modal {
  readonly open = model(false);
  readonly title = input.required<string>();
  readonly subtitle = input<string>();
  readonly width = input('sm:max-w-lg');
  readonly closed = output();
  close() {
    this.open.set(false);
    this.closed.emit();
  }
}

@Component({
  selector: 'app-spinner',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="flex items-center justify-center gap-3 py-12 text-sm muted">
    <span class="size-5 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600"></span>{{ text() }}</div>`,
})
export class Spinner {
  readonly text = input('Cargando…');
}

@Component({
  selector: 'app-stat',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="card card-pad h-full transition hover:-translate-y-0.5 hover:shadow-lg">
      <div class="flex items-center justify-between">
        <span class="text-sm font-medium muted">{{ label() }}</span>
        <span class="grid size-9 place-items-center rounded-xl" [class]="tone()"><app-icon [name]="icon()" [size]="18" /></span>
      </div>
      <p class="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">{{ value() }}</p>
      @if (hint()) {
        <p class="mt-1 text-xs muted">{{ hint() }}</p>
      }
    </div>
  `,
})
export class Stat {
  readonly label = input.required<string>();
  readonly value = input.required<string | number>();
  readonly icon = input('activity');
  readonly hint = input<string>();
  readonly tone = input('bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300');
}

export interface TimelineItem {
  title: string;
  meta?: string;
  at?: string | null;
  tone?: 'brand' | 'amber' | 'rose' | 'emerald' | 'sky' | 'violet' | 'slate';
  icon?: string;
}

@Component({
  selector: 'app-timeline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <ol class="relative space-y-5">
      @for (item of items(); track $index; let last = $last) {
        <li class="relative flex gap-3.5">
          @if (!last) {
            <span class="absolute left-[15px] top-8 h-[calc(100%-8px)] w-px bg-slate-200 dark:bg-slate-700"></span>
          }
          <span class="relative z-10 grid size-8 shrink-0 place-items-center rounded-full ring-4 ring-white dark:ring-slate-900" [class]="toneOf(item.tone)">
            <app-icon [name]="item.icon ?? 'activity'" [size]="15" />
          </span>
          <div class="min-w-0 pt-1">
            <p class="text-sm font-semibold text-slate-900 dark:text-slate-100">{{ item.title }}</p>
            @if (item.meta) {
              <p class="mt-0.5 text-xs muted">{{ item.meta }}</p>
            }
          </div>
        </li>
      }
    </ol>
  `,
})
export class Timeline {
  readonly items = input.required<TimelineItem[]>();
  toneOf(t?: string) {
    return (
      {
        amber: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
        rose: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300',
        emerald: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
        sky: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
        violet: 'bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300',
        slate: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300',
      } as Record<string, string>
    )[t ?? ''] ?? 'bg-brand-100 text-brand-700 dark:bg-brand-950 dark:text-brand-300';
  }
}

/** Mapea acciones de auditoría a icono/tono de la línea de tiempo. */
export function auditVisual(action: string): Pick<TimelineItem, 'icon' | 'tone'> {
  const map: Record<string, Pick<TimelineItem, 'icon' | 'tone'>> = {
    created: { icon: 'send', tone: 'sky' },
    assigned: { icon: 'user-plus', tone: 'brand' },
    accepted: { icon: 'check', tone: 'emerald' },
    rejected: { icon: 'x', tone: 'rose' },
    completed: { icon: 'clipboard-check', tone: 'emerald' },
    absence: { icon: 'user-x', tone: 'amber' },
    reschedule_proposed: { icon: 'calendar-clock', tone: 'sky' },
    reschedule_confirmed: { icon: 'calendar', tone: 'emerald' },
    replacement_proposed: { icon: 'swap', tone: 'violet' },
    replacement_confirmed: { icon: 'user-check', tone: 'emerald' },
    change_rejected: { icon: 'x-circle', tone: 'rose' },
    confirmed: { icon: 'shield-check', tone: 'emerald' },
    granted: { icon: 'shield-check', tone: 'brand' },
    revoked: { icon: 'shield-off', tone: 'rose' },
    registered: { icon: 'user', tone: 'brand' },
    reported: { icon: 'alert', tone: 'amber' },
    paid: { icon: 'card', tone: 'emerald' },
    approved: { icon: 'user-check', tone: 'emerald' },
    observed: { icon: 'alert', tone: 'violet' },
    applied: { icon: 'send', tone: 'sky' },
    draft: { icon: 'file', tone: 'slate' },
    availability: { icon: 'calendar-clock', tone: 'brand' },
    requested: { icon: 'flask', tone: 'sky' },
    advanced: { icon: 'arrow-right', tone: 'brand' },
  };
  return map[action] ?? { icon: 'activity', tone: 'slate' };
}

export const UI = [StatusBadge, Avatar, PageHeader, EmptyState, ErrorBox, Modal, Spinner, Stat, Timeline, Icon] as const;

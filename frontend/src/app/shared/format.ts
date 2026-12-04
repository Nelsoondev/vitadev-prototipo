import { Pipe, PipeTransform } from '@angular/core';

/** Etiquetas en español y tono visual de cada estado. */
type Tone = 'amber' | 'emerald' | 'slate' | 'sky' | 'rose' | 'violet' | 'brand';

const STATUS: Record<string, [string, Tone]> = {
  // Prestador
  PendingReview: ['Pendiente de revisión', 'amber'],
  Observed: ['Observado', 'violet'],
  Approved: ['Aprobado', 'emerald'],
  Rejected: ['Rechazado', 'rose'],
  // Plan
  Draft: ['Borrador', 'slate'],
  Confirmed: ['Confirmada', 'emerald'],
  PlanConfirmed: ['Confirmado', 'emerald'],
  PlanDraft: ['Borrador', 'slate'],
  // Sesión del plan
  Pending: ['Pendiente', 'amber'],
  Requested: ['Solicitada', 'sky'],
  Scheduled: ['Programada', 'brand'],
  Done: ['Realizada', 'emerald'],
  Cancelled: ['Cancelada', 'slate'],
  // Solicitud / visita
  PendingAssignment: ['Pendiente de asignación', 'amber'],
  PendingAcceptance: ['Pendiente de aceptación', 'sky'],
  // Franjas
  Free: ['Libre', 'emerald'],
  Reserved: ['Reservada', 'sky'],
  Occupied: ['Ocupada', 'rose'],
  // Autorización
  Active: ['Activa', 'emerald'],
  Revoked: ['Revocada', 'rose'],
  // Cambios
  PendingConfirmation: ['Pendiente de confirmación', 'sky'],
  // Asignaciones
  Proposed: ['Propuesta', 'sky'],
  Accepted: ['Aceptada', 'emerald'],
  Replaced: ['Reemplazada', 'violet'],
  // Complementarias
  Open: ['Abierta', 'rose'],
  InProgress: ['En atención', 'amber'],
  Resolved: ['Resuelta', 'emerald'],
  SampleTaken: ['Muestra tomada', 'brand'],
  ResultAvailable: ['Resultado disponible', 'emerald'],
  Preparing: ['En preparación', 'amber'],
  OnTheWay: ['En camino', 'sky'],
  Delivered: ['Entregado', 'emerald'],
  Paid: ['Pagado', 'emerald'],
  Calculated: ['Calculada', 'slate'],
  Realizada: ['Realizada', 'emerald'],
  Pendiente: ['Pendiente', 'amber'],
  Cancelada: ['Cancelada', 'slate'],
};

const TONES: Record<Tone, string> = {
  amber: 'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-400/20',
  emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-400/20',
  slate: 'bg-slate-100 text-slate-600 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-400/20',
  sky: 'bg-sky-50 text-sky-700 ring-sky-600/20 dark:bg-sky-950/60 dark:text-sky-300 dark:ring-sky-400/20',
  rose: 'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-400/20',
  violet: 'bg-violet-50 text-violet-700 ring-violet-600/20 dark:bg-violet-950/60 dark:text-violet-300 dark:ring-violet-400/20',
  brand: 'bg-brand-50 text-brand-700 ring-brand-600/20 dark:bg-brand-950/60 dark:text-brand-300 dark:ring-brand-400/20',
};

const DOT: Record<Tone, string> = {
  amber: 'bg-amber-500', emerald: 'bg-emerald-500', slate: 'bg-slate-400', sky: 'bg-sky-500',
  rose: 'bg-rose-500', violet: 'bg-violet-500', brand: 'bg-brand-500',
};

export const statusLabel = (s: string | null | undefined) => (s ? (STATUS[s]?.[0] ?? s) : '');
export const statusClass = (s: string | null | undefined) => TONES[STATUS[s ?? '']?.[1] ?? 'slate'];
export const statusDot = (s: string | null | undefined) => DOT[STATUS[s ?? '']?.[1] ?? 'slate'];

const dateFmt = new Intl.DateTimeFormat('es-PE', { weekday: 'short', day: 'numeric', month: 'short' });
const longFmt = new Intl.DateTimeFormat('es-PE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dtFmt = new Intl.DateTimeFormat('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'America/Lima' });

/** "2026-12-05" → Date local (sin desfase de zona horaria). */
export const parseDate = (d: string) => {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, day);
};
export const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

@Pipe({ name: 'status' })
export class StatusPipe implements PipeTransform {
  transform = statusLabel;
}

@Pipe({ name: 'fdate' })
export class DatePipe implements PipeTransform {
  transform(v: string | null | undefined, style: 'short' | 'long' = 'short') {
    if (!v) return '';
    const s = (style === 'long' ? longFmt : dateFmt).format(parseDate(v));
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
}

@Pipe({ name: 'ftime' })
export class TimePipe implements PipeTransform {
  transform(v: string | null | undefined) {
    return v ? v.slice(0, 5) : '';
  }
}

@Pipe({ name: 'fdatetime' })
export class DateTimePipe implements PipeTransform {
  transform(v: string | null | undefined) {
    return v ? dtFmt.format(new Date(v)) : '';
  }
}

@Pipe({ name: 'ago' })
export class AgoPipe implements PipeTransform {
  transform(v: string | null | undefined) {
    if (!v) return '';
    const diff = (Date.now() - new Date(v).getTime()) / 1000;
    if (diff < 60) return 'hace un momento';
    if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
    const d = Math.floor(diff / 86400);
    return d === 1 ? 'ayer' : `hace ${d} días`;
  }
}

@Pipe({ name: 'money' })
export class MoneyPipe implements PipeTransform {
  transform(v: number | null | undefined) {
    return `S/ ${(v ?? 0).toFixed(2)}`;
  }
}

export const initials = (name: string) =>
  name
    .replace(/^(Lic\.|Dr\.|Tec\.)\s*/, '')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

export const FORMAT = [StatusPipe, DatePipe, TimePipe, DateTimePipe, AgoPipe, MoneyPipe] as const;

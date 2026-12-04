import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Api, errorOf } from '../../core/api';
import { FORMAT } from '../../shared/format';
import { TimelineItem, UI } from '../../shared/ui';

export interface ProviderDto {
  id: string;
  fullName: string;
  documentNumber: string;
  licenseNumber: string;
  phone: string;
  email: string;
  services: string[];
  specialty: string;
  competencies: string;
  districts: string[];
  status: string;
  reviewReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  canConfirmPlans: boolean;
  visitFee: number;
  createdAt: string;
  documents: { id: string; type: string; fileName: string; uploadedAt: string }[];
  missingDocuments: string[];
}

/** P10 (seguimiento) · Estado de la solicitud de incorporación del prestador. */
@Component({
  selector: 'app-my-registration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT],
  template: `
    <app-page-header screen="P10 · HU06 · HU07" eyebrow="Mi registro" title="Solicitud de incorporación" />
    <app-error [error]="error()" />
    @if (p.value(); as p) {
      <div class="grid gap-5 lg:grid-cols-3">
        <div class="card card-pad lg:col-span-2">
          <div class="flex flex-wrap items-start justify-between gap-3">
            <div class="flex items-center gap-4">
              <app-avatar [name]="p.fullName" [size]="52" />
              <div>
                <h2 class="text-lg font-bold">{{ p.fullName }}</h2>
                <p class="text-sm muted">{{ p.specialty || p.services.join(', ') }} · {{ p.licenseNumber }}</p>
              </div>
            </div>
            <app-status [value]="p.status" />
          </div>
          @if (p.reviewReason) {
            <div class="mt-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50"><span class="muted">Motivo del coordinador:</span> {{ p.reviewReason }}</div>
          }
          <dl class="mt-5 grid gap-4 text-sm sm:grid-cols-2">
            <div><dt class="muted">Servicios</dt><dd class="font-semibold">{{ p.services.join(', ') }}</dd></div>
            <div><dt class="muted">Cobertura</dt><dd class="font-semibold">{{ p.districts.join(', ') }}</dd></div>
            <div><dt class="muted">Competencias</dt><dd>{{ p.competencies || '—' }}</dd></div>
            <div><dt class="muted">Contacto</dt><dd>{{ p.phone }} · {{ p.email }}</dd></div>
          </dl>
          <h3 class="h-section mt-6">Documentos</h3>
          <div class="mt-3 grid gap-2 sm:grid-cols-2">
            @for (d of p.documents; track d.id) {
              <div class="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700"><app-icon name="file-check" class="text-emerald-600" /> {{ d.type }}</div>
            }
            @for (m of p.missingDocuments; track m) {
              <div class="flex items-center gap-2 rounded-xl border border-dashed border-rose-300 p-3 text-sm text-rose-600"><app-icon name="alert-circle" /> Falta: {{ m }}</div>
            }
          </div>
        </div>
        <div class="card card-pad h-fit">
          <h3 class="h-section mb-5">Estado</h3>
          <app-timeline [items]="steps()" />
        </div>
      </div>
    } @else if (!error()) {
      <app-spinner />
    }
  `,
})
export class MyRegistrationPage {
  private api = inject(Api);
  protected p = this.api.resource<ProviderDto>(() => '/api/providers/me', ['providers']);
  protected error = computed(() => errorOf(this.p));
  protected steps = computed<TimelineItem[]>(() => {
    const p = this.p.value();
    if (!p) return [];
    const items: TimelineItem[] = [{ title: 'Solicitud enviada', meta: new Date(p.createdAt).toLocaleString('es-PE'), icon: 'send', tone: 'sky' }];
    if (p.status === 'PendingReview') items.push({ title: 'En revisión por el coordinador', meta: 'Pendiente', icon: 'clock', tone: 'amber' });
    else
      items.push({
        title: p.status === 'Approved' ? 'Aprobado · ya puedes recibir asignaciones' : p.status === 'Observed' ? 'Observado' : 'Rechazado',
        meta: `${p.reviewedBy ?? ''} · ${p.reviewedAt ? new Date(p.reviewedAt).toLocaleString('es-PE') : ''}`,
        icon: p.status === 'Approved' ? 'check' : 'alert',
        tone: p.status === 'Approved' ? 'emerald' : p.status === 'Observed' ? 'violet' : 'rose',
      });
    return items;
  });
}

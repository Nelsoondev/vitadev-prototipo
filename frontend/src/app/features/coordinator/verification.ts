import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Api, ApiError } from '../../core/api';
import { Toasts } from '../../core/toast';
import { FORMAT } from '../../shared/format';
import { UI } from '../../shared/ui';
import { ProviderDto } from '../providers/my-registration';

type Decision = 'Approved' | 'Observed' | 'Rejected';

/** P11 · HU07: bandeja de verificación de prestadores. */
@Component({
  selector: 'app-verification',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [...UI, ...FORMAT, FormsModule],
  template: `
    <app-page-header screen="P11 · HU07" eyebrow="Prestadores" title="Verificación de prestadores"
      subtitle="Solo los prestadores Aprobados pueden aparecer como elegibles en las asignaciones." />

    <div class="mb-5 flex flex-wrap gap-2">
      @for (f of filters; track f.key) {
        <button class="chip" [class.on]="filter() === f.key" (click)="filter.set(f.key)">{{ f.label }} <span class="text-xs opacity-60">{{ count(f.key) }}</span></button>
      }
    </div>

    <div class="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
      <div class="space-y-2">
        @for (p of visible(); track p.id) {
          <button class="card flex w-full items-center gap-3 p-4 text-left transition hover:shadow-lg" [class.!border-brand-500]="selectedId() === p.id" [class.ring-4]="selectedId() === p.id" [class.ring-brand-500/10]="selectedId() === p.id" (click)="select(p.id)">
            <app-avatar [name]="p.fullName" [size]="40" />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold">{{ p.fullName }}</span>
              <span class="block truncate text-xs muted">{{ p.services.join(', ') }} · {{ p.districts.length }} distritos</span>
            </span>
            <app-status [value]="p.status" />
          </button>
        } @empty {
          @if (list.isLoading()) { <app-spinner /> } @else { <app-empty icon="user-check" title="Sin prestadores en esta bandeja" /> }
        }
      </div>

      @if (selected(); as p) {
        <div class="card card-pad h-fit lg:sticky lg:top-20 animate-fade-up">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3">
              <app-avatar [name]="p.fullName" [size]="48" />
              <div>
                <h2 class="text-lg font-bold">{{ p.fullName }}</h2>
                <p class="text-sm muted">{{ p.licenseNumber }} · DNI {{ p.documentNumber }}</p>
              </div>
            </div>
            <app-status [value]="p.status" />
          </div>
          <dl class="mt-5 grid gap-3 text-sm sm:grid-cols-2">
            <div><dt class="muted">Servicios</dt><dd class="font-semibold">{{ p.services.join(', ') }}</dd></div>
            <div><dt class="muted">Especialidad</dt><dd class="font-semibold">{{ p.specialty || '—' }}</dd></div>
            <div class="sm:col-span-2"><dt class="muted">Competencias</dt><dd>{{ p.competencies || '—' }}</dd></div>
            <div class="sm:col-span-2"><dt class="muted">Cobertura</dt><dd class="flex flex-wrap gap-1.5 pt-1">@for (d of p.districts; track d) { <span class="rounded-md bg-slate-100 px-2 py-0.5 text-xs dark:bg-slate-800">{{ d }}</span> }</dd></div>
            <div><dt class="muted">Contacto</dt><dd>{{ p.phone }}</dd></div>
            <div><dt class="muted">Solicitud</dt><dd>{{ p.createdAt | fdatetime }}</dd></div>
          </dl>

          <h3 class="h-section mt-6">Documentos</h3>
          <div class="mt-3 space-y-2">
            @for (d of p.documents; track d.id) {
              <div class="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
                <app-icon name="file-check" class="text-emerald-600" />
                <span class="flex-1 font-medium">{{ d.type }}</span>
                <span class="truncate text-xs muted">{{ d.fileName }}</span>
              </div>
            }
            @for (m of p.missingDocuments; track m) {
              <div class="flex items-center gap-3 rounded-xl border border-dashed border-rose-300 p-3 text-sm text-rose-600 dark:border-rose-800">
                <app-icon name="alert-circle" /> <span class="flex-1 font-medium">{{ m }}</span> <span class="text-xs">No presentado</span>
              </div>
            }
          </div>

          @if (p.reviewReason) {
            <p class="mt-4 rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50"><span class="muted">Último motivo:</span> {{ p.reviewReason }} <span class="muted">· {{ p.reviewedBy }}</span></p>
          }

          <div class="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
            <app-error [error]="error()" />
            <label class="label mt-2">Motivo <span class="font-normal muted">(obligatorio para observar o rechazar)</span></label>
            <textarea class="input" rows="2" [class.invalid]="error()?.fieldErrors?.['reason']" [(ngModel)]="reason" placeholder="Ej.: la colegiatura no está vigente."></textarea>
            <div class="mt-4 grid grid-cols-3 gap-2">
              <button class="btn bg-emerald-600 text-white hover:bg-emerald-700" [disabled]="busy()" (click)="review(p, 'Approved')"><app-icon name="check" [size]="16" /> Aprobar</button>
              <button class="btn bg-violet-600 text-white hover:bg-violet-700" [disabled]="busy()" (click)="review(p, 'Observed')"><app-icon name="alert" [size]="16" /> Observar</button>
              <button class="btn-danger" [disabled]="busy()" (click)="review(p, 'Rejected')"><app-icon name="x" [size]="16" /> Rechazar</button>
            </div>
          </div>
        </div>
      } @else {
        <div class="hidden lg:block"><app-empty icon="eye" title="Selecciona un prestador" text="Revisa su documentación y registra tu decisión." /></div>
      }
    </div>
  `,
})
export class VerificationPage {
  private api = inject(Api);
  private toasts = inject(Toasts);

  protected filters = [
    { key: 'pending', label: 'Por revisar' },
    { key: 'Approved', label: 'Aprobados' },
    { key: 'Rejected', label: 'Rechazados' },
    { key: 'all', label: 'Todos' },
  ];
  protected filter = signal('pending');
  protected list = this.api.resource<ProviderDto[]>(() => '/api/providers', ['providers']);
  protected selectedId = signal<string | null>(null);
  protected selected = computed(() => this.list.value()?.find((p) => p.id === this.selectedId()) ?? null);
  protected visible = computed(() => (this.list.value() ?? []).filter((p) => this.match(p, this.filter())));
  protected reason = '';
  protected busy = signal(false);
  protected error = signal<ApiError | null>(null);

  private match(p: ProviderDto, f: string) {
    return f === 'all' || (f === 'pending' ? p.status === 'PendingReview' || p.status === 'Observed' : p.status === f);
  }

  count(f: string) {
    return (this.list.value() ?? []).filter((p) => this.match(p, f)).length;
  }

  select(id: string) {
    this.selectedId.set(id);
    this.reason = '';
    this.error.set(null);
  }

  async review(p: ProviderDto, decision: Decision) {
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.api.post(`/api/providers/${p.id}/review`, { decision, reason: this.reason || null });
      const label = { Approved: 'aprobado', Observed: 'observado', Rejected: 'rechazado' }[decision];
      this.toasts.success(`Prestador ${label}`, decision === 'Approved' ? 'Ya puede ser considerado para asignaciones.' : 'No aparecerá como elegible para asignación.');
      this.reason = '';
      this.list.reload();
    } catch (e) {
      this.error.set(e as ApiError);
    } finally {
      this.busy.set(false);
    }
  }
}

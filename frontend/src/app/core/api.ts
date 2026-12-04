import { HttpClient, HttpErrorResponse, HttpInterceptorFn, httpResource } from '@angular/common/http';
import { computed, effect, inject, Injectable, Signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { ProblemDetails } from './models';
import { Realtime } from './realtime';

const TOKEN_KEY = 'vitadev.token';

export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, value);
    } catch {
      /* almacenamiento no disponible */
    }
  },
};

export const tokenStore = {
  get: () => storage.get(TOKEN_KEY),
  set: (t: string | null) => storage.set(TOKEN_KEY, t),
};

export const apiUrl = (path: string) => `${environment.apiUrl}${path}`;

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = tokenStore.get();
  if (token && req.url.startsWith(environment.apiUrl)) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }
  return next(req);
};

/** Error de la API con el ProblemDetails ya interpretado. */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly problem: ProblemDetails,
  ) {
    super(problem.title);
  }

  get fieldErrors(): Record<string, string> {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(this.problem.errors ?? {})) out[k] = v[0];
    return out;
  }

  get allMessages(): string[] {
    return Object.values(this.problem.errors ?? {}).flat();
  }
}

export function toApiError(e: unknown): ApiError {
  if (e instanceof ApiError) return e;
  if (e instanceof HttpErrorResponse) {
    if (e.status === 0)
      return new ApiError(0, { status: 0, title: 'No se pudo conectar con el servidor. Si es la primera carga, espera unos segundos e inténtalo nuevamente.' });
    const body = e.error as ProblemDetails | null;
    return new ApiError(e.status, {
      status: e.status,
      title: body?.title ?? (e.status === 403 ? 'Operación restringida para tu rol.' : 'Ocurrió un error inesperado.'),
      code: body?.code,
      errors: body?.errors,
    });
  }
  return new ApiError(500, { status: 500, title: 'Ocurrió un error inesperado.' });
}

@Injectable({ providedIn: 'root' })
export class Api {
  private http = inject(HttpClient);
  private realtime = inject(Realtime);

  private async run<T>(p: Promise<T>): Promise<T> {
    try {
      return await p;
    } catch (e) {
      throw toApiError(e);
    }
  }

  get<T>(path: string) {
    return this.run(firstValueFrom(this.http.get<T>(apiUrl(path))));
  }
  post<T>(path: string, body: unknown = {}) {
    return this.run(firstValueFrom(this.http.post<T>(apiUrl(path), body)));
  }
  put<T>(path: string, body: unknown) {
    return this.run(firstValueFrom(this.http.put<T>(apiUrl(path), body)));
  }
  patch<T>(path: string, body: unknown) {
    return this.run(firstValueFrom(this.http.patch<T>(apiUrl(path), body)));
  }

  /**
   * Recurso HTTP reactivo que se vuelve a cargar cuando cambia la URL o cuando
   * el servidor anuncia cambios en alguno de los temas indicados (SignalR).
   */
  resource<T>(path: () => string | undefined, topics: string[] = []) {
    const tick = this.realtime.tick(topics);
    const res = httpResource<T>(() => {
      const p = path();
      return p ? apiUrl(p) : undefined;
    });
    // Recarga conservando el valor actual (sin parpadeo) cuando llegan cambios en tiempo real.
    effect(() => {
      if (tick() > 0) untracked(() => res.reload());
    });
    // value() de un recurso en error lanza excepción: se expone una vista segura.
    return {
      value: computed(() => (res.hasValue() ? res.value() : undefined)),
      error: res.error,
      isLoading: res.isLoading,
      status: res.status,
      reload: () => res.reload(),
    };
  }
}

export function errorOf(resource: { error: Signal<unknown> }): ApiError | null {
  const e = resource.error();
  return e ? toApiError(e) : null;
}

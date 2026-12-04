import { Injectable, signal } from '@angular/core';

export type ToastKind = 'success' | 'error' | 'info' | 'warning';

export interface Toast {
  id: number;
  kind: ToastKind;
  title: string;
  body?: string;
  link?: string | null;
}

@Injectable({ providedIn: 'root' })
export class Toasts {
  private seq = 0;
  readonly items = signal<Toast[]>([]);

  show(kind: ToastKind, title: string, body?: string, link?: string | null, ms = 5000) {
    const id = ++this.seq;
    this.items.update((list) => [...list.slice(-3), { id, kind, title, body, link }]);
    setTimeout(() => this.dismiss(id), ms);
  }

  success(title: string, body?: string) {
    this.show('success', title, body);
  }
  error(title: string, body?: string) {
    this.show('error', title, body, null, 7000);
  }
  info(title: string, body?: string, link?: string | null) {
    this.show('info', title, body, link);
  }

  dismiss(id: number) {
    this.items.update((list) => list.filter((t) => t.id !== id));
  }
}

import { computed, Injectable, signal, WritableSignal } from '@angular/core';
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import { environment } from '../../environments/environment';

export interface LiveNotification {
  id: string;
  title: string;
  body: string;
  link: string | null;
  createdAt: string;
}

/** Conexión SignalR: convierte los eventos de dominio en "ticks" que recargan las vistas. */
@Injectable({ providedIn: 'root' })
export class Realtime {
  private connection: HubConnection | null = null;
  private topics = new Map<string, WritableSignal<number>>();
  private all = signal(0);

  readonly connected = signal(false);
  readonly lastNotification = signal<LiveNotification | null>(null);
  readonly lastChange = signal<{ actor: string | null; topics: string[] } | null>(null);
  readonly resets = signal(0);

  private topic(name: string) {
    let s = this.topics.get(name);
    if (!s) this.topics.set(name, (s = signal(0)));
    return s;
  }

  tick(topics: string[]) {
    const sigs = topics.map((t) => this.topic(t));
    return computed(() => this.all() + sigs.reduce((sum, s) => sum + s(), 0));
  }

  bump(...topics: string[]) {
    topics.forEach((t) => this.topic(t).update((v) => v + 1));
  }

  async connect(token: string) {
    await this.disconnect();
    const connection = new HubConnectionBuilder()
      .withUrl(`${environment.apiUrl}/hubs/events`, { accessTokenFactory: () => token })
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();

    connection.on('changed', (e: { topics: string[]; actor: string | null }) => {
      this.bump(...e.topics);
      this.lastChange.set({ actor: e.actor, topics: e.topics });
    });
    connection.on('notification', (n: LiveNotification) => {
      this.lastNotification.set(n);
      this.bump('notifications');
    });
    connection.on('reset', () => {
      this.all.update((v) => v + 1);
      this.resets.update((v) => v + 1);
    });
    connection.onreconnected(() => {
      this.connected.set(true);
      this.all.update((v) => v + 1);
    });
    connection.onreconnecting(() => this.connected.set(false));
    connection.onclose(() => this.connected.set(false));

    this.connection = connection;
    try {
      await connection.start();
      this.connected.set(true);
    } catch {
      this.connected.set(false);
    }
  }

  async disconnect() {
    if (this.connection && this.connection.state !== HubConnectionState.Disconnected) await this.connection.stop();
    this.connection = null;
    this.connected.set(false);
  }
}

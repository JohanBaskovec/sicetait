import type { ClientAction, PlayerView, ServerMessage } from "../../shared/types";

export type ConnStatus = "connecting" | "open" | "reconnecting";

/**
 * Connexion temps réel à une partie. Se reconnecte toute seule
 * (perte réseau, téléphone en veille, page rafraîchie).
 */
export class GameConnection {
  view = $state<PlayerView | null>(null);
  status = $state<ConnStatus>("connecting");
  error = $state<string | null>(null);
  fatal = $state<string | null>(null);

  private ws: WebSocket | null = null;
  private attempts = 0;
  private stopped = false;
  private retryTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private errorTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(
    readonly code: string,
    private pid: string,
    private name: string,
  ) {
    document.addEventListener("visibilitychange", this.onVisible);
    window.addEventListener("online", this.onVisible);
    this.connect();
  }

  private onVisible = () => {
    if (document.visibilityState === "visible" && !this.stopped && this.ws?.readyState !== WebSocket.OPEN) {
      clearTimeout(this.retryTimer);
      this.attempts = 0;
      this.connect();
    }
  };

  private connect() {
    if (this.stopped || this.fatal) return;
    this.ws?.close();
    const proto = location.protocol === "https:" ? "wss" : "ws";
    const qs = new URLSearchParams({ pid: this.pid, name: this.name });
    const ws = new WebSocket(`${proto}://${location.host}/api/rooms/${this.code}/ws?${qs}`);
    this.ws = ws;
    this.status = this.view ? "reconnecting" : "connecting";

    ws.onopen = () => {
      this.attempts = 0;
      this.status = "open";
      clearInterval(this.pingTimer);
      this.pingTimer = setInterval(() => ws.readyState === WebSocket.OPEN && ws.send("ping"), 25_000);
    };

    ws.onmessage = (ev) => {
      if (ev.data === "pong") return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(ev.data);
      } catch {
        return;
      }
      if (msg.type === "state") {
        this.view = msg.view;
      } else if (msg.type === "error") {
        if (msg.fatal) {
          this.fatal = msg.message;
        } else {
          this.showError(msg.message);
        }
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      clearInterval(this.pingTimer);
      if (this.stopped || this.fatal) return;
      this.status = "reconnecting";
      const delay = Math.min(5000, 400 * 2 ** this.attempts++);
      this.retryTimer = setTimeout(() => this.connect(), delay);
    };
  }

  private showError(message: string) {
    this.error = message;
    clearTimeout(this.errorTimer);
    this.errorTimer = setTimeout(() => (this.error = null), 3500);
  }

  send(action: ClientAction) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(action));
    } else {
      this.showError("Connexion perdue, nouvelle tentative…");
      this.onVisible();
    }
  }

  close() {
    this.stopped = true;
    clearTimeout(this.retryTimer);
    clearInterval(this.pingTimer);
    document.removeEventListener("visibilitychange", this.onVisible);
    window.removeEventListener("online", this.onVisible);
    this.ws?.close();
  }
}

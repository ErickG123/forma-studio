import { getStoredToken } from '@shared/lib/http/httpClient';

export type WsConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting';

export interface SocketHandlers {
  onStateChange?: (state: WsConnectionState) => void;
  onMessage?: (data: Record<string, unknown>) => void;
}

/**
 * Cliente WebSocket genérico com reconexão exponencial.
 * Eventos específicos de sala ou lobby são tratados pelos adaptadores das features.
 */
export class ReconnectingSocketClient {
  private ws: WebSocket | null = null;
  private onOpenPayload: (() => Record<string, unknown>) | null = null;
  private handlers: SocketHandlers;
  private manualClose = false;
  private reconnectAttempt = 0;
  private reconnectTimer: number | null = null;

  constructor(handlers: SocketHandlers) {
    this.handlers = handlers;
  }

  public connect(buildHandshake: (token: string | null) => Record<string, unknown>) {
    this.onOpenPayload = () => buildHandshake(getStoredToken());
    this.manualClose = false;
    this.openSocket();
  }

  private openSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    this.handlers.onStateChange?.(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting');

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      this.handlers.onStateChange?.('connected');
      if (this.onOpenPayload) {
        ws.send(JSON.stringify(this.onOpenPayload()));
      }
    };

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as Record<string, unknown>;
        this.handlers.onMessage?.(data);
      } catch {
        // ignore malformed frames
      }
    };

    ws.onclose = () => {
      if (this.manualClose) {
        this.handlers.onStateChange?.('disconnected');
        return;
      }
      this.handlers.onStateChange?.('reconnecting');
      const delay = Math.min(8000, 1000 * Math.pow(1.6, this.reconnectAttempt));
      this.reconnectAttempt += 1;
      this.reconnectTimer = window.setTimeout(() => this.openSocket(), delay);
    };

    ws.onerror = () => {
      // onclose cuidará da reconexão
    };
  }

  public send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  public disconnect() {
    this.manualClose = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.handlers.onStateChange?.('disconnected');
  }
}

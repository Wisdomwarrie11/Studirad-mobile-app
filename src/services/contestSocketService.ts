import type {
  ContestAnswerFeedback,
  ContestMemoryFeedback,
  ContestRoomSnapshot,
  IncomingChallengePayload,
  PresenceSnapshot,
} from '../types/contest';
import type { GameLevel, GameMode } from '../data/radiographicGameData';

export type ContestWsEvent =
  | { event: 'connected'; data: { ok: boolean } }
  | { event: 'presence:snapshot'; data: PresenceSnapshot }
  | { event: 'challenge:incoming'; data: IncomingChallengePayload }
  | { event: 'challenge:declined'; data: { roomCode: string; byUserId: string; byName: string } }
  | { event: 'contest:state'; data: ContestRoomSnapshot }
  | { event: 'contest:answer_result'; data: ContestAnswerFeedback }
  | { event: 'contest:memory_result'; data: ContestMemoryFeedback }
  | { event: 'contest:finished'; data: ContestRoomSnapshot }
  | { event: 'contest:error'; data: { code?: string; message: string } };

type EventListener = (msg: ContestWsEvent) => void;

class ContestSocketService {
  private ws: WebSocket | null = null;
  private listeners = new Set<EventListener>();
  private queue: string[] = [];
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private currentIdentity: { userId: string; fullName: string; role: string; openToContest: boolean } | null = null;
  private isConnecting = false;
  private lastPresence: PresenceSnapshot = { onlineUserIds: [], openToContestUserIds: [] };

  private getWsUrl(): string {
    if (typeof window === 'undefined') return '';
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws/contest`;
  }

  public connect(): void {
    if (typeof window === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    if (this.isConnecting) return;

    const url = this.getWsUrl();
    if (!url) return;

    try {
      this.isConnecting = true;
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.isConnecting = false;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        if (this.currentIdentity) {
          socket.send(
            JSON.stringify({
              event: 'contest:identify',
              data: this.currentIdentity,
            })
          );
        }
        while (this.queue.length > 0 && socket.readyState === WebSocket.OPEN) {
          const msg = this.queue.shift();
          if (msg) socket.send(msg);
        }
      };

      socket.onmessage = (e) => {
        try {
          const parsed = JSON.parse(e.data) as ContestWsEvent;
          if (parsed.event === 'presence:snapshot') {
            this.lastPresence = parsed.data;
          }
          this.listeners.forEach((cb) => {
            try {
              cb(parsed);
            } catch {}
          });
        } catch {}
      };

      socket.onclose = () => {
        this.isConnecting = false;
        if (this.ws === socket) {
          this.ws = null;
        }
        if (this.listeners.size > 0 || this.currentIdentity) {
          if (!this.reconnectTimer) {
            this.reconnectTimer = setTimeout(() => {
              this.reconnectTimer = null;
              this.connect();
            }, 2500);
          }
        }
      };

      socket.onerror = () => {
        this.isConnecting = false;
      };
    } catch {
      this.isConnecting = false;
    }
  }

  public subscribe(listener: EventListener): () => void {
    this.listeners.add(listener);
    this.connect();
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getLastPresence(): PresenceSnapshot {
    return this.lastPresence;
  }

  public send(event: string, data: Record<string, any> = {}): void {
    const payload = JSON.stringify({ event, data });
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(payload);
    } else {
      this.queue.push(payload);
      if (this.queue.length > 25) this.queue.shift();
      this.connect();
    }
  }

  public identify(user: { userId: string; fullName: string; role: string; openToContest: boolean }): void {
    this.currentIdentity = user;
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ event: 'contest:identify', data: user }));
    }
  }

  public clearIdentity(): void {
    this.currentIdentity = null;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ event: 'contest:signout', data: {} }));
    }
  }

  public toggleOpenToContest(openToContest: boolean): void {
    if (this.currentIdentity) {
      this.currentIdentity = { ...this.currentIdentity, openToContest };
    }
    this.send('presence:toggle', { openToContest });
  }

  public createOrJoinRoom(params: {
    action: 'create' | 'join';
    roomCode: string;
    mode: GameMode;
    level: GameLevel;
    seed?: string;
    questionIds?: string[];
    questionCount?: number;
    deckId?: string;
    durationSec?: number;
    userId: string;
    fullName: string;
    role: string;
  }): void {
    this.send(params.action === 'create' ? 'contest:create' : 'contest:join', params);
  }

  public sendDirectChallenge(params: {
    targetUserId: string;
    roomCode: string;
    mode: GameMode;
    level: GameLevel;
    seed?: string;
    questionCount?: number;
    durationSec?: number;
    userId: string;
    fullName: string;
    role: string;
  }): void {
    this.send('challenge:send', params);
  }

  public declineChallenge(roomCode: string, userId: string, fullName: string): void {
    this.send('challenge:decline', { roomCode, userId, fullName });
  }

  public startRoom(roomCode: string, userId: string): void {
    this.send('contest:start', { roomCode, userId });
  }

  public leaveRoom(roomCode: string, userId: string): void {
    this.send('contest:leave', { roomCode, userId });
  }

  public submitWord(roomCode: string, userId: string, itemId: string, guess: string): void {
    this.send('contest:submit_word', { roomCode, userId, itemId, guess });
  }

  public submitClinicalCase(
    roomCode: string,
    userId: string,
    itemId: string,
    selection: { pathology: string; modality: string; care: string }
  ): void {
    this.send('contest:submit_clinical', { roomCode, userId, itemId, selection });
  }

  public submitTrueFalse(roomCode: string, userId: string, itemId: string, choice: boolean): void {
    this.send('contest:submit_tf', { roomCode, userId, itemId, choice });
  }

  public skipRound(roomCode: string, userId: string, itemId: string): void {
    this.send('contest:skip_round', { roomCode, userId, itemId });
  }

  public submitMemoryPair(roomCode: string, userId: string, uidA: string, uidB: string): void {
    this.send('contest:submit_memory_pair', { roomCode, userId, uidA, uidB });
  }
}

export const contestSocket = new ContestSocketService();

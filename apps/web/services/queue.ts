// Consultation queue adapter.
//
// The queue will be managed by an EXTERNAL API (owner's plan). Everything in
// the app talks to this interface only, so swapping the mock for the real
// service touches this file alone. TODO(user): implement ExternalQueue against
// the real API and flip the export at the bottom.

export interface QueueTicket {
  ticketId: string;
  position: number;      // 1 = next in line
  etaMinutes: number;
}

export interface ConsultQueue {
  /** Join the queue for a doctor. Resolves with the initial ticket. */
  join(doctorId: string): Promise<QueueTicket>;
  /** Current state of a ticket (position decreases over time). */
  status(ticketId: string): Promise<QueueTicket>;
  /** Leave the queue (user cancelled). */
  leave(ticketId: string): Promise<void>;
}

// ---- Mock implementation ---------------------------------------------------
// ponytail: in-memory countdown queue; ExternalQueue replaces it when the API exists.

const tickets = new Map<string, { joinedAt: number; start: number }>();

// Position advances every few seconds so the demo visibly moves.
const STEP_MS = 4000;

class MockQueue implements ConsultQueue {
  async join(doctorId: string): Promise<QueueTicket> {
    const start = 2 + Math.floor(Math.random() * 2); // start at #2–3
    const ticketId = `q-${doctorId}-${Date.now()}`;
    tickets.set(ticketId, { joinedAt: Date.now(), start });
    return this.status(ticketId);
  }

  async status(ticketId: string): Promise<QueueTicket> {
    const t = tickets.get(ticketId);
    if (!t) return { ticketId, position: 1, etaMinutes: 0 };
    const advanced = Math.floor((Date.now() - t.joinedAt) / STEP_MS);
    const position = Math.max(1, t.start - advanced);
    return { ticketId, position, etaMinutes: Math.max(0, (position - 1) * 2) };
  }

  async leave(ticketId: string): Promise<void> {
    tickets.delete(ticketId);
  }
}

export const consultQueue: ConsultQueue = new MockQueue();

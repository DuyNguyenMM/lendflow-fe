/**
 * The Lab Console API (`services/lab-api`). The Lab is the only thing in the system that is allowed
 * to look at every service at once: it moves the business date for all of them, switches faults,
 * reads every event, and puts the system back to a known state.
 */

export interface ServiceState {
  service: string;
  baseUrl: string;
  businessDate: string;
  faults: string[];
  pendingOutboxEvents: number;
}

export interface LabState {
  businessDate: string;
  /** True when every service agrees on the business date. */
  businessDateInStep: boolean;
  eventsRecorded: number;
  deadLetters: number;
  pendingOutboxEvents: number;
  availableFaults: string[];
  services: ServiceState[];
}

export interface FaultsView {
  available: string[];
  /** Service name to the fault keys switched on there. */
  enabled: Record<string, string[]>;
}

export interface Correlation {
  customerId: string | null;
  applicationId: string | null;
  contractNo: string | null;
}

export interface JourneyEvent {
  eventId: string;
  eventType: string;
  topic: string;
  producer: string;
  consumers: string[];
  businessDate: string;
  occurredAt: string;
  seenByLabAt: string;
  delayMs: number;
  slow: boolean;
  deadLetter: boolean;
  dlqReason: string | null;
  replayed: boolean;
  correlation: Correlation;
  payload: Record<string, unknown>;
}

export interface Journey {
  subject: string | null;
  events: number;
  slowEvents: number;
  deadLetteredEvents: number;
  /** Anything slower than this is marked slow. */
  normalDelayMs: number;
  timeline: JourneyEvent[];
}

export interface LatencyBucket {
  events: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
  maxMs: number;
  withinTarget: boolean;
}

export interface Latency {
  targetP95Ms: number;
  overall: LatencyBucket;
  byEventType: Record<string, LatencyBucket>;
}

export interface DeadLetter {
  id: number;
  topic: string;
  eventId: string | null;
  eventType: string | null;
  producer: string | null;
  customerId: string | null;
  reason: string | null;
  replayed: boolean;
  /** When the Lab saw it land on the dead-letter topic. */
  seenAt: string;
  /** The original text, which for a poison message is not JSON at all. */
  message: string;
}

export interface MoveBusinessDate {
  previousBusinessDate: string;
  businessDate: string;
  daysMoved: number;
}

export interface ResetResult {
  durationMs: number;
  businessDate: string;
}

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string>; details?: Record<string, unknown> };
}

/**
 * What the shortcuts answer with. Each one is a whole journey the Lab walked for you, so the answer
 * is the credentials and ids a tester needs next; the rest of the fields vary by shortcut.
 */
export type ShortcutResult = Record<string, unknown> & { note?: string };

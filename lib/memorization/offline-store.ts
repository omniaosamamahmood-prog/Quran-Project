import {
  enqueueAssessment,
  markQueueResult,
  pendingAssessments,
  type QueuedAssessment,
} from "@/lib/memorization/offline-queue";

const SNAPSHOT_KEY = "quran-companion.memorization.snapshot.v1";
const QUEUE_KEY = "quran-companion.memorization.queue.v1";

export type MemorizationSnapshot = {
  savedAt: string;
  memorizedAyahs: number;
  learningAyahs: number;
  dueToday: number;
  overdue: number;
};

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") {
    return;
  }
  window.localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event("quran-memorization-store"));
}

export function saveMemorizationSnapshot(snapshot: MemorizationSnapshot) {
  writeJson(SNAPSHOT_KEY, snapshot);
}

export function readMemorizationSnapshot(): MemorizationSnapshot | null {
  return readJson<MemorizationSnapshot | null>(SNAPSHOT_KEY, null);
}

export function readAssessmentQueue(): QueuedAssessment[] {
  return readJson<QueuedAssessment[]>(QUEUE_KEY, []);
}

export function queueAssessment(item: QueuedAssessment) {
  const next = enqueueAssessment(readAssessmentQueue(), item);
  writeJson(QUEUE_KEY, next);
  return next;
}

export function updateQueuedAssessment(
  clientId: string,
  status: "synced" | "conflict",
  conflictReason?: string,
) {
  const next = markQueueResult(readAssessmentQueue(), clientId, status, conflictReason);
  writeJson(QUEUE_KEY, next);
  return next;
}

export function pendingQueuedAssessments() {
  return pendingAssessments(readAssessmentQueue());
}

export function createClientId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `local-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

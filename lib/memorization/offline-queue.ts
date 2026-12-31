export type QueuedAssessment = {
  clientId: string;
  memorizationId: number | null;
  sessionId: string | null;
  surahNumber: number;
  ayahNumber: number;
  rating: "difficult" | "good" | "easy";
  queuedAt: string;
  status: "pending" | "synced" | "conflict";
  conflictReason?: string;
};

export function enqueueAssessment(
  queue: QueuedAssessment[],
  item: QueuedAssessment,
): QueuedAssessment[] {
  if (queue.some((entry) => entry.clientId === item.clientId)) {
    return queue;
  }
  return [...queue, { ...item, status: "pending" }];
}

export function markQueueResult(
  queue: QueuedAssessment[],
  clientId: string,
  status: "synced" | "conflict",
  conflictReason?: string,
): QueuedAssessment[] {
  return queue.map((entry) =>
    entry.clientId === clientId
      ? { ...entry, status, conflictReason }
      : entry,
  );
}

export function pendingAssessments(queue: QueuedAssessment[]) {
  return queue.filter((entry) => entry.status === "pending");
}

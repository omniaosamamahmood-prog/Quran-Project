const WINDOW_MS = 10 * 60 * 1000;
const MAX_SENDS = 3;
const MIN_INTERVAL_MS = 8 * 1000;

type RateEntry = {
  timestamps: number[];
};

const attempts = new Map<string, RateEntry>();

export function contactRateLimitKey(ip: string, userId: string | null) {
  return `${userId ?? "guest"}:${ip || "unknown"}`;
}

export function consumeContactRateLimit(key: string, now = Date.now()) {
  const current = attempts.get(key) ?? { timestamps: [] };
  const recent = current.timestamps.filter((stamp) => now - stamp < WINDOW_MS);
  const last = recent[recent.length - 1];

  if (last && now - last < MIN_INTERVAL_MS) {
    attempts.set(key, { timestamps: recent });
    return false;
  }

  if (recent.length >= MAX_SENDS) {
    attempts.set(key, { timestamps: recent });
    return false;
  }

  recent.push(now);
  attempts.set(key, { timestamps: recent });
  return true;
}

export function resetContactRateLimit() {
  attempts.clear();
}

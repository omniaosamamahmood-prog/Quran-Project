"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { submitAyahAssessment } from "@/app/actions/sessions";
import {
  pendingQueuedAssessments,
  readMemorizationSnapshot,
  saveMemorizationSnapshot,
  updateQueuedAssessment,
  type MemorizationSnapshot,
} from "@/lib/memorization/offline-store";
import { isDeviceOffline } from "@/lib/pwa/offline";

function subscribeQueue(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  window.addEventListener("quran-memorization-store", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener("quran-memorization-store", onStoreChange);
  };
}

function pendingCount() {
  return pendingQueuedAssessments().length;
}

function offlineSnapshot() {
  return isDeviceOffline();
}

function cachedSnapshot() {
  return readMemorizationSnapshot()?.savedAt ?? "";
}

export function OfflineSync({ snapshot }: { snapshot: MemorizationSnapshot }) {
  const t = useTranslations("Memorization");
  const pending = useSyncExternalStore(subscribeQueue, pendingCount, () => 0);
  const offline = useSyncExternalStore(subscribeQueue, offlineSnapshot, () => false);
  const cachedSavedAt = useSyncExternalStore(subscribeQueue, cachedSnapshot, () => "");
  const [conflicts, setConflicts] = useState(0);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    saveMemorizationSnapshot(snapshot);
  }, [snapshot]);

  useEffect(() => {
    let cancelled = false;

    async function sync() {
      await Promise.resolve();
      if (cancelled || isDeviceOffline()) {
        return;
      }
      const queue = pendingQueuedAssessments();
      if (queue.length === 0) {
        return;
      }
      setSyncing(true);
      let conflictCount = 0;
      for (const item of queue) {
        try {
          const result = await submitAyahAssessment({
            memorizationId: item.memorizationId,
            sessionId: item.sessionId,
            clientId: item.clientId,
            surahNumber: item.surahNumber,
            ayahNumber: item.ayahNumber,
            rating: item.rating,
            queuedAt: item.queuedAt,
          });
          if (result.ok) {
            updateQueuedAssessment(item.clientId, "synced");
          } else if (result.error === "conflict") {
            updateQueuedAssessment(item.clientId, "conflict", "newer_server_assessment");
            conflictCount += 1;
          }
        } catch {
          break;
        }
      }
      if (!cancelled) {
        setConflicts(conflictCount);
        setSyncing(false);
      }
    }

    void sync();
    window.addEventListener("online", sync);
    return () => {
      cancelled = true;
      window.removeEventListener("online", sync);
    };
  }, []);

  if (pending === 0 && conflicts === 0 && !offline) {
    return null;
  }

  return (
    <div className="mb-6 rounded-2xl border border-line bg-sage/40 px-4 py-3 text-sm text-ink">
      {offline && cachedSavedAt ? (
        <p>{t("offline.cached", { savedAt: cachedSavedAt })}</p>
      ) : null}
      {pending > 0 ? <p>{t("offline.pending", { count: pending })}</p> : null}
      {syncing ? <p>{t("offline.syncing")}</p> : null}
      {conflicts > 0 ? <p>{t("offline.conflict", { count: conflicts })}</p> : null}
    </div>
  );
}

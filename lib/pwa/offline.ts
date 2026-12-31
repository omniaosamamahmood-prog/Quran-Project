/** True when the browser reports no network. Safe during SSR (returns false). */
export function isDeviceOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function subscribeDeviceOffline(onStoreChange: () => void) {
  window.addEventListener("online", onStoreChange);
  window.addEventListener("offline", onStoreChange);
  return () => {
    window.removeEventListener("online", onStoreChange);
    window.removeEventListener("offline", onStoreChange);
  };
}

export function getDeviceOfflineSnapshot() {
  return isDeviceOffline();
}

export function getDeviceOfflineServerSnapshot() {
  return false;
}

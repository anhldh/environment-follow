/** ESP32 gui moi phut -> qua 3 nhip khong thay ban tin thi coi la mat ket noi. */
export const OFFLINE_AFTER_MS = 3 * 60_000;

export function deviceStatus(lastSeenAt: Date | null, now = new Date()) {
  if (!lastSeenAt) return { online: false, secondsSinceLastSeen: null };
  const elapsed = now.getTime() - lastSeenAt.getTime();
  return {
    online: elapsed < OFFLINE_AFTER_MS,
    secondsSinceLastSeen: Math.round(elapsed / 1000),
  };
}

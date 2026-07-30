"use client";

import { useSyncExternalStore } from "react";

const STEP_MS = 60_000;

function subscribe(onChange: () => void) {
  const id = setInterval(onChange, STEP_MS);
  return () => clearInterval(id);
}

function getSnapshot() {
  return Math.floor(Date.now() / STEP_MS) * STEP_MS;
}

/** SSR khong co "bay gio" on dinh -> tra 0, client doc lai ngay khi hydrate. */
function getServerSnapshot() {
  return 0;
}

/**
 * Moc thoi gian hien tai, lam tron xuong phut.
 *
 * Doc gio truc tiep trong than component la khong thuan tuy -- React Compiler
 * se ghi nho nham va URL bieu do doi moi lan render. Boc qua
 * useSyncExternalStore thi gia tri chi doi moi phut mot lan, nen URL query on
 * dinh va chinh su thay doi moi phut do keo theo lan fetch tiep theo.
 *
 * Tra 0 nghia la chua co moc (dang SSR) -- noi goi nen bo qua lan fetch do.
 */
export function useTimeAnchor() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

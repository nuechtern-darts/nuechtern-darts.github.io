"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { useApp } from "@/data/AppProvider";
import type { SupabaseStore, SyncStatus } from "@/data/supabaseStore";

const FINE: SyncStatus = { offline: false, waiting: 0, lost: 0 };

/** Small note at the top when the server can't be reached: nothing entered is lost. */
export function SyncNotice() {
  const { sync } = useApp();
  return sync ? <Notice sync={sync} /> : null;
}

function Notice({ sync }: { sync: SupabaseStore }) {
  const { offline, waiting, lost } = useSyncExternalStore(sync.onStatus, sync.getStatus, () => FINE);
  if (lost > 0) return <Lost darts={lost} onClose={sync.dismissLost} />;
  return offline ? <Pill waiting={waiting} /> : null;
}

/** Another phone went on counting while this one was offline: say that the darts counted here are gone. */
function Lost({ darts, onClose }: { darts: number; onClose: () => void }) {
  return (
    <div className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4px)] z-40 flex justify-center px-3" role="alert">
      <div className="flex w-full max-w-[420px] items-center gap-3 rounded-[10px] bg-[#1c1f26] py-2.5 pl-4 pr-2.5 text-white shadow-lg">
        <p className="flex-1 text-[14px] font-semibold leading-snug">
          {darts === 1 ? "1 Dart von diesem Handy zählt" : `${darts} Darts von diesem Handy zählen`} nicht, weil inzwischen ein anderes Handy weitergezählt hat.
        </p>
        <button type="button" onClick={onClose} className="min-h-[44px] shrink-0 rounded-lg bg-white/15 px-4 text-[15px] font-bold">
          OK
        </button>
      </div>
    </div>
  );
}

function Pill({ waiting }: { waiting: number }) {
  // A short hiccup is not worth a message.
  const [show, setShow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+4px)] z-40 flex justify-center px-20" role="status">
      <span className="rounded-full bg-[#1c1f26] px-3 py-1.5 text-center text-[12px] font-semibold leading-tight text-white shadow-lg">{waiting ? "Offline: wird später gesendet" : "Keine Verbindung"}</span>
    </div>
  );
}

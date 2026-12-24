"use client";

import { useState } from "react";
import { Button } from "./bits";

/** Shown instead of the keypad while another phone counts this game. `fresh`: nobody has thrown yet, so taking over needs no question. */
export function WatchPanel({ onTakeOver, fresh = false }: { /** null: the match is over. */ onTakeOver: (() => void) | null; fresh?: boolean }) {
  const [ask, setAsk] = useState(false);
  return (
    <div className="mt-auto flex flex-col gap-2 rounded-[10px] bg-card p-4">
      <div className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-wide text-hi">
        <span className="blink inline-block h-2 w-2 rounded-full bg-hi" />
        Du schaust zu
      </div>
      <p className="text-[15px] text-mut">
        {ask ? "Ab jetzt zählt dieses Handy, das andere schaut dann nur noch zu. Nur nötig, wenn das andere Handy ausfällt." : fresh ? "Dieses Match wird auf einem anderen Handy gezählt. Du siehst jeden Dart live. Soll dieses Handy zählen, tipp auf den Knopf." : "Gezählt wird auf einem anderen Handy. Du siehst jeden Dart live."}
      </p>
      {!onTakeOver ? null : ask ? (
        <div className="grid grid-cols-2 gap-2">
          <Button kind="plain" onClick={() => setAsk(false)}>
            Abbrechen
          </Button>
          <Button onClick={onTakeOver}>Ja, hier zählen</Button>
        </div>
      ) : (
        <Button kind="plain" onClick={fresh ? onTakeOver : () => setAsk(true)}>
          {fresh ? "Hier zählen" : "Hier weiterzählen"}
        </Button>
      )}
    </div>
  );
}

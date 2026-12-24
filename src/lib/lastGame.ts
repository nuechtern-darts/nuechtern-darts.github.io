/** What was chosen for the last 1v1 on this phone, so the next one starts from there. */
import type { GameSetup } from "@/ui/SettingsForm";

const KEY = "darts.lastgame.v1";

export type LastGame = {
  vs: "people" | "bot";
  /** Both players in throwing order (against a friend), or the one who plays the bot. */
  players: string[];
  level: number;
  starter: "me" | "bot" | "random";
  setup: GameSetup;
};

export function loadLastGame(): Partial<LastGame> {
  if (typeof window === "undefined") return {};
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Partial<LastGame>) : {};
  } catch {
    return {};
  }
}

/** Keeps what the other kind of 1v1 had: the friend is still known after a game against the bot. */
export function saveLastGame(g: Partial<LastGame>) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...loadLastGame(), ...g }));
  } catch {
    // Storage full: then it just starts from the usual settings.
  }
}

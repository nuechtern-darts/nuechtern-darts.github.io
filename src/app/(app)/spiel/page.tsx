"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { useApp } from "@/data/AppProvider";
import { useColl, useDoc } from "@/data/hooks";
import { DEFAULT_SETTINGS } from "@/game/x01";
import { eveningView, newFreeGame, pairingChanged, resultLocked, winnerScore } from "@/logic/evening";
import { useCountedElsewhere, usePlayers, useSaveGame, useWatching } from "@/logic/useEvening";
import { Button, Segmented } from "@/ui/bits";
import { BOT_MAX, BOT_MIN, botClass, botId } from "@/logic/bots";
import { PlayerPicker } from "@/ui/PlayerPicker";
import GameScreen from "@/ui/GameScreen";
import { loadLastGame, saveLastGame } from "@/lib/lastGame";
import { chooseEvening } from "@/lib/viewPrefs";
import { CountChoice } from "@/ui/ViewSettings";
import { Field, GameForm, type GameSetup } from "@/ui/SettingsForm";
import { PageHeader, Shell } from "@/ui/Shell";

export default function SpielPage() {
  return (
    <Suspense>
      <Spiel />
    </Suspense>
  );
}

function Spiel() {
  const params = useSearchParams();
  const id = params.get("id");
  if (!id) return <NewGame />;
  return <PlayGame id={id} />;
}

function PlayGame({ id }: { id: string }) {
  const router = useRouter();
  const { store } = useApp();
  const tid = id.includes("~") ? id.split("~")[0] : null;
  const game = useDoc("games", id, tid);
  const t = useDoc("tournaments", tid);
  const games = useColl("games", tid ? { parent: tid } : null);
  const players = usePlayers();
  const save = useSaveGame();
  const watch = useWatching(game);
  /** That was the last match of the tournament. */
  const allPlayed = useMemo(() => !!t && !!games && eveningView(t, games).placements !== null, [t, games]);
  const elsewhere = useCountedElsewhere(game);
  const [leaving, setLeaving] = useState(false);
  if (game === undefined) return <Shell bare><div className="late w-full p-6 text-mut">Lädt …</div></Shell>;
  if (!game)
    return (
      <Shell bare>
        <div className="safe-x safe-top flex w-full flex-col items-start gap-4">
          <p>Dieses Spiel gibt es nicht mehr.</p>
          <Button href="/">Zur Übersicht</Button>
        </div>
      </Shell>
    );
  if (t?.status === "cancelled" && !game.result)
    return (
      <Shell bare>
        <div className="safe-x safe-top flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 text-center">
          <div className="text-[15px] text-mut">{t.name}{game.board ? ` · Scheibe ${game.board}` : ""}</div>
          <div className="text-[22px] font-semibold">Turnier abgebrochen</div>
          <p className="max-w-[360px] text-[15px] text-mut">Hier wird nicht mehr gezählt. Der Spielstand bleibt gespeichert, falls ihr das Turnier fortsetzt.</p>
          <div className="flex w-full max-w-[320px] flex-col gap-2">
            <Button href={`/turnier/?id=${t.id}`}>Zum Turnier</Button>
            <Button kind="plain" href="/">
              Zur Übersicht
            </Button>
          </div>
        </div>
      </Shell>
    );
  const training = game.players.length === 1 && (game.mode === "bobs27" || game.mode === "score99" || game.mode === "nine" || !!game.modeOpts?.atcDoubles);
  const home = () => {
    if (tid) chooseEvening(tid);
    router.push(training ? "/training/" : "/");
  };
  // Given up on another phone while this one still showed it.
  if (game.abandoned && !game.result && !leaving)
    return (
      <Shell bare>
        <div className="safe-x safe-top flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 text-center">
          <div className="text-[22px] font-semibold">Spiel abgebrochen</div>
          <p className="max-w-[360px] text-[15px] text-mut">Dieses Spiel wurde beendet, hier wird nicht mehr gezählt.</p>
          <Button onClick={home}>Zur Übersicht</Button>
        </div>
      </Shell>
    );
  // An earlier result was corrected while this match stood open, still without a dart.
  if (t && t.status !== "cancelled" && games && pairingChanged(t, games, game))
    return (
      <Shell bare>
        <div className="safe-x safe-top flex min-h-[100dvh] w-full flex-col items-center justify-center gap-4 text-center">
          <div className="text-[22px] font-semibold">Hier spielt jetzt jemand anderes</div>
          <p className="max-w-[360px] text-[15px] text-mut">Ein früheres Ergebnis wurde geändert. Startet das Match auf der Übersicht neu, dann stimmen die Namen.</p>
          <Button onClick={home}>Zur Übersicht</Button>
        </div>
      </Shell>
    );
  const locked = !!t && resultLocked(t, games ?? [], game);
  const title = game.board ? `Scheibe ${game.board}` : training ? "Training" : "Freies Spiel";
  const name = (pid: string) => players.get(pid)?.name ?? "?";
  return (
    <Shell bare>
      <GameScreen
        game={game}
        players={players}
        watch={watch}
        locked={locked}
        elsewhere={elsewhere}
        over={t?.status === "finished"}
        title={t ? `${title} · ${t.name}${t.status === "cancelled" ? " (abgebrochen)" : ""}` : title}
        onBack={() => {
          // "Spiel abbrechen" is final: the game is not offered to play on.
          if (!tid && !game.result && !watch && game.turns.length > 0) {
            setLeaving(true);
            void store.put("games", { ...game, abandoned: true }).catch(() => {});
          }
          home();
        }}
        onSave={(g) => {
          if (locked) return;
          const loser = g.result ? g.players.find((p) => p !== g.result!.winner)! : "";
          void save(g, game, g.result ? { title: `Match vorbei · Scheibe ${g.board ?? "–"}`, body: `${name(g.result.winner)} schlägt ${name(loser)} ${winnerScore(g)}. Die Scheibe ist frei.` } : undefined);
        }}
        backLabel={training ? "Zum Training" : undefined}
        next={t && allPlayed ? { label: "Zum Turniersieger", onClick: () => router.push(`/turnier/?id=${t.id}&tab=ergebnis`) } : game.board && t ? { label: "Nächstes Match", onClick: () => router.push(`/scheibe/?t=${t.id}&b=${game.board}`) } : null}
      />
    </Shell>
  );
}

function NewGame() {
  const { store, meId } = useApp();
  const router = useRouter();
  const params = useSearchParams();
  const all = useColl("players");
  // The same game as last time on this phone, ready to start.
  const [last] = useState(loadLastGame);
  const [vs, setVs] = useState<"people" | "bot">(params.get("bot") ? "bot" : (last.vs ?? "people"));
  // You play yourself unless you pick otherwise.
  const [picked, setSel] = useState<string[] | null>(null);
  const known = (last.players ?? []).filter((p) => all?.some((x) => x.id === p));
  const sel = picked ?? (known.length === 2 && (!meId || known.includes(meId)) ? known : meId ? [meId] : []);
  const startMode = params.get("mode");
  const [setup, setSetup] = useState<GameSetup>(() => {
    const before = { modeOpts: {}, ...last.setup, settings: { ...DEFAULT_SETTINGS, ...last.setup?.settings } };
    return { ...before, mode: startMode === "cricket" || startMode === "atc" || startMode === "shanghai" ? startMode : (last.setup?.mode ?? "x01") };
  });
  const [level, setLevel] = useState(last.level ?? 50);
  const [starter, setStarter] = useState<"me" | "bot" | "random">(last.starter ?? "me");
  const bot = vs === "bot";
  const people = bot ? (picked ? picked.slice(0, 1) : meId ? [meId] : sel.slice(0, 1)) : sel;
  return (
    <Shell>
      <PageHeader title="1v1" sub="Ungewertet, zählt nicht für die Rangliste" />
      <div className="page safe-x mx-auto flex max-w-[640px] flex-col gap-5 pb-10 wide:grid wide:grid-cols-2 wide:items-start wide:gap-x-8">
        <div className="contents wide:flex wide:min-w-0 wide:flex-col wide:gap-5">
          <Segmented
            label="Gegner"
            value={vs}
            options={[
              { value: "people", label: "Gegen einen Freund" },
              { value: "bot", label: "Gegen den Bot" },
            ]}
            onChange={setVs}
          />
          <Field label={bot ? "Wer spielt gegen den Bot?" : "Wer spielt? (Reihenfolge = Wurfreihenfolge)"}>
            <PlayerPicker players={all ?? []} selected={people} onChange={setSel} max={bot ? 1 : 2} swap />
          </Field>
          {bot && (
            <>
              <Field label="Stärke des Bots (3-Dart-Average)">
                <div className="plate grit flex items-center gap-4 px-4 py-3">
                  <div className="num chalk shrink-0 text-[40px] font-extrabold leading-none text-cy">{level}</div>
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <span className="text-[15px] font-bold">{botClass(level)}</span>
                    <input
                      type="range"
                      min={BOT_MIN}
                      max={BOT_MAX}
                      step={5}
                      value={level}
                      onChange={(e) => setLevel(Number(e.target.value))}
                      aria-label="Stärke des Bots"
                      className="w-full accent-[#62d8e8]"
                    />
                  </div>
                </div>
              </Field>
              <Field label="Wer beginnt?">
                <Segmented
                  label="Wer beginnt?"
                  value={starter}
                  options={[
                    { value: "me", label: "Ich" },
                    { value: "bot", label: "Bot" },
                    { value: "random", label: "Zufall" },
                  ]}
                  onChange={setStarter}
                />
              </Field>
            </>
          )}
        </div>
        <div className="contents wide:flex wide:min-w-0 wide:flex-col wide:gap-5">
          <Field label="Zählen mit">
            <CountChoice />
          </Field>
          <GameForm value={setup} onChange={setSetup} />
          <Button
            disabled={bot ? people.length < 1 : people.length < 2}
            onClick={() => {
              const ids = bot ? [people[0], botId(level)] : people;
              const g = newFreeGame(ids, setup.settings, setup.mode, setup.modeOpts);
              if (bot) g.starter = starter === "bot" ? 1 : starter === "random" ? Math.round(Math.random()) : 0;
              saveLastGame({ vs, setup, ...(bot ? { level, starter } : { players: people }) });
              // Shown at once; sending goes on in the background.
              void store.put("games", g).catch(() => {});
              router.replace(`/spiel/?id=${g.id}`);
            }}
          >
            {bot ? "Gegen den Bot spielen" : "Spiel starten"}
          </Button>
          {people.length < (bot ? 1 : 2) && <p className="-mt-3 text-center text-[13px] text-mut">{bot ? "Wähle, wer gegen den Bot spielt." : people.length === 0 ? "Wähle 2 Spieler." : "Wähle noch einen Spieler."}</p>}
        </div>
      </div>
    </Shell>
  );
}

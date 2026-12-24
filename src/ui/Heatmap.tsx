"use client";

import { useMemo, useState } from "react";
import { density, fieldCounts, groupOf, placesOf, type Group, type Thrown } from "@/game/heatmap";
import { RADII, SEGMENTS, type Point } from "@/vision/board";
import { Segmented } from "./bits";

/** Sequential scale on the dark plate: one hue (cyan), dark → bright. */
const STEPS = ["#2a3a44", "#2f5866", "#3a7b8a", "#4aa3b3", "#62d8e8"];
const EMPTY = "#262a32";
/** Radius (mm) of the board picture, with the numbers. */
const VIEW = 200;
const ZOOM = 3;
/** The group's middle. */
const MARK = "#ffe100";

const RINGS: [number, number, number][] = [
  [RADII.outerBull, RADII.trebleInner, 1],
  [RADII.trebleInner, RADII.trebleOuter, 3],
  [RADII.trebleOuter, RADII.doubleInner, 1],
  [RADII.doubleInner, RADII.doubleOuter, 2],
];

function colour(n: number, max: number): string {
  if (!n || !max) return EMPTY;
  const k = Math.min(STEPS.length - 1, Math.floor((n / max) * STEPS.length));
  return STEPS[k];
}

function sector(r0: number, r1: number, a0: number, a1: number): string {
  const p = (r: number, a: number) => {
    const t = (a * Math.PI) / 180;
    return `${(r * Math.cos(t)).toFixed(2)} ${(-r * Math.sin(t)).toFixed(2)}`;
  };
  return `M${p(r0, a0)} L${p(r1, a0)} A${r1} ${r1} 0 0 0 ${p(r1, a1)} L${p(r0, a1)} A${r0} ${r0} 0 0 1 ${p(r0, a0)}Z`;
}

const name = (seg: number, mult: number) => (seg === 0 ? "Daneben" : seg === 25 ? (mult === 2 ? "Bull" : "25") : `${mult === 3 ? "T" : mult === 2 ? "D" : ""}${seg}`);

type View = "places" | "fields";
type Span = "all" | "week" | "last";
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Where the darts landed: every dart the camera saw at its exact place, or the
 * board coloured by how many darts hit each field (typed darts too).
 */
export function Heatmap({ darts }: { darts: Thrown[] }) {
  const measured = useMemo(() => darts.some((d) => d.dart.at), [darts]);
  const [picked, setPicked] = useState<View | null>(null);
  const [span, setSpan] = useState<Span>("all");
  const [now] = useState(() => Date.now());
  const view = measured ? (picked ?? "places") : "fields";

  const shown = useMemo(() => darts.filter((d) => span === "all" || (span === "last" ? d.game === 0 : now - d.time < WEEK_MS)), [darts, span, now]);
  const places = useMemo(() => placesOf(shown.map((d) => d.dart)), [shown]);
  const group = useMemo(() => groupOf(placesOf(shown.filter((d) => d.scoring).map((d) => d.dart))), [shown]);
  const fields = useMemo(() => fieldCounts(shown.map((d) => d.dart)), [shown]);
  const top = [...fields.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);

  return (
    <div className="flex flex-col gap-3">
      {measured && (
        <Segmented
          label="Ansicht"
          value={view}
          onChange={setPicked}
          options={[
            { value: "places", label: "Trefferpunkte" },
            { value: "fields", label: "Felder" },
          ]}
        />
      )}
      <Segmented
        label="Zeitraum"
        value={span}
        onChange={setSpan}
        options={[
          { value: "all", label: "Alle" },
          { value: "week", label: "7 Tage" },
          { value: "last", label: "Letztes Spiel" },
        ]}
      />
      {view === "places" ? <Places places={places} group={group} total={shown.length} /> : <Fields fields={fields} total={shown.length} />}
      {!measured && <p className="px-1 text-center text-[13px] leading-snug text-mut">Zähl mit der KI-Kamera, dann siehst du hier genau, wo jeder Dart gesteckt hat.</p>}
      {top.length > 0 && (
        <div className="overflow-hidden rounded-[10px] bg-card">
          <div className="px-4 pb-1 pt-2.5 text-[12px] font-bold uppercase tracking-[.08em] text-mut">Häufigste Felder</div>
          {top.map(([k, v]) => {
            const [s, m] = k.split("-").map(Number);
            return (
              <div key={k} className="num flex items-center justify-between border-t border-line px-4 py-2 text-[15px]">
                <span className="font-bold">{name(s, m)}</span>
                <span className="text-mut">
                  {v} {v === 1 ? "Dart" : "Darts"} · {Math.round((v / Math.max(1, shown.length)) * 100)} %
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Numbers({ r = 185, size = 17 }: { r?: number; size?: number }) {
  return SEGMENTS.map((seg, i) => {
    const t = ((90 - 18 * i) * Math.PI) / 180;
    return (
      <text key={seg} x={r * Math.cos(t)} y={-r * Math.sin(t)} textAnchor="middle" dominantBaseline="central" fontSize={size} fontWeight="700" fill="#c9ced8" stroke="#14161b" strokeWidth={size / 5} paintOrder="stroke">
        {seg}
      </text>
    );
  });
}

function Legend() {
  return (
    <div className="flex items-center justify-between gap-3 px-1 text-[12px] font-semibold text-mut">
      <span>wenig</span>
      <span className="flex h-2.5 flex-1 overflow-hidden rounded-full">
        {STEPS.map((c) => (
          <span key={c} className="flex-1" style={{ background: c }} />
        ))}
      </span>
      <span>viel</span>
    </div>
  );
}

/** The soft cloud under the darts, as a picture (cyan, see-through where nothing landed). */
function cloud(places: Point[], sigma: number): string {
  const d = density(places, VIEW, sigma);
  const cv = document.createElement("canvas");
  cv.width = cv.height = d.size;
  const ctx = cv.getContext("2d")!;
  const img = ctx.createImageData(d.size, d.size);
  const steps = STEPS.map((c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)));
  d.values.forEach((v, i) => {
    const k = v ** 0.8 * (steps.length - 1);
    const n = Math.min(steps.length - 2, Math.floor(k));
    for (let c = 0; c < 3; c++) img.data[i * 4 + c] = steps[n][c] + (steps[n + 1][c] - steps[n][c]) * (k - n);
    img.data[i * 4 + 3] = 255 * Math.min(1, v * 3);
  });
  ctx.putImageData(img, 0, 0);
  return cv.toDataURL();
}

/** One path for all darts: thousands of them must not slow the page down. */
const dots = (places: Point[]) => places.map((p) => `M${p.x.toFixed(1)} ${(-p.y).toFixed(1)}h0`).join("");

/** Every dart the camera saw, where it stuck. A tap zooms in. */
function Places({ places, group, total }: { places: Point[]; group: Group | null; total: number }) {
  const [zoom, setZoom] = useState<Point | null>(null);
  const picture = useMemo(() => (places.length ? cloud(places, zoom ? 6 : 9) : null), [places, zoom]);
  const path = useMemo(() => dots(places), [places]);
  const half = zoom ? VIEW / ZOOM : VIEW;
  const [cx, cy] = zoom ? [zoom.x, -zoom.y] : [0, 0];
  const size = zoom ? 2 : 2.8;
  const outside = places.filter((p) => Math.hypot(p.x, p.y) > VIEW - 2).length;

  const show = (p: Point) => {
    const max = VIEW - VIEW / ZOOM;
    const clamp = (v: number) => Math.max(-max, Math.min(max, v));
    setZoom({ x: clamp(p.x), y: clamp(p.y) });
  };
  const tap = (e: React.MouseEvent<SVGSVGElement>) => {
    if (zoom) return setZoom(null);
    const r = e.currentTarget.getBoundingClientRect();
    show({ x: ((e.clientX - r.left) / r.width - 0.5) * 2 * VIEW, y: (0.5 - (e.clientY - r.top) / r.height) * 2 * VIEW });
  };

  return (
    <>
      <svg viewBox={`${cx - half} ${cy - half} ${2 * half} ${2 * half}`} onClick={tap} className={`mx-auto w-full max-w-[340px] rounded-[10px] ${zoom ? "cursor-zoom-out" : "cursor-zoom-in"}`} role="img" aria-label={`Trefferpunkte: ${places.length} Darts, wo sie gesteckt haben`}>
        <clipPath id="heat-board">
          <circle r={VIEW - 2} />
        </clipPath>
        <circle r={VIEW - 2} fill="#14161b" />
        {SEGMENTS.map((seg, i) =>
          RINGS.map(([r0, r1, mult]) => <path key={`${seg}-${r0}`} d={sector(r0, r1, 81 - 18 * i, 99 - 18 * i)} fill={(i % 2 === 0) === (mult === 1) ? "#1d2027" : "#2b303a"} />),
        )}
        <circle r={RADII.outerBull} fill="#2b303a" />
        <circle r={RADII.innerBull} fill="#1d2027" />
        <g clipPath="url(#heat-board)">
          {picture && <image href={picture} x={-VIEW} y={-VIEW} width={2 * VIEW} height={2 * VIEW} />}
          <g fill="none" stroke="#a9b1bf" strokeOpacity={0.45} strokeWidth={zoom ? 0.5 : 0.8}>
            {[RADII.innerBull, RADII.outerBull, RADII.trebleInner, RADII.trebleOuter, RADII.doubleInner, RADII.doubleOuter].map((r) => (
              <circle key={r} r={r} />
            ))}
            {SEGMENTS.map((seg, i) => {
              const t = ((9 + 18 * i) * Math.PI) / 180;
              return <line key={seg} x1={RADII.outerBull * Math.cos(t)} y1={RADII.outerBull * Math.sin(t)} x2={RADII.doubleOuter * Math.cos(t)} y2={RADII.doubleOuter * Math.sin(t)} />;
            })}
          </g>
          <g fill="none" strokeLinecap="round">
            <path d={path} stroke="#0c0e12" strokeWidth={size * 1.6} />
            <path d={path} stroke="#ffffff" strokeWidth={size} />
          </g>
          {group && <Middle at={group.middle} size={zoom ? 5 : 9} />}
        </g>
        {/* zoomed in, the ring of numbers is out of sight: they stand in the fields */}
        {zoom ? <Numbers r={134} size={8} /> : <Numbers />}
      </svg>
      {places.length > 0 ? (
        <>
          <Legend />
          <button onClick={() => (zoom ? setZoom(null) : show(group?.middle ?? { x: 0, y: 103 }))} className="min-h-[40px] text-[14px] font-bold text-link">
            {zoom ? "Ganze Scheibe zeigen" : "Heranzoomen"}
          </button>
          {group && <GroupNote group={group} />}
          <p className="px-1 text-center text-[13px] leading-snug text-mut">
            {places.length === total ? `${total} ${total === 1 ? "Dart" : "Darts"} von der KI-Kamera.` : `${places.length} von ${total} Darts. Bei den anderen ist die genaue Stelle nicht bekannt, sie zählen nur unter „Felder“.`}
            {outside > 0 && ` ${outside === 1 ? "Einer steckte" : `${outside} steckten`} noch weiter außen.`}
          </p>
        </>
      ) : (
        <p className="px-1 text-center text-[14px] leading-snug text-mut">In diesem Zeitraum gibt es keine Darts von der KI-Kamera. Unter „Felder“ siehst du auch die getippten.</p>
      )}
    </>
  );
}

function Middle({ at, size }: { at: Point; size: number }) {
  const cross = `M${at.x - size} ${-at.y}h${2 * size}M${at.x} ${-at.y - size}v${2 * size}`;
  return (
    <g fill="none" strokeLinecap="round">
      <path d={cross} stroke="#0c0e12" strokeWidth={size * 0.62} />
      <path d={cross} stroke={MARK} strokeWidth={size * 0.3} />
    </g>
  );
}

/** How far the middle of the group is off the treble, in words. */
function GroupNote({ group }: { group: Group }) {
  const x = Math.round(group.off.x);
  const y = Math.round(group.off.y);
  const parts = [Math.abs(x) >= 3 ? `${Math.abs(x)} mm zu weit ${x < 0 ? "links" : "rechts"}` : null, Math.abs(y) >= 3 ? `${Math.abs(y)} mm zu ${y < 0 ? "tief" : "hoch"}` : null].filter(Boolean);
  return (
    <div className="flex items-center gap-3 rounded-[10px] bg-card px-4 py-3">
      <svg viewBox="-12 -12 24 24" className="size-6 shrink-0" aria-hidden>
        <circle r={12} fill="#14161b" />
        <Middle at={{ x: 0, y: 0 }} size={7} />
      </svg>
      <p className="text-[14px] leading-snug">
        <span className="font-bold">{parts.length ? `Deine Mitte liegt ${parts.join(" und ")}.` : `Deine Mitte liegt genau auf der Triple ${group.target}.`}</span>{" "}
        <span className="text-mut">
          Gemessen an {group.darts} Darts rund um die Triple {group.target}, solange noch 100 oder mehr Punkte offen waren.
        </span>
      </p>
    </div>
  );
}

/** Dartboard coloured by how many darts landed in each field. Tap a field for its number. */
function Fields({ fields, total }: { fields: Map<string, number>; total: number }) {
  const [sel, setSel] = useState<string | null>(null);
  const count = (seg: number, mult: number) => fields.get(`${seg}-${mult}`) ?? 0;
  const max = Math.max(1, ...[...fields.entries()].filter(([k]) => k !== "0-0").map(([, v]) => v));
  const selParts = sel?.split("-").map(Number);
  const selCount = selParts ? count(selParts[0], selParts[1]) : 0;
  const pick = (seg: number, mult: number) => setSel(`${seg}-${mult}`);
  const isSel = (seg: number, mult: number) => sel === `${seg}-${mult}`;

  return (
    <>
      <svg viewBox="-200 -200 400 400" className="mx-auto w-full max-w-[340px]" role="img" aria-label="Heatmap: wo deine Darts landen">
        <circle r={198} fill="#14161b" />
        {SEGMENTS.map((seg, i) => {
          const mid = 90 - 18 * i;
          return RINGS.map(([r0, r1, mult]) => (
            <path
              key={`${seg}-${r0}`}
              d={sector(r0, r1, mid - 9, mid + 9)}
              fill={colour(count(seg, mult), max)}
              stroke={isSel(seg, mult) ? "#ffe100" : "#14161b"}
              strokeWidth={isSel(seg, mult) ? 3 : 1}
              onClick={() => pick(seg, mult)}
              className="cursor-pointer"
            >
              <title>{`${name(seg, mult)}: ${count(seg, mult)}`}</title>
            </path>
          ));
        })}
        <circle r={RADII.outerBull} fill={colour(count(25, 1), max)} stroke={isSel(25, 1) ? "#ffe100" : "#14161b"} strokeWidth={isSel(25, 1) ? 3 : 1} onClick={() => pick(25, 1)} />
        <circle r={RADII.innerBull} fill={colour(count(25, 2), max)} stroke={isSel(25, 2) ? "#ffe100" : "#14161b"} strokeWidth={isSel(25, 2) ? 3 : 1} onClick={() => pick(25, 2)} />
        <Numbers />
      </svg>
      <Legend />
      <div className="min-h-[22px] text-center text-[15px] font-semibold">
        {sel && selParts ? (
          <>
            {name(selParts[0], selParts[1])}: {selCount} {selCount === 1 ? "Dart" : "Darts"} ({total ? Math.round((selCount / total) * 100) : 0} %)
          </>
        ) : (
          <span className="text-mut">Tippe auf ein Feld für die genaue Zahl.</span>
        )}
      </div>
    </>
  );
}

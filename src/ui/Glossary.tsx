import { Fragment } from "react";

/** Words a beginner does not know, in the order they turn up. */
const TERMS: [string, string][] = [
  ["Scheibe", "Die Dartscheibe, an der ihr spielt. Habt ihr zwei oder drei, haben sie in der App Nummern: Scheibe 1, Scheibe 2 …"],
  ["Aufnahme", "Die drei Darts, die einer nacheinander wirft. Danach ist der Nächste dran."],
  ["Double, Triple", "Der schmale Ring ganz außen zählt doppelt, der schmale Ring in der Mitte dreifach. D16 heißt Doppel 16, T20 heißt Triple 20."],
  ["Bull", "Der rote Punkt in der Mitte, 50 Punkte. Der grüne Ring darum zählt 25."],
  ["X01", "Sammelname für 301, 501 und 701: Man startet mit dieser Zahl und spielt sich auf genau 0 herunter."],
  ["Rest", "So viele Punkte fehlen noch bis 0."],
  ["Leg, Set", "Ein Leg ist einmal herunter auf 0. Ein Set besteht aus mehreren Legs, wie beim Tennis der Satz aus Spielen."],
  ["Best of 5, Bo5", "Gespielt wird, bis einer die Mehrheit von 5 hat, also 3."],
  ["Checkout, Finish", "Der Wurf auf genau 0. Bei Double Out muss der letzte Dart ein Doppel treffen."],
  ["Überworfen, Bust", "Mehr geworfen als übrig war. Die Aufnahme zählt dann nicht, der Rest bleibt wie vorher."],
  ["Stellen", "Noch kein Checkout möglich: Man wirft so, dass danach ein gutes Doppel übrig bleibt."],
  ["Sp., Pkt", "Spiele und Punkte in den Tabellen."],
  ["Average, Ø", "Punkte pro Aufnahme, also im Schnitt mit 3 Darts. 40 ist ordentlich, Profis spielen über 90."],
  ["180", "Dreimal die Triple 20, mehr geht mit 3 Darts nicht. 140+ heißt: 140 Punkte oder mehr in einer Aufnahme."],
  ["Checkout-Quote", "Wie viele Darts auf ein Checkout-Feld auch getroffen haben."],
  ["Freilos", "Kein Gegner in dieser Runde: Man ist ohne Spiel eine Runde weiter."],
  ["Play-offs", "Am Ende der Saison spielen die Besten der Tabelle den Saisonsieger aus."],
  ["Elo", "Eine Zahl für die Spielstärke. Ein Sieg gegen einen Starken bringt viel, gegen einen Schwachen wenig."],
];

export function Glossary() {
  return (
    <dl className="flex flex-col text-[15px] leading-snug">
      {TERMS.map(([word, text]) => (
        <Fragment key={word}>
          <dt className="pt-3 font-bold first:pt-0">{word}</dt>
          <dd className="pt-0.5 text-mut">{text}</dd>
        </Fragment>
      ))}
    </dl>
  );
}

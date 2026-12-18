import {
  Heart,
  Flower2,
  Sun,
  Moon,
  Star,
  Sparkle,
  Snowflake,
  Clover,
  Mail,
  Music,
  Infinity as Loop,
  Crown,
} from "lucide-react";
import { seals } from "./model";
import "./prints.css";

// These numbers refer to the source plates listed in public/letterpress/credits.txt.
// Letter data stores only the existing stamp number or sticker label.
const plates = [13, 8, 0, 12, 26, 16, 22, 9, 14, 1, 18, 20];
const flowers = [
  "Hibiscus",
  "Butterfly pea",
  "Sweet acacia",
  "Flame lily",
  "Plumbago",
  "Prickly pear",
  "Flame vine",
  "Morning glory",
  "Coral plant",
  "Elephant creeper",
  "Cypress vine",
  "Trumpet flower",
];
const editions = ["Garden", "Field notes", "Collector"];
const sundries = [
  "Rail ticket",
  "Cinema ticket",
  "Air mail",
  "Gingham tape",
  "Rose tape",
  "Fern tape",
  "Brass clip",
  "Copper clip",
  "Library card",
  "Field label",
];
export const decorations = [...flowers, ...sundries];
export const stampNames = Array.from(
  { length: 30 },
  (_, i) => flowers[i % 12] + " · " + editions[i < 12 ? 0 : i < 22 ? 1 : 2],
);
function Plate({ index }: { index: number }) {
  return <img alt="" draggable={false} src={"/letterpress/" + plates[index % plates.length] + ".png"} />;
}
export function Postage({ index }: { index: number }) {
  const edition = index < 12 ? 0 : index < 22 ? 1 : 2;
  return (
    <span className={"press-stamp edition-" + edition} role="img" aria-label={stampNames[index]}>
      <span className="press-frame">
        <Plate index={index} />
        <span className="press-value">{String(index + 1).padStart(2, "0")}</span>
        <span className="press-caption">BREEV POST</span>
      </span>
    </span>
  );
}
export function Motif({ theme }: { theme: number }) {
  if (theme === 16) return null;
  const index = [2, 9, 1, 5, 6, 0, 4, 8, 7, 9, 3, 1, 6, 2, 5, 11, 0, 4][theme] ?? 0;
  return (
    <span className="press-motif">
      <Plate index={index} />
    </span>
  );
}
export function Emblem({ seal }: { seal: string }) {
  const Shape = [Heart, Flower2, Sun, Moon, Star, Sparkle, Snowflake, Clover, Mail, Music, Loop, Crown][
    seals.indexOf(seal)
  ];
  return Shape ? <Shape className="press-relief" strokeWidth={1.5} /> : <>{seal}</>;
}
export function Decoration({ label }: { label: string }) {
  const index = flowers.indexOf(label);
  if (index >= 0)
    return (
      <span className="press-cutting" role="img" aria-label={label}>
        <Plate index={index} />
      </span>
    );
  const id = sundries.indexOf(label);
  if (id < 0) return <>{label}</>;
  return (
    <span className={"press-supply supply-" + id} role="img" aria-label={label}>
      {id < 2 ? (
        <span>
          {id === 0 ? "RAILWAY" : "CINEMA"}
          <small>{id === 0 ? "R.J.Y.  •  1865" : "ADMIT ONE"}</small>
        </span>
      ) : id === 2 ? (
        <span>PAR AVION</span>
      ) : id >= 8 ? (
        <span>
          {id === 8 ? "EX LIBRIS" : "HERBARIUM"}
          <small>№ 1878</small>
        </span>
      ) : null}
    </span>
  );
}

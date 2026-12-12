// Headless simulatiescript (issue #589): een bot speelt het spel virtueel, alleen
// via de pure spellogica in `src/game/*.ts` — geen UI, canvas, React of
// localStorage (`save.ts`/`useGameEngine.ts` worden bewust niet geïmporteerd).
// Dev-tool om crashes, vastlopers en balansproblemen te vinden; geen spelfeature.
//
// Gebruik (compileert eerst met `tsc`, net als `pretest`):
//   npm run simuleer -- --campagne tutorial --seeds 50
//   npm run simuleer -- --campagne going-west --seeds 20 --bot heuristisch
//
// Opties:
//   --campagne <tutorial|going-west>  (standaard: tutorial)
//   --seeds <n>          aantal seeds (standaard 20)
//   --start-seed <n>     eerste seed (standaard 1); `--seed <n>` = één run
//   --bot <heuristisch|willekeurig>   (standaard: heuristisch)
//   --max-beurten <n>    beurtlimiet per run (standaard 400)
//   --stilstand <n>      "vastgelopen" als de hoogste streek zo veel beurten niet
//                        groeit (standaard 150)
//   --streng             vastlopers tellen ook mee voor de exit-code
//   --acties             toon per run de gekozen acties (aantallen per soort)
//   --trace              toon per beurt voorraad, settler en acties (handig met --seed)
//   --verbose            toon per run één regel
//
// Reproduceerbaarheid: de spellogica gebruikt `Math.random()` (acties.ts,
// indringersEnDieren.ts, militair.ts). Dit script vervangt `Math.random` per run
// door een seedbare RNG (mulberry32) en herstelt hem daarna — spelcode blijft
// ongewijzigd. Zelfde seed + opties = zelfde resultaat.
//
// Exit-code 1 als een invariant faalt (negatieve voorraad, NaN/Infinity, kapotte
// structuur) of de logica een exceptie gooit; anders 0.
import { GameState, Improvement } from "../src/game/types";
import { maakInitieleSpelStatus } from "../src/game/initieleSpelStatus";
import { volgendeBeurt } from "../src/game/economie";
import { hoogsteOntgrendeldeStreek } from "../src/game/world";
import {
  SettlerSlot,
  hakHout,
  heeftGenoegVoorStichten,
  jaag,
  kanStichten,
  legWegAan,
  stichtStad,
  verplaatsSettlerNaar,
} from "../src/game/acties";
import { bereikbarePosities } from "../src/game/wegen";
import { startBouw, sluitBouwKeuze } from "../src/game/infrastructuurEnBouw";
import { beschikbareOpties, CATEGORIE_LABELS } from "../src/game/improvements";
import { kiesTech } from "../src/game/tech";
import { kiesMoederland, sluitBoonMelding, MOEDERLANDEN } from "../src/game/boons";
import {
  bevestigGoudOnderVuur,
  geefTribuut,
  sluitIndringersMelding,
  sluitKuddeMelding,
  sluitRoofdierMelding,
} from "../src/game/indringersEnDieren";

// ---------- RNG ----------
type Rng = () => number;
function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function kies<T>(rng: Rng, lijst: T[]): T {
  return lijst[Math.floor(rng() * lijst.length)];
}

// ---------- Bot ----------
type Log = (actie: string) => void;
export interface Bot {
  naam: string;
  // Speelt één volledige beurt (alles vóór `volgendeBeurt`) en geeft de nieuwe status terug.
  speelBeurt(state: GameState, rng: Rng, log: Log): GameState;
}

// Lost blokkerende meldingen/keuzes op (techkeuze, indringers, boons...), zoals een speler zou doen.
function losEventsOp(state: GameState, rng: Rng, log: Log): GameState {
  let s = state;
  if (s.techKeuzeEvent) {
    s = kiesTech(s, kies(rng, s.techKeuzeEvent.opties));
    log("kiesTech");
  }
  if (s.moederlandKeuzeEvent) {
    s = kiesMoederland(s, kies(rng, MOEDERLANDEN).id);
    log("kiesMoederland");
  }
  if (s.indringersEvent) {
    if (s.indringersEvent.fase === "goud-onder-vuur") s = bevestigGoudOnderVuur(s);
    if (s.indringersEvent?.tribuut) s = geefTribuut(s);
    else s = sluitIndringersMelding(s);
    log("indringersEvent");
  }
  if (s.kuddeEvent) s = sluitKuddeMelding(s);
  if (s.roofdierEvent) s = sluitRoofdierMelding(s);
  if (s.boonToegekendEvent) s = sluitBoonMelding(s);
  // Overige meldingen zijn pure UI-bevestigingen (booleans): wissen.
  return {
    ...s,
    goudOntdektEvent: undefined,
    tweedeGoudOntdektEvent: undefined,
    bezetteStreekOntdektEvent: undefined,
    vijandelijkHeiligdomOnthuldEvent: undefined,
    vijandelijkHeiligdomVeroverdEvent: undefined,
    wampanoagLaagOntdektEvent: undefined,
    wampanoagRelatieGelegdEvent: undefined,
    smederijGebouwdEvent: undefined,
    stichtingskansOntdektEvent: undefined,
    rivierAangekondigdEvent: undefined,
    lakotaScoutEvent: undefined,
  };
}

function frontier(state: GameState) {
  return state.streken.find((st) => st.hoogte === hoogsteOntgrendeldeStreek(state.streken))!;
}

const CATEGORIEEN = Object.keys(CATEGORIE_LABELS) as Improvement["categorie"][];

// Alle (improvement, tile)-combinaties die nu zinvol te bouwen zijn.
function bouwKandidaten(state: GameState) {
  const kandidaten: { improvement: Improvement; hoogte: number; pos: number }[] = [];
  const streek = frontier(state);
  for (const categorie of CATEGORIEEN) {
    for (const improvement of beschikbareOpties(categorie, streek, state.streken, state.technologieen, state.campagneId)) {
      for (const tile of streek.tiles) {
        const na = startBouw(state, streek.hoogte, improvement, tile.positieInStreek);
        if (na !== state && na.bouwKeuzeGedaanDitBeurt && !state.bouwKeuzeGedaanDitBeurt) {
          kandidaten.push({ improvement, hoogte: streek.hoogte, pos: tile.positieInStreek });
        }
      }
    }
  }
  return kandidaten;
}

function doeBouwKeuze(state: GameState, rng: Rng, log: Log, gewicht: (i: Improvement, s: GameState) => number): GameState {
  if (state.bouwKeuzeGedaanDitBeurt || state.beurt < (state.volgendeBouwBeurt ?? 1)) return state;
  const kandidaten = bouwKandidaten(state);
  if (kandidaten.length === 0) {
    log("sluitBouwKeuze");
    return sluitBouwKeuze(state);
  }
  const gewichten = kandidaten.map((k) => Math.max(0.01, gewicht(k.improvement, state)));
  let punt = rng() * gewichten.reduce((a, b) => a + b, 0);
  let keuze = kandidaten[kandidaten.length - 1];
  for (let i = 0; i < kandidaten.length; i++) {
    punt -= gewichten[i];
    if (punt <= 0) {
      keuze = kandidaten[i];
      break;
    }
  }
  log(`bouw:${keuze.improvement.id}`);
  return startBouw(state, keuze.hoogte, keuze.improvement, keuze.pos);
}

function settlerSlots(state: GameState): SettlerSlot[] {
  const slots: SettlerSlot[] = [];
  if (state.settler) slots.push("primair");
  if (state.tweedeSettler) slots.push("tweede");
  return slots;
}

function settlerPositie(state: GameState, slot: SettlerSlot) {
  return slot === "primair" ? state.settler : state.tweedeSettler;
}

function probeer(state: GameState, na: GameState, naam: string, log: Log): GameState {
  if (na !== state) log(naam);
  return na;
}

export const willekeurigeBot: Bot = {
  naam: "willekeurig",
  speelBeurt(state, rng, log) {
    let s = losEventsOp(state, rng, log);
    s = doeBouwKeuze(s, rng, log, () => 1);
    for (const slot of settlerSlots(s)) {
      const pos = settlerPositie(s, slot)!;
      const opties = bereikbarePosities(s.streken, pos, false, s.campagneId);
      const acties: (() => GameState)[] = [
        () => legWegAan(s, slot),
        () => jaag(s, slot),
        () => hakHout(s, slot),
        () => stichtStad(s, slot),
        ...opties.map((o) => () => verplaatsSettlerNaar(s, o.hoogte, o.positieInStreek, slot)),
      ];
      s = probeer(s, kies(rng, acties)(), `settler:${slot}`, log);
    }
    return s;
  },
};

// Eenvoudige heuristiek: stichten zodra het kan, jagen bij voedselnood, hout hakken bij houtnood,
// anders weg leggen en richting de frontier lopen; bouwt gewogen (voedsel/hout/erts/cultuur).
export const heuristischeBot: Bot = {
  naam: "heuristisch",
  speelBeurt(state, rng, log) {
    let s = losEventsOp(state, rng, log);
    s = doeBouwKeuze(s, rng, log, (i, st) => {
      // Eerste kudde (voedsel!) verschijnt pas zodra een Steengroeve klaar is.
      if (!st.eersteKuddeVerschenen) return i.id === "steengroeve" ? 100 : 0.01;
      const tekort = st.voedsel < 15 ? 3 : 1;
      if (i.id === "steengroeve") return st.voorraad.steen < 4 ? 3 : 0.3;
      if (i.id === "boerderij") return 6 * tekort;
      if (i.id === "houtkap") return st.voorraad.hout < 15 ? 4 : 1.5;
      if (i.id === "mijn" || i.id === "goudmijn") return st.voorraad.erts < 6 ? 4 : 1.5;
      if (i.id === "steengroeve") return st.voorraad.steen < 8 ? 3 : 1;
      if (i.categorie === "cultureel") return 6; // cultuur ontgrendelt nieuwe streken
      return 1;
    });
    for (const slot of settlerSlots(s)) {
      const pos = settlerPositie(s, slot)!;
      const voor = s;
      if (kanStichten(s, slot) && heeftGenoegVoorStichten(s)) {
        s = probeer(s, stichtStad(s, slot), "stichtStad", log);
        continue;
      }
      const tile = s.streken.find((st) => st.hoogte === pos.hoogte)?.tiles[pos.positieInStreek];
      if (tile?.kudde && s.voedsel < 40) s = probeer(s, jaag(s, slot), "jaag", log);
      else if (tile?.terrein === "bos" && s.voorraad.hout < 12 && rng() < 0.5) s = probeer(s, hakHout(s, slot), "hakHout", log);
      if (s !== voor) continue;
      const opties = bereikbarePosities(s.streken, pos, false, s.campagneId);
      // Doel: een kudde als voedsel laag is, anders de verste ontgrendelde streek.
      const kuddes = s.streken.flatMap((st) => st.tiles.filter((t) => t.kudde).map((t) => ({ hoogte: st.hoogte, positieInStreek: t.positieInStreek })));
      const doelen = s.voedsel < 30 && kuddes.length > 0 ? kuddes : [{ hoogte: hoogsteOntgrendeldeStreek(s.streken), positieInStreek: 4 }];
      // Kortste pad (BFS over `bereikbarePosities`) naar het dichtstbijzijnde doel; eerste stap daarvan.
      const sleutel = (o: { hoogte: number; positieInStreek: number }) => `${o.hoogte}.${o.positieInStreek}`;
      const doelSet = new Set(doelen.map(sleutel));
      const eersteStap = new Map<string, { hoogte: number; positieInStreek: number }>();
      let rand = [pos];
      const gezien = new Set([sleutel(pos)]);
      let gevonden: { hoogte: number; positieInStreek: number } | undefined;
      for (let diepte = 0; diepte < 12 && !gevonden && rand.length; diepte++) {
        const volgende: typeof rand = [];
        for (const p of rand) {
          for (const o of bereikbarePosities(s.streken, p, false, s.campagneId)) {
            if (gezien.has(sleutel(o))) continue;
            gezien.add(sleutel(o));
            eersteStap.set(sleutel(o), diepte === 0 ? o : eersteStap.get(sleutel(p))!);
            if (doelSet.has(sleutel(o))) { gevonden = o; break; }
            volgende.push(o);
          }
          if (gevonden) break;
        }
        rand = volgende;
      }
      const beter = gevonden ? [eersteStap.get(sleutel(gevonden))!] : [];
      if (!tile?.heeftWeg && s.voedsel >= 20 && rng() < 0.3) {
        s = probeer(s, legWegAan(s, slot), "legWeg", log);
        if (s !== voor) continue;
      }
      if (opties.length > 0) {
        const doel = kies(rng, beter.length > 0 ? beter : opties);
        s = probeer(s, verplaatsSettlerNaar(s, doel.hoogte, doel.positieInStreek, slot), "beweeg", log);
      }
      if (s === voor) s = probeer(s, jaag(s, slot), "jaag", log);
    }
    return s;
  },
};

const BOTS: Record<string, Bot> = { heuristisch: heuristischeBot, willekeurig: willekeurigeBot };

// ---------- Invarianten ----------
function controleerInvarianten(s: GameState): string[] {
  const fouten: string[] = [];
  const padNum = (pad: string, v: unknown, magNegatief = false) => {
    if (typeof v !== "number") fouten.push(`${pad} is geen getal (${String(v)})`);
    else if (!Number.isFinite(v)) fouten.push(`${pad} is ${v}`);
    else if (!magNegatief && v < 0) fouten.push(`${pad} is negatief (${v})`);
  };
  // Hele boom: geen NaN/Infinity op welke plek ook.
  const wandel = (v: unknown, pad: string, diepte: number) => {
    if (diepte > 12) return;
    if (typeof v === "number" && !Number.isFinite(v)) fouten.push(`${pad} is ${v}`);
    else if (Array.isArray(v)) v.forEach((x, i) => wandel(x, `${pad}[${i}]`, diepte + 1));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) wandel(x, `${pad}.${k}`, diepte + 1);
  };
  wandel(s, "state", 0);
  for (const k of ["voedsel", "cultuur", "wetenschap", "opslagCap", "bevervellen", "mais", "wampum", "gereedschap", "beurt", "trailblazerPunten"] as const) {
    padNum(k, s[k]);
  }
  for (const [k, v] of Object.entries(s.voorraad ?? {})) padNum(`voorraad.${k}`, v);
  if (!s.stad || !s.steden?.length || !s.streken?.length) fouten.push("stad/steden/streken ontbreekt");
  else {
    if (s.steden[s.steden.length - 1].naam !== s.stad.naam) fouten.push("state.stad is niet de laatste van state.steden");
    for (const streek of s.streken) {
      if (streek.tiles?.length !== 9) fouten.push(`streek ${streek.hoogte} heeft ${streek.tiles?.length} tiles`);
    }
  }
  return fouten;
}

// ---------- Run ----------
type Uitkomst = "gewonnen" | "verloren" | "vastgelopen" | "gecrasht";
interface RunResultaat {
  seed: number;
  uitkomst: Uitkomst;
  beurten: number;
  voedsel: number;
  hout: number;
  erts: number;
  hoogsteStreek: number;
  steden: number;
  acties: Record<string, number>;
  fouten: string[];
}

interface Opties {
  campagne: string;
  bot: Bot;
  maxBeurten: number;
  stilstand: number;
  trace: boolean;
}

function speelRun(seed: number, opt: Opties): RunResultaat {
  const origineelRandom = Math.random;
  const rng = mulberry32(seed);
  Math.random = rng; // spellogica gebruikt Math.random → seedbaar voor deze run
  const acties: Record<string, number> = {};
  let beurtActies: string[] = [];
  const log: Log = (a) => {
    beurtActies.push(a);
    const naam = a.split(":")[0] === "bouw" ? a : a.split(":")[0];
    acties[naam] = (acties[naam] ?? 0) + 1;
  };
  const fouten: string[] = [];
  let s = maakInitieleSpelStatus(opt.campagne === "tutorial" ? undefined : opt.campagne);
  let uitkomst: Uitkomst = "vastgelopen";
  let eind = s; // laatste echte spelstatus (na een ineenstorting is `s` een verse reset)
  let laatsteGroei = 0;
  let besteStreek = hoogsteOntgrendeldeStreek(s.streken);
  let besteVoortgang = 0;
  try {
    for (let i = 0; i < opt.maxBeurten; i++) {
      beurtActies = [];
      s = opt.bot.speelBeurt(s, rng, log);
      if (opt.trace) {
        const kuddes = s.streken.flatMap((st) => st.tiles.filter((t) => t.kudde).map((t) => `${st.hoogte}.${t.positieInStreek}`));
        console.log(`  beurt ${s.beurt}: voedsel ${s.voedsel} hout ${s.voorraad.hout} steen ${s.voorraad.steen} cultuur ${s.cultuur} settler ${s.settler ? `${s.settler.hoogte}.${s.settler.positieInStreek}` : "-"} kuddes [${kuddes}] | ${beurtActies.join(", ")}`);
      }
      fouten.push(...controleerInvarianten(s).map((f) => `beurt ${s.beurt} (na acties): ${f}`));
      if (s.stadGesticht) { eind = s; uitkomst = "gewonnen"; break; }
      eind = s;
      s = volgendeBeurt(s);
      fouten.push(...controleerInvarianten(s).map((f) => `beurt ${s.beurt} (na volgendeBeurt): ${f}`));
      if (s.laatsteIneenstorting) { uitkomst = "verloren"; break; }
      eind = s;
      if (s.stadGesticht) { uitkomst = "gewonnen"; break; }
      if (fouten.length > 0) break;
      const voortgang = hoogsteOntgrendeldeStreek(s.streken) * 1000 + s.steden.length * 100000 + Math.floor(s.cultuur / 10);
      if (voortgang > besteVoortgang) { besteVoortgang = voortgang; laatsteGroei = s.beurt; }
      besteStreek = Math.max(besteStreek, hoogsteOntgrendeldeStreek(s.streken));
      if (s.beurt - laatsteGroei >= opt.stilstand) break;
    }
  } catch (e) {
    uitkomst = "gecrasht";
    fouten.push(`exceptie op beurt ${s.beurt}: ${(e as Error).stack?.split("\n").slice(0, 3).join(" | ")}`);
  } finally {
    Math.random = origineelRandom;
  }
  return {
    seed, uitkomst, beurten: eind.beurt, voedsel: eind.voedsel, hout: eind.voorraad.hout, erts: eind.voorraad.erts,
    hoogsteStreek: besteStreek, steden: eind.steden.length, acties, fouten,
  };
}

// ---------- CLI ----------
function leesArgs(argv: string[]) {
  const a: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith("--")) continue;
    const k = argv[i].slice(2);
    const v = argv[i + 1];
    if (v !== undefined && !v.startsWith("--")) { a[k] = v; i++; } else a[k] = true;
  }
  return a;
}

function main() {
  const a = leesArgs(process.argv.slice(2));
  const num = (k: string, d: number) => (typeof a[k] === "string" ? Number(a[k]) : d);
  const campagne = typeof a.campagne === "string" ? a.campagne : "tutorial";
  if (!["tutorial", "going-west"].includes(campagne)) {
    console.error(`Onbekende campagne "${campagne}" (kies tutorial of going-west)`);
    process.exit(2);
  }
  const bot = BOTS[typeof a.bot === "string" ? a.bot : "heuristisch"];
  if (!bot) { console.error(`Onbekende bot; kies uit: ${Object.keys(BOTS).join(", ")}`); process.exit(2); }
  const opt: Opties = { campagne, bot, maxBeurten: num("max-beurten", 400), stilstand: num("stilstand", 150), trace: Boolean(a.trace) };
  const eerste = typeof a.seed === "string" ? Number(a.seed) : num("start-seed", 1);
  const aantal = typeof a.seed === "string" ? 1 : num("seeds", 20);

  const resultaten: RunResultaat[] = [];
  for (let seed = eerste; seed < eerste + aantal; seed++) {
    const r = speelRun(seed, opt);
    resultaten.push(r);
    if (a.verbose || a.seed) {
      console.log(`seed ${seed}: ${r.uitkomst} na ${r.beurten} beurten | streek ${r.hoogsteStreek}, steden ${r.steden} | voedsel ${r.voedsel.toFixed(1)}, hout ${r.hout}, erts ${r.erts}`);
    }
    if (a.acties || a.seed) console.log(`  acties: ${JSON.stringify(r.acties)}`);
  }

  const n = resultaten.length;
  const tel = (u: Uitkomst) => resultaten.filter((r) => r.uitkomst === u).length;
  const beurten = resultaten.map((r) => r.beurten);
  const gem = beurten.reduce((x, y) => x + y, 0) / n;
  const sd = Math.sqrt(beurten.reduce((x, y) => x + (y - gem) ** 2, 0) / n);
  const gewonnen = resultaten.filter((r) => r.uitkomst === "gewonnen");
  const gemGewonnen = gewonnen.length ? gewonnen.reduce((x, r) => x + r.beurten, 0) / gewonnen.length : NaN;
  console.log(`\n=== Samenvatting: campagne ${campagne}, bot ${bot.naam}, seeds ${eerste}..${eerste + aantal - 1} ===`);
  console.log(`Uitgespeeld (gewonnen): ${tel("gewonnen")}/${n} (${((100 * tel("gewonnen")) / n).toFixed(0)}%)`);
  console.log(`Verloren: ${tel("verloren")} | Vastgelopen: ${tel("vastgelopen")} | Gecrasht: ${tel("gecrasht")}`);
  console.log(`Beurten: gemiddeld ${gem.toFixed(1)}, spreiding (sd) ${sd.toFixed(1)}, min ${Math.min(...beurten)}, max ${Math.max(...beurten)}` +
    (gewonnen.length ? ` | gemiddeld bij winst ${gemGewonnen.toFixed(1)}` : ""));
  const gemEind = (f: (r: RunResultaat) => number) => (resultaten.reduce((x, r) => x + f(r), 0) / n).toFixed(1);
  console.log(`Eindvoorraad gemiddeld: voedsel ${gemEind((r) => r.voedsel)}, hout ${gemEind((r) => r.hout)}, erts ${gemEind((r) => r.erts)}`);

  const invariantFouten = resultaten.filter((r) => r.fouten.length > 0);
  const vastgelopen = resultaten.filter((r) => r.uitkomst === "vastgelopen");
  if (invariantFouten.length) {
    console.log(`\nINVARIANT-FOUTEN (${invariantFouten.length} runs) — reproduceer met --seed <n>:`);
    for (const r of invariantFouten) console.log(`  seed ${r.seed}: ${[...new Set(r.fouten)].slice(0, 3).join("; ")}`);
  }
  if (vastgelopen.length) {
    console.log(`\nVastgelopen (geen voortgang binnen ${opt.stilstand} beurten of beurtlimiet ${opt.maxBeurten}) — seeds: ${vastgelopen.slice(0, 20).map((r) => r.seed).join(", ")}${vastgelopen.length > 20 ? ", ..." : ""}`);
  }
  if (!invariantFouten.length && !vastgelopen.length) console.log("\nGeen problemen gevonden.");
  process.exit(invariantFouten.length > 0 || (a.streng && vastgelopen.length > 0) ? 1 : 0);
}

main();

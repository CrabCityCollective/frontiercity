// Dev-modus-overzicht (issue #587): per campagne de volledige kaart, met per
// streek de naam en wat er op die streek gebeurt of wordt geïntroduceerd.
// Puur lees-/weergave-data voor `DevModeScherm` — geen spelmechaniek. De
// kaarten zelf komen uit de echte worldgen (`maakInitieleWereld*`), zodat dit
// overzicht niet uit de pas kan lopen met de vaste, handgeschreven
// campagnekaarten; alleen de losse gebeurtenissen die uit constanten komen
// (Wampanoag, rivier, ...) staan hieronder met hun bron-constante.

import { GOING_WEST_CAMPAGNE, streekContentVoorCampagne } from "./campagnes";
import { TerreinType } from "./types";
import {
  BEZETTE_STREEK_HOOGTE,
  GOUD_ONTDEKKING_STREEK,
  GOUD_ONTDEKKING_STREEK_2,
  maakInitieleWereld,
  ROOFDIER_MIN_STREEK,
} from "./world";
import {
  GOING_WEST_STREEK_AANTAL,
  LAKOTA_SCOUT_STREEK_HOOGTE,
  maakInitieleWereldGoingWest,
  RIVIER_AANKONDIGING_STREEK_HOOGTE,
  RIVIER_STREEK_HOOGTE,
  WAMPANOAG_STREEK_HOOGTE,
} from "./worldGoingWest";

export interface DevStreekRij {
  hoogte: number;
  naam: string;
  // Mechaniek uit de streek-content (kan "todo" zijn, dan weggelaten).
  mechaniek?: string;
  // Aanvullende gebeurtenissen/introducties op deze streek.
  gebeurtenissen: string[];
  // Terrein per vakje (index = positieInStreek, 0-8).
  terrein: TerreinType[];
}

export interface DevCampagneOverzicht {
  // `undefined` = tutorial (zelfde conventie als `GameState.campagneId`).
  campagneId?: string;
  naam: string;
  streken: DevStreekRij[];
}

// Gebeurtenissen die niet uit de tile-data af te leiden zijn.
const TUTORIAL_GEBEURTENISSEN: Record<number, string[]> = {
  1: ["Start: stad op het middelste vakje, settler en eerste kudde"],
  [ROOFDIER_MIN_STREEK]: ["Roofdieren: jacht wordt riskant (uitleg-pop-up), kudden worden groter"],
  [GOUD_ONTDEKKING_STREEK]: ["Eerste goudader ontdekt (pop-up)"],
  [GOUD_ONTDEKKING_STREEK_2]: ["Tweede, gegarandeerde goudader"],
  [BEZETTE_STREEK_HOOGTE]: ["Bezette streek: vijandelijk heiligdom, confrontatie (cultureel/militair)"],
};

const GOING_WEST_GEBEURTENISSEN: Record<number, string[]> = {
  1: ["Start: stad op het middelste vakje, opening-pop-up (de Wampanoag), alle grondstoffen al bereikbaar"],
  [WAMPANOAG_STREEK_HOOGTE - 1]: ["De Wampanoag-streek komt \"in beeld\" (eerste contact-pop-up)"],
  [WAMPANOAG_STREEK_HOOGTE]: [
    "Wampanoag-kamp: streek geblokkeerd tot de handelsdrempel (3-3-3) gehaald is; Smederij ontgrendelt de overige stadsverbeteringen",
  ],
  [RIVIER_AANKONDIGING_STREEK_HOOGTE]: ["Ohio-rivier aangekondigd (pop-up)"],
  [RIVIER_STREEK_HOOGTE]: ["Ohio-rivier: hele streek is rivier, niet bebouwbaar; Ingenieur + brug nodig"],
  [LAKOTA_SCOUT_STREEK_HOOGTE]: ["Lakota-scout (eenmalige narratieve pop-up)"],
  16: ["Black Hills beginnen (streek 16-21)"],
  [GOING_WEST_STREEK_AANTAL]: ["Pacifische kust: verplichte, afsluitende stichting (einde campagne)"],
};

function bouwOverzicht(
  campagneId: string | undefined,
  naam: string,
  streken: ReturnType<typeof maakInitieleWereld>,
  extra: Record<number, string[]>,
  metStichtingskans: boolean
): DevCampagneOverzicht {
  return {
    campagneId,
    naam,
    streken: streken.map((streek) => {
      const content = streekContentVoorCampagne(campagneId, streek.hoogte);
      const gebeurtenissen = [...(extra[streek.hoogte] ?? [])];
      const goudVakjes = streek.tiles.filter((t) => t.goud).length;
      if (goudVakjes > 0) gebeurtenissen.push(`Goudader op ${goudVakjes} vakje${goudVakjes > 1 ? "s" : ""}`);
      if (streek.tiles.some((t) => t.versWater)) {
        gebeurtenissen.push(
          metStichtingskans
            ? "Vers water: nieuwe stichtingsplek (stichtingskans-pop-up; Boon als de huidige stad groot is)"
            : "Vers water: hier kan de laatste stad gesticht worden"
        );
      }
      const mechaniek = content?.mechaniek && content.mechaniek !== "todo" ? content.mechaniek : undefined;
      return {
        hoogte: streek.hoogte,
        naam: content?.naam ?? streek.terreinType,
        mechaniek,
        gebeurtenissen,
        terrein: streek.tiles.map((t) => t.terrein),
      };
    }),
  };
}

export function devModeOverzicht(): DevCampagneOverzicht[] {
  return [
    bouwOverzicht(undefined, "To the Elusive Coast (tutorial)", maakInitieleWereld(), TUTORIAL_GEBEURTENISSEN, false),
    bouwOverzicht(
      GOING_WEST_CAMPAGNE.id,
      "Going West",
      maakInitieleWereldGoingWest(),
      GOING_WEST_GEBEURTENISSEN,
      true
    ),
  ];
}

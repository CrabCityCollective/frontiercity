"use client";

import { useEffect, useState } from "react";
import { muziekAan as leesMuziekAan } from "@/game/save";
import DevModeScherm from "@/components/DevModeScherm";
import CampagneSelectScherm from "@/components/CampagneSelectScherm";
import EncyclopediePaneel from "@/components/EncyclopediePaneel";
import HoofdNavigatieScherm from "@/components/HoofdNavigatieScherm";
import InstellingenPopup from "@/components/InstellingenPopup";
import TitelScherm from "@/components/TitelScherm";
import GameRoot from "./GameRoot";
import { useAchtergrondMuziek } from "./useAchtergrondMuziek";
import { useKlikGeluid } from "./useKlikGeluid";

type Scherm = "titel" | "navigatie" | "campagne" | "dev" | "spel";

// Navigatie boven GameRoot (issue: "font en style" — beginscherm → campagne-
// select → spel; en "een nieuw scherm waarin je kunt kiezen tussen
// Campagnes en Instellingen"). Puur schermwissel, geen spelstatus: elke
// sessie start weer bij het beginscherm, GameRoot/save.ts regelt zelf of er
// een lopende tutorial-run hervat wordt.
export default function AppRoot() {
  const [scherm, setScherm] = useState<Scherm>("titel");
  const [toonInstellingen, setToonInstellingen] = useState(false);
  // Encyclopedie (issue: "Boekwerk met uitleg" — "toegankelijk via button in
  // het hoofdmenu van het spel, onder campagnes en instellingen"): zelfde
  // overlay-patroon als `toonInstellingen` hierboven.
  const [toonEncyclopedie, setToonEncyclopedie] = useState(false);
  // Actieve campagne (M20d deelstap 3, hoofdstuk 9/13/15) — `undefined` voor
  // de tutorial, anders de `CampaignConfig.id` (campagnes.ts) die
  // `CampagneSelectScherm` doorgeeft via `onKiesCampagne`. Net als `scherm`
  // hierboven puur navigatie-state: `GameRoot` leest 'm bij het opzetten van
  // een verse `useGameEngine()`-status, de lopende run zelf onthoudt zijn
  // eigen `campagneId` (`GameState.campagneId`, sinds M20d deelstap 1).
  const [actieveCampagneId, setActieveCampagneId] = useState<string | undefined>(undefined);
  // Issue: "loading button per campagne op het campagne select screen,
  // waarmee je een eerdere save kunt inladen" — puur navigatie-state, net als
  // `actieveCampagneId` hierboven: geeft aan of de aankomende GameRoot-mount
  // de bewaarde save van `actieveCampagneId` moet terughalen (Laden-knop) of
  // een verse run moet starten (campagne zelf aanklikken, bestaand gedrag).
  const [laadBijStart, setLaadBijStart] = useState(false);
  // Debug-start (issue "Test start streek"): het gekozen streeknummer van de
  // Going West-debug-starter op `CampagneSelectScherm`, `undefined` voor een
  // gewone (streek-1) start of het inladen van een save. Zelfde puur-
  // navigatie-rol als `actieveCampagneId`/`laadBijStart` hierboven — de
  // aankomende `GameRoot`-mount leest 'm alleen bij het opzetten van een
  // verse `useGameEngine()`-status.
  const [debugStreekHoogte, setDebugStreekHoogte] = useState<number | undefined>(undefined);

  // Menumuziek (issue #577): titel-, navigatie- en campagne-select-scherm.
  // Het introscherm zit in GameRoot en start daar zijn eigen menumuziek.
  const [muziekAan, setMuziekAan] = useState(true);
  useEffect(() => setMuziekAan(leesMuziekAan()), []);
  useAchtergrondMuziek(scherm !== "spel" && muziekAan, "menu");
  useKlikGeluid();

  if (scherm === "titel") return <TitelScherm onStart={() => setScherm("navigatie")} />;

  if (scherm === "navigatie") {
    return (
      <>
        <HoofdNavigatieScherm
          onCampagnes={() => setScherm("campagne")}
          onInstellingen={() => setToonInstellingen(true)}
          onEncyclopedie={() => setToonEncyclopedie(true)}
          onDevMode={() => setScherm("dev")}
        />
        {toonInstellingen && <InstellingenPopup onSluiten={() => setToonInstellingen(false)} />}
        {toonEncyclopedie && <EncyclopediePaneel onSluiten={() => setToonEncyclopedie(false)} />}
      </>
    );
  }

  if (scherm === "dev") {
    return (
      <DevModeScherm
        onTerug={() => setScherm("navigatie")}
        onStartGoingWestOpStreek={(streekHoogte) => {
          setActieveCampagneId("going-west");
          setLaadBijStart(false);
          setDebugStreekHoogte(streekHoogte > 1 ? streekHoogte : undefined);
          setScherm("spel");
        }}
      />
    );
  }

  if (scherm === "campagne") {
    return (
      <CampagneSelectScherm
        onTerug={() => setScherm("navigatie")}
        onKiesCampagne={(campagneId) => {
          setActieveCampagneId(campagneId);
          setLaadBijStart(false);
          setDebugStreekHoogte(undefined);
          setScherm("spel");
        }}
        onLaadCampagne={(campagneId) => {
          setActieveCampagneId(campagneId);
          setLaadBijStart(true);
          setDebugStreekHoogte(undefined);
          setScherm("spel");
        }}
        onDebugStartGoingWest={(streekHoogte) => {
          setActieveCampagneId("going-west");
          setLaadBijStart(false);
          // Streek 1 is gewoon de normale start (issue #569): geen debug-
          // voorraad (goud/cultuur/wetenschap), dus dan geen debug-status.
          setDebugStreekHoogte(streekHoogte > 1 ? streekHoogte : undefined);
          setScherm("spel");
        }}
      />
    );
  }
  return (
    <GameRoot
      campagneId={actieveCampagneId}
      laadBijStart={laadBijStart}
      debugStreekHoogte={debugStreekHoogte}
      onVerlaten={() => setScherm("titel")}
      onTutorialAfgerond={() => setScherm("campagne")}
    />
  );
}

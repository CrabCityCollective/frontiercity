"use client";

import { useMemo } from "react";
import { devModeOverzicht } from "@/game/devModeContent";
import { TerreinType } from "@/game/types";

interface DevModeSchermProps {
  onTerug: () => void;
  // Start een verse Going West-run met de stad direct op deze streek (zelfde
  // ingang als de "Test: start op streek"-invoer op het campagne-select-scherm).
  onStartGoingWestOpStreek: (streekHoogte: number) => void;
}

const TERREIN_KLEUR: Record<TerreinType, string> = {
  vlak: "#7a7148",
  bos: "#3e4f2c",
  heuvel: "#6b5c3c",
  berg: "#9aa0a0",
  rivier: "#3f6f8f",
};

// Dev-modus-pagina (issue #587): kaartoverzicht van beide campagnes met per
// streek naam, terrein en wat er gebeurt/wordt geïntroduceerd. Puur weergave.
export default function DevModeScherm({ onTerug, onStartGoingWestOpStreek }: DevModeSchermProps) {
  const campagnes = useMemo(() => devModeOverzicht(), []);

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        overflowY: "auto",
        padding: "1.5rem",
        background: "var(--kleur-aarde-diepst)",
        zIndex: 150,
      }}
    >
      <div style={{ maxWidth: "46rem", margin: "0 auto", display: "flex", flexDirection: "column", gap: "1rem" }}>
        <h1 style={{ margin: 0, fontSize: "1.8rem", color: "var(--kleur-oker)" }}>Dev mode</h1>
        <div style={{ display: "flex", gap: "0.5rem", flexWrap: "wrap" }}>
          {campagnes.map((c) => (
            <a key={c.naam} href={`#dev-kaart-${c.campagneId ?? "tutorial"}`} className="fc-knop" style={{ textDecoration: "none" }}>
              Kaart: {c.naam}
            </a>
          ))}
          <button type="button" className="fc-knop" onClick={onTerug}>
            ← Terug
          </button>
        </div>

        {campagnes.map((c) => (
          <section key={c.naam} id={`dev-kaart-${c.campagneId ?? "tutorial"}`} style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
            <h2 className="fc-heading" style={{ margin: "1rem 0 0", color: "var(--kleur-oker)" }}>
              {c.naam} — {c.streken.length} streken
            </h2>
            {c.streken.map((s) => (
              <div key={s.hoogte} className="fc-paneel" style={{ padding: "0.6rem 0.8rem", display: "flex", gap: "0.8rem", alignItems: "center" }}>
                <div
                  aria-hidden="true"
                  style={{ display: "grid", gridTemplateColumns: "repeat(3, 0.9rem)", gap: "1px", flexShrink: 0 }}
                >
                  {s.terrein.map((t, i) => (
                    <div key={i} title={t} style={{ width: "0.9rem", height: "0.9rem", background: TERREIN_KLEUR[t] }} />
                  ))}
                </div>
                <div style={{ flex: 1, minWidth: 0, fontSize: "0.85rem" }}>
                  <strong className="fc-heading">
                    Streek {s.hoogte} — {s.naam}
                  </strong>
                  {s.mechaniek && <div>Introduceert: {s.mechaniek}</div>}
                  {s.gebeurtenissen.map((g) => (
                    <div key={g} style={{ color: "var(--kleur-tekst-gedempt)" }}>
                      • {g}
                    </div>
                  ))}
                </div>
                {c.campagneId === "going-west" && (
                  <button
                    type="button"
                    className="fc-knop"
                    onClick={() => onStartGoingWestOpStreek(s.hoogte)}
                    style={{ padding: "0.3rem 0.6rem", fontSize: "0.8rem", flexShrink: 0 }}
                  >
                    Start hier
                  </button>
                )}
              </div>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

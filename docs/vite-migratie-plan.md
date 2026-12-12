# Migratieplan: Next.js → Vite (daarna BaaS)

Status: **plan, nog niet uitgevoerd.** Herkomst: issue #586.
Voorstel: loopt als aparte infra-milestone (**M-infra-1**), los van de Amerikaanse-campagne-milestones (M20+). De BaaS-stap is **M-infra-2** en komt pas na M-infra-1.

## Uitgangspositie (gecontroleerd in de repo)

- Het project is al volledig TypeScript (`strict: true`). Alleen de bundler/framework verandert.
- Next.js 14 met alleen de App Router in `src/app/`: `layout.tsx`, `page.tsx`, `globals.css`, `icon.tsx`, `apple-icon.tsx`, `icons/icon-192/route.tsx`, `icons/icon-512/route.tsx`, `icons/render-icon.tsx`.
- `next` wordt in `src` alleen gebruikt in `layout.tsx` (types `Metadata`, `Viewport`) en `icons/render-icon.tsx` (`next/og` `ImageResponse`). De spellogica en componenten gebruiken geen Next-API's.
- `public/` bevat `assets/` en `manifest.webmanifest`.
- Tests: `pretest` compileert met `tsc` naar `dist-test`, `test` draait `node --test`. Los van Next.
- Lint: `next lint` (ESLint 8 + `eslint-config-next`).
- Doc-verwijzingen naar Next.js: `CLAUDE.md` (Stack), `frontier-city-design-doc.md` (hoofdstuk 13: Stack-regel en milestone M0).

## Fase 0: Voorbereiding (±30 min)

- [ ] Beslis de hosting (nog onbekend). Aanbevolen: statische hosting (Cloudflare Pages, Netlify, GitHub Pages, of Vercel als static). Output is `dist/`.
- [ ] Voeg een milestone-regel (M-infra-1) toe aan hoofdstuk 13 van het design-doc.
- [ ] Baseline: `npm test` en `npm run build` zijn groen.
- [ ] Controleer `.github/workflows/claude.yml` op Next-specifieke stappen (de bot mag workflows niet wijzigen; dat doet een mens).

## Fase 1: Vite-scaffold (2–3 uur)

- [ ] Installeer `vite` en `@vitejs/plugin-react`; verwijder `next` en `eslint-config-next`.
- [ ] `vite.config.ts` met react-plugin en alias `@` → `src`.
- [ ] `index.html` in de root met `<div id="root">` en `<script type="module" src="/src/main.tsx">`.
- [ ] `src/main.tsx`: `createRoot(...).render(<App />)` en import van `globals.css`.
- [ ] `src/app/page.tsx` → `src/App.tsx`; `src/app/globals.css` → `src/globals.css`.
- [ ] `tsconfig.json`: `jsx: react-jsx`, Next-plugin en `next-env.d.ts` eruit, `types: ["vite/client"]`, `include: ["src"]`. Controleer dat de `pretest`-compilatie nog werkt (die geeft eigen vlaggen mee).
- [ ] Scripts: `dev: vite`, `build: tsc --noEmit && vite build`, `preview: vite preview`.
- [ ] Verwijder `next.config.mjs` en `next-env.d.ts`; in `.gitignore` `.next`/`out` vervangen door `dist`.
- [ ] Optioneel: `"use client"` verwijderen met een codemod (onschadelijk, wel ruis).

## Fase 2: Metadata, fonts en PWA (1–2 uur)

- [ ] Verplaats uit `layout.tsx` naar `index.html`: title, description, OpenGraph, Twitter-kaart, `theme-color` (`#3d2e26`), `apple-mobile-web-app-*` (capable, `black-translucent`, title) en de Google Fonts-links (Sancreek, Vollkorn).
- [ ] `<html lang="nl">` behouden.
- [ ] De manifest-workaround (`crossorigin="use-credentials"`-bug van Next) vervalt: een gewone `<link rel="manifest" href="/manifest.webmanifest">` volstaat.
- [ ] Service worker/`vite-plugin-pwa` valt buiten deze migratie.

## Fase 3: Iconen (2–3 uur)

- [ ] `icon.tsx`, `apple-icon.tsx` en `icons/icon-192|512/route.tsx` gebruiken `next/og` en bestaan niet in Vite.
- [ ] Eenmalig script (bijv. `scripts/generate-icons.mjs` met `sharp` of `@resvg/resvg-js`) dat de PNG's maakt op basis van `render-icon.tsx`.
- [ ] Uitvoer in `public/` (192, 512, apple-touch-icon, favicon) en verwijzingen in `manifest.webmanifest` en `index.html` bijwerken.
- [ ] Het uiterlijk van de iconen moet gelijk blijven aan nu (visuele vergelijking).
- [ ] Verwijder `src/app/` daarna volledig.

## Fase 4: Tests en lint (1–2 uur; Vitest optioneel ½ dag)

- [ ] Minimaal: `pretest`/`test` ongewijzigd laten en controleren dat ze groen blijven.
- [ ] Optioneel: overstappen op Vitest (geen `dist-test`, `@`-alias in tests). Vraagt omzetting van de `node:test`-imports. Aparte stap/PR.
- [ ] `next lint` vervangen door ESLint met `typescript-eslint` en `eslint-plugin-react-hooks` (`eslint.config.js`, script `eslint src`).

## Fase 5: Verificatie (1–2 uur)

- [ ] `npm run dev`: tutorial en Going West handmatig spelen. Let op canvas-rendering, afbeeldingen uit `public/assets/`, opslaan/laden via localStorage.
- [ ] `npm run build && npm run preview`: alle `/assets/...`-paden kloppen. Zet `base` in `vite.config.ts` bij hosting op een subpad.
- [ ] PWA-installatie op mobiel: manifest en iconen.
- [ ] `npm test` en `npm run lint` groen; bundelgrootte vergelijken met `next build`.
- [ ] Bestaande saves laden nog (localStorage-sleutels veranderen niet; bij een ander domein wel zichtbaar verlies).

## Fase 6: Deploy en opruimen (1–3 uur)

- [ ] Hosting instellen op `dist/` met `npm run build`.
- [ ] Documentatie bijwerken: `CLAUDE.md` (Stack), design-doc hoofdstuk 13 (Stack-regel, M0-omschrijving laten staan als historie of annoteren), resterende Next-verwijzingen weghalen.
- [ ] Schone `npm install` zodat `package-lock.json` klopt.

**Totaal:** ongeveer 1–2 dagen. Eén PR, commits per fase. Risico laag.

## Vervolg: M-infra-2 (BaaS), nog niet uitgewerkt

1. Kies een dienst (Supabase voor Postgres + accounts; Firebase of PocketBase kan ook).
2. `SaveRepository`-interface: de huidige localStorage-opslag wordt de eerste implementatie, de BaaS de tweede. Het spel blijft offline speelbaar.
3. Anonieme of e-mail-login, daarna cloud-saves met conflictafhandeling (laatste schrijver wint of per slot).
4. Row Level Security zodat spelers alleen hun eigen saves zien.
5. Leaderboards en eventuele server-validatie daarna.

Let op: een backend staat volgens `CLAUDE.md` niet in de MVP-scope; stel dit eerst als milestone voor.

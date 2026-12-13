<div align="center">

<img src="https://polis.xhorn.win/assets/art/app_icon_1024.png" alt="Chronicle Polis Icon" width="108" />

# Chronicle Polis

**Tear open a pack of human history — summon Qin Shi Huang, Napoleon, Newton, and Wu Zetian into one living HD-2D pixel empire.**

[**English**](README.md) · [**简体中文**](README.zh-CN.md) · [**Español**](README.es.md)

[![Play Live](https://img.shields.io/badge/Play_Live-polis.xhorn.win-f59e0b?style=for-the-badge&logo=cloudflare&logoColor=white)](https://polis.xhorn.win)
[![License](https://img.shields.io/badge/License-PolyForm_Noncommercial_1.0.0-2563eb?style=for-the-badge)](LICENSE)
[![Tech](https://img.shields.io/badge/PixiJS_v7_%2B_TypeScript_%2B_Vite-10b981?style=for-the-badge)](#architecture)

</div>

---

## Live Gameplay Showcase

> **From thatched-roof camp to 8-city HD-2D pixel empire in minutes — zero downloads, instant browser play.**

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/demo_01_realm.gif" alt="Living 8-City HD-2D Continent" width="230" /><br />
      <strong>Living HD-2D Continent</strong><br />
      <sub>8 pixel cities, caravans, rivers, pixel expansion rings & Imperial Scrolls</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/demo_02_battle.gif" alt="Skeletal Battle and Blender 3D VFX" width="230" /><br />
      <strong>Blender 3D VFX Boss Clashes</strong><br />
      <sub>Articulated generals, live formation counters & Bond Combo Ultimates</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/demo_03_gacha.gif" alt="Foil Pack Gacha Reveal" width="230" /><br />
      <strong>Foil Pack Gacha Sanctum</strong><br />
      <sub>Rip 1× or 5× packs with GPU holo sweeps and 6-pack guaranteed pity</sub>
    </td>
  </tr>
</table>

### High-Resolution HD-2D Screenshots

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_02_realm.png" alt="8-City HD-2D Realm Map" width="230" /><br />
      <strong>8-City Panoramic Realm</strong><br />
      <sub>Dark-Oak & Antique-Gold RPG HUD with Civ V Culture & Happiness bar</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_03_battle.png" alt="Live HD-2D Pixel Battlefield" width="230" /><br />
      <strong>Live HD-2D Battlefield</strong><br />
      <sub>Aegis Shield Dome, Perfect Counter Cut-Ins & Bond Combo Synergies</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_04_policies.png" alt="Civilization V Social Policy Trees" width="230" /><br />
      <strong>Civ V Social Policy Trees</strong><br />
      <sub>Tradition, Liberty, Honor & Rationalism branches + 3-Slot Gov Cards</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_05_dossier.png" alt="Hero Dossier and Relationship Graph" width="230" /><br />
      <strong>500-Hero Relationship Graph</strong><br />
      <sub>Interactive Alliance, Rivalry & Mentorship medallions + 6-stat radar</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_06_pack.png" alt="SS Eternal Legend Pack Reveal" width="230" /><br />
      <strong>Holographic SS & S Pulls</strong><br />
      <sub>Modular HD-2D pixel portraits & fair play-to-pull recharge economy</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/shot_en_01_title.png" alt="Chronicle Polis HD-2D Title Screen" width="230" /><br />
      <strong>HD-2D Tabletop Presentation</strong><br />
      <sub>Gilded bronze frame, pixel-riveted plaques & instant Web play</sub>
    </td>
  </tr>
</table>

---

## Why Play Chronicle Polis

- **500 Historical Figures & Interactive Relationship Graph** — 220 SS Eternal Legends and 280 S Historical Masters spanning East Asia, Europe, the Mediterranean, the Middle East, India, and the Americas. Explore **26 Historical Bonds** covering alliances, rivalries, and mentorships directly in each Hero Dossier, trigger live **Council Resonance** links, and unleash **Bond Combo Ultimates** in combat.
- **Civilization V-Inspired Strategic Depth** — Accumulate **Culture** to unlock **4 branching Social Policy Trees** (Tradition, Liberty, Honor, Rationalism with automatic Branch Finishers), manage **Empire Happiness** to trigger Golden Ages, direct **City Production Focus** & **City Projects** across 8 cities, negotiate **Trade Caravans, Research Pacts & Tribute**, and chase **4 Victory Paths** plus classic *"Just One More Turn"* endless play.
- **Blender 3D VFX, Panoramic HD-2D Continent & Articulated Battle Engine** — Hand-crafted HD-2D terrain with 8 unlockable pixel cities, animated caravans, caravels, eagles, volumetric clouds, Dark-Oak & Antique-Gold RPG UI chrome, 4-frame animated squads, multi-joint articulated Hero Generals, and 10 headless **Blender 5.3 Cycles** 3D-to-HD-2D VFX spritesheets (7 combat ultimates + 3 living-realm effects).
- **Fair Play-to-Pull Web Economy** — Earn Humanity Packs naturally through **online playtime recharge** every 3 minutes up to 5 banked packs, **battle victories**, **Sanctum level-ups**, **era advancements**, **milestone quests**, **tribute**, and **7-day daily check-in**. Zero forced ads, zero paywalls.
- **Built-In Trilingual UI** — Switch seamlessly between **English**, **简体中文**, and **Español** directly inside Settings.

---

## Architecture

Chronicle Polis runs as a 100% client-side static Web App powered by a custom unified HD-2D renderer:

- **Rendering Pipeline**: PixiJS v7 WebGL stage with multi-layer atmospheric lighting, 4-season `ColorMatrixFilter`, sunbeams, GPU card foil sweeps, headless **Blender 5.3** 3D-rendered HD-2D VFX spritesheets (`scripts/blender/render_vfx_sheets.py`), articulated multi-joint hero puppets (`pixelSkeletonRig.ts`), and dirty-tracked Offscreen Canvas2D UI surfaces.
- **Modular Pixel Art Engine**: 24×24 combinatorial modular face and outfit atlases ensure unique, collision-free portraits across pulls without bloated sprite sheets.
- **Audio Pool**: Recycled 5-channel HTML5 audio pool with 2 ambient BGM tracks and 19 custom SFX clips.
- **Persistence & Hosting**: Versioned `localStorage` auto-save with offline idle earnings and Base64 save export/import; zero backend required, deployed globally on **Cloudflare Workers Static Assets** at [`polis.xhorn.win`](https://polis.xhorn.win).
- **Optional Web Ads Adapter**: Includes a clean, opt-in adapter in [`assets/scripts/core/webAdProvider.ts`](assets/scripts/core/webAdProvider.ts) ready for Google AdSense H5 Games Ads (`window.adBreak`), disabled by default (`webAdsEnabled: false`).

---

## Quick Start

Requires **Node.js 18+**.

```bash
# 1. Clone the repository
git clone https://github.com/xhornleo/chronicle-polis.git
cd chronicle-polis

# 2. Install dependencies
npm install

# 3. Start local dev server (http://127.0.0.1:4179)
npm run preview
```

### Build & Deploy to Cloudflare Workers

```bash
# Type-check & build self-contained static bundle into dist-web/
npm run typecheck
npm run build:web

# Preview production bundle locally (http://127.0.0.1:4180)
npm run preview:web

# Deploy directly to Cloudflare Workers (configured in wrangler.jsonc)
npx wrangler login
npm run deploy:web
```

---

## Project Structure

```text
chronicle-polis/
├── index.html                    # Responsive Web shell (desktop cabinet + mobile fullscreen)
├── vite.config.ts                # Vite build + automatic art/audio asset bundler -> dist-web/
├── wrangler.jsonc                # Cloudflare Workers Static Assets config (polis.xhorn.win)
├── docs/media/                   # Live gameplay GIFs & high-res HD-2D screenshots for README showcase
└── assets/
    ├── art/                      # Backdrops & HD-2D pixel atlases, cities, units, wonders
    ├── resources/audio/          # 2 BGM tracks + 19 SFX MP3 clips
    └── scripts/
        ├── core/                 # Game engine, 500-hero codex, tech tree, i18n, storage, webAdProvider
        ├── hd2d/                 # PixiJS v7 WebGL stage, lighting rig, card FX, modular portraits
        └── native/               # Canvas2D screens (Title, Realm HUD, Pack Sanctum, Council, Tech, War)
```

---

## License

This project is licensed under the **[PolyForm Noncommercial License 1.0.0](LICENSE)** (`SPDX: PolyForm-Noncommercial-1.0.0`).

- **Permitted**: Any noncommercial use, personal play, learning, hobby projects, modification, forks, and noncommercial redistribution with copyright notice intact.
- **Restricted**: Commercial use, monetization, or distribution for commercial purposes requires prior written permission from the author.

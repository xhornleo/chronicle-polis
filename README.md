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

> **From thatched-roof camp to floating golden metropolis in minutes — zero downloads, instant browser play.**

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_01_gacha.gif" alt="Pack Opening Gacha" width="230" /><br />
      <strong>Foil Pack Gacha</strong><br />
      <sub>Rip 1× or 5× packs with GPU holo bursts and 6-pack pity</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_03_civ_evolution.gif" alt="7-Tier Capital Evolution" width="230" /><br />
      <strong>7-Tier Pixel Empire</strong><br />
      <sub>Watch your camp evolve into a golden metropolis with sky pillars</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_04_war_boss.gif" alt="Boss Battle and Ultimates" width="230" /><br />
      <strong>Tactical Boss Clashes</strong><br />
      <sub>Shift formations live and interrupt enemy windups with Ultimates</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_02_hero_dossier.gif" alt="Historical Hero Dossier" width="230" /><br />
      <strong>500-Hero Living Codex</strong><br />
      <sub>Modular HD-2D pixel portraits, real biographies, lifespans, and peak-age curves</sub>
    </td>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_05_onboarding.gif" alt="30-Second Onboarding" width="230" /><br />
      <strong>30-Second Fast Start</strong><br />
      <sub>Guided opening pull, council seating, and first battle within one minute</sub>
    </td>
  </tr>
</table>

---

## Why Play Chronicle Polis

- **500 Historical Figures & Interactive Relationship Graph** — 220 SS Eternal Legends and 280 S Historical Masters spanning East Asia, Europe, the Mediterranean, the Middle East, India, and the Americas. Explore **26 Historical Bonds** covering alliances, rivalries, and mentorships directly in each Hero Dossier, trigger live **Council Resonance** links, and unleash **Bond Combo Ultimates** in combat.
- **Civilization V-Inspired Strategic Depth** — Accumulate **Culture** to unlock **4 branching Social Policy Trees** (Tradition, Liberty, Honor, Rationalism with automatic Branch Finishers), manage **Empire Happiness** to trigger Golden Ages, direct **City Production Focus** & **City Projects** across 8 cities, negotiate **Trade Caravans, Research Pacts & Tribute**, and chase **4 Victory Paths** plus classic *"Just One More Turn"* endless play.
- **Blender 3D VFX & Articulated Skeletal Battle Engine** — 4-frame animated pixel squads and multi-joint articulated Hero Generals clash with 7 headless **Blender 5.3 Cycles** 3D-to-HD-2D volumetric VFX strips (crescent slashes, meteor impacts, celestial astrolabes, geodesic shields, flaming arrow storms, hit clashes, and Golden Age pillars).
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
├── docs/media/                   # Live gameplay GIFs for README showcase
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

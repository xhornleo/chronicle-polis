<div align="center">

<img src="https://polis.xhorn.win/assets/art/app_icon_1024.png" alt="Icono de Chronicle Polis" width="108" />

# Chronicle Polis

**Abre un sobre de historia humana: convoca a Qin Shi Huang, Napoleón, Newton y Wu Zetian en un imperio pixel HD-2D vivo.**

[**English**](README.md) · [**简体中文**](README.zh-CN.md) · [**Español**](README.es.md)

[![Jugar ahora](https://img.shields.io/badge/Jugar_Online-polis.xhorn.win-f59e0b?style=for-the-badge&logo=cloudflare&logoColor=white)](https://polis.xhorn.win)
[![Licencia](https://img.shields.io/badge/Licencia-PolyForm_Noncommercial_1.0.0-2563eb?style=for-the-badge)](LICENSE)
[![Tecnología](https://img.shields.io/badge/PixiJS_v7_%2B_TypeScript_%2B_Vite-10b981?style=for-the-badge)](#arquitectura)

</div>

---

## Gameplay en Vivo

> **De un campamento de paja a una metrópolis dorada flotante en minutos, directo en tu navegador y sin descargas.**

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_01_gacha.gif" alt="Apertura de sobres" width="230" /><br />
      <strong>Sobres Holográficos</strong><br />
      <sub>Abre 1× o 5× sobres con destellos GPU y garantía cada 6 sobres</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_03_civ_evolution.gif" alt="Evolución de 7 niveles" width="230" /><br />
      <strong>Imperio Pixel de 7 Niveles</strong><br />
      <sub>Haz crecer tu capital desde aldea tribal hasta metrópolis dorada</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_04_war_boss.gif" alt="Batallas tácticas contra jefes" width="230" /><br />
      <strong>Batallas contra Grandes Imperios</strong><br />
      <sub>Cambia formaciones en tiempo real y corta ataques con Ultimates</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_02_hero_dossier.gif" alt="Expediente de héroes históricos" width="230" /><br />
      <strong>Códice de 500 Figuras Históricas</strong><br />
      <sub>Retratos pixel HD-2D modulares, biografías reales y curvas de apogeo</sub>
    </td>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_05_onboarding.gif" alt="Inicio rápido en 30 segundos" width="230" /><br />
      <strong>Inicio Rápido en 30 Segundos</strong><br />
      <sub>Tu primer sobre legendario, consejo y batalla en menos de un minuto</sub>
    </td>
  </tr>
</table>

---

## Características Principales

- **500 Figuras Históricas y Red Interactiva de Vínculos** — 220 Leyendas Eternas SS y 280 Maestros Históricos S con **26 Vínculos Históricos** (alianzas, rivalidades y legados) visibles como grafo interactivo en cada expediente, enlaces de resonancia en el Consejo y **Ultimates Combinadas** en combate.
- **Profundidad Estratégica estilo Civilization V** — Genera **Cultura** para desbloquear **4 árboles ramificados de Políticas Sociales** (Tradición, Libertad, Honor, Racionalismo con maestrías automáticas), gestiona la **Felicidad** y la Edad de Oro, asigna **Enfoques y Proyectos de Ciudad**, gestiona **Caravanas Comerciales, Pactos Científicos y Tributos**, y persigue **4 Rutas de Victoria** más el modo *"Solo un turno más"*.
- **VFX 3D en Blender y Combate Esquelético Articulado** — Escuadrones pixel animados de 4 fotogramas, Generales articulados por capas y 7 tiras volumétricas HD-2D renderizadas en **Blender 5.3 Cycles** (cortes de espada, meteoros, astrolabios arcanos, escudos geodésicos, lluvias de flechas y pilares dorados).
- **Economía Justa Basada en Juego** — Consigue Sobres mediante **recarga en línea** cada 3 minutos hasta 5 sobres, **victorias**, **tributos diplomáticos**, **mejoras del Santuario**, **cambios de era**, **misiones** y **bono diario de 7 días**. Sin anuncios forzados ni muros de pago.
- **Interfaz Trilingüe Integrada** — Cambia al instante entre **Español**, **English** y **简体中文** desde Ajustes.

---

## Arquitectura

Chronicle Polis funciona 100% del lado del cliente como Web App estática con un motor HD-2D unificado:

- **Motor de Renderizado y VFX**: Escena WebGL con PixiJS v7, iluminación atmosférica multicapa, filtro estacional de 4 estaciones, haces de luz, spritesheets VFX 3D renderizados en **Blender 5.3** (`scripts/blender/render_vfx_sheets.py`), marionetas articuladas (`pixelSkeletonRig.ts`) y capas Canvas2D fuera de pantalla.
- **Sistema Modular de Retratos Pixel**: Atlas combinatorios de 24×24 rostros y atuendos para generar retratos únicos sin duplicados manteniendo un paquete ligero de menos de 9 MB.
- **Sistema de Audio**: Pool reciclado de 5 canales con 2 pistas de música ambiental y 19 efectos de sonido MP3.
- **Persistencia y Hosting**: Guardado automático versionado en `localStorage` con ganancias offline y códigos Base64 para exportar/importar partidas, desplegado en **Cloudflare Workers Static Assets** en [`polis.xhorn.win`](https://polis.xhorn.win).
- **Adaptador Opcional de Anuncios Web**: Incluye un adaptador desacoplado en [`assets/scripts/core/webAdProvider.ts`](assets/scripts/core/webAdProvider.ts) listo para Google AdSense H5 Games Ads (`window.adBreak`), desactivado por defecto (`webAdsEnabled: false`).

---

## Inicio Rápido

Requiere **Node.js 18+**.

```bash
# 1. Clonar el repositorio
git clone https://github.com/xhornleo/chronicle-polis.git
cd chronicle-polis

# 2. Instalar dependencias
npm install

# 3. Iniciar servidor de desarrollo (http://127.0.0.1:4179)
npm run preview
```

### Compilar y Desplegar en Cloudflare Workers

```bash
# Verificar tipos y compilar el paquete estático en dist-web/
npm run typecheck
npm run build:web

# Previsualizar compilación de producción (http://127.0.0.1:4180)
npm run preview:web

# Desplegar en Cloudflare Workers (configurado en wrangler.jsonc)
npx wrangler login
npm run deploy:web
```

---

## Estructura del Proyecto

```text
chronicle-polis/
├── index.html                    # Contenedor Web responsivo (escritorio centrado + móvil pantalla completa)
├── vite.config.ts                # Configuración de Vite + copia automática de arte y audio -> dist-web/
├── wrangler.jsonc                # Configuración de Cloudflare Workers Static Assets (polis.xhorn.win)
├── docs/media/                   # GIFs de gameplay para la documentación
└── assets/
    ├── art/                      # Fondos y atlas pixel HD-2D de ciudades, unidades y maravillas
    ├── resources/audio/          # 2 pistas BGM + 19 efectos de sonido MP3
    └── scripts/
        ├── core/                 # Motor del juego, códice de 500 héroes, árbol tecnológico, i18n, guardado y anuncios Web
        ├── hd2d/                 # Escena WebGL PixiJS v7, iluminación, efectos de cartas y retratos modulares
        └── native/               # Pantallas Canvas2D (Portada, Reino, Santuario, Consejo, Tecnología y Guerra)
```

---

## Licencia

Este proyecto se distribuye bajo la licencia **[PolyForm Noncommercial License 1.0.0](LICENSE)** (`SPDX: PolyForm-Noncommercial-1.0.0`).

- **Permitido**: Cualquier uso no comercial, juego personal, estudio, proyectos de afición, modificaciones, forks y redistribución no comercial conservando el aviso de derechos de autor.
- **Restringido**: El uso comercial, la monetización o la distribución con fines comerciales requieren permiso previo por escrito del autor.

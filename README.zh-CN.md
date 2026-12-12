<div align="center">

<img src="https://polis.xhorn.win/assets/art/app_icon_1024.png" alt="Chronicle Polis 图标" width="108" />

# Chronicle Polis · 文明群星

**撕开一包人类文明史——把嬴政、拿破仑、牛顿与武则天请进同一座 HD-2D 像素帝国。**

[**English**](README.md) · [**简体中文**](README.zh-CN.md) · [**Español**](README.es.md)

[![立即试玩](https://img.shields.io/badge/立即在线游玩-polis.xhorn.win-f59e0b?style=for-the-badge&logo=cloudflare&logoColor=white)](https://polis.xhorn.win)
[![开源协议](https://img.shields.io/badge/协议-PolyForm_Noncommercial_1.0.0-2563eb?style=for-the-badge)](LICENSE)
[![技术栈](https://img.shields.io/badge/PixiJS_v7_%2B_TypeScript_%2B_Vite-10b981?style=for-the-badge)](#技术架构)

</div>

---

## 实机动态预览

> **点开网页即玩，无需下载安装；几分钟内从火堆茅草营一路演化到浮空黄金帝都。**

<table>
  <tr>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_01_gacha.gif" alt="疯狂撕包抽卡" width="230" /><br />
      <strong>手撕卡包爆金光</strong><br />
      <sub>支持单抽与五连狂撕，GPU 全息扫光加 6 抽保底</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_03_civ_evolution.gif" alt="7 阶像素王都进化" width="230" /><br />
      <strong>茅草棚 7 阶变帝都</strong><br />
      <sub>见证王都 7 阶段像素跃迁与金色通天光柱亮灯</sub>
    </td>
    <td align="center" width="33%">
      <img src="https://polis.xhorn.win/media/clip_04_war_boss.gif" alt="霸主帝国死磕破招" width="230" /><br />
      <strong>临场变阵与英灵大招</strong><br />
      <sub>实时切换克制阵型，抓住红圈蓄力完美破招反杀</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_02_hero_dossier.gif" alt="历史名臣立绘与档案" width="230" /><br />
      <strong>500 位历史群星图鉴</strong><br />
      <sub>模块化 HD-2D 像素立绘、真实生平列传与人生巅峰曲线</sub>
    </td>
    <td align="center" width="50%">
      <img src="https://polis.xhorn.win/media/clip_05_onboarding.gif" alt="30 秒极速上手" width="230" /><br />
      <strong>30 秒极速入戏</strong><br />
      <sub>开局即送卡包，一分钟体验抽传奇、建城邦与首战</sub>
    </td>
  </tr>
</table>

---

## 核心特色

- **500 位历史群星与交互式人物关系网络**：收录 220 位 SS 永恒传说与 280 位 S 历史名臣，横跨华夏、欧洲、地中海、中东、印度与美洲文明。角色按真实寿数自然成长，内置 **26 组历史羁绊**，覆盖同盟、宿敌与跨世师承，在档案页直观呈现人物关系图，朝堂同席触发金色共鸣连线，战场释放**羁绊合击英灵大招**。
- **《文明 5》级策略深度融合**：产出**文化**解锁**传统、自主、荣誉、理性四大分支社会政策树**与分支圆满奖励；调控**帝国满意度**累积黄金时代；为 8 座重镇独立指定**城邦生产焦点**并发动盛世庆典、学术论坛与军团整编；在战区展开**外交商队、科研协定与军威索贡**，冲击**征服、科技、文化、群星四大史诗胜利**并体验「再来一回合」无尽遗产模式。
- **Blender 3D 特效与骨骼分节动态战场**：战斗小队采用 4 帧逐帧动作，名臣主将采用披风、武器、盾牌、护手与迈步双腿分节骨骼驱动，叠加 7 套由本地 **Blender 5.3 Cycles** 无头渲染的 3D 转 HD-2D 像素体积特效序列帧，涵盖斩击弧光、陨星冲击、星盘奥术、六边形神盾、火焰箭雨、拼刀火花与黄金时代通天光柱。
- **公平无逼氪的 Web 抽卡循环**：每在线满 **3 分钟**自动充能 1 个全人类卡包，最多暂存 5 包，自主政策树可进一步提速；配合战斗胜利、威慑索贡、圣所升级、时代晋升、里程碑任务与 7 日连续签到，零强制广告畅快体验。
- **内置三语一键切换**：游戏内设置页支持实时切换**简体中文**、**English** 与 **Español**。

---

## 技术架构

项目为纯前端静态 Web App，零后端依赖，直接托管于全球边缘节点：

- **渲染与特效管线**：基于 PixiJS v7 WebGL 构建多层 HD-2D 舞台，内置四季滤镜、光束、卡面全息扫光、无头 **Blender 5.3** 3D 转 HD-2D 体积特效管线 `scripts/blender/render_vfx_sheets.py` 与分节骨骼战斗引擎 `pixelSkeletonRig.ts`，并结合脏标记驱动的离屏 Canvas2D 界面层。
- **模块化像素立绘引擎**：通过 24×24 模块化脸型与服饰图集动态组合角色外观，单次多连抽不撞脸，同时将整包体积控制在 9 MB 以内。
- **音频池管理**：5 通道循环复用音频池，内置 2 首氛围背景音乐与 19 组交互及战斗音效。
- **本地存档与边缘部署**：支持自动持久化存档、离线挂机收益、Base64 存档码导出导入，通过 **Cloudflare Workers Static Assets** 部署于 [`polis.xhorn.win`](https://polis.xhorn.win)。
- **可选 Web 广告适配层**：内置可插拔广告接口 [`assets/scripts/core/webAdProvider.ts`](assets/scripts/core/webAdProvider.ts)，默认关闭 `webAdsEnabled: false`，后续接入 Google AdSense H5 Games Ads 时仅需启用开关并挂载脚本即可生效。

---

## 本地运行与部署

环境要求：**Node.js 18 及以上**。

```bash
# 1. 克隆仓库
git clone https://github.com/xhornleo/chronicle-polis.git
cd chronicle-polis

# 2. 安装依赖
npm install

# 3. 启动本地开发服务器，默认地址 http://127.0.0.1:4179
npm run preview
```

### 打包与部署到 Cloudflare Workers

```bash
# 类型检查并打包完整静态产物至 dist-web/
npm run typecheck
npm run build:web

# 本地预览正式构建产物，默认地址 http://127.0.0.1:4180
npm run preview:web

# 登录 Cloudflare 并一键部署，域名与资源目录已配置在 wrangler.jsonc
npx wrangler login
npm run deploy:web
```

---

## 目录结构

```text
chronicle-polis/
├── index.html                    # 响应式 Web 外壳，PC 端居中展示，移动端全屏适配
├── vite.config.ts                # Vite 打包配置与自动资源拷贝插件，输出至 dist-web/
├── wrangler.jsonc                # Cloudflare Workers 静态部署配置，绑定 polis.xhorn.win
├── docs/media/                   # README 展示用实机动态 GIF
└── assets/
    ├── art/                      # 封面、大陆底图与 HD-2D 像素图集、城邦、兵种及奇观素材
    ├── resources/audio/          # 2 首背景音乐与 19 组 MP3 音效
    └── scripts/
        ├── core/                 # 核心游戏引擎、500 名臣图鉴、科技树、多语言、存档与 Web 广告适配层
        ├── hd2d/                 # PixiJS v7 WebGL 舞台、光影系统、卡牌特效与模块化像素立绘引擎
        └── native/               # Canvas2D 全套界面，涵盖标题、城邦、抽卡圣所、议会、科技与战争
```

---

## 开源许可

本项目采用 **[PolyForm Noncommercial License 1.0.0](LICENSE)** 非商业许可协议，`SPDX: PolyForm-Noncommercial-1.0.0`。

- **允许**：任何非商业用途的使用、学习研究、个人游玩、二次修改、Fork 与保留版权声明的非商业分发。
- **限制**：任何商业用途、商业变现或商业分发均需事先获得作者书面授权。

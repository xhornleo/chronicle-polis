import {
  _decorator,
  Button,
  Color,
  Component,
  Graphics,
  Label,
  Node,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
} from 'cc';
import { renderPixelAvatar } from '../core/avatarGenerator';
import { BATTLE_H, BATTLE_W, renderPixelBattlefield } from '../core/battleRenderer';
import { renderCitySandbox, SANDBOX_H, SANDBOX_W } from '../core/citySandboxRenderer';
import { AGES, COUNCIL_SEATS, STAT_META, TECH_NODES } from '../core/gameData';
import { GameEngine } from '../core/gameEngine';
import { PixelBuffer } from '../core/pixelBuffer';
import { BiText, PersonCard } from '../core/types';
import { AdPlacement, showRewardedAd } from './TikTokMinisBridge';

const { ccclass } = _decorator;
type MainTab = 'city' | 'heroes' | 'packs' | 'tech' | 'war';

/**
 * Cocos Creator 3.8 V3 entry component attached to Canvas in Main.scene.
 * Renders the full-screen 5x5 -> 15x15 fog-expanding isometric sandbox + 10s pixel battlefield
 * directly via NEAREST-filtered Texture2D buffers and drives the 5-button bottom nav.
 */
@ccclass('GameBootstrap')
export class GameBootstrap extends Component {
  private engine!: GameEngine;
  private sandboxBuf!: PixelBuffer;
  private sandboxTex!: Texture2D;
  private battleBuf!: PixelBuffer;
  private battleTex!: Texture2D;

  private activeTab: MainTab = 'city';
  private elapsed = 0;
  private renderAccum = 0;

  private hudLabel!: Label;
  private drawerRoot!: Node;
  private tabBtns: Partial<Record<MainTab, Graphics>> = {};

  start(): void {
    this.engine = new GameEngine();
    this.sandboxBuf = new PixelBuffer(SANDBOX_W, SANDBOX_H);
    this.sandboxTex = new Texture2D();
    this.sandboxTex.reset({ width: SANDBOX_W, height: SANDBOX_H, format: Texture2D.PixelFormat.RGBA8888 });
    this.sandboxTex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);

    this.battleBuf = new PixelBuffer(BATTLE_W, BATTLE_H);
    this.battleTex = new Texture2D();
    this.battleTex.reset({ width: BATTLE_W, height: BATTLE_H, format: Texture2D.PixelFormat.RGBA8888 });
    this.battleTex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);

    this.buildLayout();
    this.engine.subscribe(() => this.refreshUI());
    this.refreshUI();
  }

  update(dt: number): void {
    this.elapsed += dt;
    const isTimeFlowing = this.activeTab === 'city';
    this.engine.tick(dt, isTimeFlowing);
    this.renderAccum += dt;
    if (this.renderAccum >= 0.05) {
      this.renderAccum = 0;
      renderCitySandbox(this.sandboxBuf, this.engine.state, this.elapsed);
      this.sandboxTex.uploadData(this.sandboxBuf.data);
      if (this.engine.state.liveBattle) {
        renderPixelBattlefield(this.battleBuf, this.engine.state.liveBattle, this.engine.state.ageIndex, this.elapsed);
        this.battleTex.uploadData(this.battleBuf.data);
      }
    }
  }

  private t(bi: BiText): string {
    return this.engine.state.lang === 'zh' ? bi.zh : bi.en;
  }

  private buildLayout(): void {
    // Full-screen isometric pixel sandbox backdrop
    const mapNode = new Node('FullScreenSandbox');
    mapNode.addComponent(UITransform).setContentSize(720, 1140);
    mapNode.setPosition(0, 70, 0);
    const sp = mapNode.addComponent(Sprite);
    const sf = new SpriteFrame();
    sf.texture = this.sandboxTex;
    sp.spriteFrame = sf;
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    this.node.addChild(mapNode);

    // Floating frosted top HUD
    this.createPanel(this.node, 'HudBg', 0, 585, 690, 96, new Color(15, 23, 38, 200));
    this.hudLabel = this.createLabel(this.node, 'HudLbl', -40, 585, 560, 82, 22, new Color(255, 249, 235, 255), Label.HorizontalAlign.LEFT);
    this.createActionButton(this.node, 'LangBtn', 285, 585, 96, 48, 'EN/中', new Color(40, 56, 84, 230), () => {
      this.engine.setLang(this.engine.state.lang === 'en' ? 'zh' : 'en');
    });

    // Sliding overlay drawer for non-city tabs
    this.drawerRoot = new Node('DrawerRoot');
    this.drawerRoot.addComponent(UITransform).setContentSize(720, 960);
    this.drawerRoot.setPosition(0, -40, 0);
    this.node.addChild(this.drawerRoot);

    // 5-button bottom nav bar with elevated center PACKS button
    this.createPanel(this.node, 'NavBg', 0, -585, 720, 110, new Color(255, 255, 255, 255));
    const tabs: { id: MainTab; label: string; x: number; w: number; h: number; y: number }[] = [
      { id: 'city', label: 'CITY', x: -282, w: 124, h: 74, y: -585 },
      { id: 'heroes', label: 'HEROES', x: -146, w: 124, h: 74, y: -585 },
      { id: 'packs', label: 'PACKS', x: 0, w: 146, h: 98, y: -568 },
      { id: 'tech', label: 'TECH', x: 146, w: 124, h: 74, y: -585 },
      { id: 'war', label: 'WAR', x: 282, w: 124, h: 74, y: -585 },
    ];
    for (const tb of tabs) {
      const col = tb.id === 'packs' ? new Color(217, 119, 6, 255) : new Color(235, 229, 216, 255);
      this.tabBtns[tb.id] = this.createActionButton(this.node, `Tab_${tb.id}`, tb.x, tb.y, tb.w, tb.h, tb.label, col, () => {
        this.activeTab = tb.id;
        this.refreshUI();
      });
    }
  }

  private refreshUI(): void {
    const s = this.engine.state;
    const age = AGES[s.ageIndex];
    this.hudLabel.string =
      `${this.t(age.name)} · ${age.gridLabel} · Y${s.year}\n` +
      `POP ${s.population}  GOLD ${s.gold}  SCI ${s.science}  ARMY ${this.engine.getArmyPower()}`;

    this.drawerRoot.removeAllChildren();
    if (this.activeTab === 'city') return;

    this.createPanel(this.drawerRoot, 'SheetBg', 0, 0, 700, 920, new Color(246, 242, 233, 250));
    if (this.activeTab === 'packs') this.renderPacksDrawer();
    else if (this.activeTab === 'heroes') this.renderHeroesDrawer();
    else if (this.activeTab === 'tech') this.renderTechDrawer();
    else this.renderWarDrawer();
  }

  private renderPacksDrawer(): void {
    const s = this.engine.state;
    if (s.lastPull) {
      s.lastPull.forEach((c, idx) => {
        const y = 310 - idx * 120;
        this.createPanel(this.drawerRoot, `Pull_${c.uid}`, 0, y, 640, 102, new Color(255, 255, 255, 255));
        this.attachAvatar(this.drawerRoot, c, -255, y, 80);
        this.createLabel(this.drawerRoot, `PullTxt_${c.uid}`, 45, y, 500, 88, 20, new Color(24, 32, 47, 255), Label.HorizontalAlign.LEFT).string =
          `[${c.rarity}] ${this.t(c.name)} · ${c.lifespan}y\n${this.t(c.trait.name)}`;
      });
      this.createActionButton(this.drawerRoot, 'SettleBtn', 0, -340, 520, 74, 'SETTLE ALL INTO POLIS', new Color(21, 128, 61, 255), () =>
        this.engine.settleLastPull()
      );
      return;
    }

    this.createActionButton(this.drawerRoot, 'OpenBtn', 0, 160, 480, 100, `OPEN 1 PACK (${s.packsAvailable} LEFT)`, new Color(217, 119, 6, 255), () => {
      this.engine.openPack();
      this.engine.flipAllPullCards();
    });
    this.createActionButton(this.drawerRoot, 'AdPacks', 0, 20, 520, 74, `[AD] +4 PACKS (${s.adPackUsesLeft})`, new Color(37, 99, 235, 255), () =>
      this.triggerAd('extra_packs', () => this.engine.rewardAdPacks())
    );
  }

  private renderHeroesDrawer(): void {
    const s = this.engine.state;
    this.createActionButton(this.drawerRoot, 'AutoSeat', 0, 380, 460, 62, 'AUTO-SEAT LIVING COUNCIL', new Color(217, 119, 6, 255), () =>
      this.engine.autoAssignBestCouncil()
    );
    COUNCIL_SEATS.forEach((seat, idx) => {
      const card = this.engine.getCouncilCard(seat.id);
      const y = 270 - idx * 92;
      this.createPanel(this.drawerRoot, `Seat_${seat.id}`, 0, y, 640, 80, new Color(255, 255, 255, 255));
      if (card) this.attachAvatar(this.drawerRoot, card, -265, y, 64);
    this.createLabel(this.drawerRoot, `SLbl_${seat.id}`, 40, y, 500, 68, 20, new Color(24, 32, 47, 255), Label.HorizontalAlign.LEFT).string =
        `${this.t(seat.name)} · ${this.t(STAT_META[seat.stat].short)} ${this.engine.getSeatScore(seat.id)} — ${card ? `${this.t(card.name)} (${card.currentAge}/${card.lifespan}y)` : 'Vacant'}`;
    });
    this.createLabel(this.drawerRoot, 'SpiritFoot', 0, -330, 640, 60, 20, new Color(180, 83, 9, 255), Label.HorizontalAlign.CENTER).string =
      `SS-Only Pantheon Spirits: ${s.heroicSpirits.length} (+${this.engine.getTotalSpiritCityPct()}% Realm · +${this.engine.getTotalSpiritWarPct()}% War)`;
  }

  private renderTechDrawer(): void {
    const s = this.engine.state;
    const avail = TECH_NODES.filter((n) => !s.unlockedTechIds.includes(n.id)).slice(0, 6);
    avail.forEach((n, idx) => {
      const y = 320 - idx * 110;
      const can = (!n.prereqId || s.unlockedTechIds.includes(n.prereqId)) && s.science >= n.sciCost && s.gold >= n.goldCost;
      this.createActionButton(
        this.drawerRoot,
        `Tech_${n.id}`,
        0,
        y,
        640,
        92,
        `${this.t(n.name)} · ${this.t(n.mapUnlockLabel)} [${n.sciCost}S/${n.goldCost}G]`,
        can ? new Color(21, 128, 61, 255) : new Color(120, 130, 145, 255),
        () => this.engine.unlockTech(n.id)
      );
    });
  }

  private renderWarDrawer(): void {
    const s = this.engine.state;
    if (s.liveBattle) {
      const b = s.liveBattle;
      const bfNode = new Node('BattleCanvas');
      bfNode.addComponent(UITransform).setContentSize(640, 265);
      bfNode.setPosition(0, 220, 0);
      const sp = bfNode.addComponent(Sprite);
      const sf = new SpriteFrame();
      sf.texture = this.battleTex;
      sp.spriteFrame = sf;
      sp.sizeMode = Sprite.SizeMode.CUSTOM;
      this.drawerRoot.addChild(bfNode);

      if (b.activeSpiritCard?.activeSkill && !b.finished) {
        this.createLabel(
          this.drawerRoot,
          'UltStatus',
          0,
          -20,
          560,
          64,
          20,
          b.skillUsed ? new Color(21, 128, 61, 255) : new Color(217, 119, 6, 255),
          Label.HorizontalAlign.CENTER
        ).string = b.skillUsed
          ? `AUTO-CAST: ${this.t(b.activeSpiritCard.activeSkill.name)}`
          : `AUTO SS SKILL ${Math.round(b.skillCharge)}%`;
      }
      if (b.finished) {
        this.createActionButton(this.drawerRoot, 'DoneWar', 0, -160, 480, 74, b.won ? 'VICTORY · RETURN' : 'DEFEAT · RETURN', new Color(24, 32, 47, 255), () =>
          this.engine.closeLiveBattle()
        );
      }
      return;
    }

    this.createLabel(this.drawerRoot, 'WarTop', 0, 380, 640, 50, 22, new Color(185, 28, 28, 255), Label.HorizontalAlign.CENTER).string =
      `Army Power ${this.engine.getArmyPower()} · Orders ${s.warOrders}/${s.maxWarOrders}`;
    s.rivalBoard.forEach((r, idx) => {
      const y = 240 - idx * 120;
      this.createActionButton(
        this.drawerRoot,
        `Rival_${r.id}`,
        0,
        y,
        640,
        96,
        `${r.conquered ? '[DONE] ' : ''}${this.t(r.name)} · PWR ${r.power} (+${r.rewardGold}G)`,
        r.conquered ? new Color(21, 128, 61, 255) : new Color(185, 28, 28, 255),
        () => this.engine.startLiveBattle(r.id, 'phalanx')
      );
    });
    this.createActionButton(this.drawerRoot, 'AdOrd', 0, -200, 520, 72, `[AD] +3 WAR ORDERS (${s.adWarOrdersLeft})`, new Color(37, 99, 235, 255), () =>
      this.triggerAd('war_orders', () => this.engine.rewardAdWarOrders())
    );
  }

  private attachAvatar(parent: Node, card: PersonCard, x: number, y: number, size: number): void {
    const pbuf = renderPixelAvatar(card);
    const tex = new Texture2D();
    tex.reset({ width: 32, height: 32, format: Texture2D.PixelFormat.RGBA8888 });
    tex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
    tex.uploadData(pbuf.data);
    const sf = new SpriteFrame();
    sf.texture = tex;
    const n = new Node(`Av_${card.uid}`);
    n.addComponent(UITransform).setContentSize(size, size);
    n.setPosition(x, y, 0);
    const sp = n.addComponent(Sprite);
    sp.spriteFrame = sf;
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    parent.addChild(n);
  }

  private triggerAd(placement: AdPlacement, onReward: () => void): void {
    showRewardedAd(placement, onReward);
  }

  private createPanel(parent: Node, name: string, x: number, y: number, w: number, h: number, color: Color): Graphics {
    const n = new Node(name);
    n.addComponent(UITransform).setContentSize(w, h);
    n.setPosition(x, y, 0);
    const g = n.addComponent(Graphics);
    g.fillColor = color;
    g.roundRect(-w / 2, -h / 2, w, h, 14);
    g.fill();
    parent.addChild(n);
    return g;
  }

  private createLabel(parent: Node, name: string, x: number, y: number, w: number, h: number, fontSize: number, color: Color, align: number): Label {
    const n = new Node(name);
    n.addComponent(UITransform).setContentSize(w, h);
    n.setPosition(x, y, 0);
    const lbl = n.addComponent(Label);
    lbl.fontSize = fontSize;
    lbl.lineHeight = fontSize + 8;
    lbl.color = color;
    lbl.horizontalAlign = align;
    lbl.verticalAlign = Label.VerticalAlign.CENTER;
    lbl.overflow = Label.Overflow.SHRINK;
    parent.addChild(n);
    return lbl;
  }

  private createActionButton(parent: Node, name: string, x: number, y: number, w: number, h: number, text: string, color: Color, onClick: () => void): Graphics {
    const n = new Node(name);
    n.addComponent(UITransform).setContentSize(w, h);
    n.setPosition(x, y, 0);
    const g = n.addComponent(Graphics);
    g.fillColor = color;
    g.roundRect(-w / 2, -h / 2, w, h, 14);
    g.fill();
    n.addComponent(Button);
    n.on(Button.EventType.CLICK, onClick);
    const isLight = color.r > 200 && color.g > 200;
    this.createLabel(n, 'Lbl', 0, 0, w - 16, h - 10, 19, isLight ? new Color(24, 32, 47, 255) : new Color(255, 255, 255, 255), Label.HorizontalAlign.CENTER).string = text;
    parent.addChild(n);
    return g;
  }
}

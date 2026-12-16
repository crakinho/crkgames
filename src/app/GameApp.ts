import Phaser from "phaser"
import { GAME } from "../config/game.config"
import { CSS } from "../config/visual.config"
import { createServices } from "./GameBootstrap"
import { MenuPad } from "../input/MenuPad"
import { SCENES } from "./SceneRegistry"
import { RS, fitCamera, scaleForQuality, setRenderScale } from "./RenderScale"
import { outputBus } from "../audio/OutputBus"
import { TextLayer } from "../ui/theme/TextLayer"

/** Creates the Phaser game with a fixed internal height and a width that follows the screen. */
export class GameApp {
  readonly game: Phaser.Game

  constructor(parent: HTMLElement) {
    const services = createServices()
    setRenderScale(scaleForQuality(services.settings.data.quality, services.settings.data.autoLite))
    const size = GameApp.sizeFor(parent)
    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent,
      width: Math.round(size.w * RS),
      height: Math.round(size.h * RS),
      backgroundColor: CSS.ink,
      // v0.7.1: the game is illustrated, not pixel art: textures filter smoothly by default (the
      // pixel-art default forced NEAREST on every texture, so anything not drawn at exactly 1:1
      // looked blocky). roundPixels keeps sprites on whole device pixels (crisp, no shimmer).
      // antialias stays off: MSAA on a phone-sized canvas costs fill rate, and the shapes that
      // matter are pre-painted textures, already smooth.
      pixelArt: false,
      roundPixels: true,
      antialias: false,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      input: { activePointers: 4, keyboard: true },
      audio: { disableWebAudio: false },
      fps: { target: 60, smoothStep: false },
      disableContextMenu: true,
      scene: SCENES,
    })
    // every scene lays out in logical pixels; the match scene manages its own cameras
    this.game.events.once(Phaser.Core.Events.READY, () => {
      new TextLayer(this.game)
      for (const sc of this.game.scene.scenes) {
        if (sc.sys.settings.key === "Match") continue
        sc.events.on(Phaser.Scenes.Events.START, () => sc.cameras.main && fitCamera(sc.cameras.main))
        sc.events.on(Phaser.Scenes.Events.CREATE, () => fitCamera(sc.cameras.main))
        sc.scale.on(Phaser.Scale.Events.RESIZE, () => sc.sys.isActive() && fitCamera(sc.cameras.main))
      }
    })
    services.audio.attach(this.game)
    // the audio clock is measured once per game step, before any scene reads the time
    const sm = this.game.sound
    if (sm instanceof Phaser.Sound.WebAudioSoundManager) {
      services.audioSync.attach(sm.context)
      // v0.6: effects, crowd and voice reach the speakers through the same output stage as the groove
      sm.masterVolumeNode.disconnect()
      sm.masterVolumeNode.connect(outputBus(sm.context))
    }
    this.game.events.on(Phaser.Core.Events.PRE_STEP, () => services.audioSync.sample(performance.now()))
    this.game.registry.set("services", services)
    services.menuPad = new MenuPad(this.game)
    services.menuPad.start()
    const onResize = () => {
      const s = GameApp.sizeFor(parent)
      const scale = this.game.scale
      // FIT reads its cached parent size when setGameSize refreshes the canvas.
      const parentChanged = scale.getParentBounds()
      const W = Math.round(s.w * RS)
      const H = Math.round(s.h * RS)
      if (W !== scale.width || H !== scale.height) scale.setGameSize(W, H)
      else if (parentChanged) scale.refresh()
    }
    window.addEventListener("resize", onResize)
    // quality changes (Settings, or the automatic fallback) re-size the canvas the same way
    this.game.events.on("render-scale", onResize)
    window.addEventListener("orientationchange", () => setTimeout(onResize, 200))
    document.addEventListener("gesturestart", (e) => e.preventDefault())
    document.addEventListener("dblclick", (e) => e.preventDefault())
    ;(window as unknown as { __P90__: Phaser.Game }).__P90__ = this.game
  }

  /**
   * Internal resolution: the short side is always 270 px; the long side follows the screen.
   * Landscape and portrait are both first-class; rotating the phone switches between them.
   */
  static sizeFor(parent: HTMLElement): { w: number; h: number } {
    const w = parent.clientWidth || window.innerWidth
    const h = parent.clientHeight || window.innerHeight
    const long = (a: number) => Math.max(GAME.minWidth, Math.min(GAME.maxWidth, Math.round(GAME.height * a)))
    if (h > w) return { w: GAME.height, h: long(h / Math.max(1, w)) }
    return { w: long(w / Math.max(1, h)), h: GAME.height }
  }
}

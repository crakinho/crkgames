import Phaser from "phaser"
import type { Lane } from "../types/commands"

export type LaneHandler = (lane: Lane, ts: number, source?: string) => void

/** Which column each active pointer pressed (per scene), so pointerup / pointercancel release the right one. */
interface ActiveTouch {
  lane: Lane
  identifier: number
  pointerId: number | null
}
const active = new WeakMap<Phaser.Scene, Map<number, ActiveTouch>>()

const stamp = (pointer: Phaser.Input.Pointer): number => (pointer.event as Event | undefined)?.timeStamp ?? performance.now()

/**
 * The scene's pointer → column map, created once with its release paths: the release comes from
 * the pointer that pressed, wherever it ends (multitouch, finger sliding off, pointercancel), and is
 * told to every column through the scene events "lane-release" / "lane-cancel".
 */
function pointerMap(scene: Phaser.Scene): Map<number, ActiveTouch> {
  const known = active.get(scene)
  if (known) return known
  const m = new Map<number, ActiveTouch>()
  active.set(scene, m)
  const finish = (id: number, ts: number, cancelled: boolean) => {
    const touch = m.get(id)
    if (!touch) return
    m.delete(id)
    scene.events.emit(cancelled ? "lane-cancel" : "lane-release", touch.lane, ts, "touch:" + id)
  }
  // Phaser passes native touchcancel through POINTER_UP with wasCanceled set.
  const up = (pointer: Phaser.Input.Pointer) => finish(pointer.id, stamp(pointer), pointer.wasCanceled)
  scene.input.on(Phaser.Input.Events.POINTER_UP, up)
  scene.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, up)
  // The DOM fallback still handles cancellation when a higher scene swallows Phaser's event.
  // Each cancelled contact keeps the other fingers' lanes and holds intact.
  const cancelTouch = (event: TouchEvent) => {
    for (const touch of event.changedTouches) {
      for (const [id, down] of m) {
        if (down.identifier === touch.identifier) finish(id, event.timeStamp, true)
      }
    }
  }
  const cancelPointer = (event: PointerEvent) => {
    for (const [id, down] of m) {
      if (down.pointerId === event.pointerId) finish(id, event.timeStamp, true)
    }
  }
  const canvas = scene.game.canvas
  canvas.addEventListener("pointercancel", cancelPointer)
  canvas.addEventListener("touchcancel", cancelTouch)
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    canvas.removeEventListener("pointercancel", cancelPointer)
    canvas.removeEventListener("touchcancel", cancelTouch)
    active.delete(scene)
  })
  return m
}

/** A touch press (mouse clicks are columns 3 and 4 wherever they land, see KeyboardInput). */
function touchPress(pointer: Phaser.Input.Pointer): Event | null | undefined {
  const ev = pointer.event as Event | undefined
  if (!pointer.wasTouch || (ev as PointerEvent | undefined)?.pointerType === "mouse") return null
  return ev
}

/**
 * Touch zone for one column button. Fires on pointer down with the native event timestamp and
 * remembers the pointer id. v0.6.1: the pointer id goes along as the source of the press, so two
 * fingers on one column are two separate holds of it.
 */
export function bindTouchZone(zone: Phaser.GameObjects.Zone, lane: Lane, onPress: LaneHandler, onRelease?: LaneHandler, onCancel?: LaneHandler): void {
  const scene = zone.scene
  const m = pointerMap(scene)
  zone.setInteractive()
  zone.on("pointerdown", (pointer: Phaser.Input.Pointer) => {
    const ev = touchPress(pointer)
    if (ev === null || m.has(pointer.id)) return
    if (ev && ev.cancelable) ev.preventDefault()
    m.set(pointer.id, { lane, identifier: pointer.identifier, pointerId: pointer.pointerId })
    onPress(lane, ev?.timeStamp ?? performance.now(), "touch:" + pointer.id)
  })
  const release = (l: Lane, ts: number, src?: string) => l === lane && onRelease?.(l, ts, src)
  const cancel = (l: Lane, ts: number, src?: string) => l === lane && onCancel?.(l, ts, src)
  scene.events.on("lane-release", release)
  scene.events.on("lane-cancel", cancel)
  zone.once(Phaser.GameObjects.Events.DESTROY, () => {
    scene.events.off("lane-release", release)
    scene.events.off("lane-cancel", cancel)
  })
}

/**
 * v0.7.1: the visible track as a touch surface. A touch that lands on no interactive object (the
 * buttons, pause and special keep theirs) and inside a column of the track presses that column
 * through the same handler as its button, with the same pointer map: the finger keeps its column
 * until it lifts (HOLD), each finger is its own press, and pointercancel releases it as the buttons
 * do. `laneAt` gets logical coordinates (null: outside the track or the track is off).
 */
export function bindLaneSurface(scene: Phaser.Scene, laneAt: (x: number, y: number) => Lane | null, onPress: LaneHandler): void {
  const m = pointerMap(scene)
  scene.input.on(Phaser.Input.Events.POINTER_DOWN, (pointer: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
    if (over.length > 0 || m.has(pointer.id)) return
    const ev = touchPress(pointer)
    if (ev === null) return
    const cam = scene.cameras.main
    const p = cam.getWorldPoint(pointer.x, pointer.y)
    const lane = laneAt(p.x, p.y)
    if (lane === null) return
    if (ev && ev.cancelable) ev.preventDefault()
    m.set(pointer.id, { lane, identifier: pointer.identifier, pointerId: pointer.pointerId })
    onPress(lane, ev?.timeStamp ?? performance.now(), "touch:" + pointer.id)
  })
}

export { reverseLaneAt } from "./LaneSurface"

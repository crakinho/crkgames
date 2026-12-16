import type { Judgement } from "../types/commands"
import type { SoundKey } from "../config/audio.config"

export const JUDGEMENT_SOUND: Record<Judgement, SoundKey> = {
  perfect: "hit_perfect",
  great: "hit_great",
  good: "hit_good",
  miss: "hit_miss",
  wrong: "hit_wrong",
  fail: "hit_miss",
}

export const audioPath = (key: SoundKey): string => `assets/audio/${key}.wav`

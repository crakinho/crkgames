export const AUDIO = {
  files: [
    "kick_pass", "kick_shot", "boot", "boot_b", "post", "tackle",
    "whistle_short", "whistle_long", "whistle_end",
    "crowd_calm", "crowd_hot", "crowd_cheer", "crowd_ooh",
    "hit_perfect", "hit_great", "hit_good", "hit_miss", "hit_wrong", "combo_up", "goal_jingle",
    "ui_click", "ui_back", "count", "count_go", "menu_theme",
    "vox_title", "vox_kickoff", "vox_goal", "vox_goalkick", "vox_corner", "vox_throwin",
    "vox_freekick", "vox_penalty", "vox_save", "vox_post", "vox_wide", "vox_end",
    "hold_done", "special_ready", "special_go", "special_no",
  ] as const,
  crowd: { calmVolume: 0.5, hotVolume: 0.55, minHot: 0.05 },
  music: { volume: 0.35 },
  /** v0.6: `dedupMs` = the same effect started again within this time is played once. */
  sfx: { volume: 0.8, dedupMs: 30 },
  voice: { volume: 1 },
} as const

export type SoundKey = (typeof AUDIO.files)[number]

import { describe, expect, it } from "vitest"
import { feedbackOf, shareOf, winRate } from "../../src/ui/modern/adapters"

describe("Modern Arcade adapters (read-only data for the screens)", () => {
  it("win rate never divides by zero", () => {
    expect(winRate(0, 0)).toBe(0)
    expect(winRate(1, 3)).toBe(33)
    expect(winRate(4, 4)).toBe(100)
  })

  it("bars over a 0 – 0 figure stay empty", () => {
    expect(shareOf(0, 0)).toBeNull()
    expect(shareOf(1, 3)).toBe(0.25)
  })

  it("feedback names the cause that cost the most, else the best play, else nothing", () => {
    expect(feedbackOf(undefined)).toBeNull()
    expect(feedbackOf({})).toBeNull()
    expect(feedbackOf({ "PASSE CURTO — DIVIDIDA": 6, "GOL — DEFESA ATRASADA": 2, "GRANDE DEFESA": 9 })).toBe("O que mais pesou: Passe curto — dividida (6×).")
    expect(feedbackOf({ "GRANDE DEFESA": 3, "POSSE RECUPERADA": 1 })).toBe("Seu destaque: Grande defesa (3×).")
    expect(feedbackOf({ "JOGADA INTERROMPIDA": 4 })).toBeNull()
  })
})

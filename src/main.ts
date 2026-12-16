import { GameApp } from "./app/GameApp"

// ?editor=1 opens the internal phrase editor instead of the game (a developer tool: never linked
// from the game; loaded as a separate chunk so the game does not carry it)
if (new URLSearchParams(location.search).get("editor") === "1") void import("./editor/PhraseEditor").then(({ PhraseEditor }) => new PhraseEditor(document.getElementById("game")!))
else {
  new GameApp(document.getElementById("game")!)
  // ?diag=1: local audio and performance diagnostics, only on the development server (npm run dev):
  // the production build leaves the module out entirely
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("diag") === "1") void import("./debug/AudioDiagnostics").then(({ startAudioDiagnostics }) => startAudioDiagnostics())
}

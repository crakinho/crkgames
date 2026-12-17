import { GameApp } from "./app/GameApp"

const editor = new URLSearchParams(location.search).get("editor")
// The visual editor runs inside the match. The separate phrase editor keeps its own route.
if (editor === "phrases") void import("./editor/PhraseEditor").then(({ PhraseEditor }) => new PhraseEditor(document.getElementById("game")!))
else {
  new GameApp(document.getElementById("game")!)
  // ?diag=1 opens local audio and performance diagnostics on the development server.
  if (import.meta.env.DEV && new URLSearchParams(location.search).get("diag") === "1") void import("./debug/AudioDiagnostics").then(({ startAudioDiagnostics }) => startAudioDiagnostics())
}

import "./visualEditor.css"

import approved from "./visualDefaults.json"

export const LAB_KEY_DISTANCE = Math.hypot(12, 19, 11)
export const VISUAL_DEFAULTS = Object.freeze({
  portrait: Object.freeze(approved.portrait),
  landscape: Object.freeze(approved.landscape),
})

const presets = { ...VISUAL_DEFAULTS }
const number = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 2 })
const sections = [
  ["Câmera", [
    ["elevation", "Elevação", 10, 45, 1, "°"],
    ["zoom", "Zoom", 65, 155, 1, "%"],
    ["framing", "Deslocamento vertical", -28, 28, 1, "%"],
  ]],
  ["Jogadores", [
    ["playerScale", "Escala visual", 65, 155, 1, "%"],
  ]],
  ["Iluminação", [
    ["ambientIntensity", "Luz ambiente", 0, 4, .05, ""],
    ["keyIntensity", "Luz principal", 0, 4, .05, ""],
    ["keyAzimuth", "Direção horizontal", 0, 360, 1, "°"],
    ["keyElevation", "Altura da luz principal", 5, 85, 1, "°"],
    ["shadowOpacity", "Intensidade das sombras", 0, 100, 1, "%"],
  ]],
  ["Gramado", [
    ["grassSaturation", "Saturação", 0, 180, 1, "%"],
    ["grassLightness", "Luminosidade", 35, 165, 1, "%"],
  ]],
]

function downloadConfiguration() {
  const config = {
    version: 1,
    portrait: { ...presets.portrait },
    landscape: { ...presets.landscape },
  }
  const url = URL.createObjectURL(new Blob([JSON.stringify(config, null, 2) + "\n"], {
    type: "application/json",
  }))
  const link = document.createElement("a")
  link.href = url
  link.download = "perfect-90-ajustes-visuais.json"
  document.body.append(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** The two previews stay independent across scene restarts and rotations in this tab. */
export function mountVisualEditor(canvas, apply) {
  let orientation = "portrait"
  const panel = document.createElement("details")
  panel.dataset.p90VisualEditor = ""
  const summary = document.createElement("summary")
  summary.textContent = "Ajustes visuais"
  const shell = document.createElement("div")
  shell.className = "p90-editor-shell"
  const format = document.createElement("p")
  format.className = "p90-editor-orientation"
  format.setAttribute("aria-live", "polite")
  shell.append(format)
  const controls = []
  const groups = []
  for (const [title, fields] of sections) {
    const group = document.createElement("details")
    group.open = groups.length === 0
    groups.push(group)
    const titleElement = document.createElement("summary")
    titleElement.textContent = title
    titleElement.addEventListener("click", () => {
      if (!group.open) for (const other of groups) if (other !== group) other.open = false
    })
    const rows = document.createElement("div")
    rows.className = "p90-editor-rows"
    for (const [key, text, min, max, step, unit] of fields) {
      const row = document.createElement("label")
      const name = document.createElement("span")
      name.textContent = text
      const value = document.createElement("output")
      const slider = document.createElement("input")
      slider.type = "range"
      slider.min = min
      slider.max = max
      slider.step = step
      slider.setAttribute("aria-label", text)
      const refresh = () => {
        const selected = presets[orientation][key]
        slider.value = selected
        value.textContent = number.format(selected) + unit
      }
      slider.addEventListener("input", () => {
        presets[orientation] = { ...presets[orientation], [key]: slider.valueAsNumber }
        refresh()
        apply(presets[orientation])
      })
      controls.push(refresh)
      row.append(name, value, slider)
      rows.append(row)
    }
    group.append(titleElement, rows)
    shell.append(group)
  }
  const actions = document.createElement("div")
  actions.className = "p90-editor-actions"
  const reset = document.createElement("button")
  reset.type = "button"
  reset.textContent = "Restaurar este formato"
  reset.onclick = () => {
    presets[orientation] = VISUAL_DEFAULTS[orientation]
    for (const refresh of controls) refresh()
    apply(presets[orientation])
  }
  const save = document.createElement("button")
  save.type = "button"
  save.textContent = "Exportar JSON"
  save.onclick = downloadConfiguration
  actions.append(reset, save)
  shell.append(actions)
  panel.append(summary, shell)
  for (const event of ["keydown", "keyup", "pointerdown", "pointerup", "mousedown", "mouseup", "contextmenu"]) {
    panel.addEventListener(event, e => e.stopPropagation())
  }
  canvas.after(panel)
  return {
    setOrientation(next) {
      orientation = next
      format.textContent = next === "portrait" ? "Retrato" : "Paisagem"
      for (const refresh of controls) refresh()
      return presets[next]
    },
    remove() { panel.remove() },
  }
}

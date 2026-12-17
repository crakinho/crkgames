export const CAMERA_DEFAULTS = Object.freeze({ elevation: 25, zoom: 100, framing: -7 })

/** Only mounted for the temporary approval view (?camera=1). */
export function mountCameraControls(canvas, update) {
  const panel = document.createElement("details")
  panel.dataset.p90CameraControls = ""
  panel.style.cssText = "position:fixed;top:58px;right:12px;z-index:5;width:min(220px,calc(100vw - 24px));color:#faf8ef;background:#14253aee;border:1px solid #a1b5ce80;border-radius:8px;font:13px system-ui,sans-serif"
  const summary = document.createElement("summary")
  summary.textContent = "Ajustes de câmera 3D"
  summary.style.cssText = "padding:9px 11px;font-weight:700;cursor:pointer"
  const form = document.createElement("div")
  form.style.cssText = "display:grid;gap:9px;padding:3px 11px 11px"
  const controls = [
    ["elevation", "Elevação", 16, 36, "°"],
    ["zoom", "Zoom", 75, 135, "%"],
    ["framing", "Enquadramento · profundidade", -18, 10, " m"],
  ]
  const values = { ...CAMERA_DEFAULTS }
  const sliders = []
  for (const [key, text, min, max, unit] of controls) {
    const label = document.createElement("label")
    label.style.cssText = "display:grid;gap:3px"
    const heading = document.createElement("span")
    heading.style.cssText = "display:flex;justify-content:space-between;gap:6px"
    const name = document.createElement("span")
    name.textContent = text
    const value = document.createElement("output")
    const slider = document.createElement("input")
    slider.type = "range"
    slider.min = min
    slider.max = max
    slider.value = values[key]
    slider.setAttribute("aria-label", text)
    slider.style.cssText = "width:100%;margin:0;accent-color:#f0bd61"
    const display = () => { value.textContent = values[key] + unit }
    display()
    slider.addEventListener("input", () => {
      values[key] = slider.valueAsNumber
      display()
      update(values)
    })
    heading.append(name, value)
    label.append(heading, slider)
    form.append(label)
    sliders.push({ key, slider, display })
  }
  const reset = document.createElement("button")
  reset.type = "button"
  reset.textContent = "Restaurar padrão"
  reset.style.cssText = "justify-self:start;padding:4px 8px;border:1px solid #93a9bd;border-radius:4px;background:transparent;color:inherit;cursor:pointer"
  reset.addEventListener("click", () => {
    Object.assign(values, CAMERA_DEFAULTS)
    for (const { key, slider, display } of sliders) {
      slider.value = values[key]
      display()
    }
    update(values)
  })
  form.append(reset)
  panel.append(summary, form)
  for (const event of ["keydown", "keyup", "pointerdown", "pointerup", "mousedown", "mouseup", "contextmenu"]) {
    panel.addEventListener(event, e => e.stopPropagation())
  }
  canvas.after(panel)
  return panel
}

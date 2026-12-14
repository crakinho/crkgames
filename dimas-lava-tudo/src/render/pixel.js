// Pós-processo do mundo 3D (a interface HTML fica sempre em resolução nativa).
// Três presets que compartilham geometria, luz e composição:
//   A — pixel original (baixa resolução, paleta reduzida, contorno forte)
//   B — Hybrid Pixel 3D (padrão): pixel sutil, cor contínua, contorno suave, AO de tela, tonemap filmico
//   C — limpo: resolução cheia, sem pixel, mesmo tratamento de cor e AO
// Estabilidade: com pixel ligado, a câmera ortográfica é encaixada na grade de texels (sem tremulação ao mover).
import * as THREE from 'three';
import { PALETTES } from './palettes.js';

export const PRESETS = {
  A: { name: 'Pixel original', height: 420, pixel: true, levels: 16, dither: 0.3, outline: 0.45, soft: 0, ao: 0, sat: 1.2, contrast: 1.06, exposure: 1.15, vignette: 0 },
  B: { name: 'Hybrid Pixel 3D', height: 600, pixel: true, levels: 0, dither: 0.06, outline: 0.22, soft: 1, ao: 0.55, sat: 1.08, contrast: 1.03, exposure: 1.1, vignette: 0.22 },
  D: { name: 'Pixel grosso', height: 300, pixel: true, levels: 0, dither: 0, outline: 0.3, soft: 1, ao: 0.4, sat: 1.06, contrast: 1.04, exposure: 1.1, vignette: 0.15 },
  E: { name: 'Pintado (B)', height: 0, pixel: false, levels: 0, dither: 0, outline: 0, ink: 1, soft: 1, ao: 0.45, sat: 1.08, contrast: 1.07, exposure: 0.98, vignette: 0.2 },
  C: { name: 'Limpo', height: 0, pixel: false, levels: 0, dither: 0, outline: 0.14, soft: 1, ao: 0.55, sat: 1.06, contrast: 1.02, exposure: 1.1, vignette: 0.18 },
};

export function createPixelPass(renderer, initial = 'B') {
  let P = PRESETS[initial] || PRESETS.B;
  let palette = null;
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
  rt.depthTexture = new THREE.DepthTexture(1, 1);

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      tColor: { value: rt.texture }, tDepth: { value: rt.depthTexture }, res: { value: new THREE.Vector2(1, 1) },
      levels: { value: 0 }, dither: { value: 0 }, outline: { value: 0 }, ink: { value: 0 }, soft: { value: 0 }, ao: { value: 0 },
      sat: { value: 1 }, contrast: { value: 1 }, exposure: { value: 1 }, vignette: { value: 0 }, pixel: { value: 1 },
      pal: { value: Array.from({ length: 32 }, () => new THREE.Vector3()) },
      gShadow: { value: new THREE.Color('#3a3a6a') }, gLight: { value: new THREE.Color('#fff0d0') }, gFog: { value: new THREE.Color('#8a90b0') }, gAmt: { value: 0 }, gFogAmt: { value: 0 }, palN: { value: 0 }, focus: { value: new THREE.Vector4(0.5, 0.5, 0, 0) },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D tColor; uniform sampler2D tDepth; uniform vec2 res;
      uniform float ink, levels, dither, outline, soft, ao, sat, contrast, exposure, vignette, pixel;
      uniform vec3 pal[32]; uniform int palN; uniform vec4 focus;
      uniform vec3 gShadow, gLight, gFog; uniform float gAmt, gFogAmt;
      varying vec2 vUv;
      float bayer(vec2 p) {
        int x = int(mod(p.x, 4.0)), y = int(mod(p.y, 4.0));
        float m[16] = float[16](0.,8.,2.,10.,12.,4.,14.,6.,3.,11.,1.,9.,15.,7.,13.,5.);
        return m[x + y * 4] / 16.0;
      }
      // tonemap filmico (ACES aproximado) + sRGB
      vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
      vec3 toSRGB(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
      float D(vec2 uv) { return texture2D(tDepth, uv).r; }
      void main() {
        vec2 cell = floor(vUv * res);
        vec2 uv = pixel > 0.5 ? (cell + 0.5) / res : vUv;
        vec2 px = 1.0 / res;
        vec3 c = toSRGB(aces(texture2D(tColor, uv).rgb * exposure));
        float d = D(uv);
        // AO de tela: vizinhos mais à frente (profundidade menor) num raio pequeno escurecem frestas e pés de móvel
        if (ao > 0.0 && d < 0.9999) {
          float occ = 0.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.785398 + 0.39;
            for (int k = 1; k <= 2; k++) {
              vec2 o = vec2(cos(a), sin(a)) * px * float(k) * 3.0;
              float dd = d - D(uv + o);
              occ += smoothstep(0.0002, 0.002, dd) * (1.0 - smoothstep(0.004, 0.012, dd));
            }
          }
          c *= 1.0 - ao * clamp(occ / 16.0, 0.0, 1.0) * 0.9;
        }
        // contorno pela profundidade: forte (A) ou suave e proporcional à borda (B, C)
        float lap = (D(uv - vec2(px.x, 0.0)) + D(uv + vec2(px.x, 0.0)) + D(uv + vec2(0.0, px.y)) + D(uv - vec2(0.0, px.y))) * 0.25 - d;
        float edge = soft > 0.5 ? smoothstep(0.0003, 0.0025, lap) : step(0.0005, lap);
        c *= 1.0 - edge * outline;
        // tinta (estilo B): contorno escuro de ~2px na silhueta dos objetos, igual de perto e de longe
        if (ink > 0.0 && d < 0.9999) {
          float e2 = 0.0;
          for (int i = 0; i < 8; i++) {
            float a = float(i) * 0.785398;
            vec2 o = vec2(cos(a), sin(a)) * px * 1.6;
            e2 = max(e2, D(uv + o) - d);
          }
          float inkE = smoothstep(0.0012, 0.004, e2);
          c = mix(c, vec3(0.11, 0.13, 0.19), inkE * ink * 0.92);
        }
        float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, sat);
        c = (c - 0.5) * contrast + 0.5 + (contrast - 1.0) * 0.3;
        // grade de cor por hora do dia (estilo HLD): sombra puxa pra uma cor (roxo/azul), luz pra outra (dourado/laranja)
        if (gAmt > 0.0) {
          float lm = dot(c, vec3(0.299, 0.587, 0.114));
          // sombra troca de matiz (vai pro roxo/azul), luz esquenta: contraste quente x frio
          vec3 sh = mix(c * gShadow * 1.7, gShadow * (lm * 2.6 + 0.07), 0.55);
          vec3 li = mix(c * gLight * 1.05, gLight * lm * 1.35, 0.22);
          vec3 tinted = mix(sh, li, smoothstep(0.08, 0.62, lm));
          c = mix(c, tinted, gAmt);
          // névoa pela distância: fundo some numa cor de atmosfera
          if (gFogAmt > 0.0 && d < 0.9999) c = mix(c, gFog, smoothstep(0.2, 0.8, d) * gFogAmt);
        }
        // vinheta leve para assentar a composição
        vec2 q = vUv - 0.5; c *= 1.0 - vignette * dot(q, q) * 1.6;
        // paleta reduzida (A) ou só pontilhado discreto anti-faixas (B)
        float b = (bayer(cell) - 0.5);
        // foco (sinuca): fora do retângulo da mesa o salão escurece e perde cor
        if (focus.z > 0.0) {
          vec2 dd = abs(vUv - focus.xy) - focus.zw;
          float out_ = smoothstep(0.0, 0.08, max(dd.x, dd.y));
          float lum = dot(c, vec3(0.299, 0.587, 0.114));
          c = mix(c, vec3(lum) * vec3(0.75, 0.7, 0.66), out_ * 0.55);
        }
        if (palN > 0) {
          // paleta fechada: cor mais próxima (peso perceptual), pontilhado só entre as duas mais próximas
          vec3 w = vec3(0.30, 0.59, 0.11) + 0.4;
          float d1 = 1e9, d2 = 1e9; vec3 p1 = c, p2 = c;
          for (int i = 0; i < 32; i++) { if (i >= palN) break; vec3 e = (c - pal[i]) * w; float dd2 = dot(e, e);
            if (dd2 < d1) { d2 = d1; p2 = p1; d1 = dd2; p1 = pal[i]; } else if (dd2 < d2) { d2 = dd2; p2 = pal[i]; } }
          float t = sqrt(d1) / (sqrt(d1) + sqrt(d2) + 1e-5);
          // t vai de 0 (em cima da cor) a 0.5 (no meio): só pontilha perto do meio, o resto fica chapado
          c = (dither > 0.0 && t > 0.5 - (b + 0.5) * 0.16) ? p2 : p1;
        } else if (levels > 0.0) c = floor(clamp(c, 0.0, 1.0) * levels + 0.5 + b * dither) / levels;
        else c += b * dither / 64.0;
        gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const pScene = new THREE.Scene(); pScene.add(quad);
  const pCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  function apply() {
    const u = mat.uniforms;
    for (const k of ['ink', 'levels', 'dither', 'outline', 'soft', 'ao', 'sat', 'contrast', 'exposure', 'vignette']) u[k].value = P[k] ?? 0;
    u.pixel.value = P.pixel ? 1 : 0;
    const pl = PALETTES[palette] || null;
    u.palN.value = pl ? pl.length : 0;
    if (pl) pl.forEach((h, i) => { const col = new THREE.Color(h); u.pal.value[i].set(col.r, col.g, col.b); });
    const f = P.pixel ? THREE.NearestFilter : THREE.LinearFilter;
    rt.texture.minFilter = rt.texture.magFilter = f; rt.texture.needsUpdate = true;
    resize();
  }
  function resize() {
    let w, h;
    if (P.pixel) { // fator inteiro sobre a densidade real: todo pixel do mundo tem o mesmo tamanho na tela
      const dpr = Math.min(devicePixelRatio || 1, 3), bw = innerWidth * dpr, bh = innerHeight * dpr;
      const k = Math.max(1, Math.round(bh / P.height)); w = Math.ceil(bw / k); h = Math.ceil(bh / k); }
    else { const dpr = Math.min(devicePixelRatio || 1, 2); w = Math.round(innerWidth * dpr); h = Math.round(innerHeight * dpr); }
    rt.setSize(w, h);
    mat.uniforms.res.value.set(w, h);
  }
  addEventListener('resize', resize);
  apply();

  // encaixe da câmera ortográfica na grade de texels: elimina o "nadar" dos pixels quando a câmera anda
  const right = new THREE.Vector3(), up = new THREE.Vector3(), saved = new THREE.Vector3();
  function snap(cam) {
    if (!P.pixel || !cam.isOrthographicCamera) return false;
    const texel = (cam.right - cam.left) / cam.zoom / rt.width;
    cam.updateMatrixWorld();
    right.setFromMatrixColumn(cam.matrixWorld, 0); up.setFromMatrixColumn(cam.matrixWorld, 1);
    saved.copy(cam.position);
    const x = cam.position.dot(right), y = cam.position.dot(up);
    cam.position.addScaledVector(right, Math.round(x / texel) * texel - x).addScaledVector(up, Math.round(y / texel) * texel - y);
    cam.updateMatrixWorld();
    return true;
  }

  return {
    get preset() { return Object.keys(PRESETS).find((k) => PRESETS[k] === P); },
    setPreset(k) { if (PRESETS[k]) { P = PRESETS[k]; apply(); } },
    setGrade(g) { const u = mat.uniforms; if (!g) { u.gAmt.value = 0; return; } u.gShadow.value.copy(g.shadow); u.gLight.value.copy(g.light); u.gFog.value.copy(g.fog); u.gAmt.value = g.amt; u.gFogAmt.value = g.fogAmt ?? 0; },
    setPalette(name) { palette = name; apply(); },
    get palette() { return palette; },
    // foco em retângulo da tela (uv 0..1): centro e meia-largura; null desliga
    setFocus(r) { mat.uniforms.focus.value.set(r ? r.x : 0.5, r ? r.y : 0.5, r ? r.w : 0, r ? r.h : 0); },
    render(scene, cam) {
      const snapped = snap(cam);
      renderer.setRenderTarget(rt);
      renderer.render(scene, cam);
      renderer.setRenderTarget(null);
      renderer.render(pScene, pCam);
      if (snapped) { cam.position.copy(saved); cam.updateMatrixWorld(); }
    },
  };
}

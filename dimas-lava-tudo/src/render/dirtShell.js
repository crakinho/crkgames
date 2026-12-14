// Sujeira e água de verdade na lataria: uma "casca" por cima da carroceria lê uma máscara (canvas)
// desenrolada em volta do carro. u = ao longo do carro, v = ângulo em volta do eixo comprido.
// R = barro, G = molhado, B = espuma. Espuma amolece o barro, o jato tira os dois e molha; a flanela seca.
import * as THREE from 'three';

const MW = 128, MH = 96;

export function createDirtShell(bodyGeo, L, H, dirt = 1, seed = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = MW; canvas.height = MH;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  const tex = new THREE.CanvasTexture(canvas);
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.flipY = false; // linha 0 do canvas = v 0 (embaixo do carro), senão o barro vai parar no teto
  const hc = H * 0.45;
  let sd = seed * 7919 + 13;
  const rnd = () => ((sd = (sd * 9301 + 49297) % 233280) / 233280);

  // barro em manchas, mais forte embaixo (respingo de roda) e mais leve no teto
  function fillMud(k) {
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#000'; g.fillRect(0, 0, MW, MH);
    if (k <= 0) { tex.needsUpdate = true; return; }
    // barro em pontos: respingo atrás das rodas, saia de baixo, e umas poucas manchas soltas
    const blob = (u, v, r, a) => { g.fillStyle = `rgba(255,0,0,${Math.min(1, a)})`; g.beginPath(); g.ellipse(u, v, r * 1.5, r, 0, 0, 7); g.fill(); };
    // metade de baixo de cada lado: +z ≈ v 0.44, -z ≈ v 0.06
    for (const side of [0.44, 0.06]) {
      for (let i = 0; i < Math.round(30 * k); i++) {
        const u = MW * (rnd() < 0.5 ? 0.12 + rnd() * 0.18 : 0.62 + rnd() * 0.18);
        blob(u, MH * side + (rnd() - 0.5) * 7, 2 + rnd() * 5, 0.5 + rnd() * 0.5);
      }
      for (let i = 0; i < Math.round(8 * k); i++) blob(rnd() * MW, MH * side + (rnd() - 0.5) * 6, 2 + rnd() * 4, 0.6);
    }
    // borda irregular: ruído por cima (senão a mancha vira carimbo de ondinha)
    const d = g.getImageData(0, 0, MW, MH).data;
    for (let i = 0; i < MW * MH; i++) { const n = 0.55 + 0.9 * rnd(); mud[i] = Math.min(1, (d[i * 4] / 255) * n); wet[i] = 0; foam[i] = 0; }
    flush();
  }
  // estado em floats (barro, molhado, espuma); o canvas é só o espelho que vai pra GPU
  const mud = new Float32Array(MW * MH), wet = new Float32Array(MW * MH), foam = new Float32Array(MW * MH);
  const img = g.createImageData(MW, MH);
  let dirty = false;
  function flush() {
    const o = img.data;
    for (let i = 0; i < MW * MH; i++) { o[i * 4] = mud[i] * 255; o[i * 4 + 1] = wet[i] * 255; o[i * 4 + 2] = foam[i] * 255; o[i * 4 + 3] = 255; }
    g.putImageData(img, 0, 0); tex.needsUpdate = true; dirty = false;
  }
  fillMud(dirt);

  const uniforms = { uMask: { value: tex }, uFade: { value: 1 }, uTime: { value: 0 }, uL: { value: L }, uHc: { value: hc } };
  const mat = new THREE.ShaderMaterial({
    uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vNl; void main(){ vP = position; vNl = normal; vN = normalize(normalMatrix * normal);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: `uniform sampler2D uMask; uniform float uFade, uTime, uL, uHc; varying vec3 vP; varying vec3 vN; varying vec3 vNl;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        vec2 uv = vec2(vP.x / uL + 0.5, (atan(vP.y - uHc, vP.z) + 3.14159) / 6.28318);
        vec4 m = texture2D(uMask, uv);
        float light = 0.6 + 0.4 * max(0.0, dot(vN, normalize(vec3(-0.3, 0.9, 0.3))));
        // barro: marrom com grão
        float grain = h(floor(uv * vec2(160.0, 120.0)));
        float mud = smoothstep(0.2, 0.5, m.r) * uFade;
        vec3 mudC = mix(vec3(0.20,0.13,0.07), vec3(0.30,0.20,0.11), grain) * light;
        // água: escurece, brilha, e as gotas escorrem pra baixo (v diminui nos lados)
        float wet = m.g;
        // laterais: fios escorrendo pra baixo (eixo y do carro); em cima: gotinhas paradas
        float side = 1.0 - abs(normalize(vNl).y);
        float col = floor(vP.x * 0.9 + (vP.z > 0.0 ? 0.0 : 50.0));
        float speed = 4.0 + 8.0 * h(vec2(col, 3.0));
        float y = fract((vP.y + uTime * speed) / 26.0 + h(vec2(col, 9.0)));
        float fx = abs(fract(vP.x * 0.9) - 0.5);
        float streak = smoothstep(0.5, 0.0, y) * smoothstep(0.0, 0.04, y) * smoothstep(0.18, 0.05, fx) * step(0.8, h(vec2(col, 1.0)));
        vec2 cell = floor(vec2(vP.x, vP.z) * 0.35);
        vec2 f = fract(vec2(vP.x, vP.z) * 0.35) - 0.5;
        float br = 0.06 + 0.12 * h(cell + 7.0);
        float bead = step(0.86, h(cell)) * smoothstep(br, br * 0.4, length(f + (vec2(h(cell+1.0), h(cell+2.0)) - 0.5) * 0.4));
        float drip = streak * side + bead * (1.0 - side);
        float shine = pow(max(0.0, dot(vN, normalize(vec3(0.4, 0.8, 0.45)))), 18.0);
        // molhado = tinta mais escura (filme fino) + gotas e reflexo claros por cima
        vec3 c = mudC; float a = mud * 0.95;
        float film = wet * 0.22, hi = wet * clamp(0.85 * drip + 0.7 * shine, 0.0, 1.0);
        c = mix(c, vec3(0.02, 0.03, 0.05), film * (1.0 - a)); a = max(a, film);
        c = mix(c, vec3(0.85, 0.93, 1.0), hi); a = max(a, hi);
        // espuma: branca, com bolhas
        float fo = smoothstep(0.05, 0.6, m.b);
        vec2 bc = floor(uv * vec2(220.0, 160.0));
        float bub = 0.82 + 0.18 * h(bc);
        c = mix(c, vec3(0.97, 0.97, 0.94) * bub * (0.75 + 0.25 * light), fo); a = max(a, fo * 0.97);
        if (a < 0.02) discard;
        gl_FragColor = vec4(c, a);
      }`,
  });
  mat.userData.keep = true;
  const mesh = new THREE.Mesh(bodyGeo, mat);
  mesh.scale.set(1.004, 1.004, 1.01);
  mesh.renderOrder = 2;

  // pincel: 'foam' espalha espuma; 'wash' tira espuma e barro (barro com espuma sai muito mais rápido) e molha;
  // 'dry' tira água. Devolve: na espuma, o excesso (desperdício); no jato, quanto barro saiu; na flanela, quanta água saiu.
  function brush(u, v, rad, mode, power) {
    const cx = u * MW, cy = v * MH, r = rad * MW;
    let waste = 0;
    // u = comprimento do carro (frente/traseira NÃO emendam); v = volta em torno do carro (emenda sim)
    for (let y0 = Math.floor(cy - r); y0 <= Math.ceil(cy + r); y0++) {
      const y = ((y0 % MH) + MH) % MH;
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(MW - 1, Math.ceil(cx + r)); x++) {
        const dd = Math.hypot(x - cx, y0 - cy) / r;
        if (dd >= 1) continue;
        const k = power * (1 - dd * dd), i = y * MW + x;
        if (mode === 'foam') { const f = foam[i] + k * 1.2; if (f > 1.3) waste += f - 1.3; foam[i] = Math.min(1.3, f); }
        else if (mode === 'wash') {
          const m0 = mud[i]; mud[i] = Math.max(0, mud[i] - k * (0.6 + 1.8 * Math.min(1, foam[i]))); if (mud[i] < 0.05) mud[i] = 0; waste += m0 - mud[i];
          foam[i] = Math.max(0, foam[i] - k * 2.5);
          wet[i] = Math.min(1, wet[i] + k * 2);
        } else { const w0 = wet[i]; wet[i] = Math.max(0, wet[i] - k); if (wet[i] < 0.05) wet[i] = 0; waste += w0 - wet[i]; }
      }
    }
    dirty = true;
    return waste;
  }
  // pincel de região: pinta só dentro do retângulo [u0,u1]x[v0,v1] (v pode passar de 1, dá a volta),
  // num círculo que cresce a partir de (cu,cv). Usado pelos minigames: cada alvo cuida de um pedaço do carro.
  function brushRegion(u0, u1, v0, v1, cu, cv, rad, mode, power) {
    const x0 = Math.max(0, Math.floor(u0 * MW)), x1 = Math.min(MW - 1, Math.ceil(u1 * MW)), y0 = Math.floor(v0 * MH), y1 = Math.ceil(v1 * MH);
    const cx = cu * MW, cy = cv * MH, r = rad * MW;
    for (let yy = y0; yy <= y1; yy++) {
      const y = ((yy % MH) + MH) % MH;
      // distância vertical considerando a volta (v emenda)
      let dy = Math.abs(yy - cy); dy = Math.min(dy, Math.abs(dy - MH));
      for (let x = x0; x <= x1; x++) {
        const dd = Math.hypot(x - cx, dy) / r;
        if (dd >= 1) continue;
        const k = power * Math.min(1, (1 - dd) * 3), i = y * MW + x;
        if (mode === 'foam') foam[i] = Math.min(1.3, Math.max(foam[i], foam[i] + k * 1.2));
        else if (mode === 'wash') { mud[i] = Math.max(0, mud[i] - k * 2.4); if (mud[i] < 0.05) mud[i] = 0; foam[i] = Math.max(0, foam[i] - k * 2.5); wet[i] = Math.min(1, wet[i] + k * 2); }
        else { wet[i] = Math.max(0, wet[i] - k); if (wet[i] < 0.05) wet[i] = 0; }
      }
    }
    dirty = true;
  }
  function wetAll(k) { for (let i = 0; i < wet.length; i++) wet[i] = Math.max(wet[i], k); dirty = true; }
  // espuma desce devagar e some aos poucos; chamado todo frame
  // seco = carro fora da rampa: água evapora e espuma some em poucos segundos
  function tick(dt, seco = false, limpo = false) {
    let any = false;
    const fr = seco ? 0.6 : 0.012, wr = seco ? 0.4 : 0;
    for (let i = 0; i < foam.length; i++) {
      if (foam[i] > 0) { foam[i] = Math.max(0, foam[i] - dt * fr); any = true; }
      if (wr && wet[i] > 0) { wet[i] = Math.max(0, wet[i] - dt * wr); any = true; }
      if (limpo && mud[i] > 0) { mud[i] = Math.max(0, mud[i] - dt * 0.5); any = true; } // serviço bom: o resto (o que não aparecia) sai junto
    }
    if (any || dirty) flush();
  }
  // quanto de barro / água / espuma; side = 1 ou -1 conta só a metade visível (+ teto)
  function stats(side = 0) {
    let r = 0, gg = 0, b = 0, cov = 0, n = 0;
    for (let y = 0; y < MH; y++) {
      const ang = y / MH * Math.PI * 2 - Math.PI, cz = Math.cos(ang), sy = Math.sin(ang);
      if (sy < -0.85) continue;
      if (side && cz * side < -0.2 && sy < 0.6) continue;
      for (let x = 0; x < MW; x++) { const i = y * MW + x; r += mud[i]; gg += wet[i]; b += Math.min(1, foam[i]); if (foam[i] > 0.35) cov++; n++; }
    }
    return { mud: r / n, wet: gg / n, foam: b / n, covered: cov / n };
  }
  function sample(u, v) { const x = Math.min(MW - 1, Math.max(0, Math.floor(u * MW))), y = Math.min(MH - 1, Math.max(0, Math.floor(v * MH))), i = y * MW + x; return { mud: mud[i], wet: wet[i], foam: foam[i] }; }
  // ponto local do carro → uv da máscara
  const uvOf = (p) => ({ u: p.x / L + 0.5, v: (Math.atan2(p.y - hc, p.z) + Math.PI) / (Math.PI * 2) });

  return { mesh, uniforms, brush, brushRegion, wetAll, stats, sample, uvOf, tick, reset: fillMud };
}

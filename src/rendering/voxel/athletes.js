import * as T from 'three'

const shape = new T.Shape()
shape.moveTo(-.43,-.43); shape.lineTo(.43,-.43); shape.lineTo(.43,.43); shape.lineTo(-.43,.43); shape.closePath()
const voxel = new T.ExtrudeGeometry(shape,{depth:.86,bevelEnabled:true,bevelThickness:.07,bevelSize:.07,bevelSegments:1,steps:1}).translate(0,0,-.43)
const plainBox = new T.BoxGeometry(1,1,1).toNonIndexed()
const surface = new T.MeshStandardMaterial({vertexColors:true,roughness:.88,metalness:0})
export const box = (x,y,z,w,h,d,c) => ({x,y,z,w,h,d,c})
export function blocks(items, chamfer = true) {
  const template=chamfer?voxel:plainBox
  const faces=template.getAttribute('position')
  const faceNormals=template.getAttribute('normal')
  const count=faces.count*items.length
  const pos=new Float32Array(count*3), nor=new Float32Array(count*3), colors=new Float32Array(count*3)
  const color=new T.Color()
  let at=0
  for(const b of items) {
    color.set(b.c)
    for(let i=0;i<faces.count;i++) {
      const nx=faceNormals.getX(i)/b.w, ny=faceNormals.getY(i)/b.h, nz=faceNormals.getZ(i)/b.d
      const n=1/Math.hypot(nx,ny,nz)
      pos[at]=faces.getX(i)*b.w+b.x; nor[at]=nx*n; colors[at++]=color.r
      pos[at]=faces.getY(i)*b.h+b.y; nor[at]=ny*n; colors[at++]=color.g
      pos[at]=faces.getZ(i)*b.d+b.z; nor[at]=nz*n; colors[at++]=color.b
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.BufferAttribute(pos,3))
  geo.setAttribute('normal',new T.BufferAttribute(nor,3))
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  geo.computeBoundingSphere()
  return geo
}
const shade=(c,t)=>new T.Color(c).multiplyScalar(t).getHex()
function rnd(seed) {
  return () => {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return seed/4294967296
  }
}
const DIGITS=['111101101101111','010110010010111','111001111100111','111001111001111','101101111001001','111100111001111','111100111101111','111001001001001','111101111101111','111101111001111']
function number(list,n,y,z,c,back=false,step=.068) {
  const text=String(n)
  for(let i=0;i<text.length;i++) for(let bit=0;bit<15;bit++) {
    if(DIGITS[text[i]][bit]==='0') continue
    const x=(i*4+bit%3-(text.length*4-2)/2)*step*(back?-1:1)
    list.push(box(x,y-Math.floor(bit/3)*step,z,step*1.015,step*1.015,.022,c))
  }
}
function headArt(p) {
  const r=rnd(p.seed)
  const face=[box(0,.02,0,1.35,1.21,1.12,p.skin),box(0,-.40,.04,1.20,.39,1.04,p.skin)]
  const ear=shade(p.skin,.90), inner=shade(p.skin,.70)
  for(const side of [-1,1]) {
    face.push(box(side*.708,-.045,.11,.19,.32,.28,ear),box(side*.725,-.03,.265,.105,.18,.045,inner))
    face.push(box(side*.31,-.008,.568,.115,.17,.043,0x2b211c))
    face.push(box(side*.31,.143,.574,.257,.092,.068,p.hair))
  }
  face.push(box(.022,-.13,.59,.19,.19,.21,shade(p.skin,1.13)),box(.042,-.337,.571,.257,.05,.034,0x543427))
  if(p.tape) face.push(box(-.443,-.21,.568,.22,.106,.027,0xf2e1bf))
  if(p.earring) face.push(box(-.748,-.215,.27,.103,.118,.088,0xf5c867))
  if(p.beard==='moustache' || p.beard==='full') {
    face.push(box(-.115,-.28,.614,.17,.078,.062,p.hair),box(.145,-.28,.615,.18,.078,.062,p.hair))
  }
  if(p.beard==='goatee') face.push(box(.027,-.536,.51,.29,.115,.21,p.hair))
  if(p.beard==='full') {
    face.push(box(0,-.475,.504,1.13,.25,.22,p.hair))
    for(const side of [-1,1]) face.push(box(side*.48,-.31,.498,.255,.28,.2,p.hair))
  }
  if(p.style==='buzz') {
    face.push(box(0,.493,-.13,1.29,.255,1.0,shade(p.hair,1.35)),box(0,.255,-.477,1.34,.42,.25,p.hair))
    return face
  }
  face.push(box(0,.50,-.07,1.39,.36,1.15,p.hair),box(0,.205,-.46,1.28,.72,.38,p.hair))
  const curls=p.style==='curl'||p.style==='bun'
  const hairWidth=curls?.29:.255
  for(let x=-2;x<=2;x++) for(let z=-2;z<=2;z++) {
    if(Math.abs(x)+Math.abs(z)===4 && r()>.45) continue
    const t=r()
    const h=curls?.18+t*.26:.15+t*.17+(x+2)*.022
    const y=.58+h*.50-.034*(Math.abs(x)+Math.abs(z))
    face.push(box(x*hairWidth+(r()-.5)*.048,y,z*.242-.025,hairWidth+.067,h,.297,shade(p.hair,.78+t*.68)))
  }
  for(const side of [-1,1]) for(let i=0;i<4;i++) {
    const z=-.39+i*.235
    face.push(box(side*(.65+(i%2)*.044),.18+(i%2)*.08,z,.24,.37+r()*.22,.27,shade(p.hair,.86+r()*.44)))
  }
  for(let i=-2;i<=2;i++) {
    const y=.482+(p.style==='quiff' ? (.10+i*.046) : (r()-.5)*.16)
    face.push(box(i*.263,y,.521+(i%2)*.023,.285,.25+r()*.21,.245,shade(p.hair,.83+r()*.55)))
  }
  if(p.style==='bun') {
    face.push(box(.05,.92,-.52,.72,.53,.61,p.hair),box(.12,1.13,-.575,.43,.26,.39,shade(p.hair,1.20)))
    for(let i=0;i<5;i++)face.push(box(-.54-i*.033,-.045-i*.172,-.49,.26,.25,.26,shade(p.hair,.87+r()*.4)))
  }
  if(p.style==='band') face.push(box(0,.304,.586,1.37,.145,.095,0x273b5f))
  return face
}
function parts(p,cache) {
  const kit=p.kit
  const torso=[box(0,.47,0,1.06,.884,.61,kit.shirt),box(0,.812,-.006,.91,.26,.59,shade(kit.shirt,1.03)),box(0,.915,.029,.39,.124,.44,kit.trim),box(0,.98,.014,.242,.15,.218,p.skin),box(0,.044,0,1.045,.203,.604,kit.shorts),box(0,.143,0,1.05,.075,.624,shade(kit.shorts,1.19))]
  if(kit.stripe)for(const x of [-.38,0,.38]) for(const z of [-.312,.312])torso.push(box(x,.5,z,.17,.69,.026,kit.stripe))
  torso.push(box(.317,.685,.329,.134,.15,.034,kit.trim),box(.316,.697,.352,.065,.066,.015,0xf1d48a))
  number(torso,p.number,.589,.343,kit.print)
  number(torso,p.number,.645,-.342,kit.print,true,.083)
  const shoulder=[box(0,-.087,0,.304,.321,.405,kit.shirt),box(0,-.238,0,.308,.076,.414,kit.trim)]
  const lowerArm=[box(0,-.114,0,.232,.284,.261,p.skin),box(0,-.287,.017,.291,.245,.31,p.gloves?0xe8e8df:shade(p.skin,1.045)),box(.094,-.258,.12,.091,.119,.108,p.gloves?0xc7c9bb:shade(p.skin,.94))]
  const thigh=[box(0,-.123,0,.444,.375,.481,kit.shorts),box(0,-.37,.012,.315,.245,.335,p.skin)]
  const shin=[box(0,-.115,0,.295,.291,.31,p.skin),box(0,-.285,.006,.341,.351,.375,kit.socks),box(0,-.163,.013,.349,.062,.385,kit.trim)]
  const sole=0x262827
  const boot=[box(0,-.132,.117,.407,.147,.64,sole),box(0,-.063,.128,.39,.174,.603,0x343533),box(0,.028,-.018,.357,.135,.308,0x343533),box(0,.014,.23,.254,.038,.116,0x62615a),box(0,-.091,.407,.246,.1,.031,0x41423e)]
  const shared=(key,items)=>{
    let geometry=cache.get(key)
    if(!geometry){geometry=blocks(items);cache.set(key,geometry)}
    return geometry
  }
  return {
    head:blocks(headArt(p)), torso:blocks(torso),
    shoulder:shared(`shoulder:${kit.shirt}:${kit.trim}`,shoulder),
    lowerArm:shared(`arm:${p.skin}:${p.gloves}`,lowerArm),
    thigh:shared(`thigh:${kit.shorts}:${p.skin}`,thigh),
    shin:shared(`shin:${kit.socks}:${kit.trim}:${p.skin}`,shin),
    boot:shared('boot',boot),
  }
}
const group=(o,x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);o.add(g);return g}
const mesh=(o,g)=>{const m=new T.Mesh(g,surface);o.add(m);return m}
export function athlete(p,cache) {
  const a=parts(p,cache)
  const root=new T.Group(), hip=group(root,0,1.15,0), torso=group(hip), head=group(torso,0,1.60,.018)
  mesh(torso,a.torso);mesh(head,a.head)
  const arms=[],legs=[]
  for(const side of [-1,1]) {
    const shoulder=group(torso,side*.639,.798,0), lower=group(shoulder,0,-.262,0)
    mesh(shoulder,a.shoulder);mesh(lower,a.lowerArm)
    const thigh=group(hip,side*.268,-.065,0), shin=group(thigh,0,-.475,0), foot=group(shin,0,-.475,0)
    mesh(thigh,a.thigh);mesh(shin,a.shin);mesh(foot,a.boot)
    arms.push({shoulder,lower});legs.push({thigh,shin,foot})
  }
  return {root,hip,torso,head,arms,legs}
}
function footballGeometry() {
  // Truncating an icosahedron gives twelve pentagons and twenty hexagons.
  const source=new T.IcosahedronGeometry(1,0)
  const positions=source.getAttribute('position')
  const vertices=[], lookup=new Map(), triangles=[]
  for(let i=0;i<positions.count;i+=3) {
    const triangle=[]
    for(let k=0;k<3;k++){
      const v=new T.Vector3().fromBufferAttribute(positions,i+k)
      const key=v.toArray().map(x=>x.toFixed(5)).join(',')
      if(!lookup.has(key)){lookup.set(key,vertices.length);vertices.push(v)}
      triangle.push(lookup.get(key))
    }
    triangles.push(triangle)
  }
  source.dispose()
  const edges=vertices.map(()=>new Set())
  const coords=[], colors=[]
  const light=new T.Color(0xeee9d8), dark=new T.Color(0x30312d)
  const cut=(a,b)=>vertices[a].clone().lerp(vertices[b],1/3).setLength(.4)
  function panel(points,color) {
    const centroid=new T.Vector3()
    for(const p of points)centroid.add(p)
    centroid.multiplyScalar(1/points.length)
    const direction=centroid.clone().normalize()
    const x=points[0].clone().sub(centroid).normalize()
    const y=new T.Vector3().crossVectors(direction,x)
    const angle=v=>Math.atan2(v.clone().sub(centroid).dot(y),v.clone().sub(centroid).dot(x))
    points.sort((a,b)=>angle(a)-angle(b))
    for(let i=1;i<points.length-1;i++)for(const p of [points[0],points[i],points[i+1]]){
      coords.push(...p.toArray());colors.push(...color.toArray())
    }
  }
  for(const [a,b,c] of triangles) {
    edges[a].add(b).add(c);edges[b].add(a).add(c);edges[c].add(a).add(b)
    panel([cut(a,b),cut(b,a),cut(b,c),cut(c,b),cut(c,a),cut(a,c)],light)
  }
  edges.forEach((neighbors,a)=>panel([...neighbors].map(b=>cut(a,b)),dark))
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(coords,3))
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geometry.computeVertexNormals()
  return geometry
}
const football=footballGeometry()
export function ballMesh() {
  return new T.Mesh(football,surface)
}

import * as T from 'three'
import { athlete, ballMesh } from './athletes.js'
import { gaitDistance, pose } from './motion.js'
import { buildStadium } from './stadium.js'
import { LAB_KEY_DISTANCE, VISUAL_DEFAULTS, mountVisualEditor } from './visualEditor.js'

// The Reborn vertical span remains calibrated to the original preview lens.
const REBORN_FRAMING_ELEVATION=12
const MODEL_SCALE=.72
const BALL_SCALE=.81
const BALL_RADIUS=.4*BALL_SCALE
const clamp=T.MathUtils.clamp
const TAU=Math.PI*2
const locomotion=id=>id==='walk'||id==='run'||id==='dribble'
const setupPose=a=>{
  a.poseScratch={feet:[[0,0,0],[0,0,0]],armX:[0,0],armZ:[0,0],elbow:[0,0]}
  const joints=[a.hip,a.torso,a.head]
  for(const leg of a.legs)joints.push(leg.thigh,leg.shin,leg.foot)
  for(const arm of a.arms)joints.push(arm.shoulder,arm.lower)
  return {joints,previous:joints.map(()=>new T.Vector3()),rotations:joints.map(()=>new T.Quaternion())}
}
function shadows(count) {
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=64
  const g=canvas.getContext('2d')
  const fade=g.createRadialGradient(32,32,3,32,32,32)
  fade.addColorStop(0,'rgba(16,24,21,.63)')
  fade.addColorStop(.47,'rgba(24,29,23,.41)')
  fade.addColorStop(1,'rgba(24,29,23,0)')
  g.fillStyle=fade;g.fillRect(0,0,64,64)
  const map=new T.CanvasTexture(canvas)
  const material=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3})
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),material,count)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  return mesh
}

/** Rendering backend. Every update is driven by the Phaser match scene. */
export function createFieldSurface(gameCanvas,dimensions,players) {
  const renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance',alpha:false})
  renderer.outputColorSpace=T.SRGBColorSpace
  renderer.toneMapping=T.ACESFilmicToneMapping
  renderer.toneMappingExposure=1.12
  const layer=document.createElement('div')
  layer.dataset.p90Voxel=''
  layer.setAttribute('aria-hidden','true')
  layer.style.cssText='position:fixed;pointer-events:none;overflow:hidden;z-index:0'
  const shade=document.createElement('div')
  shade.style.cssText='position:absolute;left:0;right:0;background:linear-gradient(transparent,#102b43)'
  const canvas=renderer.domElement
  canvas.style.cssText='position:absolute;image-rendering:auto'
  layer.append(canvas,shade)
  const scene=new T.Scene()
  scene.background=new T.Color(0x849586)
  const ambient=new T.HemisphereLight(0xfff3dd,0x757f85,VISUAL_DEFAULTS.portrait.ambientIntensity)
  scene.add(ambient)
  const sun=new T.DirectionalLight(0xffe2be,VISUAL_DEFAULTS.portrait.keyIntensity)
  scene.add(sun)
  const fill=new T.DirectionalLight(0xe7f3ff,.52);fill.position.set(7,5,-12);scene.add(fill)
  const camera=new T.OrthographicCamera(-5,5,4,-4,.1,230)
  const stadium=buildStadium(scene,dimensions)
  const cache=new Map()
  const views=new Map()
  const fieldShadows=shadows(players.length+1)
  scene.add(fieldShadows)
  const stamp=new T.Object3D()
  stamp.rotation.x=-Math.PI/2
  const screen=new T.Vector3()
  const bx=dimensions.length/2,bz=dimensions.width/2
  const ball=ballMesh()
  ball.scale.setScalar(BALL_SCALE)
  scene.add(ball)
  for(const p of players){
    const art=athlete(p,cache)
    const width=p.body==='stocky'?1.09:p.body==='tall'?.94:1
    const height=p.body==='tall'?1.07:p.body==='stocky'?.96:1
    art.root.scale.set(MODEL_SCALE*width,MODEL_SCALE*height,MODEL_SCALE*width)
    scene.add(art.root)
    views.set(p.id,{art,rig:setupPose(art),phase:(p.id*.39)%1,id:'',progress:1,drawn:false,baseScale:art.root.scale.clone(),heading:p.heading})
  }
  let rect={x:0,y:0,w:1,h:1}
  let w=41,h=33,cx=0,cz=0,baseDepth=0,positioned=false,cameraDirty=true
  let portrait=true
  let groundRows=null
  let options
  let appearanceDirty=false
  const controls=new URLSearchParams(location.search).get('editor')==='1'
    ? mountVisualEditor(gameCanvas,applySettings)
    : null
  let disposed=false
  let shadowCount=0
  gameCanvas.before(layer)

  function setKeyDirection(settings) {
    const azimuth=T.MathUtils.degToRad(settings.keyAzimuth)
    const elevation=T.MathUtils.degToRad(settings.keyElevation)
    const radius=LAB_KEY_DISTANCE*Math.cos(elevation)
    sun.position.set(Math.sin(azimuth)*radius,Math.sin(elevation)*LAB_KEY_DISTANCE,Math.cos(azimuth)*radius)
  }

  function applySettings(next) {
    const previous=options
    if(next===previous)return
    options=next
    if(next.elevation!==previous?.elevation||next.zoom!==previous?.zoom||next.framing!==previous?.framing){
      fitFrustum()
      cameraDirty=true
    }
    if(next.playerScale!==previous?.playerScale){
      for(const {art,baseScale} of views.values())art.root.scale.copy(baseScale).multiplyScalar(next.playerScale/100)
    }
    ambient.intensity=next.ambientIntensity
    sun.intensity=next.keyIntensity
    if(next.keyAzimuth!==previous?.keyAzimuth||next.keyElevation!==previous?.keyElevation)setKeyDirection(next)
    fieldShadows.material.opacity=next.shadowOpacity/100
    fieldShadows.visible=next.shadowOpacity>0
    if(next.grassSaturation!==previous?.grassSaturation||next.grassLightness!==previous?.grassLightness){
      stadium.setTurfAppearance(next.grassSaturation/100,next.grassLightness/100)
    }
    appearanceDirty=true
  }

  function fitFrustum() {
    // The old Reborn framing set the ground depth independently of the horizontal field span.
    const far=groundRows?.far??rect.y+rect.h*.23
    const near=groundRows?.near??rect.y+rect.h*.90
    const verticalCentre=(far+near)/2-rect.y
    const zoom=options.zoom/100
    const defaultPitch=Math.sin(REBORN_FRAMING_ELEVATION*Math.PI/180)
    h=rect.h*dimensions.width*defaultPitch/Math.max(1,near-far)/zoom
    w=(portrait?41:62.4)/zoom
    const pitch=Math.sin(options.elevation*Math.PI/180)
    baseDepth=(rect.h/2-verticalCentre)*h/(rect.h*pitch)
    const offset=h*options.framing/100
    camera.left=-w/2;camera.right=w/2;camera.top=h/2+offset;camera.bottom=-h/2+offset
    camera.updateProjectionMatrix()
  }

  function resize(layout,view,fade,rows) {
    rect=view
    groundRows=rows
    portrait=layout.w<layout.h
    const orientation=portrait?'portrait':'landscape'
    applySettings(controls?.setOrientation(orientation)??VISUAL_DEFAULTS[orientation])
    fitFrustum()
    cameraDirty=true
    const game=gameCanvas.getBoundingClientRect()
    const sx=game.width/layout.w,sy=game.height/layout.h
    const cssW=Math.max(1,view.w*sx),cssH=Math.max(1,view.h*sy)
    const ratio=Math.min(devicePixelRatio||1,2,gameCanvas.width/Math.max(1,game.width),Math.sqrt(900_000/(cssW*cssH)))
    renderer.setPixelRatio(ratio)
    renderer.setSize(Math.round(cssW),Math.round(cssH),false)
    Object.assign(layer.style,{left:game.left+'px',top:game.top+'px',width:game.width+'px',height:game.height+'px',background:fade?'#102b43':'#1a2648'})
    Object.assign(canvas.style,{left:view.x*sx+'px',top:view.y*sy+'px',width:cssW+'px',height:cssH+'px'})
    Object.assign(shade.style,{display:fade?'block':'none',top:(view.y+view.h-fade)*sy+'px',height:fade*sy+'px'})
  }

  function cameraAt(x,y,dt) {
    const elevation=options.elevation*Math.PI/180
    const cap=Math.max(0,bx+3.5-w/2)
    const targetX=clamp(x-bx,-cap,cap)
    const centre=baseDepth
    const safeDepth=(h/2-1.2)/Math.sin(elevation)
    const nearCorrection=Math.max(0,y-bz-centre-safeDepth)
    const targetZ=centre+nearCorrection
    const blend=positioned&&!cameraDirty?1-Math.exp(-dt*4.2):1
    cx+=(targetX-cx)*blend
    cz+=(targetZ-cz)*blend
    positioned=true
    cameraDirty=false
    appearanceDirty=false
    // Identical camera and target X: the field's length is the screen's horizontal axis.
    camera.position.set(cx,Math.sin(elevation)*96,cz+Math.cos(elevation)*96)
    camera.lookAt(cx,0,cz)
    camera.updateMatrixWorld()
    shadowCount=0
  }

  function project(x,y,z,out) {
    screen.set(x-bx,z,y-bz).project(camera)
    out.x=rect.x+(screen.x+1)*rect.w/2
    out.y=rect.y+(1-screen.y)*rect.h/2
    out.s=1
    return out
  }

  function stampShadow(x,z,wide,deep) {
    stamp.position.set(x,.019,z)
    stamp.scale.set(wide,deep,1)
    stamp.updateMatrix()
    fieldShadows.setMatrixAt(shadowCount++,stamp.matrix)
  }

  function player(id,x,y,heading,clip,fraction,metres,dt,mirror) {
    const v=views.get(id)
    if(!v)return
    const {art,rig}=v
    art.root.position.set(x-bx,0,y-bz)
    screen.copy(art.root.position).project(camera)
    art.root.visible=Math.abs(screen.x)<1.09&&Math.abs(screen.y)<1.36
    if(!art.root.visible){v.drawn=false;return}
    const angle=Math.PI/2-heading
    const turn=Math.atan2(Math.sin(angle-v.heading),Math.cos(angle-v.heading))
    // Keep the actor's real heading; settle across the shortest angular arc.
    v.heading+=clamp(turn,-dt*15,dt*15)
    if(!v.drawn)v.heading=angle
    art.root.rotation.y=v.heading
    const amount=locomotion(clip)?metres/(MODEL_SCALE*gaitDistance(clip)):0
    v.phase=(v.phase+amount)%1
    if(v.id!==clip){
      v.id=clip
      v.progress=v.drawn?0:1
      for(let i=0;i<rig.joints.length;i++){
        rig.previous[i].copy(rig.joints[i].position)
        rig.rotations[i].copy(rig.joints[i].quaternion)
      }
    }
    pose(art,clip,locomotion(clip)?v.phase:fraction)
    if(clip==='save'){
      art.hip.position.x*=mirror
      art.hip.rotation.z*=mirror
    }
    if(v.progress<1){
      v.progress=Math.min(1,v.progress+dt/(locomotion(clip)||clip==='idle'?.112:.053))
      const influence=1-v.progress*v.progress*(3-2*v.progress)
      for(let i=0;i<rig.joints.length;i++){
        rig.joints[i].position.lerp(rig.previous[i],influence)
        rig.joints[i].quaternion.slerp(rig.rotations[i],influence)
      }
    }
    v.drawn=true
    const scale=options.playerScale/100
    stampShadow(x-bx,y-bz,1.58*scale,1.24*scale)
  }

  function setBall(x,y,z,roll,hidden) {
    ball.visible=!hidden
    if(hidden)return
    ball.position.set(x-bx,Math.max(0,z)+BALL_RADIUS,y-bz)
    ball.rotation.z=-roll
    stampShadow(x-bx,y-bz,Math.max(.5,1-z*.12),.84)
  }

  function render() {
    fieldShadows.count=shadowCount
    fieldShadows.instanceMatrix.needsUpdate=true
    renderer.render(scene,camera)
  }

  function dispose() {
    if(disposed)return
    disposed=true
    controls?.remove()
    layer.remove()
    const geometries=new Set(), materials=new Set()
    scene.traverse(o=>{
      if(o.geometry)geometries.add(o.geometry)
      if(o.material)materials.add(o.material)
      if(o.isInstancedMesh)o.dispose()
    })
    for(const g of geometries)g.dispose()
    for(const m of materials){m.map?.dispose();m.dispose()}
    renderer.dispose()
    renderer.forceContextLoss()
    cache.clear();views.clear();scene.clear()
  }

  function stats() {
    return {draws:renderer.info.render.calls,triangles:renderer.info.render.triangles,geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,width:canvas.width,height:canvas.height}
  }
  return {resize,cameraAt,needsFrame:()=>cameraDirty||appearanceDirty,playerScale:()=>options.playerScale/100,project,player,setBall,render,dispose,stats}
}

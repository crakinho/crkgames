export const TAU=2*Math.PI
const clamp=(v)=>Math.max(0,Math.min(1,v))
const ease=(v)=>{v=clamp(v);return v*v*(3-2*v)}
const pulse=(t,a,b,c,d)=>ease((t-a)/(b-a))*(1-ease((t-c)/(d-c)))
const L=.475
const TOE=.211

// Solve in the local sagittal plane. Counter-rotation keeps the boot level while it supports weight.
function plant(leg,hipY,z,lift=0,pitch=0) {
  const dy=hipY-.065-TOE-lift
  const extension=Math.min(Math.hypot(dy,z)/(2*L),.998)
  const bend=Math.acos(extension)
  leg.thigh.rotation.x=-Math.atan2(z,dy)-bend
  leg.shin.rotation.x=2*bend
  leg.foot.rotation.x=pitch-leg.thigh.rotation.x-leg.shin.rotation.x
}

export function gaitDistance(id) {
  return id==='walk'?.45/.64:id==='dribble'?.52/.58:.58/.54
}

function gait(id,t,feet) {
  const walk=id==='walk', dribble=id==='dribble'
  const length=walk?.45:dribble?.52:.58
  const contact=walk?.64:dribble?.58:.54
  const lift=walk?.15:dribble?.23:.33
  for(let i=0;i<2;i++) {
    const q=(t+i*.5)%1
    const foot=feet[i]
    if(q<contact){ foot[0]=length*(.5-q/contact);foot[1]=0;foot[2]=0 }
    else {
      const u=(q-contact)/(1-contact)
      foot[0]=length*(ease(u)-.5);foot[1]=lift*Math.sin(Math.PI*u);foot[2]=.20*Math.sin(TAU*u)
    }
  }
}

const setFoot=(foot,z,y,pitch)=>{foot[0]=z;foot[1]=y;foot[2]=pitch}

export function pose(a,id,t) {
  const gaiting=id==='walk'||id==='run'||id==='dribble'
  let height=1.197, lean=.035*Math.sin(t*TAU), head=.045*Math.sin(t*TAU)
  let roll=0,lateral=0
  const {feet,armX,armZ,elbow}=a.poseScratch
  feet[0][0]=.035;feet[1][0]=-.045
  feet[0][1]=feet[0][2]=feet[1][1]=feet[1][2]=0
  armX[0]=.04;armX[1]=-.05;armZ[0]=-.095;armZ[1]=.11;elbow[0]=elbow[1]=-.12
  if(gaiting) {
    const walk=id==='walk'
    gait(id,t,feet)
    height=(walk?1.167:1.125)+.022*Math.cos(t*TAU*2)
    lean=walk?.055:.18
    head=-lean*.38
    for(let i=0;i<2;i++) {
      armX[i]=(i===0?-1:1)*Math.cos(t*TAU)*(walk?.38:.74)
      elbow[i]=walk?-.29:-.83
    }
  } else if(id==='pass'||id==='shoot') {
    const kick=id==='shoot'
    const wind=pulse(t,.05,.29,.33,.47)
    const hit=pulse(t,.34,.48,.53,.77)
    const settle=pulse(t,.32,.52,.58,.89)
    height-=.07*wind+.055*settle
    lean=-.19*wind+.23*settle
    setFoot(feet[0],.14*(wind+settle),0,0)
    setFoot(feet[1],-(.43+Number(kick)*.09)*wind+(.51+Number(kick)*.16)*hit,.22*wind+(kick?.47:.22)*hit,.21*wind-.15*hit)
    armX[0]=-.58*wind+.5*settle; armX[1]=.42*wind-.59*hit
    armZ[0]-=.2*settle; armZ[1]+=.38*hit
    elbow[0]-=.38*wind;head=-.2*lean
  } else if(id==='slide') {
    const down=pulse(t,.07,.31,.57,.95)
    height-=.66*down; lean=-.91*down; roll=.11*down
    setFoot(feet[0],.48*down,.03*down,0);setFoot(feet[1],.79*down,.045*down,.08*down)
    armX[0]=.83*down;armX[1]=-.65*down;armZ[0]-=.33*down
    head=.51*down
  } else if(id==='cheer') {
    const down=pulse(t,.06,.20,.23,.33)+.75*pulse(t,.60,.68,.71,.87)
    const air=pulse(t,.27,.435,.445,.68), raise=pulse(t,.24,.41,.72,.96)
    height+=.50*air-.17*down;lean=.17*down
    setFoot(feet[0],.1*air,.58*air,0);setFoot(feet[1],-.13*air,.62*air,0)
    armX[0]=-.86*raise;armX[1]=-1.02*raise
    armZ[0]=-2.45*raise-.10;armZ[1]=2.42*raise+.10
    elbow[0]=-.67*raise;elbow[1]=-.51*raise;head=-.21*raise
  } else if(id==='save') {
    const load=pulse(t,.03,.22,.28,.39)
    const flight=pulse(t,.27,.46,.52,.69)
    const land=pulse(t,.36,.57,.64,.92)
    height+=.27*flight-.55*land-.22*load
    lateral=1.20*pulse(t,.25,.56,.64,.96);roll=-1.15*pulse(t,.31,.49,.58,.93)
    lean=.22*load;head=.23*flight
    setFoot(feet[0],.03,.35*flight,0);setFoot(feet[1],-.13,.36*flight,.18*flight)
    armX[0]=-1.55*flight-.19*load;armX[1]=-1.63*flight-.2*load
    armZ[0]=-.5*flight-.27*load;armZ[1]=2.5*flight+.33*load
    elbow[0]=-.32*land;elbow[1]=-.31*land
  }
  a.hip.position.set(lateral,height,0)
  a.hip.rotation.z=roll
  a.torso.rotation.x=lean
  a.head.rotation.x=head
  a.head.rotation.y=id==='idle'?.082*Math.sin(t*TAU):0
  for(let i=0;i<2;i++) {
    plant(a.legs[i],height,...feet[i])
    const arm=a.arms[i]
    arm.shoulder.rotation.set(armX[i],0,armZ[i])
    arm.lower.rotation.x=elbow[i]
  }
}

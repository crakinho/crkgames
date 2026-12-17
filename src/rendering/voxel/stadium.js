import * as T from 'three'
import { blocks, box } from './athletes.js'

function plane(w,d,color,x,y,z,parent) {
  const m=new T.Mesh(new T.PlaneGeometry(w,d),new T.MeshLambertMaterial({color}))
  m.rotation.x=-Math.PI/2
  m.position.set(x,y,z);parent.add(m);return m
}
const matte=new T.MeshStandardMaterial({vertexColors:true,roughness:.92})
function pieces(list,parent) {
  const m=new T.Mesh(blocks(list,false),matte)
  parent.add(m);return m
}

export function buildStadium(field, dimensions) {
  const {length:W,width:D,goalHeight:GH,goalWidth:GW,goalDepth:GD}=dimensions
  const halfW=W/2, halfD=D/2, goalHalf=GW/2
  const surroundColor=0x4c7543
  const stripeColors=[0x609647,0x518841]
  const surround=plane(W+45,D+43,surroundColor,0,-.027,0,field)
  const turf=[]
  for(let i=0;i<14;i++) turf.push(box(-halfW+(i+.5)*W/14,-.008,0,W/14,.016,D,stripeColors[i%2]))
  const grass=pieces(turf,field).geometry.getAttribute('color')
  const lines=[]
  const line=(x,z,w,d)=>lines.push(box(x,.009,z,w,.009,d,0xf2edcf))
  line(0,-halfD,W,.15);line(0,halfD,W,.15);line(-halfW,0,.15,D);line(halfW,0,.15,D);line(0,0,.13,D)
  for(const sign of [-1,1]) {
    for(const [depth,half] of [[dimensions.penaltyDepth,dimensions.penaltyWidth/2],[dimensions.goalAreaDepth,dimensions.goalAreaWidth/2]]) {
      line(sign*(halfW-depth),0,.14,half*2)
      line(sign*(halfW-depth/2),-half,depth,.14)
      line(sign*(halfW-depth/2),half,depth,.14)
    }
    line(sign*(halfW-dimensions.penaltySpot),0,.27,.27)
  }
  line(0,0,.28,.28);pieces(lines,field)
  const circle=new T.Mesh(new T.RingGeometry(dimensions.centerRadius-.08,dimensions.centerRadius+.08,52),new T.MeshBasicMaterial({color:0xf2edcf}))
  circle.rotation.x=-Math.PI/2;circle.position.y=.017;field.add(circle)
  const stadium=[]
  for(const sign of [-1,1]) {
    const gx=sign*halfW
    for(const z of [-goalHalf,goalHalf]) {
      stadium.push(box(gx,GH/2,z,.15,GH,.16,0xf1ebda),box(gx+sign*GD,GH/2,z,.11,GH,.11,0xb5c5ab))
      for(let y=.28;y<GH;y+=.25) stadium.push(box(gx+sign*GD/2,y,z,GD,.022,.025,0xb3c4a8))
    }
    stadium.push(box(gx,GH,0,.15,.16,GW,0xf1ebda),box(gx+sign*GD,GH,0,.11,.09,GW,0xcbd4b9))
    for(let z=-goalHalf;z<=goalHalf;z+=.28) stadium.push(box(gx+sign*GD,GH/2,z,.024,GH,.023,0xb7c8ae),box(gx+sign*GD/2,GH,z,GD,.026,.021,0xbac7ad))
  }
  const stand=[0x465e57,0x52645b,0x576c62,0x617369]
  for(let i=0;i<4;i++) {
   const y=.41+i*.52,z=-halfD-5-i*1.13
   stadium.push(box(0,y-.24,z,W+29,.52,1.3,stand[i]))
   for(let k=0;k<138;k++) {
     const x=(k-68.5)*.79
     const v=(k*73+i*59)%17
     if(v<4 || k%24===0)continue
     const color=[0x829785,0x9d8e73,0x718a93,0x8f877c,0x72816c][v%5]
     stadium.push(box(x,y+.20+(v%3)*.04,z,.37,.4,.41,color),box(x,y+.49+(v%3)*.04,z,.28,.23,.29,color))
   }
  }
  for(let i=-9;i<=9;i++){
   const x=i*7.54
   stadium.push(box(x,.39,-halfD-2.7,7.3,.75,.24,i%2?0x456b62:0x607d66),box(x,.62,-halfD-2.54,2.55,.092,.08,0xa6b29c))
  }
  pieces(stadium,field)

  const tint=new T.Color()
  const hsl={h:0,s:0,l:0}
  const verticesPerStripe=grass.count/turf.length
  function adjust(color, saturation, lightness) {
    tint.setHex(color)
    if(saturation!==1||lightness!==1){
      tint.getHSL(hsl,T.SRGBColorSpace)
      tint.setHSL(hsl.h,Math.min(1,hsl.s*saturation),Math.min(1,hsl.l*lightness),T.SRGBColorSpace)
    }
    return tint
  }
  return {
    setTurfAppearance(saturation,lightness) {
      surround.material.color.copy(adjust(surroundColor,saturation,lightness))
      for(let i=0;i<turf.length;i++){
        const color=adjust(stripeColors[i%2],saturation,lightness)
        const start=i*verticesPerStripe
        for(let v=start;v<start+verticesPerStripe;v++)grass.setXYZ(v,color.r,color.g,color.b)
      }
      grass.needsUpdate=true
    },
  }
}

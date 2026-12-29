import {tagilCourse} from './tagil.js'
import {start50,landing50} from './k50.js'
import {historicForest,woodland} from './woodland.js'
import * as T from 'three'
import {smallHill,snowTrack,approachStairs,trainingLanding,halfTrack,clubhouse} from './training.js'
import {historicHill,ridgeTower} from './retro.js'
import {complex,channelDepth} from './terrain.js'
import {valleyHeight,stairZ} from './valley.js'
import {buildValley} from './landmarks.js'

const V = (x,y,z)=>new T.Vector3(x,y,z)
const steel=0x94a9bb

// Batch the many beams, boards and rails into a single draw call.
class Beams {
  parts=[]
  offset=V(0,0,0)
  box(color,x,y,z,w,h,d,angle=0) {
    const matrix=new T.Matrix4().makeRotationZ(angle)
    matrix.scale(V(w,h,d))
    matrix.setPosition(x+this.offset.x,y+this.offset.y,z+this.offset.z)
    this.parts.push([matrix,new T.Color(color)])
  }
  beam(color,x1,y1,x2,y2,z,h,d=h) {
    this.box(color,(x1+x2)/2,(y1+y2)/2,z,Math.hypot(x2-x1,y2-y1)+.007,h,d,Math.atan2(y2-y1,x2-x1))
  }
  rail(color,x,y,z,x2,y2,z2,h,w=h) {
    // Follow the flare of the landing boards without gaps at the posts.
    const delta=V(x2-x,y2-y,z2-z)
    const matrix=new T.Matrix4().makeRotationY(-Math.atan2(delta.z,delta.x))
    matrix.multiply(new T.Matrix4().makeRotationZ(Math.atan2(delta.y,Math.hypot(delta.x,delta.z))))
    matrix.scale(V(delta.length()+.01,h,w))
    matrix.setPosition((x+x2)/2+this.offset.x,(y+y2)/2+this.offset.y,(z+z2)/2+this.offset.z)
    this.parts.push([matrix,new T.Color(color)])
  }
  finish(group,geometry=new T.BoxGeometry(),shadows=true) {
    const mesh=new T.InstancedMesh(geometry,new T.MeshLambertMaterial(),this.parts.length)
    this.parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.castShadow=shadows
    mesh.receiveShadow=true
    group.add(mesh)
  }
}

function label(group,text,x,y,z,w,h,background='#113765',front=false) {
  const canvas=document.createElement('canvas')
  canvas.width=512
  canvas.height=Math.round(512*h/w)
  const ctx=canvas.getContext('2d')
  ctx.fillStyle=background
  ctx.fillRect(0,0,canvas.width,canvas.height)
  ctx.fillStyle='white'
  ctx.font='italic 900 '+canvas.height*.72+'px sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  ctx.fillText(text,256,canvas.height*.55,460)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,side:T.DoubleSide}))
  mesh.position.set(x,y,z)
  mesh.rotation.y=front?Math.PI/2:-Math.PI/2
  group.add(mesh)
}

export function course(h) {
  if(h.tagil)return tagilCourse(h,Beams,label)
  let seed=h.retro?151:91
  const random=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const group=new T.Group(), b=new Beams()
  const site=complex(h)
  const {lanes,slopes,height:terrain,origin,finish}=site
  group.position.set(-origin.x,-origin.y,-origin.z)
  group.userData.site=site
  const vertices=[],colors=[],indices=[]
  const start=h.retro?-115:-94
  // Sample the shoulders just outside each track, including snow piled
  // against the boards. Keep the actual groove and landing profiles clear.
  const xs=new Set(), lateral=new Set()
  for(let x=start;x<=finish+40;x++)xs.add(x)
  for(let z=-76;z<=76;z++)lateral.add(z)
  for(const slope of slopes)xs.add(slope.x-.015)
  if(!h.retro)for(const {x,z,h} of lanes){
    for(let d=.5;d<h.length+2;d+=1)xs.add(x-d)
    const w=halfTrack(h)
    for(const s of [-1,1]) for(const d of [w,w+.09,w+.26,w+.52,w+.82])
      lateral.add(z+s*d)
  }
  // Wide apron around the site, beyond the tree line.
  for(let d=4;d<=100;d+=4){
    lateral.add(76+d)
    lateral.add(-76-d)
    xs.add(start-d)
    xs.add(finish+40+d)
  }
  if(!h.retro){
    // Keep metre resolution around the ski tracks, coarser rings out
    // towards the town. Sample both verges where the grade changes.
    for(let d=108;d<1200;d+=d<400?8:24){
      lateral.add(-76-d)
      xs.add(start-d)
      xs.add(finish+40+d)
    }
    for(let z=-216;z<=-163;z++)lateral.add(z)
  }
  const rows=[...xs].sort((a,b)=>a-b),zs=[...lateral].sort((a,b)=>a-b)
  const cols=zs.length
  for(const x of rows) for(const z of zs) {
    const i=vertices.length/3
    const beyond=Math.max(x-finish-40,start-x)
    const valley=!h.retro && (z<=-164 || beyond>=84)
    let y=valley?valleyHeight(x,z):terrain(x,z)
    let shade=0
    if(!h.retro && !valley){
      let rough=1
      for(const lane of lanes){
        const d=lane.x-x
        if(d<=0 || d>lane.h.length+1.5)continue
        const w=halfTrack(lane.h)
        const edge=Math.abs(z-lane.z)-w
        if(lane.h.k===50){
          const cut=channelDepth(lane.h,d)
          shade+=.12*cut*Math.exp(-((edge-1.6)**2)/1.45)
          continue
        }
        if(edge<0 || edge>.82)continue
        const bank=Math.exp(-((edge-.27)**2)/.068)
        y+=(.21+.068*Math.sin(x*2+z)+.035*Math.cos(8*z-x))*bank
        shade+=.17*bank
      }
      for(const l of slopes){
        const d=x-l.x
        const outside=Math.abs(z-l.z)-l.width(d)
        if(d>=-l.lanes.at(-1).h.length-2 && d<l.h.flatX+5){
          rough=Math.min(rough,T.MathUtils.smoothstep(outside,0,2.4))
          if(d>=0)shade+=.084*Math.exp(-(outside**2)/.33)
        }
      }
      // Keep loose snow off the level clearing and the cut steps.
      rough*=1-T.MathUtils.smoothstep(x,37,48)
      rough*=1-T.MathUtils.smoothstep(-z,36,41)
      y+=rough*(.14*Math.sin(z*.79+x*.42)+.09*Math.sin(x*1.37-z*.84)+.042*(random()-.5))
      shade+=rough*(.04+random()*.06)
      y=T.MathUtils.lerp(y,valleyHeight(x,z),T.MathUtils.smoothstep(beyond,0,84))
    }else if(h.retro){
      for(const lane of lanes){
        const along=lane.along(x,z)
        const across=Math.abs(lane.across(x,z))
        const outside=across-lane.width(along)
        if(along>=0 && along<lane.h.bottomX)shade+=.115*Math.exp(-(outside**2)/.54)
        if(along<0 && along>=-lane.h.length)shade+=.155*Math.exp(-(across**2)/4.3)
      }
    }
    // Fall away softly beyond the forest instead of an exposed rectangular rim.
    const border=h.retro?Math.max(Math.abs(z)-76,beyond):Math.max(z-76,beyond-1080,-z-1160)
    y-=27*T.MathUtils.smoothstep(border,0,100)
    vertices.push(x,y,z)
    if(valley)shade+=.04+.026*Math.sin(x*.17+z*.08)+.013*Math.sin(x*.36-z*.39)
    const lum=1-random()*(h.retro?.048:.017)-shade
    colors.push(.82*lum,.913*lum,lum)
    if(h.retro){
      // Dissolve the distant rim into the panorama behind the tree line.
      const border=Math.max(Math.abs(z)-62,x-finish, start-x)
      colors.push(1-T.MathUtils.smoothstep(border,0,47))
    }else{
      const end=T.MathUtils.lerp(200,900,T.MathUtils.smoothstep(-z,0,110))
      const rim=Math.max(z-55,(beyond-end)*.4,(-z-930)*.4)
      colors.push(1-T.MathUtils.smoothstep(rim,0,100))
    }
    if(z<zs.at(-1) && x<rows.at(-1)) indices.push(i,i+1,i+cols,i+cols,i+1,i+cols+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material=new T.MeshLambertMaterial({vertexColors:true,transparent:true})
  {
    // Grain of the packed snow. Mipmaps keep distant landings stable.
    const side=256, pixels=new Uint8Array(side*side*4)
    for(let i=0;i<pixels.length;i+=4){
      const value=226+Math.floor(random()*30)
      pixels.set([value,value,value,255],i)
    }
    const map=new T.DataTexture(pixels,side,side)
    map.wrapS=map.wrapT=T.RepeatWrapping
    map.generateMipmaps=true
    map.minFilter=T.LinearMipmapLinearFilter
    map.magFilter=T.LinearFilter
    map.needsUpdate=true
    material.map=map
    const uv=new T.BufferAttribute(new Float32Array(vertices.length/3*2),2)
    for(let i=0;i<uv.count;i++)uv.setXY(i,vertices[3*i]/8,vertices[3*i+2]/8)
    geo.setAttribute('uv',uv)
  }
  const floor=new T.Mesh(geo,material)
  floor.renderOrder=-1
  floor.receiveShadow=true
  group.add(floor)
  if(h.retro){
    for(const lane of lanes){
      const local=new T.Group(),frame=new Beams(),pipes=new Beams()
      local.name='K'+lane.h.k
      local.position.set(lane.x,lane.y,lane.z)
      local.rotation.y=-lane.heading
      historicHill(frame,pipes,local,lane)
      frame.finish(local)
      pipes.finish(local,new T.CylinderGeometry(.5,.5,1,8).rotateZ(Math.PI/2))
      group.add(local)
    }
    ridgeTower(b,site)
    historicForest(group,terrain,random,site,b)
    b.finish(group)
    const aligned=new T.Group()
    aligned.rotation.y=origin.heading
    aligned.userData.site=site
    aligned.add(group)
    return aligned
  }
  for(const lane of lanes) {
    const {x,y,z}=lane
    b.offset.set(x,y,z)
    if(lane.h.k===10) {
      smallHill(b,lane.h,(n,dx,dy,dz)=>label(group,n,x+dx,y+dy,z+dz,.47,.21,'#486584',true))
    } else if(lane.h.k===50){
      start50(b,group,lane.h)
    } else snowTrack(b,lane.h)
  }
  b.offset.set(0,0,0)
  for(const slope of slopes) {
    if(slope.h.k===50)landing50(b,group,slope,terrain)
    else trainingLanding(b,group,slope,terrain)
  }
  approachStairs(b,lanes[0],lanes[1],terrain)
  hillsideSteps(b,terrain)
  finishArea(b,group,site)
  woodland(group,terrain,random,b,lanes.at(-1).z)
  b.finish(group)
  const valley=new Beams()
  buildValley(group,valley,terrain)
  valley.finish(group,new T.BoxGeometry(),false)
  return group
}

// A narrow flight along the outer corner above Maidan.
function hillsideSteps(b,height){
  const count=280
  const point=i=>{
    const t=i/count,x=-52+86*t,z=stairZ(x)
    return [x,height(x,z)+.12,z]
  }
  for(let i=0;i<count;i++){
    const [x,y,z]=point(i),[u,,v]=point(i+1)
    b.rail(0x877967,x,y-.16,z,u,y-.16,v,.32,1.22)
    if(i%5===0){
      const [a,c,d]=point(i+5)
      b.box(steel,x-.37,y+.41,z-.43,.052,.96,.052)
      b.rail(0x65717a,x-.37,y+.89,z-.43,a-.37,c+.89,d-.43,.058)
    }
  }
}

function finishArea(b,group,{apron,height}) {
  b.offset.set(apron.x,apron.y,apron.z)
  clubhouse(b,apron)
  b.offset.set(0,0,0)
  const x=53
  for(const z of [16.5,-8.5]) {
    const y=height(x,z)
    b.box(steel,x,y+3.45,z,.109,6.9,.109)
    for(const s of [-1,1]) {
      b.rail(steel,x,y+6.68,z,x+s*.4,y+7.36,z+s*.72,.069)
      b.box(0x616d77,x+s*.4,y+7.37,z+s*.72,.53,.14,.32,s*.46)
    }
  }
}

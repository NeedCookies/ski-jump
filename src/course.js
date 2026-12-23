import {start50,landing50} from './k50.js'
import {woodland} from './woodland.js'
import * as T from 'three'
import {smallHill,snowTrack,trainingLanding,halfTrack,clubhouse} from './training.js'
import {complex,channelDepth} from './terrain.js'

const V = (x,y,z)=>new T.Vector3(x,y,z)
const white=0xeaf5ff, blue=0x185599, navy=0x223957, red=0xe73924
const steel=0x94a9bb, wood=0x855640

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
  finish(group) {
    const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshLambertMaterial(),this.parts.length)
    this.parts.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c)})
    mesh.castShadow=mesh.receiveShadow=true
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

function inrun(b,h,z,terrain) {
  const top = -h.length
  const height=x=>h.inrun(x)
  const main=0x743c32
  const metal=0x593d36
  // Steel trestles run from the lip to the start platform on the two large hills.
  const raised=h.length
  if(raised) {
    const sections=Math.ceil(raised/3)
    const stations=[top-3.1,...Array.from({length:sections+1},(_,i)=>top+i*raised/sections)]
    for(let i=0;i<stations.length;i++) {
      const c=stations[i], cap=height(Math.max(c,top))-.23
      const floor=terrain(c,z)-.1
      if(cap<=floor) continue
      const levels=Math.ceil((cap-floor)/3.3)
      for(const s of [-1,1]) {
        const t=z+s*.94
        b.beam(metal,c,floor,c,cap,t,.17)
        if(!i) continue
        const a=stations[i-1], base=terrain(a,z)-.1, high=height(Math.max(top,a))-.25
        for(let l=0;l<levels;l++) {
          const left=base+(high-base)*l/levels,right=floor+(cap-floor)*l/levels
          b.beam(metal,a,left,c,right,t,.1)
          b.beam(metal,a,left,c,right+(cap-floor)/levels,t,.095)
          b.beam(metal,c,right,a,left+(high-base)/levels,t,.095)
        }
      }
      for(let l=1;l<=levels;l++) b.box(metal,c,floor+(cap-floor)*l/levels,z,.15,.13,2.1)
    }
  }
  const count=Math.ceil(h.length/.36)
  for(let i=0;i<count;i++) {
    const a=top*i/count, c=top*(i+1)/count
    const strip=(color,y,z0,depth,width) => b.beam(color,a,height(a)+y,c,height(c)+y,z+z0,depth,width)
    if(raised && c<top+raised) strip(main,-.245,0,.32,2.4)
    strip(white,-.066,0,.112,2.34)
    for(const s of [-1,1]) {
      strip(0x719aba,.004,.17*s,.012,.16)
      strip(0xc5e1f7,.009,.17*s,.012,.116)
      strip(0x6291bb,.004,.82*s,.009,.035)
      strip(i<Math.max(1,count*.08)?red:main,.13,1.14*s,.31,.095)
      strip(white,.33,1.14*s,.066,.132)
      strip(wood,.26,1.085*s,.045,.02)
      if(i%4===0) b.box(metal,a,height(a)-.1,z+s*1.22,.095,.85,.095)
    }
  }
  const y=height(top)
  b.box(main,top-1.6,y-.17,z,3.3,.33,3.9)
  b.box(white,top-1.6,y+.02,z,3.3,.08,3.9)
  b.box(wood,top-.36,y+.55,z,.27,.11,2.2)
  for(const s of [-1,1]) b.box(metal,top-.36,y+.28,z+s, .09,.55,.09)
}

function historicForest(group,terrain,random,site,b) {
  // Irregular alternating boughs and snow caps. Reuse a single tree mesh.
  const positions=[], colors=[]
  function triangle(a,b,c,color) {
    positions.push(...a,...b,...c)
    const rgb=new T.Color(color).multiplyScalar(.78+random()*.32).toArray()
    colors.push(...rgb,...rgb,...rgb)
  }
  for(let layer=0;layer<9;layer++) {
    const f=layer/9, radius=.18*(1-f*.84), y=.12+f*.88
    const branches=16
    const ring=[]
    for(let i=0;i<branches;i++) {
      const a=i/branches*2*Math.PI+layer*2.7
      const r=radius*(i%2?.59:.92+random()*.24)
      ring.push([r*Math.cos(a),y+random()*.043+(i%2?.047:0),r*Math.sin(a)])
    }
    const peak=[0,Math.min(1.02,y+.33-f*.17),0]
    for(let i=0;i<branches;i++) {
      const a=ring[i], b=ring[(i+1)%branches]
      triangle(peak,b,a,0x214458)
      const cap=p=>[p[0]*.91,p[1]+.049,p[2]*.91]
      triangle([0,peak[1]+.02,0],cap(b),cap(a),0xd4e1ed)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const trees=new T.InstancedMesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),800)
  let count=0
  function plant(x,z,size) {
    const mat=new T.Matrix4().makeRotationY(random()*6.28)
    mat.scale(V(size,size,size))
    const y=terrain(x,z)
    mat.setPosition(x,y+size*.06,z)
    b.box(0x47372e,x,y+.07*size,z,size*.025,.42*size,size*.025)
    trees.setMatrixAt(count++,mat)
  }
  for(let i=0;i<550;i++) {
    const x=-94+random()*(site.finish+123)
    const z=(random()-.5)*140
    if(x>site.finish-23 && Math.abs(z)<32) continue
    if(site.slopes.some(l=>Math.abs(l.z-z)<l.half+2.6 && x>l.x-l.lanes.at(-1).h.length-6)) continue
    if(x>10 && x<38 && z>7 && z<24) continue
    plant(x,z,5+random()*10)
  }
  trees.count=count
  trees.castShadow=trees.receiveShadow=true
  group.add(trees)
}

export function course(h) {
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
  if(!h.retro){
    // Wide apron around the site, beyond the tree line.
    for(let d=4;d<=100;d+=4){
      lateral.add(76+d)
      lateral.add(-76-d)
      xs.add(start-d)
      xs.add(finish+40+d)
    }
  }
  const rows=[...xs].sort((a,b)=>a-b),zs=[...lateral].sort((a,b)=>a-b)
  const cols=zs.length
  for(const x of rows) for(const z of zs) {
    const i=vertices.length/3
    let y=terrain(x,z)
    let shade=0
    if(!h.retro){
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
      y+=rough*(.14*Math.sin(z*.79+x*.42)+.09*Math.sin(x*1.37-z*.84)+.042*(random()-.5))
      shade+=rough*(.04+random()*.06)
      // Fall away softly beyond the forest instead of an exposed rectangular rim.
      y-=27*T.MathUtils.smoothstep(Math.max(Math.abs(z)-76,x-finish-40,start-x),0,100)
    }
    vertices.push(x,y,z)
    const lum=1-random()*(h.retro?.048:.017)-shade
    colors.push(.82*lum,.913*lum,lum)
    if(z<zs.at(-1) && x<rows.at(-1)) indices.push(i,i+1,i+cols,i+cols,i+1,i+cols+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const material=new T.MeshLambertMaterial({vertexColors:true})
  if(!h.retro){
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
  floor.receiveShadow=true
  group.add(floor)
  for(const lane of lanes) {
    const {x,y,z}=lane
    b.offset.set(x,y,z)
    if(lane.h.k===10) {
      smallHill(b,lane.h,(n,dx,dy,dz)=>label(group,n,x+dx,y+dy,z+dz,.47,.21,'#486584',true))
    } else if(lane.h.k===50){
      start50(b,group,lane.h)
    } else if(!lane.h.retro){
      snowTrack(b,lane.h)
    } else {
      inrun(b,lane.h,0,(dx,dz)=>terrain(x+dx,z+dz)-y)
    }
  }
  b.offset.set(0,0,0)
  for(const slope of slopes) {
    if(slope.h.k===50)landing50(b,group,slope,terrain)
    else if(!h.retro)trainingLanding(b,group,slope,terrain)
    else landingArea(b,group,slope,finish)
  }
  finishArea(b,group,site)
  if(h.retro)historicForest(group,terrain,random,site,b)
  else woodland(group,terrain,random,b,lanes.at(-1).z)
  b.finish(group)
  return group
}

function landingArea(b,group,slope,finish) {
  const {x:lip,z:center,half,h,y:level}=slope
  const surface=x=>level+h.ground(x)
  const end=Math.min(finish-lip-5,Math.round(h.landingScale*1.45)+5)
  for(const s of [-1,1]) {
    const z=center+s*half
    for(let x=0;x<end;x++) {
      const a=surface(x),c=surface(x+1),px=lip+x
      const high=.68
      b.beam(wood,px,a+high/2,px+1,c+high/2,z,high,.07)
      b.beam(white,px,a+high,px+1,c+high,z,.044,.09)
      if(x%2===0) b.box(wood,px,a+high/2,z,.085,high+.11,.085)
    }
  }
  for(let m=1;m<=h.landingScale*1.36;m++) {
    const x=h.atDistance(m), y=surface(x), major=m%5===0
    const kPoint=slope.lanes.some(l=>l.h.k===m)
    const color=kPoint?red:blue
    const angle=Math.atan(h.grade(x))
    if(kPoint) b.box(color,lip+x,y+.026,center,.095,.014,2*half,angle)
    for(const s of [-1,1]) {
      const z=center+(half-.28)*s
      b.box(color,lip+x,y+.023,z,.046,.017,major?.55:.28,angle)
      if(major) label(group,String(m),lip+x,y+.24,z,.48,.31,kPoint?'#bf3b27':'#385172')
    }
  }
}

function finishArea(b,group,{origin,finish,apron,height}) {
  if(origin.h.retro) {
    b.box(navy,finish,2.25,0,5,4.5,23)
    b.box(white,finish,4.57,0,6,.35,24)
    for(let i=-6;i<=6;i++) b.box(0x83a9bf,finish-2.52,3,i*1.7,.1,1.45,1.49)
    label(group,'АЛЬМЕТЬЕВСК',finish-2.59,1.35,0,12,1.7)
    return
  }
  b.offset.set(apron.x,apron.y,apron.z)
  clubhouse(b,0,0)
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

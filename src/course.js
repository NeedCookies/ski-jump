import * as T from 'three'
import {smallHill} from './training.js'
import {complex} from './terrain.js'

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
  const main=h.retro?0x743c32:h.k===10?wood:h.k===20?0x779084:0xa7b3b9
  const metal=h.retro?0x593d36:steel
  // Steel trestles run from the lip to the start platform on the two large hills.
  const raised=h.retro?h.length:h.k===50?5:0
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
      strip(h.retro?wood:0xff5523,.26,1.085*s,.045,.02)
      if(i%4===0) b.box(metal,a,height(a)-.1,z+s*1.22,.095,.85,.095)
    }
  }
  const y=height(top)
  b.box(main,top-1.6,y-.17,z,3.3,.33,3.9)
  b.box(white,top-1.6,y+.02,z,3.3,.08,3.9)
  b.box(wood,top-.36,y+.55,z,.27,.11,2.2)
  for(const s of [-1,1]) b.box(metal,top-.36,y+.28,z+s, .09,.55,.09)
  if(h.k===50) {
    // Open-sided start shelter, with an unobstructed view along the track.
    for(const side of [-1,1]) {
      for(const x of [top-.14,top-3]) b.box(white,x,y+1.23,z+side*1.65,.13,2.4,.13)
      for(let i=0;i<20;i++) {
        const d=(i+.5)*.11
        b.box(white,top-1.6,y+3.32-d*.49,z+side*d,3.8,.14,.12)
      }
    }
  }
  // Access steps cut into the snow beside the track.
  if(!h.retro) for(let d=.16;d<h.length;d+=.32) {
    const level=terrain(-d,z-1.77)
    b.box(wood,-d,level+.035,z-1.77,.33,.15,.92)
    b.box(white,-d,level+.12,z-1.77,.31,.025,.91)
  }

}

function forest(group,terrain,random,site,b) {
  // Irregular alternating boughs and snow caps. Reuse a single tree mesh.
  const positions=[], colors=[]
  const retro=site.origin.h.retro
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
      triangle(peak,b,a,retro?0x214458:0x203b2e)
      const cap=p=>[p[0]*.91,p[1]+.049,p[2]*.91]
      triangle([0,peak[1]+.02,0],cap(b),cap(a),retro || i%6===0?0xd4e1ed:0x364d39)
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
    const x=(retro?-94:-68)+random()*(site.finish+(retro?123:94))
    const z=(random()-.5)*140
    // Open training slopes with a dense pine fringe and sparse saplings uphill.
    if(x>site.finish-23 && Math.abs(z)<32) continue
    if(site.slopes.some(l=>Math.abs(l.z-z)<l.half+2.6 && x>l.x-l.lanes.at(-1).h.length-6)) continue
    if(x>10 && x<38 && z>7 && z<24) continue
    const sparse=!retro && z>6 && Math.abs(z)<45
    const size=sparse?1.45+random()*3.5:5+random()*10
    plant(x,z,size)
  }
  if(!retro) {
    for(let i=0;i<38;i++) {
      const x=-30+i*1.72
      plant(x,-9.6+random()*1.3,3.8+random()*5)
      if(i%2===0) plant(x,9.3+random()*.7,2.1+random()*3.5)
    }
    for(let i=0;i<34;i++) plant(-12+random()*40,23.5+random()*11,1.3+random()*3.8)
    for(let i=0;i<82;i++) plant(site.finish+12+random()*18,random()*88-44,5+random()*13)
    for(let i=0;i<14;i++) plant(3+random()*6,18+random()*4,1.4+random()*2.2)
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
  const start=h.retro?-115:-77
  // Two rows at the edge form a nearly vertical snow face below the table.
  const rows=[]
  for(let x=start;x<=finish+40;x++) {
    if(slopes.some(l=>l.x===x)) rows.push(x-.015)
    rows.push(x)
  }
  const zs=Array.from({length:153},(_,i)=>i-76)
  if(!h.retro) {
    for(const sign of [-1,1]) for(const dz of [.74,.8,.93,1.08,1.32,1.68]) zs.push(16+sign*dz)
    zs.sort((a,b)=>a-b)
  }
  const cols=zs.length
  for(const x of rows) for(const z of zs) {
    const i=vertices.length/3
    let y=terrain(x,z)
    if(!h.retro && x<18 && x>5.5) {
      const d=Math.abs(z-16)
      const crest=z>16?1.34:1.04
      if(d>.74 && d<2.1) y+=(.19+.07*Math.sin(x*2+z)) * Math.exp(-((d-crest)**2)/.095)
    }
    vertices.push(x,y,z)
    const lum=1-random()*.048
    colors.push(.82*lum,.913*lum,lum)
    if(z<76 && x+1<=finish+40) indices.push(i,i+1,i+cols,i+cols,i+1,i+cols+1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const floor=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true}))
  floor.receiveShadow=true
  group.add(floor)
  for(const lane of lanes) {
    const {x,y,z}=lane
    b.offset.set(x,y,z)
    if(lane.h.k===10) {
      smallHill(b,lane.h,(n,dx,dy,dz)=>label(group,n,x+dx,y+dy,z+dz,.47,.21,'#486584',true))
    } else {
      inrun(b,lane.h,0,(dx,dz)=>terrain(x+dx,z+dz)-y)
    }
  }
  b.offset.set(0,0,0)
  for(const slope of slopes) landingArea(b,group,slope,finish)
  finishArea(b,group,h.retro,finish)
  forest(group,terrain,random,site,b)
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
      const high=h.retro?.68:.36
      b.beam(h.retro?wood:0x96948a,px,a+high/2,px+1,c+high/2,z,high,.07)
      b.beam(white,px,a+high,px+1,c+high,z,.044,.09)
      if(x%2===0) b.box(wood,px,a+high/2,z,.085,high+.11,.085)
      if(h.k===10 && s<0) {
        b.box(0x655042,px,a+.32,z-.96,.085,1.14,.085)
        b.beam(wood,px,a+.85,px+1,c+.85,z-.96,.078)
      }
    }
    if(h.k===10 && s<0) for(let x=0;x<end-1;x+=.32) {
      b.box(wood,lip+x,surface(x)+.04,z-.54,.32,.115,.82)
      b.box(white,lip+x-.05,surface(x)+.104,z-.54,.19,.026,.81)
    }
  }
  // A single set of side boards and marks for both K points on the shared slope.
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

function finishArea(b,group,retro,finish) {
  if(retro) {
    b.box(navy,finish,2.25,0,5,4.5,23)
    b.box(white,finish,4.57,0,6,.35,24)
    for(let i=-6;i<=6;i++) b.box(0x83a9bf,finish-2.52,3,i*1.7,.1,1.45,1.49)
    label(group,'АЛЬМЕТЬЕВСК',finish-2.59,1.35,0,12,1.7)
    return
  }
  // Green clubhouse and forked light poles on the flat outrun.
  const x=56
  b.box(0x175044,x,1.59,25,7.3,3.18,7.2)
  b.box(white,x,3.28,25,7.8,.22,7.8)
  b.box(0x843d2e,x-3.68,1.04,26.6,.08,2.08,1.15)
  for(const z of [22.8,24.5]) b.box(0x7896a4,x-3.69,1.78,z,.09,1.13,1.28)
  for(const z of [9,-9]) {
    b.box(steel,x-3,3.45,z,.109,6.9,.109)
    for(const s of [-1,1]) {
      b.beam(steel,x-3,6.68,x-3+s*.89,7.36,z,.069)
      b.box(0x616d77,x-3+s*.93,7.37,z,.53,.14,.23,s*.46)
    }
  }
}

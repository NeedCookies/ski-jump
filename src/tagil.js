import * as T from 'three'
import {Hill,clamp,smooth} from './physics.js'
import {tagilHills} from './tagilProfile.js'
import {numbers} from './metres.js'
import {pine} from './woodland.js'

const white=0xe6edf3,ice=0xddeefd,steel=0x9caebd,shadow=0x536980,blue=0x175285,
  red=0xcc3339,glass=0x2a5068,cream=0xe5cf97
const sides=[-1,1]
const mix=T.MathUtils.lerp

// +X down the hill. From the outrun, the smallest jump is on the left (+Z).
export function tagilSite(selected){
  const lanes=tagilHills.map((k,i)=>{
    const h=k===selected.k?selected:new Hill(k,'tagil')
    const width=d=>d<=h.n?2.45+(h.width/2-2.45)*clamp(d/h.n):
      mix(h.width/2,h.finishWidth/2,clamp((d-h.n)/(h.bottomX-h.n)))
    const lane={x:156-h.bottomX,y:h.total,z:[48,32,1,-42][i],h,width}
    lane.floor=d=>{
      if(d>=0)return h.ground(d)-.29-(k>40?3.7:1.2)*(1-smooth(d/(k*.48)))
      const u=clamp(-d/h.fullLength)
      const clearance=k<90?1.55+(k===40?6.6:13.6)*u**2:
        2.3+2*smooth(u/.5)+(k===90?24:29)*smooth((u-.39)/.61)
      return h.inrun(-u*h.fullLength)-clearance-(h.drop+.29+(k>40?3.7:1.2)-(k<90?1.55:2.3))*(1-smooth(u/.27))
    }
    return lane
  })
  const origin=lanes.find(l=>l.h===selected)
  function height(x,z){
    let last
    for(const lane of lanes){
      const d=x-lane.x,edge=Math.max(4,lane.width(d)+1.4)
      const y=lane.y+lane.floor(d)
      if(z>lane.z+edge){
        if(!last)return y+Math.min(14,(z-lane.z-edge)*.26)
        return mix(y,last.y,smooth((z-lane.z-edge)/(last.z-lane.z-edge)))
      }
      if(z>=lane.z-edge)return y
      last={y,z:lane.z-edge}
    }
    return last.y+Math.min(18,(last.z-z)*.23)
  }
  return {lanes,origin,height,finish:265}
}

function terrain(group,site,random,b){
  const geo=new T.PlaneGeometry(580,380,290,190).rotateX(-Math.PI/2)
  const p=geo.attributes.position,colors=[]
  function surface(x,z){
    const outer=clamp((Math.abs(z)-62)/40)+clamp((-x-118)/50)
    return site.height(x,z)+outer*(Math.sin(z*.09)*2+Math.cos(x*.1)*3)
  }
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+70,z=p.getZ(i)
    p.setXYZ(i,x,surface(x,z),z)
    const l=.91+.06*random()+.03*Math.sin(x*.15+z*.26)
    colors.push(.77*l,.88*l,l,smooth(Math.min(290-Math.abs(x-70),190-Math.abs(z))/46))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,transparent:true}))
  mesh.renderOrder=-1
  mesh.receiveShadow=true
  group.add(mesh)
  const trees=new T.InstancedMesh(pine(random,5,6,true),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),1550)
  trees.count=0
  for(let i=0;i<1550;i++){
    let x=random()*419-158,z=(random()<.5?1:-1)*(78+random()*54)
    if(i<350){x=-145+random()*85;z=60-random()*135}
    if(i<175){x=-80+random()*84;z=-29+random()*16}
    if(i>=350 && i<470){x=-61+random()*122;z=57+random()*11}
    if(i>1320){x=296+random()*22;z=random()*159-80}
    if(x<265 && site.lanes.some(l=>Math.abs(l.z-z)<9 && x>l.x-l.h.fullLength-13))continue
    const h=7+random()*13,y=surface(x,z)-1
    const m=new T.Matrix4().makeRotationY(random()*6.28).scale(new T.Vector3(h,h,h)).setPosition(x,y,z)
    trees.setMatrixAt(trees.count++,m)
    b.box(0x584e45,x,y+h*.16,z,h*.022,h*.63,h*.022)
  }
  group.add(trees)
}

// Vertical lattice core and alternating stair flights, viewed from the rear.
function tower(b,x,low,top,w,stairs){
  const levels=Math.max(1,Math.ceil((top-low)/3.2))
  const dz=w/2
  for(const s of sides)for(const t of sides){
    b.box(white,x+1.65*s,(low+top)/2,t*dz,.24,top-low,.24)
    b.box(steel,x+1.65*s,low,t*dz,.8,.58,.82)
  }
  for(let i=0;i<levels;i++){
    const y=mix(low,top,i/levels),u=mix(low,top,(i+1)/levels)
    b.box(steel,x,u-.1,0,3.55,.18,w+.32)
    for(const s of sides){
      for(const t of sides)b.beam(white,x-1.65*t,y,x+1.65*t,u,s*dz,.13)
      b.rail(white,x-1.65,y,s*dz,x-1.65,u,-s*dz,.13)
    }
    if(!stairs)continue
    const sign=i%2?1:-1
    for(let j=0;j<15;j++){
      b.box(steel,x+sign*(j-7)*.21,y+(u-y)*(j+1)/15,-dz-.66,.24,.1,1.14)
    }
    b.beam(white,x-sign*1.6,y+.94,x+sign*1.6,u+.94,-dz-1.23,.075)
    b.box(white,x+sign*1.6,u-.09,-dz-.65,.55,.18,1.35)
    b.box(white,x+sign*1.6,u+.42,-dz-1.22,.08,1.05,.08)
  }
}

function inrun(b,group,lane,label){
  const {h,floor}=lane,large=h.k>=90,start=-h.fullLength,y=h.inrun(start),w=h.track/2
  const depth=x=>large?.65+2.35*smooth((-x/h.fullLength-.22)/.3):.58
  const under=x=>h.inrun(x)-depth(x)
  const rear=start-(large?8.6:2)
  tower(b,rear,floor(rear)-.55,y,3.8,true)
  b.box(white,(start+rear-2)/2,y-.26,0,start-rear+2,.5,5.25)
  b.box(white,rear,y+1.48,0,3.96,3,4.6)
  b.box(glass,rear+2,y+1.73,0,.06,1.22,3.9)
  b.box(blue,rear,y+3.06,0,4.5,.21,5.1)
  label(group,'К-'+h.k,rear+2.03,y+.59,0,2.7,.73,'#155286',true)
  if(large){
    b.box(white,rear,y*.5+floor(rear)*.5,1.94,3.64,y-floor(rear),.14)
    for(const s of sides){
      b.box(white,start-3.5,y+.53,s*2.52,7,1.08,.14)
      b.beam(steel,start-7,y-.42,start+1,under(start+1),s*1.44,.27)
    }
    const a=start+h.fullLength*.205,foot=floor(a)-.45
    tower(b,a,foot,under(a),3.12,false)
    for(const s of sides){
      b.beam(steel,a,foot,a+6,under(a+6),s*1.56,.34)
      b.beam(white,a,under(a)-5,a-6,under(a-6),s*1.56,.32)
    }
    const q=start*.43
    b.box(steel,q,(floor(q)+under(q))/2-.4,0,3.4,under(q)-floor(q)+1.3,4.6)
  }
  const spans=large?22:14
  for(let i=0;i<spans;i++){
    const a=start*(1-i/spans),u=start*(1-(i+1)/spans)
    const support=!large || a>start*.4
    b.box(steel,a,under(a),0,.15,.18,3.22)
    for(const s of sides){
      const z=1.54*s
      b.beam(steel,a,under(a),u,under(u),z,.19)
      b.beam(white,a,under(a),u,h.inrun(u)-.23,z,.145)
      b.beam(white,a,under(a),a,h.inrun(a),z,.16)
      if(support){
        b.beam(white,a,floor(a)-.4,a,under(a),z,.19)
        b.rail(steel,a,floor(a),z,a,under(a),-z,.115)
        if(i%2===0)b.beam(steel,a,floor(a),u,under(u),z,.13)
      }
    }
    b.rail(steel,a,under(a),-1.54,u,under(u),1.54,.12)
  }
  // Twin ice grooves, raised white curbs, steel walks and railings.
  const steps=Math.ceil(-start/.31)
  for(let i=0;i<steps;i++){
    const a=start*(1-i/steps),u=start*(1-(i+1)/steps),mid=(a+u)/2
    const Y=h.inrun(a)
    for(const s of sides)b.box(steel,mid,h.inrun(mid)-.09,s*(w+.52),u-a+.01,.13,1.02)
    if(i%4)continue
    const end=Math.min(0,a-4*start/steps),E=h.inrun(end)
    b.beam(ice,a,Y-.095,end,E-.095,0,.19,h.track)
    b.beam(shadow,a,Y-.29,end,E-.29,0,.22,h.track+2.1)
    for(const s of sides){
      b.beam(0x91b3c8,a,Y+.016,end,E+.016,s*.16,.019,.136)
      b.beam(0xcbe4f3,a,Y+.028,end,E+.028,s*.16,.016,.085)
      const z=s*(w+1)
      b.beam(white,a,Y+.115,end,E+.115,w*s,.24,.11)
      b.beam(blue,a,Y+.235,end,E+.235,w*s,.035,.115)
      if(s===-1 && a<start+h.gates*(large?.56:.51))continue
      b.box(white,a,Y+.44,z,.055,1.02,.055)
      for(const r of [.44,.94])b.beam(white,a,Y+r,end,E+r,z,.056)
    }
  }
  const gate=-h.length
  const last=start+(h.gates-1)*(large?.56:.51)
  for(const z of [-w-1.24,-w-2.85])
    b.beam(steel,start,y-.32,last,h.inrun(last)-.32,z,.32,.18)
  for(let i=0;i<h.gates;i++){
    const a=start+i*(large?.56:.51),v=h.inrun(a)
    b.box(white,a,v-.1,-w-1.55,.56,.19,2.94)
    b.box(blue,a,v+.1,w-.068,.09,.19,.04)
    b.box(white,a,v+.48,-w-3,.06,1.04,.06)
    b.beam(white,a,v+.98,a+.56,h.inrun(a+.56)+.98,-w-3,.065)
  }
  for(const s of sides)b.box(shadow,gate-.33,h.inrun(gate)+.35,s*(w-.14),.08,.43,.09)
  b.box(0xb16b39,gate-.33,h.inrun(gate)+.53,0,.235,.103,2*w)
  b.box(blue,-.08,-.28,0,.16,.51,h.track+2.1)
  label(group,'АИСТ    /    К-'+h.k,.009,-.25,0,3.06,.43,'#155286',true)
}

function landing(b,group,lane){
  const {h,width,floor}=lane
  const stop=h.bottomX+104
  const points=[],indices=[]
  let index=0
  for(let x=0;x<stop;){
    const u=Math.min(stop,x+(x<h.bottomX?1.6:5))
    const y=h.ground(x),v=h.ground(u),w=width(x),d=width(u)
    points.push(x,y,-w,x,y,w,u,v,-d,u,v,d)
    indices.push(index,index+1,index+2,index+1,index+3,index+2)
    index+=4
    for(const s of sides){
      b.rail(white,x,y+.25,s*w,u,v+.25,s*d,.57,.115)
      b.rail(x>h.n&&x<h.n+12?red:blue,x,y+.55,s*w,u,v+.55,s*d,.06,.14)
      b.rail(steel,x,y-.18,s*(w-.08),u,v-.18,s*(d-.08),.34,.19)
      if(x<h.k*.48 && index%12===4){
        b.box(steel,x,(floor(x)+y)/2-.32,s*(w-.5),.22,y-floor(x)+.42,.22)
        b.rail(steel,x,y-.24,s*(w-.5),x,floor(x),-s*(w-.5),.14)
        b.box(shadow,x,y-.31,0,.2,.17,2*w)
      }
    }
    x=u
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const piste=new T.Mesh(geo,new T.MeshLambertMaterial({color:0xf1f8ff}))
  piste.receiveShadow=true
  group.add(piste)
  for(const [m,col] of [[h.k,red],[h.hs,blue]]){
    const x=h.atDistance(m)
    b.box(col,x,h.ground(x)+.013,0,.17,.035,2*width(x),Math.atan(h.grade(x)))
  }
  for(let m=10;m<h.hs+6;m+=5){
    const x=h.atDistance(m)
    for(const s of sides)b.box(0x6485a2,x,h.ground(x)+.012,s*(width(x)-.85),.11,.025,1.66)
  }
  const side=h.k===40||h.k===90?1:-1
  for(let x=0;x<h.bottomX-3;x+=.38){
    const y=h.ground(x),z=side*(width(x)+.64)
    b.box(steel,x,y-.11,z,.41,.19,1.12)
    if(y<-h.total+.3 || Math.round(x/.38)%4)continue
    b.box(steel,x,y+.36,z+side*.47,.055,.95,.055)
    b.rail(steel,x,y+.85,z+side*.47,x+1.52,h.ground(x+1.52)+.85,side*(width(x+1.52)+1.11),.06)
  }
  numbers(group,{...lane,x:0,y:0,z:0,lanes:[lane]},h.k)
}

function stadium(b,group,site,label){
  const {height}=site
  // Judges' booths at the left edge, in the gap and above the right bank.
  for(const [x,z,n] of [[105,62,2],[58,22,2],[22,-65,4]]){
    const y=height(x,z)
    for(let i=0;i<n;i++){
      const a=x+i*4,l=y-i*1.35
      b.box(steel,a,l-2,z,4,13,5)
      b.box(cream,a,l+5.8,z,4,3.8,5.1)
      for(const s of sides){
        b.box(glass,a,l+6.32,z+2.56*s,3.45,1.25,.04)
        b.box(white,a,l+6.32,z+2.6*s,.09,1.26,.06)
      }
      b.box(white,a,l+7.82,z,4.2,.26,5.65)
    }
  }
  for(const x of [36,118,210])for(const z of [-71,70]){
    const y=height(x,z)
    b.box(steel,x,y+13,z,.44,26,.44)
    for(let i=-2;i<=2;i++)for(let j=0;j<3;j++)
      b.box(white,x+i*.96,y+26+j*.86,z,.86,.75,.66)
    b.box(shadow,x,y+26.8,z+Math.sign(z)*.33,5,2.9,.35)
  }
  // Chairlift following the gully between the two pairs.
  let previous
  for(let x=-28;x<236;x+=36){
    const y=height(x,17)+10
    b.box(steel,x,y-5.3,17,.51,10.6,.51)
    b.box(steel,x,y,17,.67,.42,5.6)
    if(previous!==undefined)for(const z of [14.9,19.1]){
      b.rail(shadow,x-36,previous,z,x,y,z,.086)
      const mid=(previous+y)/2
      b.box(steel,x-18,mid-1.42,z,.075,2.84,.075)
      b.box(blue,x-18,mid-2.95,z,1.04,.22,1.92)
      b.box(shadow,x-18+(z<17?.4:-.4),mid-2.55,z,.15,.7,1.92)
    }
    previous=y
  }
  for(let i=0;i<17;i++){
    b.box(i%3===0?blue:steel,267+i, .41*i,0,1.1,.5,119)
    b.box(white,267+i,.41*i+.26,0,1,.08,119)
  }
  b.box(cream,287,6,0,8,13,114)
  b.box(glass,282.9,9,0,.25,3,111)
  b.box(blue,284,13,0,18,.5,120)
  for(let z=-55;z<=55;z+=5)b.box(white,282.6,9,z,.23,3.2,.18)
  for(let z=-55;z<=55;z+=10){
    b.box(white,265,.83,z,.2,1.74,9.98)
    label(group,z%20===5?'НИЖНИЙ ТАГИЛ':'АИСТ',264.88,.84,z,9.85,1.44,'#174778')
  }
}

export function tagilCourse(h,Beams,label){
  const site=tagilSite(h),{origin}=site
  const group=new T.Group(),b=new Beams()
  group.position.set(-origin.x,-origin.y,-origin.z)
  group.userData.site=site
  let seed=120
  terrain(group,site,()=> (seed=seed*16807%2147483647)/2147483647,b)
  stadium(b,group,site,label)
  b.finish(group)
  for(const lane of site.lanes){
    const section=new T.Group(),frame=new Beams()
    section.position.set(lane.x,lane.y,lane.z)
    section.name='Аист К-'+lane.h.k
    inrun(frame,section,lane,label)
    landing(frame,section,lane)
    frame.finish(section)
    group.add(section)
  }
  return group
}

import * as T from 'three'
import {Hill,clamp,smooth} from './physics.js'
import {tagilHills} from './tagilProfile.js'
import {numbers} from './metres.js'
import {pine} from './woodland.js'

const white=0xf2f1e9,ice=0xf3f4f1,steel=0xadaea7,shadow=0x585956,trim=0xc9cbc1,
  red=0xcc3339,glass=0x454947,cream=0xe5cf97
const roadWidth=8.8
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
  const finish=origin.x+selected.flatX
  const crest=origin.y+selected.ground(selected.flatX)
  function height(x,z){
    if(x>=finish)return crest-.29-11*smooth((x-finish-22)/81)
    const bank=1-smooth((x-201)/(finish-201))
    let last
    for(const lane of lanes){
      const d=x-lane.x
      const edge=lane.innerSide && x>=merge-3?lane.width(d):Math.max(4,lane.width(d)+1.4)
      const y=lane.y+lane.floor(d)
      if(z>lane.z+edge){
        if(!last)return y+bank*Math.min(14,(z-lane.z-edge)*.26)
        return mix(y,last.y,smooth((z-lane.z-edge)/(last.z-lane.z-edge)))
      }
      if(z>=lane.z-edge)return y
      last={y,z:lane.z-edge}
    }
    // The ground falls away under the K-120 coaching platform.
    const apron=smooth((last.z-z)/6)*(1-smooth((Math.abs(x-large.x)-4)/12))
    return last.y+bank*(Math.min(18,(last.z-z)*.23)-3.4*apron)
  }
  // Looking downhill, positive Z is on the right. Align eye height with the lip.
  const [small,medium,normal,large]=lanes
  // Both inside boards end just past their final metre marks. Start the
  // shared surface in world coordinates once both rows of numbers are clear.
  const endOfMarks=l=>l.x+l.h.atDistance(l.h.lastMark)+.35
  const merge=Math.max(endOfMarks(small),endOfMarks(medium))
  for(const [lane,side] of [[small,-1],[medium,1]]){
    lane.innerSide=side
    lane.boardEnd=endOfMarks(lane)-lane.x
    lane.merge=merge-lane.x
  }
  const outrun={small,medium,merge,low:medium.z-medium.h.finishWidth/2,high:small.z+small.h.finishWidth/2}
  function platform(lane,x,z){
    const deck=lane.y-1.6
    const base=height(x,z)-.85
    return {lane,x,z,deck,base,levels:Math.ceil((deck-base)/3.2)}
  }
  const coaches=[
    platform(medium,small.x-9,small.z+11),
    platform(normal,normal.x,normal.z-10),
    platform(large,large.x,large.z-12)
  ]
  // The K-90 judging windows are on the piste side of the lift corridor.
  const judges90={x:65,z:11.35,eye:47.2,length:12.4,width:3.6}
  const judgingBays=[{x:105,z:62,n:2},{x:22,z:-65,n:4}]
  return {lanes,origin,height,finish,crest,coaches,outrun,judges90,judgingBays}
}

function terrain(group,site,random,Beams){
  const geo=new T.PlaneGeometry(700,380,350,190).rotateX(-Math.PI/2)
  const p=geo.attributes.position,colors=[]
  function surface(x,z){
    const outer=clamp((Math.abs(z)-62)/40)+clamp((-x-118)/50)
    return site.height(x,z)+(1-smooth((x-200)/47))*outer*(Math.sin(z*.09)*2+Math.cos(x*.1)*3)
  }
  for(let i=0;i<p.count;i++){
    const x=p.getX(i)+130,z=p.getZ(i)
    p.setXYZ(i,x,surface(x,z),z)
    const l=.91+.06*random()+.03*Math.sin(x*.15+z*.26)
    colors.push(.77*l,.88*l,l,smooth(Math.min(350-Math.abs(x-130),190-Math.abs(z))/46))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  geo.computeVertexNormals()
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,transparent:true}))
  mesh.renderOrder=-1
  mesh.receiveShadow=true
  group.add(mesh)
  const road=roadPath(site).getSpacedPoints(90)
  const trees=new T.InstancedMesh(pine(random,5,6,true),new T.MeshLambertMaterial({side:T.DoubleSide,vertexColors:true}),2080)
  const trunks=new Beams()
  trees.count=0
  for(let i=0;i<2080;i++){
    let x=random()*419-158,z=(random()<.5?1:-1)*(78+random()*54)
    if(i<350){x=-145+random()*85;z=60-random()*135}
    if(i<175){x=-80+random()*84;z=-29+random()*16}
    if(i>=350 && i<470){x=-61+random()*122;z=57+random()*11}
    if(i>1320){x=268+random()*165;z=random()*288-144}
    if(i>1810){x=276+random()*84;z=-122+random()*85}
    if(x>236 && (x<288 && z> -67 || road.some(p=>Math.hypot(x-p.x,z-p.z)<8)))continue
    if(x>343 && x<392 && z> -100 && z< -35)continue
    if(site.coaches.some(c=>Math.hypot(x-c.x,z-c.z)<6))continue
    if(x<265 && site.lanes.some(l=>Math.abs(l.z-z)<9 && x>l.x-l.h.fullLength-13))continue
    const h=7+random()*13,y=surface(x,z)-1
    const m=new T.Matrix4().makeRotationY(random()*6.28).scale(new T.Vector3(h,h,h)).setPosition(x,y,z)
    trees.setMatrixAt(trees.count++,m)
    trunks.box(0x584e45,x,y+h*.16,z,h*.022,h*.63,h*.022)
  }
  const forest=new T.Group()
  forest.add(trees)
  trunks.finish(forest)
  group.add(forest)
  site.forestPlane=new T.Plane(new T.Vector3(1,0,0),10000)
  for(const mesh of forest.children)mesh.material.clippingPlanes=[site.forestPlane]
}

// Vertical lattice core and alternating stair flights, viewed from the rear.
function tower(b,x,low,top,w,stairs,levels=Math.max(1,Math.ceil((top-low)/3.2))){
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

// Level passage from the first fitting step to the back of the start cabin.
function cabinWalk(b,back,start,y,outer){
  const end=start-.28,mid=(back+end)/2
  // Leave the last stair flight in the tower open beside the passage.
  const notch=back+3.9
  for(const [x,u,inner] of [[back,notch,-3.18],[notch,end,-2.62]]){
    b.box(white,(x+u)/2,y-.105,(outer+inner)/2,u-x,.2,inner-outer)
    b.box(steel,(x+u)/2,y-.29,outer+.14,u-x,.2,.16)
  }
  for(const r of [.49,.98]){
    b.box(white,mid,y+r,outer,end-back,.065,.065)
    b.box(white,back,y+r,(outer-2.3)/2,.065,.065,-2.3-outer)
  }
  const spans=Math.ceil((end-back)/1.45)
  for(let i=0;i<=spans;i++)
    b.box(white,mix(back,end,i/spans),y+.48,outer,.065,1.04,.065)
  b.box(white,back,y+.48,-2.35,.065,1.04,.065)
}

// Four corner posts on the fitting steps. Keep the entire roof outside
// the track, following the incline so the clearance stays near three metres.
function fittingCanopy(b,group,h,start,last){
  const inner=-h.track/2-.17,outer=inner-2.74
  const roof=x=>h.inrun(x)+3
  const posts=new T.InstancedMesh(new T.CylinderGeometry(.047,.047,3,10),
    new T.MeshLambertMaterial({color:steel}),4)
  let index=0
  for(const z of [outer,inner]){
    for(const x of [start,last]){
      posts.setMatrixAt(index++,new T.Matrix4().makeTranslation(x,roof(x)-1.5,z))
      b.box(shadow,x,h.inrun(x)+.025,z,.16,.06,.16)
    }
    b.beam(steel,start,roof(start)-.10,last,roof(last)-.10,z,.09,.07)
  }
  posts.castShadow=posts.receiveShadow=true
  group.add(posts)

  // A little slack between crossbars gives the canvas a soft edge.
  const bays=6,segments=6
  const canvas=new T.PlaneGeometry(1,1,bays*segments,1)
  const points=canvas.attributes.position
  for(let i=0;i<=bays*segments;i++){
    const x=mix(start,last,i/(bays*segments))
    if(i%segments===0)b.box(steel,x,roof(x)-.02,(outer+inner)/2,.068,.11,inner-outer)
    const y=roof(x)+.035-.065*Math.sin(Math.PI*(i%segments)/segments)
    points.setXYZ(i,x,y,outer-.07)
    points.setXYZ(i+bays*segments+1,x,y,inner+.07)
  }
  canvas.computeVertexNormals()
  const fabric=new T.Mesh(canvas,new T.MeshLambertMaterial({color:0xe9dfc3,side:T.DoubleSide}))
  fabric.castShadow=fabric.receiveShadow=true
  fabric.userData.canopy=true
  group.add(fabric)
}

function inrun(b,group,lane,label){
  const {h,floor}=lane,large=h.k>=90,start=-h.fullLength,y=h.inrun(start),w=h.track/2
  const depth=x=>large?.65+2.35*smooth((-x/h.fullLength-.22)/.3):.58
  const under=x=>h.inrun(x)-depth(x)
  const rear=start-(large?8.6:2)
  tower(b,rear,floor(rear)-.55,y,3.8,true)
  b.box(white,(start+rear-2)/2,y-.26,0,start-rear+2,.5,5.25)
  const length=large?6.6:3.96,center=rear+length/2-1.98,front=center+length/2
  b.box(white,center,y+1.48,0,length,3,4.6)
  b.box(glass,front+.02,y+1.73,0,.06,1.22,3.9)
  b.box(trim,center,y+3.06,0,length+.54,.21,5.1)
  label(group,'К-'+h.k,front+.055,y+.59,0,2.7,.73,'#53554f',true)
  if(large){
    // Separate lift core beside the stair tower, opening into the start cabin.
    const bottom=floor(rear)-1.4,roof=y+3.85,z=3.55
    b.box(steel,rear,(bottom+roof)/2,z,2.85,roof-bottom,2.55)
    b.box(trim,rear,roof,z,3.16,.22,2.89)
    b.box(glass,rear,(bottom+roof)/2,z+1.29,1.8,roof-bottom,.06)
    for(let level=y;level>bottom;level-=3.2)
      b.box(white,rear,level,z+1.34,2.8,.14,.12)
    b.box(glass,rear+1.44,bottom+2.6,z,.08,2.35,1.62)
    for(const sign of sides){
      b.box(glass,front-1.45,y+1.73,sign*2.32,2.34,1.22,.06)
      b.box(white,front-1.45,y+1.73,sign*2.37,.09,1.24,.06)
    }
    cabinWalk(b,center-length/2,start,y,-w-3)
    b.box(white,(start+front)/2,y+.53,2.52,start-front,1.08,.14)
    for(const s of sides){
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
  const spacing=h.gateSpacing
  const last=start+(h.gates-1)*spacing
  const edge=last+.28
  const steps=Math.ceil(-start/.31)
  let railStart
  for(let i=0;i<steps;i++){
    const a=start*(1-i/steps),u=start*(1-(i+1)/steps)
    const Y=h.inrun(a)
    for(const s of sides){
      const from=large && s<0?Math.max(a,edge):a
      if(from>=u)continue
      const center=(from+u)/2
      b.box(steel,center,h.inrun(center)-.09,s*(w+.52),u-from+.01,.13,1.02)
    }
    if(i%4)continue
    const end=Math.min(0,a-4*start/steps),E=h.inrun(end)
    b.beam(ice,a,Y-.095,end,E-.095,0,.19,h.track)
    b.beam(shadow,a,Y-.29,end,E-.29,0,.22,h.track+2.1)
    for(const s of sides){
      b.beam(0x999b97,a,Y+.016,end,E+.016,s*.16,.019,.136)
      b.beam(0xe0e1dc,a,Y+.028,end,E+.028,s*.16,.016,.085)
      const z=s*(w+1)
      b.beam(white,a,Y+.115,end,E+.115,w*s,.24,.11)
      b.beam(trim,a,Y+.235,end,E+.235,w*s,.035,.115)
      if(s===-1 && a<start+h.gates*spacing)continue
      if(s===-1)railStart??=a
      b.box(white,a,Y+.44,z,.055,1.02,.055)
      for(const r of [.44,.94])b.beam(white,a,Y+r,end,E+r,z,.056)
    }
  }
  const gate=-h.length
  const beamDrop=large?.48:.32
  for(const z of [-w-1.24,-w-2.85])
    b.beam(steel,start,y-beamDrop,last,h.inrun(last)-beamDrop,z,.32,.18)
  for(let i=0;i<h.gates;i++){
    const a=start+i*spacing,v=h.inrun(a)
    if(large){
      // A vertical riser spans the full width between adjacent treads.
      const below=i===h.gates-1?h.inrun(edge)-.34:h.inrun(a+spacing)
      b.box(steel,a+.25,(v+below)/2-.06,-w-1.55,.06,v-below+.1,2.94)
    }
    b.box(white,a,v-.1,-w-1.55,.56,.19,2.94)
    b.box(trim,a,v+.1,w-.068,.09,.19,.04)
    b.box(white,a,v+.48,-w-3,.06,1.04,.06)
    if(!large)b.beam(white,a,v+.98,a+.56,h.inrun(a+.56)+.98,-w-3,.065)
    else for(const r of [.49,.98]){
      const next=i===h.gates-1?edge:a+spacing
      b.beam(white,a,v+r,next,h.inrun(Math.min(next,last))+r,-w-3,.065)
    }
  }
  if(large){
    fittingCanopy(b,group,h,start,last)
    const v=h.inrun(last)
    // Guard the exposed end, leaving the metre-wide descent alongside the track.
    for(const z of [-w-3,-w-2,-w-1])b.box(white,edge,v+.48,z,.065,1.04,.065)
    for(const r of [.49,.98]){
      b.box(white,edge,v+r,-w-2,.065,.065,2.06)
      b.beam(white,edge,v+r,railStart,h.inrun(railStart)+r-.04,-w-1,.06)
    }
    for(const r of [.49,.98])b.box(white,start-.14,y+r,-w-3,.28,.065,.065)
  }
  for(const s of sides)b.box(shadow,gate-h.seatOffset,h.inrun(gate)+.35,s*(w-.14),.08,.43,.09)
  b.box(0xb16b39,gate-h.seatOffset,h.inrun(gate)+.53,0,.235,.103,2*w)
  // Close the end of the table down to the snow, including both stair edges.
  const depthAtLip=-floor(0)+.35
  b.box(white,-.14,-depthAtLip/2,0,.28,depthAtLip,h.track+2.1)
  // Short side returns hide the last legs without filling in the whole truss.
  for(const s of sides)for(let i=0;i<12;i++){
    const x=-.25-i*.5,top=h.inrun(x)-.19,base=floor(x)-.3
    b.box(white,x,(top+base)/2,s*(w+.98),.502,top-base,.105)
  }
  b.box(trim,-.072,-.28,0,.16,.51,h.track+2.1)
  for(const s of sides)b.box(steel,-.22,-depthAtLip/2,s*(w+1),.46,depthAtLip,.13)
  label(group,'АИСТ    /    К-'+h.k,.009,-.25,0,3.06,.43,'#53554f',true)
}

function landing(b,group,lane){
  const {h,width,floor}=lane
  const stop=h.flatX,boardEnd=lane.boardEnd??stop,merge=lane.merge??stop
  const points=[],indices=[]
  let index=0
  for(let x=0;x<stop;){
    const limit=x<boardEnd?boardEnd:x<merge?merge:stop
    const u=Math.min(limit,x+1.6)
    const y=h.ground(x),v=h.ground(u),w=width(x),d=width(u)
    points.push(x,y,-w,x,y,w,u,v,-d,u,v,d)
    indices.push(index,index+1,index+2,index+1,index+3,index+2)
    index+=4
    for(const s of sides){
      if(s===lane.innerSide && x>=boardEnd)continue
      b.rail(white,x,y+.25,s*w,u,v+.25,s*d,.57,.115)
      b.rail(x>h.n&&x<h.n+12?red:trim,x,y+.55,s*w,u,v+.55,s*d,.06,.14)
      b.rail(steel,x,y-.18,s*(w-.08),u,v-.18,s*(d-.08),.34,.19)
      if(x<h.k*.48 && index%12===4){
        b.box(steel,x,(floor(x)+y)/2-.32,s*(w-.5),.22,y-floor(x)+.42,.22)
        b.rail(steel,x,y-.24,s*(w-.5),x,floor(x),-s*(w-.5),.14)
        b.box(shadow,x,y-.31,0,.2,.17,2*w)
      }
    }
    x=u
  }
  snowSurface(group,points,indices)
}

function snowSurface(group,points,indices){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  const piste=new T.Mesh(geo,new T.MeshLambertMaterial({color:0xf8f8f6}))
  piste.receiveShadow=true
  group.add(piste)
}

function sharedOutrun(group,{small,medium,merge},finish){
  // Match the longitudinal sampling of both pistes. The two profiles are
  // still about a metre apart vertically here and meet at the valley floor.
  const points=[],indices=[],columns=8
  function edge(lane,x){
    const d=x-lane.x
    return [lane.y+lane.h.ground(d),lane.z+lane.innerSide*lane.width(d)]
  }
  for(let x=merge;;x=Math.min(x+1.6,finish)){
    const [y0,z0]=edge(medium,x),[y1,z1]=edge(small,x)
    for(let i=0;i<=columns;i++){
      const t=i/columns,a=points.length/3,b=a+columns+1
      points.push(x,mix(y0,y1,smooth(t)),mix(z0,z1,t))
      if(i<columns && x<finish)indices.push(a,a+1,b,a+1,b+1,b)
    }
    if(x===finish)break
  }
  snowSurface(group,points,indices)
}

function markings(b,group,lane){
  const {h,width}=lane
  for(const [m,col] of [[h.k,red],[h.hs,shadow]]){
    const x=h.atDistance(m)
    b.box(col,x,h.ground(x)+.013,0,.17,.035,2*width(x),Math.atan(h.grade(x)))
  }
  for(let m=10;m<h.lastMark;m+=5){
    const x=h.atDistance(m)
    for(const s of sides)b.box(0x737772,x,h.ground(x)+.012,s*(width(x)-.85),.11,.025,1.66)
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

function judgingBox90(b,site){
  const {x,z,eye,length,width}=site.judges90
  // Two stepped bays with wraparound glazing on the uphill and downhill ends.
  for(const s of sides){
    const a=x+s*length/4,y=eye-(s+1)*.68
    const base=site.height(a+length/4,z)-.85,top=y-2.15
    b.box(steel,a,(base+top)/2,z,length/2-.45,top-base,width-.45)
    b.box(cream,a,y-.32,z,length/2,4,width)
    b.box(trim,a,y+1.79,z,length/2+.24,.22,width+.24)
    const face=z-width/2-.025
    b.box(glass,a,y,face,length/2-.25,1.98,.06)
    for(const t of sides)b.box(white,a+t*length/12,y,face-.04,.08,2,.07)
    b.box(glass,a+s*(length/4+.025),y,z,.06,1.98,width-.25)
    b.box(white,a+s*(length/4+.07),y,z,.06,2,.08)
    b.box(white,a,y-1.04,face,length/2,.12,.27)
  }
}

function stadium(b,group,site,label){
  const {height}=site
  judgingBox90(b,site)
  for(const {x,z,n} of site.judgingBays){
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
      b.box(trim,x-18,mid-2.95,z,1.04,.22,1.92)
      b.box(shadow,x-18+(z<17?.4:-.4),mid-2.55,z,.15,.7,1.92)
    }
    previous=y
  }
  // Lower lift terminal by the service road, between the two pairs.
  const base=height(231,17)
  b.box(steel,231,base+4.8,17,2,10.5,2)
  b.box(trim,231,base+10,17,12,2.4,6.6)
  b.box(white,231,base+11.3,17,12.3,.28,6.9)
  b.box(glass,237.05,base+10,17,.14,1.3,5.9)
  const {finish,crest,outrun}=site
  const {low,high}=outrun
  sharedOutrun(group,outrun,finish)
  b.box(white,finish,crest+.64,(low+high)/2,.2,1.35,high-low)
  label(group,'НИЖНИЙ ТАГИЛ    /    К-40  ·  К-60',finish-.11,crest+.65,(low+high)/2,16,1.04,'#53554f')
  for(const lane of site.lanes.slice(2)){
    const w=lane.h.finishWidth
    b.box(white,finish,crest+.64,lane.z,.2,1.35,w)
    label(group,'НИЖНИЙ ТАГИЛ    /    К-'+lane.h.k,finish-.11,crest+.65,lane.z,Math.min(11,w-.2),1.04,'#53554f')
  }
  grandstand(b,finish,crest)
  accessRoad(b,site)
  lodge(b,group,site,label)
}

function grandstand(b,finish,crest){
  // Two banks of seating across the service road, facing only the large hills.
  const banks=[-40,-2],bankWidth=36
  const left=banks[0]-bankWidth/2,right=banks[1]+bankWidth/2
  const center=(left+right)/2,width=right-left
  for(const z of banks){
    for(let i=0;i<15;i++){
      b.box(steel,finish+10.5+i,crest+.21*i-.14,z,1.02,.42*i+.48,bankWidth)
      b.box(i%4===0?red:trim,finish+10.5+i,crest+.42*i+.19,z,.62,.22,bankWidth-.2)
      for(const aisle of [-15,0,15])b.box(white,finish+10.5+i,crest+.42*i+.31,z+aisle,1,.08,1.4)
    }
  }

  // The lower storeys sit behind the seating. Extend the footings into
  // the falling ground on the road to the lodge.
  const back=finish+33,front=finish+25
  b.box(trim,back-4,crest+3.9,center,8,11.8,width)
  b.box(white,back-4.5,crest+9.92,center,9.5,.32,width+.5)
  for(let z=left+2;z<right-1;z+=3.5){
    b.box(glass,front-.04,crest+8.05,z,.1,1.92,3.15)
    for(const y of [1.85,5,8.05])b.box(glass,back+.04,crest+y,z,.1,1.6,2.4)
  }

  // From the hills, +Z is the right end. The commentators sit above
  // the projecting gallery, with uninterrupted views towards the inruns.
  const span=25,z=right-2-span/2,face=front-5
  b.box(steel,face+2.5,crest+9.15,z,5,1.65,span)
  b.box(white,face+2.5,crest+8.3,z,5.4,.28,span+.4)
  b.box(trim,(face+back)/2,crest+12.15,z,back-face,4.4,span)
  for(const y of [9.4,12.34]){
    const h=y<10?1.12:2.55
    b.box(glass,face-.06,crest+y,z,.14,h,span-.42)
    for(let i=-4;i<=4;i++)b.box(steel,face-.15,crest+y,z+i*2.5,.08,h,.09)
    for(const side of sides){
      const edge=z+side*(span/2+.03)
      b.box(glass,face+2.2,crest+y,edge,4.2,h,.11)
      b.box(steel,face+2.2,crest+y,edge+side*.08,.1,h,.09)
    }
  }
  b.box(white,face-.15,crest+10.2,z,.48,.34,span+.46)
  b.box(shadow,back-7,crest+14.38,z,15,.28,span+1)
  b.box(white,back-7,crest+14.62,z,15.2,.22,span+1.2)
}

export function tagilCourse(h,Beams,label){
  const site=tagilSite(h),{origin}=site
  const group=new T.Group(),b=new Beams()
  group.position.set(-origin.x,-origin.y,-origin.z)
  group.userData.site=site
  let seed=120
  terrain(group,site,()=> (seed=seed*16807%2147483647)/2147483647,Beams)
  stadium(b,group,site,label)
  for(const platform of site.coaches){
    const {lane,x,z,deck,base}=platform
    const stand=new T.Group(),coach=new Beams()
    stand.name='Тренерская '+(lane.h.k===60?'К-40 / К-60':'К-'+lane.h.k)
    stand.position.set(x,0,z)
    stand.rotation.y=lane.z>z?0:Math.PI
    tower(coach,0,base,deck,3.6,true,platform.levels)
    coach.box(steel,0,deck-.14,0,4,.27,4)
    for(const s of sides){
      for(const t of sides)coach.box(white,1.86*s,deck+.53,1.86*t,.08,1.06,.08)
      for(const y of [.5,1.03]){
        coach.box(white,1.86*s,deck+y,0,.08,.08,3.8)
        if(s===1)coach.box(white,0,deck+y,1.86,3.8,.08,.08)
      }
    }
    // Rear rail leaves the stair landing open.
    const entry=platform.levels%2?1:-1
    coach.box(white,-.55*entry,deck+.52,-1.86,.08,1.05,.08)
    for(const y of [.5,1.03])coach.box(white,-.55*entry,deck+y,-1.86,2.62,.08,.08)
    coach.finish(stand)
    group.add(stand)
  }
  b.finish(group)
  for(const lane of site.lanes){
    const section=new T.Group(),frame=new Beams()
    section.position.set(lane.x,lane.y,lane.z)
    section.name='Аист К-'+lane.h.k
    inrun(frame,section,lane,label)
    landing(frame,section,lane)
    markings(frame,section,lane)
    frame.finish(section)
    group.add(section)
  }
  return group
}

// Looking downhill, left is negative Z. The level service road turns
// around the stands before dropping through the trees to the lodge.
function roadPath(site){
  const x=site.finish+5
  return new T.CatmullRomCurve3([[x,68],[x,0],[x,-50],[x,-76],
    [x+6,-92],[x+23,-100],[x+50,-96],[x+74,-85],[x+96,-82],[x+99,-82]]
    .map(([u,z])=>new T.Vector3(u,0,z)))
}
function accessRoad(b,site){
  const x=site.finish+5
  const points=roadPath(site).getSpacedPoints(140)
  for(const p of points)p.y=site.height(p.x,p.z)+.08
  for(let i=1;i<points.length;i++){
    const a=points[i-1],p=points[i]
    const end=p.clone().lerp(a,-.42)
    b.rail(0x747474,a.x,a.y,a.z,end.x,end.y,end.z,.14,roadWidth)
    if(i%3===0)b.rail(white,a.x,a.y+.076,a.z,p.x,p.y+.076,p.z,.015,.11)
    const angle=Math.atan2(p.z-a.z,p.x-a.x)
    for(const s of sides){
      const edge=s*(roadWidth/2+.18)
      const dx=-edge*Math.sin(angle),dz=edge*Math.cos(angle)
      b.rail(white,a.x+dx,a.y,a.z+dz,p.x+dx,p.y,p.z+dz,.32,.36)
      if(i%9===0)b.box(steel,p.x+dx,p.y+.47,p.z+dz,.13,1.1,.13)
    }
  }
  const y=site.height(x+107,-82)
  b.box(0x92928d,x+107,y+.09,-82,20,.2,24)
}

function lodge(b,group,site,label){
  const x=site.finish+121,z=-66,y=site.height(x,z)
  b.box(0xebe4ce,x,y+8,z,15,16.3,44)
  b.box(0x336a61,x,y+16.25,z,16,.47,45)
  b.box(white,x,y+16.56,z,16.2,.19,45.2)
  for(let level=0;level<5;level++){
    const row=y+1.6+level*3.2
    for(let i=-6;i<=6;i++){
      for(const s of sides){
        b.box(glass,x+s*7.52,row,z+i*3,.1,1.84,2.14)
        b.box(white,x+s*7.6,row,z+i*3,.065,1.86,.08)
      }
    }
    for(const s of sides)for(let i=-1;i<=1;i++)
      b.box(glass,x+i*3,row,z+s*22.05,2.2,1.84,.12)
  }
  // Faceted glazing around the corner entrance.
  const cx=x-7,cz=z-19
  for(let i=0;i<24;i++){
    const a=i*Math.PI/12,u=a+Math.PI/12
    const px=cx+4*Math.cos(a),pz=cz+4*Math.sin(a)
    const qx=cx+4*Math.cos(u),qz=cz+4*Math.sin(u)
    b.rail(glass,px,y+8.5,pz,qx,y+8.5,qz,17,.14)
    b.box(steel,px,y+8.5,pz,.16,17,.16)
    for(let j=1;j<=5;j++)b.rail(white,px,y+3.4*j,pz,qx,y+3.4*j,qz,.34,.27)
  }
  b.box(0x336a61,cx-3,y+3.2,cz,7,.42,11)
  b.box(white,cx-3,y+3.46,cz,7,.12,11)
  label(group,'АИСТ',cx-6.55,y+3.3,cz,5,1.2,'#245247')
}

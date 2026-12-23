import * as T from 'three'

// Downhill is +X. The judge stands to the skier's right (+Z).
// Dimensions in metres, estimated from k-50-head and k-50-from-flight.
const snow=0xeaf4ff, timber=0x5a4132, dark=0x372c29, plank=0x876349, steel=0x43494c
const signs=[-1,1]
export const gates=[0,.8,1.6]
export const judge={along:16,across:7.7,deck:5.3}

export function start50(b,group,h){
  const top=-h.length
  const y=d=>h.inrun(top+d)
  const x=d=>top+d
  // Only the first five metres are on timber. The same two grooves
  // continue down the bottom of the snow cut to the table.
  const stations=[-2.25,0,5,h.length]
  for(let i=1;i<stations.length;i++){
    const from=stations[i-1], length=stations[i]-from
    const n=Math.ceil(length/.32)
    for(let j=0;j<n;j++){
      const a=from+j*length/n,c=from+(j+1)*length/n
      const strip=(color,z,dy,depth,width)=>b.beam(color,x(a),y(a)+dy,x(c),y(c)+dy,z,depth,width)
      const timbered=a<5
      strip(snow,0,-.076,.144,timbered?1.52:1.88)
      for(const s of signs){
        strip(0xacc2d6,s*.17,.001,.012,.157)
        strip(0xd0e0ec,s*.17,.007,.01,.111)
        if(timbered){
          strip(dark,s*.69,-.21,.26,.18)
          strip(timber,s*.78,.045,.36,.078)
          strip(plank,s*.78,.232,.03,.095)
        }
      }
    }
  }

  // Three horizontal beams and stepped waiting platforms alongside them.
  const seat=new T.BoxGeometry(.225,.093,1.92)
  const wood=new T.MeshLambertMaterial({color:0xc39664})
  for(const [index,d] of gates.entries()){
    const level=y(-d), seatX=x(-d-.33)
    const bench=new T.Mesh(seat,wood)
    bench.position.set(seatX,level+.53,0).add(b.offset)
    bench.castShadow=bench.receiveShadow=true
    bench.userData.gate=index
    group.add(bench)
    for(const s of signs){
      b.box(dark,seatX,level+.24,s*.86,.10,.51,.106)
      b.box(steel,seatX,level+.478,s*.86,.28,.058,.15)
    }
    for(let i=0;i<5;i++)b.box(i%2?plank:timber,x(-d-.08-i*.155),level+.04,1.29,.15,.087,.94)
    b.box(timber,x(-d-.37),level-.07,1.3,.81,.15,.89)
  }
  for(const s of signs){
    const z=s===1?1.67:-.78
    for(const d of [-2.26,-1.54,-.74,.06,1.9,3.8]){
      const foot=y(0)-2.55-Math.max(0,d)*.2
      const cap=y(d)+(d<-.5?.99:.06)
      if(s===1 && d>0)continue
      b.box(timber,x(d),(cap+foot)/2,z,.135,cap-foot,.132)
    }
    b.beam(timber,x(-2.27),y(-2.27)+.86,x(-.74),y(-.74)+.86,z,.087)
    b.beam(dark,x(-2.22),y(0)-2.24,x(.06),y(0)-.26,z,.11)
    b.beam(timber,x(-2.27),y(-2.27)-.33,x(.06),y(0)-.33,z,.155)
  }
  for(const d of [-2.24,-.78,.05,1.9,3.78]){
    const bottom=y(0)-2.57-Math.max(0,d)*.22
    const cap=y(d)-.24
    b.box(dark,x(d),cap,0,.14,.132,1.72)
    b.box(timber,x(d),(cap+bottom)/2,.72,.126,cap-bottom,.133)
    b.rail(timber,x(d),bottom,-.69,x(d),cap,.72,.098)
  }
  b.box(timber,x(-2.24),y(-2.24)+.86,.45,.089,.092,2.52)
  // Access ladder, set back from the lowest gate.
  for(const s of signs){
    const z=1.35+s*.43
    b.beam(dark,x(-.82),y(-.8),x(.94),y(0)-2.55,z,.124)
    b.beam(timber,x(-.82),y(-.8)+.93,x(.94),y(0)-1.51,z,.077)
    b.box(timber,x(.94),y(0)-2.04,z,.1,1.12,.1)
  }
  for(let i=0;i<10;i++)b.box(i%2?timber:plank,x(-.74+i*.174),y(-.8)-i*.315,1.35,.233,.085,.93)
  for(let i=0;i<7;i++)b.box(i%2?plank:timber,.015,-.09-i*.155,0,.09,.158,2.12)
  b.box(steel,.038,-.015,0,.1,.049,2.17)
}

// A separate white structure on the skyline, behind the uncovered gates.
function ridge(b,lane,height){
  const x=lane.x-lane.h.length-8.6,z=lane.z+1.6
  const y=height(x,z)+3.36
  for(const side of signs){
    const px=x+side*2.7
    for(const s of signs){
      const pz=z+4*s
      const base=height(px,pz)-.45
      b.box(steel,px,(base+y)/2,pz,.091,y-base,.091)
      b.rail(snow,px,y,pz,px,y+1.48,z,.075)
      b.rail(0xb6c4c9,px,y,pz,px,y,z,.17,.13)
    }
    for(let i=0;i<=6;i++){
      const dz=(i-3)*1.32
      b.box(0xd3dadb,px,y+.74*(1-Math.abs(dz)/4),z+dz,.052,.04+1.48*(1-Math.abs(dz)/4),.062)
    }
  }
  for(let i=-16;i<=16;i++)b.box(snow,x,y+1.5-Math.abs(i)*.089,z+i*.26,5.9,.095,.284)
}

function tower(b,slope,height){
  const {along,across,deck}=judge
  const x=slope.x+along,z=slope.z+across
  const y=height(x,z)+deck
  for(const s of signs){
    const px=x+s*1.12, pz=z+s*.84
    for(const t of signs){
      const ground=height(px,z+t*.84)-.5
      b.box(steel,px,(ground+y)/2,z+t*.84,.074,y-ground,.074)
      b.box(steel,px,y+.51,z+t*.84,.056,1.07,.056)
    }
    for(let i=0;i<=Math.ceil(deck/.78);i++){
      b.box(timber,x,y-.21-i*.78,pz,2.33,.092,.063)
      b.box(timber,px,y-.21-i*.78,z,.063,.092,1.72)
    }
    b.box(steel,x,y+1.03,pz,2.31,.048,.048)
    b.box(steel,px,y+1.03,z,.048,.048,1.73)
    b.beam(steel,x-1.12,y-.29,x+1.12,y-deck,pz,.043)
  }
  b.box(timber,x,y-.09,z,2.59,.23,2)
  for(let i=0;i<4;i++)b.box(i%2?plank:timber,x,y-.27-i*.119,z,2.37,.114,1.84)
  const bottom=height(x+1.21,z)-.35
  for(const s of signs)b.box(steel,x+1.21,(bottom+y)/2,z+s*.27,.056,y-bottom,.054)
  for(let rung=y-.26;rung>bottom;rung-=.3)b.box(steel,x+1.21,rung,z,.049,.044,.54)
  b.box(steel,x-1.12,y+1.45,z+.84,.044,2.96,.044)
  // Small tricolour on the uphill corner.
  for(let i=0;i<9;i++){
    const dz=z+.84+(i+.5)*.117, wave=.079*Math.sin(i*.66)
    for(const [color,dy,h] of [[0x228455,.15,.26],[0xfffdfa,0,.04],[0xc43538,-.15,.26]])
      b.box(color,x-1.12+wave,y+2.55+dy-.015*i,dz,.026,h,.124)
  }
}

// One atlas and one draw call for both rows. Place ticks by arc length
// along the hill, independently of the plywood panel joints.
export function metreMarks(h){
  const marks=[]
  for(let m=10;m<=70;m++){
    const x=h.atDistance(m)
    const span=h.distance(x)-h.distance(x-.05)
    marks.push({m,d:x-.05*(h.distance(x)-m)/span})
  }
  return marks
}

function numbers(group,slope){
  const {x,y,z,h,width}=slope
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=1024
  const ctx=canvas.getContext('2d')
  ctx.font='bold 70px sans-serif'
  ctx.textAlign='center'
  const pos=[],uv=[],indices=[]
  for(const [i,{m,d}] of metreMarks(h).entries()){
    const col=i%8,row=Math.floor(i/8)
    ctx.fillStyle=m===50?'#ac2e20':'#1c2328'
    ctx.fillText(String(m),col*128+64,row*128+69)
    ctx.fillRect(col*128+61,row*128+77,6,46)
    for(const s of signs){
      const start=pos.length/3
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const dist=d-s*(u-.5)*.51
        pos.push(x+dist,y+h.ground(dist)+.075+.49*v,z+s*(width(dist)-.069))
        uv.push((col+u)/8,1-(row+1-v)/8)
      }
      indices.push(start,start+1,start+2,start,start+2,start+3)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(indices)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}))
  mesh.name='K50 metres'
  group.add(mesh)
}

export function landing50(b,group,slope,height){
  const {x,y,z,width,h}=slope
  for(const s of signs){
    for(let i=0;i<113;i++){
      const a=i*1.2, c=a+1.2
      const p=z+s*width(a), q=z+s*width(c)
      const ya=y+h.ground(a), yc=y+h.ground(c)
      b.rail(i%3===0?0xcbbd9e:0xd9ceaf,x+a,ya+.25,p,x+c,yc+.25,q,.649,.08)
      b.rail(snow,x+a,ya+.609,p,x+c,yc+.609,q,.075,.123)
      b.box(dark,x+a,ya+.25,p+s*.048,.054,.74,.071)
    }
  }
  numbers(group,slope)
  tower(b,slope,height)
  ridge(b,slope.lanes[0],height)
}

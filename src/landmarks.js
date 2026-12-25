import * as T from 'three'
import {maidan,race,roadZ,ice,valleyHeight,stairZ} from './valley.js'

const white=0xeff4f9, steel=0x8295a1, asphalt=0x525e70, paving=0x98a5ac
const gold=0xf5ae25,blue=0x3577ba,red=0xc44434,green=0x2d9c82
const tau=2*Math.PI

// Batch the fabric, paving and curved surfaces with flat, per-face colours.
class Panels {
  vertices=[]
  colors=[]
  triangle(color,a,b,c){
    this.vertices.push(...a,...b,...c)
    const rgb=new T.Color(color).toArray()
    this.colors.push(...rgb,...rgb,...rgb)
  }
  quad(color,a,b,c,d){
    this.triangle(color,a,b,c)
    this.triangle(color,a,c,d)
  }
  finish(group){
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.Float32BufferAttribute(this.vertices,3))
    geometry.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    geometry.computeVertexNormals()
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}))
    mesh.receiveShadow=true
    group.add(mesh)
  }
}

// A lap is two true straights and two semicircles. Each cross-section
// maps (radius, elevation) to a point on the infield, track or rail.
function oval(x,y,z,length,across=false){
  const sections=[]
  const end=length/2
  for(const s of [-1,1]){
    for(let i=0;i<=48;i++){
      const angle=Math.PI*i/48
      sections.push((r,h)=>{
        const u=s*(end+r*Math.sin(angle)),v=r*Math.cos(angle)*s
        return across?[x+u,y+h,z+v]:[x+v,y+h,z+u]
      })
    }
  }
  return (g,r0,r1,h,color)=>{
    for(let i=0;i<sections.length;i++){
      const a=sections[i],b=sections[(i+1)%sections.length]
      g.quad(color,a(r0,h),a(r1,h),b(r1,h),b(r0,h))
    }
  }
}

function stands(g,b){
  const {x,z,y,radius,straight}=maidan
  const track=oval(x,y,z-19,38)
  const plaza=oval(x,y,-99,26)
  plaza(g,0,49,.09,paving)
  plaza(g,48.5,49,.12,white)
  b.box(paving,x,y+.045,-148,103,.055,30)
  track(g,0,23,.14,0x699148)
  track(g,23,29,.13,asphalt)
  for(let i=0;i<=5;i++)track(g,23+1.16*i,23.09+1.16*i,.146,0xc3c5b8)
  const straightBays=8,curveBays=16,count=2*straightBays+curveBays
  function at(i,r,h){
    const t=i-straightBays
    const a=Math.PI*Math.max(0,Math.min(1,t/curveBays))
    const dz=Math.min(t,0,curveBays-t)*straight/straightBays
    return [x-r*Math.cos(a),y+h,z+dz+r*Math.sin(a)]
  }
  for(let i=0;i<count;i++){
    const p=(r,h)=>at(i,r,h),q=(r,h)=>at(i+1,r,h)
    g.quad(0x667485,p(29,.16),p(45,.16),q(45,.16),q(29,.16))
    // Banks of ochre seats, dark radial stairs, open white lattice roof.
    for(let n=0;n<16;n++){
      const r=29.4+n*.84,h=.47+n*.38
      g.quad(n%2?0xf9bd47:0xf5a835,p(r,h),p(r+.84,h),q(r+.84,h),q(r,h))
      g.quad(0xd07c33,p(r,h-.38),p(r,h),q(r,h),q(r,h-.38))
    }
    // Break the outside into open bays under the seating.
    g.quad(0x65595a,p(40,.06),q(40,.06),q(40,5.3),p(40,5.3))
    g.quad(0xb68c67,p(42.84,5.3),q(42.84,5.3),q(42.84,6.17),p(42.84,6.17))
    for(const h of [.65,1.14,5.3,6.24])b.rail(white,...p(43,h),...q(43,h),.12)
    if(i%4===0){
      b.rail(white,...p(43,.22),...q(43,5.4),.15)
      b.rail(white,...q(43,.22),...p(43,5.4),.15)
    }
    if(i%3===0)b.rail(asphalt,...p(29.5,.4),...p(43,6.6),.21,1)
    if(i===0 || i===count-1){
      const edge=i===0?p:q
      g.triangle(0xa67b58,edge(29.4,.07),edge(42.84,.07),edge(42.84,6.21))
    }
    const inner=p(28,9.4),outer=p(radius,10.8),peak=at(i+.5,36,13.4)
    const back=q(radius,10.8),front=q(28,9.4)
    g.triangle(white,inner,outer,peak)
    g.triangle(0xdbe6ee,peak,back,front)
    for(const [a,c,color] of [[inner,front,i%3?blue:gold],[outer,back,[green,red,gold][i%3]]]){
      const mid=a.map((v,k)=>(v+c[k])/2)
      mid[1]-=.62
      const motif=mid.map((v,k)=>v*.48+peak[k]*.52)
      g.triangle(white,a,motif,peak)
      g.triangle(white,peak,motif,c)
      g.triangle(i%2?white:gold,a,mid,motif)
      g.triangle(i%2?color:white,mid,c,motif)
    }
    b.rail(white,...p(radius,.1),...outer,.25)
    b.rail(white,...p(43.6,6),...inner,.18)
    b.rail(white,...outer,...inner,.16)
    b.rail(white,...peak,...outer,.13)
    b.rail(white,...peak,...back,.13)
    b.rail(white,...peak,...inner,.12)
    b.rail(white,...peak,...front,.12)
  }
  b.rail(white,...at(count,radius,.1),...at(count,radius,10.8),.25)
  for(const s of [-1,1])b.box(steel,x+s*29,y+9.4,z-25,.18,18.8,.18)
  for(let i=0;i<5;i++){
    const u=x-17+8*i
    b.box(steel,u,y+1.6,z-59,.12,3,.12)
    b.box([blue,green,white,gold,red][i],u+.58,y+2.7,z-59,1.15,.7,.045)
  }
  entrance(g,b,x,y,-155)
  // Low turquoise round pavilion on the road side of the stands.
  const pavilion=oval(33,y,-150,0)
  pavilion(g,0,13,.13,0x78838a)
  pavilion(g,0,9,4.2,green)
  pavilion(g,0,3.8,4.46,0x5dc4b4)
  for(let i=0;i<12;i++){
    const a=i*tau/12
    b.box(white,33+7*Math.sin(a),y+2,-150+7*Math.cos(a),.28,4,.28)
    b.rail(white,33,y+4.74,-150,33+9*Math.sin(a),y+4.22,-150+9*Math.cos(a),.09)
  }
}

function entrance(g,b,x,y,z){
  const point=(i,r,h)=>[x+r*Math.cos(i*tau/16),y+h,z+r*Math.sin(i*tau/16)]
  b.box(0xd9b87a,x,y+.18,z,15,.26,13)
  for(let i=0;i<16;i++){
    const base=point(i,8,i%4===0?8:11)
    const next=point(i+1,8,(i+1)%4===0?8:11)
    const high=point(i,4.4,14),other=point(i+1,4.4,14)
    g.triangle(i%2?gold:white,base,high,next)
    g.triangle(i%2?blue:gold,high,next,other)
    g.triangle(i%2?red:blue,high,other,point(0,0,16))
    b.rail(white,...base,...next,.21)
    if(i%4===0){
      b.rail(white,...base,...point(i,8,.28),.38)
      for(const s of [-1,1])b.rail(white,...point(i,8,6),...point(i+s,8,11),.19)
    }
  }
  b.box(0xc2903f,x,y+17,z,.18,3,.18)
}

function races(g,b){
  const {x,z,y,radius:r,straight}=race
  const lap=oval(x,y,z,straight,true)
  lap(g,0,r-10,.075,0x9ca584)
  lap(g,r-30,r-27,.1,0x8e8666)
  lap(g,r-10,r+9,.09,0x8c6854)
  for(const d of [-8,-4,0,4,8])lap(g,r+d,r+d+.32,.105,0xb9987e)
  for(const d of [-11,10]){
    lap(g,r+d,r+d+.36,1.14,white)
    lap(g,r+d,r+d+.22,.59,0xb0b9bd)
    for(const s of [-1,1]){
      for(let i=0;i<36;i++){
        const a=i*Math.PI/36
        b.box(white,x+s*(straight/2+(r+d)*Math.sin(a)),y+.57,z+s*(r+d)*Math.cos(a),.2,1.14,.2)
      }
      for(let u=-straight/2;u<straight/2;u+=6)b.box(white,x+u,y+.57,z+s*(r+d),.2,1.14,.2)
    }
  }
  // Finish tower with a copper-green pyramidal roof beside the long stand.
  const tx=x+6,tz=-218
  b.box(0x964832,tx,y+6.6,tz,9,13.2,8)
  b.box(0x502e29,tx,y+14,tz,10,3.4,9)
  for(let i=-2;i<=2;i++)b.box(0xa4c6cf,tx+i*1.83,y+14,tz+4.54,1.53,2.1,.12)
  for(let i=0;i<4;i++){
    const corner=n=>[tx+6.4*Math.sign(Math.cos((n+.5)*tau/4)),y+15.8,tz+5.9*Math.sign(Math.sin((n+.5)*tau/4))]
    g.triangle(green,corner(i),corner(i+1),[tx,y+22,tz])
  }
  for(let i=-4;i<=4;i++)if(i!==0){
    const px=tx+i*13
    b.box(i%2?white:0xb8c6cc,px,y+2.4,tz,12.95,.36,9)
    for(let n=0;n<6;n++)b.box(0x556778,px,y+.2+n*.37,tz-3.5+n*1.41,12.85,.42,1.43)
    b.box(Math.abs(i)<3?green:white,px,y+6,tz,12.9,.26,9.8)
    for(const s of [-1,1])b.box(steel,px-6,y+3,tz+s*4,.26,6,.26)
  }
  for(let n=0;n<4;n++){
    const px=tx+85+n*35
    b.box(0xb7604d,px,y+2.8,tz,32,5.6,10)
    b.box(0x934352,px,y+5.65,tz,33,.3,11)
  }
}

export function buildValley(group,b,terrain){
  const g=new Panels()
  stands(g,b)
  races(g,b)
  approaches(g,b)
  district(g,b,terrain)
  g.finish(group)
}

// A ribbon follows the road centreline, including the descent to the oval.
function road(g,b,points,width,lamps=false){
  const curve=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)))
  const n=Math.ceil(curve.getLength()/2)
  function profile(i){
    const t=i/n,{x,z}=curve.getPointAt(t),v=curve.getTangentAt(t)
    return (offset,h=.2)=>{
      const px=x-v.z*offset,pz=z+v.x*offset
      return [px,valleyHeight(px,pz)+h,pz]
    }
  }
  let p=profile(0)
  for(let i=1;i<=n;i++){
    const q=profile(i)
    const strip=(a,c,color,h)=>g.quad(color,p(a,h),p(c,h),q(c,h),q(a,h))
    strip(-width-.7,width+.7,0xb4bdc1,.14)
    strip(-width,width,asphalt,.24)
    if(i%5<2)strip(-.09,.09,white,.28)
    for(const s of [-1,1]){
      strip(s*(width-.32),s*(width-.15),white,.27)
      if(lamps && i%18===0){
        const [x,y,z]=q(s*(width+1))
        b.box(steel,x,y+3.9,z,.19,8.4,.19)
        b.rail(steel,x,y+7.86,z,...q(s*(width-1),8.83),.17)
        b.box(0xd7dedd,...q(s*(width-1),8.8),.6,.24,.8)
      }
    }
    p=q
  }
}

function approaches(g,b){
  road(g,b,[[630,roadZ],[275,roadZ],[115,roadZ],[10,roadZ],[-140,roadZ],
    [-224,-213],[-284,-293],[-305,-445],[-321,-624],[-345,-900]],6,true)
  road(g,b,[[-120,-209],[-214,-229],[-269,-310],[-284,-433],[-297,-602],[-318,-900]],3.2)
  road(g,b,[[146,roadZ],[146,-130],[146,-80],[157,-58],[216,-53],[383,-53],[625,-6]],4.6,true)
  for(const x of [38,119])road(g,b,[[x,-159],[x,-183],[x,-185]],4.4)
  for(let i=0;i<13;i++)b.box(white,159,-5.88,roadZ-5+i*.82,3.8,.05,.41)
  for(const x of [-116,-35,-16,66,200,234,349,395]){
    const z=roadZ+2.7*(x%2===0?1:-1)
    b.box(x%3?0x344656:red,x,-5.38,z,4.6,1,1.92)
    b.box(0x567485,x,-4.75,z,2.7,.58,1.69)
  }
  // Parking by the open side and a line of coaches beside the stands.
  b.box(paving,130,maidan.y+.034,-113,23,.06,97)
  for(let i=0;i<4;i++){
    const z=-83-i*16
    b.box(0x374957,136,maidan.y+.22,z,3.6,.24,12.8)
    b.box(i%2?white:0xacc5d5,136,maidan.y+1.12,z,2.65,1.86,11.8)
    b.box(0x354757,136,maidan.y+2.23,z,2.68,1.25,11.8)
    b.box(white,136,maidan.y+3,z,2.71,.31,12)
    for(const s of [-1,1])for(const d of [-3.6,3.6])b.box(0x283642,136+s*1.3,maidan.y+.66,z+d,.23,.95,1.09)
  }
  for(let i=0;i<12;i++){
    const x=35+i*8
    for(const z of [-158,-44]){
      if(z===-158 && (x<52 || x>67 && x<100))continue
      b.box(steel,x,2.36,z,.11,5.6,.11)
      b.box(white,x,5.18,z,.47,.3,.49)
    }
  }
}

// Buildings share a small set of window bands and pitched snowy roofs.
// Far groves have a much simpler silhouette than the pines at the gates.
function district(g,b,terrain){
  let seed=1057
  const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647}
  const pick=list=>list[Math.floor(rand()*list.length)]
  const tree=(x,z,h,onSlope=false)=>{
    const y=onSlope?terrain(x,z):valleyHeight(x,z)
    const color=pick([0x283e3b,0x223337,0x354c40,0x46534c])
    const r=h*(.15+.085*rand()),rotation=rand()*tau
    const close=z> -260 && x> -225 && x<320
    const levels=close?4:2
    const sides=close?8:5
    for(let t=0;t<levels;t++){
      const base=t*.69/levels
      const side=a=>{
        const f=a*tau/sides+t+rotation,length=r*(1-base)*(a%2?.78:1.13)
        return [x+Math.cos(f)*length,y+h*(base+(a%2?.17:.09))-(close?0:.14*h),z+Math.sin(f)*length]
      }
      const tip=[x,y+h*(base+.31+.69/levels),z]
      for(let i=0;i<sides;i++){
        const a=side(i),c=side(i+1)
        g.triangle(color,a,c,tip)
        if(close && i%3===0){
          const cap=u=>[u[0],u[1]+h*.035,u[2]]
          g.triangle(0xa8becd,cap(a),cap(c),[x,tip[1]-.12*h,z])
        }
      }
    }
    if(close){
      b.box(0x504139,x,y+.13*h,z,.024*h,.31*h,.024*h)
      for(let i=0;i<8;i++){
        const edge=n=>[x+r*(Math.sin(n*tau/8)*1.6-.42),y+.08,z+r*(Math.cos(n*tau/8)*1.23-.43)]
        g.triangle(0xa8b9cf,[x,y+.08,z],edge(i),edge(i+1))
      }
    }
  }
  for(const [x,z,w,d,n,onSlope] of [[-460,-350,125,290,450],[528,-350,130,260,420],
    [345,-107,170,40,330],[255,-10,79,26,186],[-155,-117,74,45,157],
    [12,-116,13,35,53,true],[165,-115,8,44,55],[170,53,60,21,160],
    [340,-24,24,7,100],[-47,-134,23,26,40,true],[-225,-403,16,63,18],
    [645,-214,120,204,700],[-249,-457,13,38,34],[-164,-442,41,8,35]]){
    for(let i=0;i<n;i++){
      const px=x+(rand()*2-1)*w,pz=z+(rand()*2-1)*d,size=4+rand()*13
      // Keep the diagonal stairs clear of the young pines.
      const offset=onSlope && Math.abs(pz-stairZ(px))<3?6:0
      tree(px,pz+offset,onSlope?size*.17:size,onSlope)
    }
  }
  for(let i=0;i<145;i++){
    const x=-171+rand()*590
    tree(x,-201-rand()*3,2+rand()*4)
    if(x>152 || x<20)tree(x,-179+rand()*10,3+rand()*8)
  }
  for(let i=0;i<115;i++){
    const z=-338-rand()*360
    tree(-296+.075*(z+338)-rand()*4,z,3+rand()*9)
  }
  for(let i=0;i<320;i++)tree(-456+rand()*940,-665-rand()*15,3+rand()*10)
  const walls=[0xc9a48a,0xe3c18d,0xcacdd0,0xafa59c,0xc28268,0x99847a]
  const roofs=[0x65819a,0x9c5e55,0x617b73,0x527992,0x798795]
  function cottage(x,z){
    const y=valleyHeight(x,z),r=4+rand()*2,h=4+rand()*3
    const roof=pick(roofs)
    b.box(pick(walls),x,y+h/2-.6,z,2*r,h+1.2,9)
    for(const s of [-1,1]){
      const a=[x-r-.5,y+h,z+s*5],c=[x+r+.5,y+h,z+s*5]
      g.quad(s>0?roof:white,a,c,[x+r+.5,y+h+3,z],[x-r-.5,y+h+3,z])
      for(const edge of [a,c])g.triangle(roof,edge,[edge[0],y+h,z],[edge[0],y+h+3,z])
      b.box(0x41556c,x+s*r*.47,y+h*.59,z+4.54,r*.52,1.52,.17)
    }
  }
  // Leave the two carriageways and the frozen bay open.
  for(let row=0;row<8;row++){
    for(let i=0;i<54;i++){
      const x=-575+i*21+rand()*7,z=-691-row*19+rand()*6
      if(x>-375 && x< -294)continue
      cottage(x,z)
      if(i%4===0)tree(x-7,z+5,5+rand()*10)
      tree(x+8,z+rand()*11,4+rand()*9)
    }
  }
  for(let i=0;i<110;i++)cottage(-420-rand()*190,-250-rand()*410)
  for(let i=0;i<72;i++){
    const x=-311-rand()*5-(i/72)*27
    tree(x,-467-i*4,5+rand()*9)
  }
  for(let j=0;j<4;j++)for(let i=0;i<22;i++){
    const x=i*66-690+rand()*18,z=-890-j*67+rand()*21
    if(x> -390 && x< -275)continue
    const y=valleyHeight(x,z),levels=4+Math.floor(rand()*9),l=32+rand()*25
    b.box(pick(walls),x,y+levels*1.5-2,z,l,levels*3+4,18)
    b.box(white,x,y+levels*3+.4,z,l+1,.9,18.6)
    for(let n=0;n<levels;n++)b.box(0x637787,x,y+n*3+1.5,z+9,l-2,1.45,.1)
    for(let d=-l/2+3;d<l/2;d+=4)b.box(0xd7d7ca,x+d,y+levels*1.5,z+9.1,1,levels*3,.26)
  }
  const x=-484,z=-847,y=valleyHeight(x,z)+27
  const wheel=i=>[x+Math.cos(tau*i/32)*24,y+Math.sin(tau*i/32)*24,z]
  for(let i=0;i<32;i++){
    b.rail(white,...wheel(i),...wheel(i+1),1.25)
    b.rail(white,x,y,z,...wheel(i),.48)
    b.box(i%2?red:gold,...wheel(i),2,2,2)
  }
  for(const s of [-1,1])b.rail(white,x,y,z,x+11*s,y-30,z,2)
  // The shoreline is the intersection with the low basin, not a painted rim.
  g.quad(0x7fa8c1,[-317,ice,-377],[540,ice,-377],[540,ice,-710],[-317,ice,-710])
}

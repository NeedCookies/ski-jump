import * as T from 'three'
import {towerSite} from './retro.js'

// One shared crown of uneven, drooping boughs. Rotate and vary the aspect
// ratio of each instance so the ridge and young pines have distinct profiles.
export function pine(random,tiers,branches,winter=false){
  const vertices=[],colors=[]
  function face(a,b,c,color){
    vertices.push(...a,...b,...c)
    const rgb=color.toArray()
    colors.push(...rgb,...rgb,...rgb)
  }
  for(let tier=0;tier<tiers;tier++){
    const t=tier/tiers, level=.24+.72*t
    // A dense inner crown connects the tiers, including on distant trees.
    const tip=[0,Math.min(1.02,level+.26),0]
    for(let i=0;i<branches;i++){
      const radius=.116*(1-t*.75)
      const core=j=>[Math.cos(j*2*Math.PI/branches)*radius,level-.052,Math.sin(j*2*Math.PI/branches)*radius]
      face(tip,core(i),core(i+1),new T.Color(0x263e30))
      const a=i*2*Math.PI/branches+tier*2.39+random()*.29
      const length=(.17-.137*t)*(.68+random()*.56)
      const point=(d,w,h)=>[length*(d*Math.cos(a)-w*Math.sin(a)),level+h,
                             length*(d*Math.sin(a)+w*Math.cos(a))]
      const base=point(0,0,.03),top=point(.5,0,.047)
      const color=new T.Color(tier<3?0x223629:0x344934).multiplyScalar(.7+random()*.65)
      let last=point(.23,-.27,0)
      for(let j=0;j<=6;j++){
        const w=(j-3)*.125
        const reach=(1-Math.abs(w)*1.1)*(j%2?.72+random()*.33:.63)
        const next=point(reach,w,-.03+random()*.06-.043*(1-t))
        face(base,last,next,color)
        const cap=winter && j>0 && j<6 && (tier+i)%3!==0
        face(top,last,next,cap?new T.Color(0xb6cadd).multiplyScalar(.69+.26*Math.cos(i+j)):color)
        last=next
      }
      face(base,top,last,color)
      if(random()<.18)face(point(.21,-.11,.044),point(.58,0,.05),point(.4,.1,.036),new T.Color(0xd9e4ed))
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  return geo
}

export function woodland(group,ground,random,b,largeZ){
  function grove(tiers,branches,capacity){
    const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
    const trees=new T.InstancedMesh(pine(random,tiers,branches),material,capacity)
    trees.count=0
    trees.castShadow=trees.receiveShadow=true
    trees.userData.foliage=true
    group.add(trees)
    return trees
  }
  const near=grove(11,8,280),far=grove(6,5,1050)
  function plant(x,z,size){
    // Keep the outside of the K50 inrun open towards the lake. Pines
    // frame the stands from the hillside, not from inside the venue.
    if(z<largeZ-5){
      if(x>26 || x>-76 && z<largeZ-17)return
      if(x> -65 && x< -23)size*=.12
      else if(x>=-23 && x<21)size*=.45
    }
    // Keep a sightline from the gates to the judge between the two hills.
    if(x>-31 && x<-9 && z>largeZ+5 && z<largeZ+10)size=Math.min(size,3.8)
    const y=ground(x,z), width=(.84+random()*.64)*size
    const mat=new T.Matrix4().makeRotationY(random()*Math.PI*2)
    mat.scale(new T.Vector3(width,size,width))
    mat.setPosition(x,y,z)
    const crowns=z>largeZ-17 && z<48 && x>-55 && x<58?near:far
    crowns.setMatrixAt(crowns.count,mat)
    crowns.setColorAt(crowns.count++,new T.Color(0xffffff).multiplyScalar(.66+.56*random()))
    b.box(0x554539,x,y+size*.16,z,size*.022,size*.74,size*.022)
  }
  // An open left shoulder, an irregular skyline and a much denser
  // wooded bank to the right of K-50. Leave the approaches visible.
  for(let i=0;i<350;i++){
    const x=-70+random()*132
    const z=largeZ-8-random()*46
    const scale=x<-22 && x>-55 && z>largeZ-23 ? .42 : 1
    plant(x,z,(6+random()*10)*scale)
  }
  for(let i=0;i<96;i++)plant(-60-random()*18,random()*100-28,5+random()*9)
  for(let i=0;i<45;i++)plant(-49+random()*63,48+random()*26,7+random()*9)
  for(let i=0;i<57;i++)plant(-32+random()*40,16+random()*26,1+random()*3.3)
  for(let i=0;i<18;i++){
    const x=-41+random()*60
    if(x<-15 || x>10)plant(x,-11+random()*2,2+random()*6)
  }
  for(const x of [-47,-44,-39,-32,-27,-21,-14,-8,0,9,15,21,28]){
    plant(x,largeZ-7.5-random()*2.2,6+random()*5)
  }
  for(const [x,z,size] of [[11,-7.2,8],[24,-7.7,7],[32,-7.8,5],[0,9,3],[8,17,4],[12,18,3],[25,8,2]])plant(x,z,size)
  for(let i=0;i<108;i++)plant(129+random()*20,random()*140-70,6+random()*9)
  for(let i=0;i<295;i++){
    const x=48+random()*86
    plant(x,(i%2?29:largeZ-9)+(i%2?1:-1)*random()*46,6+random()*12)
  }

  // The K50 side of the clearing has scattered young trees.
  for(const x of [-47,-44,-33,-28,-23,-19])plant(x,largeZ+8.8,4+random()*4)
  // The K-30 start looks past pines into a broad clearing before K-50.
  for(const x of [-19,-16,-13,-10,-6,3,7,18,22,28])plant(x,-7.2-random()*2,x<5?2.2:5+random()*4)
  deciduous(group,ground,random,bare=>{
    bare(16.1,7.97,7.9)
    for(const x of [-21,4,19,29,39])bare(x,-7.55,3+random()*3)
    for(let i=0;i<10;i++)bare(-35+random()*40,21+random()*25,2+random()*4)
  })
}

function deciduous(group,ground,random,plant){
  const bark=new T.MeshLambertMaterial({color:0x56493f})
  const stems=[]
  const up=new T.Vector3(0,1,0)
  function twig(a,dir,r,depth){
    const end=a.clone().add(dir)
    const matrix=new T.Matrix4().makeRotationFromQuaternion(
      new T.Quaternion().setFromUnitVectors(up,dir.clone().normalize()))
    matrix.scale(new T.Vector3(r,dir.length()*1.05,r))
    matrix.setPosition(a.clone().lerp(end,.5))
    stems.push(matrix)
    if(!depth)return
    for(let i=0;i<(depth===3?4:3);i++){
      const heading=random()*6.28
      const next=new T.Vector3(Math.cos(heading),random()*.83,Math.sin(heading))
      next.multiplyScalar(.47*dir.length()).addScaledVector(dir,.52)
      next.setLength(dir.length()*(.61+random()*.22))
      twig(end,next,r*.52,depth-1)
    }
  }
  function bare(x,z,height){
    const base=new T.Vector3(x,ground(x,z)-.13,z)
    twig(base,new T.Vector3(-.06,.31,.033).multiplyScalar(height),height*.029,4)
  }
  plant(bare)
  const trees=new T.InstancedMesh(new T.CylinderGeometry(.56,1,1,5,1,true),bark,stems.length)
  stems.forEach((m,i)=>trees.setMatrixAt(i,m))
  trees.castShadow=true
  trees.userData.foliage=true
  group.add(trees)
}

export function historicForest(group,ground,random,site,b){
  const trees=new T.InstancedMesh(pine(random,6,6,true),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),1600)
  trees.castShadow=trees.receiveShadow=true
  trees.count=0
  trees.userData.foliage=true
  group.add(trees)
  deciduous(group,ground,random,bare=>{
    for(let i=0;i<1600;i++){
      const x=-114+random()*315,z=random()*144-72
      if(Math.hypot(x-towerSite.x,z-towerSite.z)<5)continue
      let gap=Infinity,nearStart=false
      for(const lane of site.lanes){
        const d=lane.along(x,z)
        if(Math.abs(d+lane.h.length)<15 && Math.abs(lane.across(x,z)+12)<7)nearStart=true
        if(d> -lane.h.length-9 && x<site.finish)gap=Math.min(gap,Math.abs(lane.across(x,z))-lane.width(d))
      }
      if(gap<3.6 || (x>105 && x<180 && Math.abs(z)<27))continue
      const nearSpan=(x< -19 && x> -88 && z> -23 && z< -5) || (x<2 && x> -57 && z>22 && z<48)
      const size=(6+random()*10)*((nearSpan||nearStart) ? .28 : gap<7 ? .56 : 1)
      if(i%8===0 && x<48){
        bare(x,z,size*.88)
        continue
      }
      const y=ground(x,z)
      const mat=new T.Matrix4().makeRotationY(random()*Math.PI*2)
      const w=size*(.87+.67*random())
      mat.scale(new T.Vector3(w,size,w))
      mat.setPosition(x,y,z)
      trees.setMatrixAt(trees.count,mat)
      trees.setColorAt(trees.count++,new T.Color(0xd0e1e9).multiplyScalar(.73+random()*.56))
      b.box(0x443738,x,y+.17*size,z,size*.024,.57*size,size*.024)
    }
  })
  // One low-detail crown for the distant tree line. Alternate the length
  // of the boughs and offset the snow caps to break up the silhouette.
  const crown=[],colors=[]
  const green=new T.Color(0x263e37),frost=new T.Color(0xabbccc)
  for(let tier=0;tier<6;tier++){
    const radius=.17-tier*.026,base=.19+.132*tier
    const tip=[0,base+.24,0]
    const ring=Array.from({length:14},(_,i)=>{
      const r=radius*(i%2?.54:.87+random()*.32)
      const a=i*Math.PI/7+tier*1.72
      return [r*Math.cos(a),base+random()*.065+(i%2?.039:0),r*Math.sin(a)]
    })
    for(let i=0;i<ring.length;i++){
      const a=ring[i],c=ring[(i+1)%ring.length]
      crown.push(...tip,...c,...a)
      colors.push(...green,...green,...green)
      if((tier+i)%3===0)continue
      const cap=p=>[.93*p[0],p[1]+.028,.93*p[2]]
      crown.push(0,base+.185,0,...cap(c),...cap(a))
      colors.push(...green,...frost,...frost)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(crown,3))
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  geo.computeVertexNormals()
  const belt=new T.InstancedMesh(geo,trees.material.clone(),3900)
  for(let i=0;i<belt.count;i++){
    const x=i<350?site.finish+random()*15:i<1100?-166+random()*73:-131+random()*320
    const z=i<1100?random()*224-112:(i%2?1:-1)*(51+random()*81)
    const size=6+random()*13,w=size*(.87+random()*.62)
    const matrix=new T.Matrix4().makeRotationY(random()*Math.PI*2)
    matrix.scale(new T.Vector3(w,size,w))
    const edge=Math.max(Math.abs(z)-76,-115-x)
    matrix.setPosition(x,ground(x,z)-.23*size-27*T.MathUtils.smoothstep(edge,0,100),z)
    belt.setMatrixAt(i,matrix)
  }
  group.add(belt)
}

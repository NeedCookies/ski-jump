import * as T from 'three'
import {clamp} from './physics.js'

const V=(...v)=>new T.Vector3(...v)
const ink=0x0b1629, navy=0x1e3558, blue=0x254d86, white=0xf5f8fc, red=0xe52235, rubber=0x17202b
const materials=new Map()
function mesh(parent,geometry,finish='cloth'){
  if(!materials.has(finish)) materials.set(finish,new T.MeshStandardMaterial({
    vertexColors:true,roughness:finish==='cloth'?.82:finish==='shell'?.32:.21,
    metalness:finish==='mirror'?.24:.03
  }))
  const part=new T.Mesh(geometry,materials.get(finish))
  parent.add(part)
  return part
}
function surface(position,color,indices){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(position,3))
  g.setAttribute('color',new T.Float32BufferAttribute(color,3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}
const signed=(a,p)=>Math.sign(a)*Math.abs(a)**p

// Cross-sections in local Y, with independent fore/aft and side radii.
// Shoes, hands and helmet each have their own outline and centreline.
function form(parent,rows,finish='cloth',power=1,n=24){
  const pos=[],col=[],indices=[]
  rows.forEach(([y,x,rx,rz,color,z=0],r)=>{
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n
      pos.push(x+rx*signed(Math.cos(a),power),y,z+rz*signed(Math.sin(a),power))
      new T.Color(color).toArray(col,col.length)
      if(!r) continue
      const k=(r-1)*n+i,b=(r-1)*n+(i+1)%n
      indices.push(k,k+n,b,b,k+n,b+n)
    }
  })
  const top=(rows.length-1)*n
  for(let i=1;i<n-1;i++)indices.push(0,i,i+1,top,top+i+1,top+i)
  return mesh(parent,surface(pos,col,indices),finish)
}

export function suit(body,head){
  form(body,[
    [-.102,-.017,.064,.125,navy],[-.064,-.021,.106,.166,navy],[.015,-.018,.123,.18,navy],
    [.09,-.012,.112,.166,navy],[.134,-.005,.105,.151,navy],[.137,-.005,.11,.155,red],
    [.155,-.004,.112,.157,red],[.158,-.004,.113,.158,white],[.23,-.005,.113,.163,white],
    [.32,-.008,.124,.184,white],[.376,-.01,.128,.198,white],[.382,-.01,.128,.198,red],
    [.449,-.013,.126,.203,red],[.49,-.014,.116,.208,red],[.516,-.014,.099,.201,red],
    [.545,-.01,.084,.144,red],[.568,0,.076,.085,ink],[.646,0,.066,.074,ink]
  ],'cloth',.82,36)
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=256
  const ctx=canvas.getContext('2d')
  ctx.textAlign='center'
  ctx.font='900 169px sans-serif'
  ctx.fillStyle='#102039'
  ctx.fillText('24',128,223)
  ctx.fillStyle='#fff'
  ctx.font='bold 28px sans-serif'
  ctx.fillText('АЛЬМЕТЬЕВСК',128,42)
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  const print=new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,alphaTest:.1})
  for(const s of [-1,1]){
    const patch=new T.PlaneGeometry(.245,.26,20,20)
    const p=patch.attributes.position
    for(let i=0;i<p.count;i++){
      const y=p.getY(i)+.314,z=p.getX(i)
      const row=clamp((y-.23)/.146)
      const depth=(.113+.015*row)*(1-Math.abs(z/(.163+.035*row))**2.44)**.41
      p.setXYZ(i,-.005-.005*row+s*(depth+.004),y,-z*s)
    }
    patch.computeVertexNormals()
    const bib=new T.Mesh(patch,print)
    bib.renderOrder=1
    body.add(bib)
  }
  // Jaw, balaclava, helmet with a low rear edge and a continuous goggle strap.
  form(head,[[-.156,.057,.032,.046,ink],[-.138,.052,.058,.068,ink],[-.115,.037,.078,.078,0xbf7656],
    [-.074,.039,.081,.088,0xd99065],[-.012,.026,.092,.096,0xecad81],[.05,0,.084,.084,0xe9aa75]],'cloth',.76)
  form(head,[[-.117,-.049,.057,.085,ink],[-.078,-.044,.076,.113,ink],[-.022,-.032,.103,.119,ink],
    [.012,-.019,.122,.121,ink],[.017,-.008,.14,.123,0xd4850b],[.046,-.009,.143,.124,0xffcb38],
    [.083,-.015,.123,.112,0xffe379],[.115,-.015,.093,.088,0xf0ac20],[.133,-.015,.057,.056,0xffcf53],
    [.14,-.018,.021,.022,0xffe49c]],'mirror',.93,36)
  form(head,[[-.046,-.018,.119,.122,ink],[-.04,-.018,.119,.124,white],
    [-.035,-.018,.119,.124,ink],[-.003,-.012,.128,.124,ink]],'shell')
  form(head,[[-.073,.087,.044,.086,ink],[-.058,.083,.061,.112,ink],
    [-.046,.084,.065,.114,0x236294],[-.022,.084,.068,.115,0x65e3ed],
    [.009,.082,.068,.115,0x103171],[.017,.08,.063,.112,ink],[.023,.076,.055,.103,ink]],'mirror',.66,32)
  form(head,[[-.091,.119,.015,.017,0xb67051],[-.08,.12,.028,.022,0xe89c70],
    [-.056,.107,.015,.012,0xf3b786]],'cloth',.9,10)
}

// Each sleeve and trouser leg is one deformable surface with a shared
// bend at the joint. Radii are measured along each bone, not scaled by pose.
const trousers=[
  [-.16,.045,.056,navy],[-.08,.099,.082,navy],[.03,.119,.092,navy],[.17,.117,.091,navy],
  [.38,.106,.087,navy],[.6,.089,.075,navy],[.78,.075,.069,navy],[.89,.072,.064,navy],
  [.97,.073,.064,navy],[1,.074,.065,navy],[1.07,.069,.061,navy],[1.2,.068,.06,navy],
  [1.35,.072,.064,navy],[1.53,.066,.057,navy],[1.75,.053,.05,navy],[1.84,.052,.049,ink],[2,.043,.039,ink]
]
const sleeves=[
  [-.245,.019,.016,blue],[-.21,.05,.045,blue],[-.115,.074,.062,blue],[.025,.082,.075,blue],
  [.18,.078,.072,blue],[.3,.069,.065,blue],[.32,.068,.064,white],[.45,.063,.061,white],
  [.46,.063,.061,blue],[.75,.055,.054,blue],[.92,.053,.053,blue],[1,.051,.05,blue],
  [1.2,.054,.052,blue],[1.4,.052,.047,blue],[1.76,.04,.038,blue],
  [1.84,.039,.038,blue],[1.86,.04,.038,ink],[2,.032,.033,ink]
]
export function fabric(group,arm){
  const rows=arm?sleeves:trousers,n=16
  const part=form(group,rows.map(([t,r,w,c])=>[t,0,r,w,c]),'cloth',1,n)
  part.frustumCulled=false
  const g=part.geometry,points=g.attributes.position
  points.setUsage(T.DynamicDrawUsage)
  const center=V(),x=V(),y=V(),z=V(),dir1=V(),dir2=V(),point=V()
  const rings=rows.map(([,r,w])=>Array.from({length:n},(_,i)=>[r*Math.cos(2*Math.PI*i/n),w*Math.sin(2*Math.PI*i/n)]))
  return (a,b,c,across)=>{
    dir1.subVectors(b,a).normalize()
    dir2.subVectors(c,b).normalize()
    for(let i=0;i<rows.length;i++){
      const t=rows[i][0]
      if(t<1)center.lerpVectors(a,b,t)
      else center.lerpVectors(b,c,t-1)
      y.lerpVectors(dir1,dir2,clamp((t-.8)/.4)).normalize()
      x.crossVectors(y,across).normalize()
      z.crossVectors(x,y)
      for(let f=0;f<n;f++){
        const [u,v]=rings[i][f]
        point.copy(center).addScaledVector(x,u).addScaledVector(z,v)
        points.setXYZ(i*n+f,point.x,point.y,point.z)
      }
    }
    points.needsUpdate=true
    g.computeVertexNormals()
  }
}

export function glove(parent,side){
  const hand=new T.Group()
  parent.add(hand)
  form(hand,[[-.032,0,.033,.036,ink],[-.018,0,.035,.038,white],[-.012,0,.035,.038,ink],
    [.015,0,.026,.033,ink],[.061,0,.022,.048,rubber],[.093,0,.018,.046,ink]],'cloth',.65,14)
  for(let i=0;i<4;i++){
    const z=(i-1.5)*.022*side,length=[.068,.085,.092,.084][i]
    form(hand,[[.085,0,.017,.011,ink,z],[.11,0,.014,.0105,ink,z*1.14],
      [.075+length,.006,.011,.009,rubber,z*1.43],[.086+length,.009,.006,.006,ink,z*1.46]],'cloth',1,8)
  }
  form(hand,[[.024,0,.021,.014,ink,.024*side],[.055,.009,.018,.018,ink,.049*side],
    [.096,.019,.012,.013,ink,.075*side],[.104,.021,.008,.007,ink,.078*side]],'cloth',1,10)
  return hand
}

export const toe=.199, pivot=.045, ankleHeight=.084
export function footwear(ski){
  const boot=new T.Group()
  ski.add(boot)
  boot.position.set(toe,pivot,0)
  form(ski,[[.018,.057,.17,.047,ink],[.034,.057,.17,.049,rubber],[.042,.057,.16,.046,ink]],'shell',.32)
  form(ski,[[.02,.216,.038,.057,red],[.063,.216,.036,.054,red],[.072,.22,.022,.05,ink]],'shell',.44)
  form(boot,[[-.005,-.137,.15,.058,ink],[.009,-.137,.152,.06,ink],[.012,-.137,.149,.061,red],
    [.022,-.137,.149,.061,red],[.025,-.137,.149,.063,white],[.054,-.138,.146,.064,white],
    [.069,-.145,.135,.064,white],[.082,-.174,.105,.062,white],[.109,-.193,.083,.062,white],
    [.146,-.2,.073,.064,white],[.17,-.199,.074,.065,white],[.176,-.2,.071,.064,ink]],'shell',.48)
  form(boot,[[.113,-.195,.083,.064,ink],[.119,-.196,.085,.066,ink],
    [.143,-.198,.08,.067,ink],[.147,-.198,.076,.066,red]],'shell',.53)
  for(let i=0;i<3;i++){
    const lace=form(boot,[[-.004,0,.01,.054,navy],[.004,0,.01,.054,navy]],'cloth',.48,12)
    lace.position.set(-.064-i*.023,.075+i*.01,0)
    lace.rotation.z=-.42
  }
  return boot
}

// The thin laminate, flat tail and short, shallow shovel share one profile.
// Keep the graphic bands on the ski even when it flexes through the transition.
export const tip=1.695
export function blade(ski){
  const pos=[],col=[],idx=[],rows=[]
  const cuts=[-.973,-.96,-.94,-.885,-.64,-.6,-.55,-.33,0,.39,.62,.65,.68,1.08,1.16,1.19,1.32,1.48,1.6,1.671,1.687,tip]
  const graphics=[ink,ink,white,red,white,navy,white,blue,blue,white,red,white,blue,white,red,white,blue,red,white,white,white]
  function point(d,top,s,color){
    const t=clamp((d-1.43)/.265)
    const w=.055-.006*t-.025*clamp((d-1.671)/.024)-.008*clamp((-.96-d)/.013)
    const y=.032*t*t+.004*Math.max(0,1-(d/.94)**2)+(top?.018-.008*t:0)
    rows.push([d,y])
    pos.push(d,y,s*w)
    new T.Color(color).toArray(col,col.length)
  }
  for(let i=0;i<graphics.length;i++){
    const count=Math.ceil((cuts[i+1]-cuts[i])/.05)
    for(let j=0;j<count;j++){
      const start=pos.length/3
      for(const d of [j,j+1].map(k=>T.MathUtils.lerp(cuts[i],cuts[i+1],k/count))){
        for(const [top,s,c] of [[1,-1,graphics[i]],[1,1,graphics[i]],[1,1,ink],[0,1,ink],
          [0,1,graphics[i]],[0,-1,graphics[i]],[0,-1,ink],[1,-1,ink]]) point(d,top,s,c)
      }
      for(let k=start;k<start+8;k+=2)idx.push(k,k+1,k+8,k+1,k+9,k+8)
    }
  }
  const last=pos.length/3-8
  idx.push(0,3,1,0,5,3,last,last+1,last+3,last,last+3,last+5)
  const geo=surface(pos,col,idx),p=geo.attributes.position
  mesh(ski,geo,'shell')
  const tangent=V(),normal=V()
  return (j,foot)=>{
    const ramp=j.phase==='ready'||j.phase==='run'
    const contact=j.phase==='air'?clamp(1-j.clearance/.24):1
    const base=ramp?j.y:j.h.ground(j.x)
    tangent.set(1,0,0).applyQuaternion(ski.quaternion)
    normal.set(0,1,0).applyQuaternion(ski.quaternion)
    for(let i=0;i<rows.length;i+=8){
      const d=rows[i][0],x=j.x+foot.x+d*tangent.x
      const ground=ramp?j.h.inrun(x):j.h.ground(x)
      const grade=ramp?j.h.runGrade(x):j.h.grade(x)
      const delta=(ground-base-foot.y-d*tangent.y)/(normal.y-grade*normal.x)
      const bend=contact*clamp(delta,-.018,ramp?.136:.108)
      for(let k=i;k<i+8;k++)p.setY(k,rows[k][1]+bend)
    }
    p.needsUpdate=true
    geo.computeVertexNormals()
  }
}

import * as T from 'three'

// One atlas and one draw call for both rows. Place ticks by arc length
// along the hill, independently of the plywood panel joints.
export function metreMarks(h,last=70){
  const marks=[]
  for(let m=10;m<=last;m++){
    const x=h.atDistance(m)
    const span=h.distance(x)-h.distance(x-.05)
    marks.push({m,d:x-.05*(h.distance(x)-m)/span})
  }
  return marks
}

export function numbers(group,slope,k){
  const {x,y,z,h,width}=slope
  const canvas=document.createElement('canvas')
  canvas.width=1024
  canvas.height=h.tagil?(k===120?4096:k===40?1024:2048):h.retro?2048:1024
  const ctx=canvas.getContext('2d')
  ctx.font='bold 70px sans-serif'
  ctx.textAlign='center'
  const pos=[],uv=[],indices=[]
  for(const [i,{m,d}] of metreMarks(h,h.tagil?h.lastMark:h.retro?k+22:k===50?70:38).entries()){
    const col=i%8,row=Math.floor(i/8)
    ctx.fillStyle=slope.lanes.some(l=>l.h.k===m)?'#ac2e20':'#1c2328'
    ctx.fillText(String(m),col*128+64,row*128+69)
    ctx.fillRect(col*128+61,row*128+77,6,46)
    for(const s of [-1,1]){
      const start=pos.length/3
      for(const [u,v] of [[0,0],[1,0],[1,1],[0,1]]){
        const dist=d-s*(u-.5)*.51
        pos.push(x+dist,y+h.ground(dist)+.075+.49*v,z+s*(width(dist)-.069))
        uv.push((col+u)/8,1-(row+1-v)*128/canvas.height)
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
  mesh.name='K'+k+' metres'
  group.add(mesh)
}

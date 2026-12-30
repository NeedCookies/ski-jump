import * as T from 'three'

// Centre the forest on -X, independently of the venue's panorama rotation.
// The right side of tagil.png contains only wooded hills and snowy clearings.
export function forestHorizon(map){
  const geo=new T.SphereGeometry(300,64,48,-Math.PI/2,Math.PI)
  const {position,uv}=geo.attributes,colors=[]
  for(let i=0;i<position.count;i++){
    const angle=(uv.getX(i)-.5)*Math.PI
    const elevation=Math.asin(T.MathUtils.clamp(position.getY(i)/300,-1,1))
    const v=.5+elevation*3/Math.PI
    uv.setXY(i,.94+.62*angle/Math.PI,v)
    const side=1-T.MathUtils.smoothstep(Math.abs(angle),1.32,Math.PI/2)
    const sky=1-T.MathUtils.smoothstep(elevation,.08,.32)
    const base=T.MathUtils.smoothstep(v+map.offset.y,.018,.135)
    colors.push(1,1,1,side*sky*base)
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,4))
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({
    map,vertexColors:true,transparent:true,side:T.BackSide,depthWrite:false,fog:false
  }))
  mesh.renderOrder=-9
  return mesh
}

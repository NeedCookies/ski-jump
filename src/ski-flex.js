import {BufferAttribute,Float32BufferAttribute} from 'three'
import {clamp,smooth} from './physics.js'

// The GLB has a single long quad on each face between the toe plate and
// the shovel. Add four cross sections there, preserving the skin weights.
export function prepareSki(mesh){
  const g=mesh.geometry.clone()
  const {position}=g.attributes
  const indices=[],cuts=[]
  const cut=(a,b,t)=>position.count+cuts.push({a,b,t})-1
  for(let i=0;i<g.index.count;i+=6){
    const quad=g.index.array.slice(i,i+6)
    const [a,b,c,,,d]=quad
    if(position.getX(c)-position.getX(a)<1){
      indices.push(...quad)
      continue
    }
    let left=a,right=b
    for(let s=1;s<=5;s++){
      const l=s===5?d:cut(a,d,s/5),r=s===5?c:cut(b,c,s/5)
      indices.push(left,right,r,left,r,l)
      left=l
      right=r
    }
  }
  g.setIndex(indices)
  for(const [name,attr] of Object.entries(g.attributes)){
    const size=attr.itemSize
    const values=new attr.array.constructor(attr.array.length+cuts.length*size)
    values.set(attr.array)
    let offset=attr.array.length
    for(const {a,b,t} of cuts)for(let k=0;k<size;k++){
      values[offset++]=attr.array[a*size+k]*(1-t)+attr.array[b*size+k]*t
    }
    g.setAttribute(name,new BufferAttribute(values,size,attr.normalized))
  }
  // Relative displacement in bind space. Preserve the upturned shovel.
  const x=g.attributes.position
  const delta=new Float32BufferAttribute(new Float32Array(x.count*3),3)
  for(let i=0;i<x.count;i++){
    const u=clamp((x.getX(i)-.229)/(1.68-.229))
    delta.setY(i,-.085*u*u)
  }
  g.morphTargetsRelative=true
  g.morphAttributes.position=[delta]
  mesh.geometry=g
  mesh.updateMorphTargets()
}

// Only the unsupported shovel flexes. Sample from air time for replay seeking.
export function skiFlex(j,side){
  if(j.phase!=='run' && j.phase!=='air')return 0
  const power=j.phase==='run'?j.leg(j[side]).power:side==='left'?j.pushLeft:j.pushRight
  const t=j.air
  if(t>=.54 || !power)return 0
  const load=power*smooth((j.x+1.35)/1.45)
  if(t<=.035)return load*(.68+.32*smooth(t/.035))

  // Start the damped oscillation at maximum bend with zero velocity.
  // Each half-cycle retains 58% of the previous peak.
  const halfCycles=(t-.035)/.09
  const decay=-Math.log(.58)
  const phase=Math.PI*halfCycles
  const bend=Math.exp(-decay*halfCycles)*(Math.cos(phase)+decay/Math.PI*Math.sin(phase))
  return load*bend*(1-smooth((t-.485)/.055))
}

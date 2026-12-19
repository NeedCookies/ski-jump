import * as T from 'three'
import {clamp} from './physics.js'
import {posture} from './pose.js'
import {ankleHeight,blade,fabric,footwear,glove,pivot,suit,toe} from './kit.js'

const V=(...v)=>new T.Vector3(...v)
const Z=V(0,0,1)
const along=(a,d)=>V(Math.cos(a)*d,Math.sin(a)*d,0)
const ankleAt=lift=>V(-toe,ankleHeight,0).applyAxisAngle(Z,-lift).add(V(toe,pivot,0))
const mix=T.MathUtils.lerp

export class Athlete extends T.Group {
  constructor() {
    super()
    this.body=new T.Group()
    this.head=new T.Group()
    this.add(this.body,this.head)
    suit(this.body,this.head)
    this.limbs=[-1,1].map(s=>{
      const ski=new T.Group()
      this.add(ski)
      return {s,ski,flexSki:blade(ski),boot:footwear(ski),leg:fabric(this,false),arm:fabric(this,true),
        hand:glove(this,s),knee:new T.Object3D(),shoulder:V(),elbow:V()}
    })
    this.traverse(o=>{if(o.isMesh&&!o.material.transparent)o.castShadow=true})
  }
  pose(j,firstPerson) {
    const {seat,glide,landing,stand,release,ski,torso,head,roll,shin,knee,telemark,flex,heel,
      spread,halfStance,crossing,plough,arms,rotate,drive}=posture(j)
    this.position.set(j.x,j.y+.017-.01*landing+.004*plough,0)
    for(const p of this.limbs) {
      const {s}=p
      const forward=s===j.frontFoot
      const shift=s*j.frontFoot*.334*telemark
      const foot=along(ski,shift)
      foot.z=s*halfStance
      // On the transition each boot sits on a different part of the curve.
      // The midpoint of a ski is ahead of its binding.
      const load=j.phase==='air' ? clamp(1-j.clearance/.32) : landing
      const under=j.x+foot.x
      const angle=mix(ski,Math.atan(j.h.grade(under+.34*Math.cos(ski))),load)
      foot.y=mix(foot.y,j.h.ground(under)-j.h.ground(j.x),load)
      if(forward)foot.y+=.043*crossing
      const uneven=s*glide*(.044*j.balance+.011*j.gust)
      p.ski.position.copy(foot)
      p.ski.rotation.set(j.balance*.25*glide-s*(.21*glide+.17*plough),-s*spread+uneven,angle+uneven,'ZYX')
      p.flexSki(j,foot)
      const lift=heel+(forward?0:.44*telemark)
      p.boot.rotation.z=-lift
      p.ankle=ankleAt(lift).applyQuaternion(p.ski.quaternion).add(foot)
    }
    // Work from the actual ankle positions after the boots have pivoted
    // and the skis have opened. Estimating from the binding centres leaves
    // slack in the legs, even with a fully extended knee in the pose.
    const legSpan=.9*Math.sin(knee/2)
    const legAngle=ski+shin+(Math.PI-knee)/2
    const hip=V()
    for(const {ankle,s} of this.limbs){
      const span=Math.sqrt(Math.max(0,legSpan**2-(ankle.z-.096*s)**2))
      hip.add(ankle).add(along(legAngle,span))
    }
    hip.multiplyScalar(.5)
    hip.z=0
    hip.lerp(V(-.35,.69,0),seat)
    // A tilted ski can move one ankle a little farther away than the
    // other. While airborne, move that ski with its boot, about the hip.
    const free=release*(1-landing)*clamp(j.clearance/.35)
    if(free>0)for(const p of this.limbs){
      const delta=hip.clone().sub(p.ankle)
      const span=Math.sqrt(Math.max(0,legSpan**2-(p.ankle.z-.096*p.s)**2))
      delta.z=0
      delta.multiplyScalar(free*(1-span/Math.max(.001,delta.length())))
      p.ski.position.add(delta)
      p.ankle.add(delta)
    }
    // Centre weight over the bindings. Keep the pelvis up and let the
    // knees absorb the impulse even when the landing costs all style points.
    const height=.883-.063*telemark-.144*flex+.109*stand-.09*plough
    hip.lerp(V(-.022*telemark-.061*flex-.085*plough,height,0),landing)
    for(const p of this.limbs){
      const {x,y,z}=p.ankle
      const reach=Math.sqrt(.8998**2-(z-p.s*.096)**2)
      const distance=Math.hypot(hip.x-x,hip.y-y)
      if(distance>reach)hip.lerp(V(x,y,0),1-reach/distance)
    }
    if(j.phase==='air'){
      const airborne=clamp(j.air/.2)*clamp(j.clearance/.65)
      this.position.x-=airborne*(.68*hip.x+.158*Math.cos(torso)-.148)
      this.position.y+=airborne*(.677-.78*hip.y-.18*Math.sin(torso))
      // Until the last few centimetres of ski clear the table, the tail
      // still rides along it while the boot rises.
      const tail=this.position.x-.973*Math.cos(ski)
      if(tail<0) this.position.y=Math.max(this.position.y,j.h.inrun(tail)+.973*Math.sin(ski)+.017)
    }
    this.body.position.copy(hip)
    this.body.rotation.set(-roll,0,torso-Math.PI/2)
    this.head.position.set(-.018+.056*landing,.687,0).applyQuaternion(this.body.quaternion).add(hip)
    this.head.rotation.z=head
    this.head.visible=this.body.visible=!firstPerson
    for(const p of this.limbs){
      const {s,ankle,shoulder,elbow,hand}=p
      const upper=hip.clone().add(V(0,0,s*.096))
      const axis=upper.clone().sub(ankle)
      const bend=Math.sqrt(Math.max(.0001,.45**2-axis.lengthSq()*.25))
      const joint=p.knee.position.lerpVectors(ankle,upper,.5)
        .addScaledVector(V(axis.y,-axis.x,s*.06*glide).projectOnPlane(axis.clone().normalize()).normalize(),bend)
      p.leg(upper,joint,ankle,Z)
      shoulder.set(.005,.477,s*.187).applyQuaternion(this.body.quaternion).add(hip)
      // Hands trail the hips, wrists stay in line with forearms. Rotate
      // whole arms out from the shoulders before absorbing the impact.
      const sweep=mix(.098+.21*rotate,1.51,arms)
      const trail=torso-.202-.075*drive*(1-rotate)+.334*rotate
      const level=s*(roll*.21+crossing*.13*j.frontFoot)-.135*flex
      const armDir=V(-Math.cos(trail)*Math.cos(sweep),
        mix(-Math.sin(trail),level+.012,arms),s*Math.sin(sweep)).normalize()
      armDir.lerp(V(-.18,-.95,s*(.16+.2*plough)),stand).normalize()
      const foreDir=armDir.clone()
      foreDir.x+=.048+.073*arms+.44*stand
      foreDir.y+=.044+.144*arms
      foreDir.z+=s*.018
      foreDir.normalize()
      elbow.copy(shoulder).addScaledVector(armDir,.308)
      hand.position.copy(elbow).addScaledVector(foreDir,.267)
      elbow.lerp(shoulder.clone().add(V(-.211,-.214,s*.066)),seat)
      hand.position.lerp(V(-.319,.785,s*.31),seat)
      const dir=hand.position.clone().sub(elbow).normalize()
      const normal=V(0,1,0).lerp(V(1,0,0),Math.max(stand,seat))
      const across=normal.clone().cross(dir).normalize()
      p.arm(shoulder,elbow,hand.position,across)
      hand.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(dir.clone().cross(across),dir,across))
    }
  }
}

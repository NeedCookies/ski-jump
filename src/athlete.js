import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {prepareSki,skiFlex} from './ski-flex.js'
import {smooth,clamp} from './physics.js'
import {posture,releaseFrame,flightFrame,glideLift} from './pose.js'

const V=(...v)=>new T.Vector3(...v)
const Q=()=>new T.Quaternion()
const X=V(1,0,0), Y=V(0,1,0), Z=V(0,0,1)
const turn=(axis,a)=>Q().setFromAxisAngle(axis,a)
const point=b=>b.getWorldPosition(V())
const orientation=b=>b.getWorldQuaternion(Q())
const mix=T.MathUtils.lerp
// Interpolate independent, irregular targets in simulation time. Never use
// render time or random samples here: replay seeks must reproduce each hand.
function drift(t,seed){
  const n=Math.floor(t)
  const sample=i=>{
    const v=Math.sin(i*127.1+seed*311.7)*43758.5453
    return 2*(v-Math.floor(v))-1
  }
  return mix(sample(n),sample(n+1),smooth(t-n))
}

// Carry the hips forwards over the boots while extending, then hand the
// legs back to the flight clip as they swing behind the body.
function driveLean(frame){
  const lean=-.16*smooth((frame-2)/(releaseFrame-2))*(1-smooth((frame-releaseFrame)/20))
  // Let the knees travel back as the thigh straightens. Use the same
  // rotation for the release anchor and the live pose.
  const finish=smooth((frame-11)/4)*(1-smooth((frame-15)/16))
  return lean+.08*finish
}
const seatedShin=T.MathUtils.degToRad(85)

// Work in the model's metre coordinate system, before placing it on the hill.
function orient(b,q){
  b.quaternion.copy(orientation(b.parent).invert().multiply(q))
}
function rotate(b,q){
  orient(b,q.multiply(orientation(b)))
}
function move(b,p){
  b.position.copy(b.parent.worldToLocal(p.clone()))
}

// Cache the authored local transforms, including the suit's corrective morph.
// Each render starts from a fresh sample, independent of previous mouse input,
// playback direction or frame rate. No second skinned character is needed.
function samples(model,animations,bones,suit){
  const mixer=new T.AnimationMixer(model)
  const pelvis=model.getObjectByName('Pelvis'),head=model.getObjectByName('Head')
  function sample(){
    return {
      rotation:bones.map(b=>b.quaternion.clone()),
      centre:pelvis.position.clone(),
      head:head.position.clone(),
      hip:point(pelvis),
      fit:suit.morphTargetInfluences[0]
    }
  }
  function clip(name){
    mixer.stopAllAction()
    const action=mixer.clipAction(T.AnimationClip.findByName(animations,name))
    action.setLoop(T.LoopOnce,1)
    action.clampWhenFinished=true
    action.play()
    return action
  }
  const rest=sample()
  clip('Telemark')
  mixer.update(0)
  const telemark=sample()
  const push=clip('PushOff')
  const frames=Array.from({length:flightFrame+1},(_,i)=>{
    push.time=i/60
    mixer.update(0)
    const pose=sample()
    if(i===releaseFrame){
      const ankle=point(model.getObjectByName('FootL'))
      pose.hip.sub(ankle).applyAxisAngle(Z,driveLean(i)).add(ankle)
    }
    return pose
  })
  mixer.stopAllAction()
  mixer.uncacheRoot(model)
  return {rest,telemark,frames}
}

export class Athlete extends T.Group {
  static async load(url){
    return new Athlete(await new GLTFLoader().loadAsync(url))
  }

  constructor({scene,animations}) {
    super()
    this.add(scene)
    const bone=name=>scene.getObjectByName(name)
    this.body=bone('Pelvis')
    this.spine=bone('Spine')
    this.neck=bone('Neck')
    this.head=bone('Head')
    this.helmet=bone('Helmet')
    this.suit=bone('Suit')
    this.bones=[]
    this.fit=[]
    scene.traverse(o=>{
      if(o.isBone)this.bones.push(o)
      if(o.isSkinnedMesh){
        o.castShadow=true
        o.frustumCulled=false
        if(o.morphTargetInfluences)this.fit.push(o)
      }
    })
    this.limbs=[-1,1].map(s=>{
      const joint=name=>bone(name+(s<0?'L':'R'))
      const thigh=joint('Thigh'),knee=joint('Shin'),foot=joint('Foot'),ski=joint('Binding')
      const blades=bone(s<0?'SkiL':'SkiR').children.filter(m=>m.isSkinnedMesh)
      blades.forEach(prepareSki)
      // The boot toe normally flexes against the binding. Once released
      // those vertices must follow the foot, or they stretch after the ski.
      const boots=bone(s<0?'BootL':'BootR').children.filter(m=>m.isSkinnedMesh).map(mesh=>{
        const attached=mesh.geometry,free=attached.clone()
        const indices=free.attributes.skinIndex.array
        const binding=mesh.skeleton.bones.indexOf(ski)
        const ankle=mesh.skeleton.bones.indexOf(foot)
        for(let i=0;i<indices.length;i++)if(indices[i]===binding)indices[i]=ankle
        return {mesh,attached,free}
      })
      const upper=point(knee).sub(point(thigh)),lower=point(foot).sub(point(knee))
      return {s,thigh,knee,foot,ski,pinRest:ski.position.clone(),boots,blades,arm:joint('UpperArm'),armRest:joint('UpperArm').position.clone(),elbow:joint('Forearm'),hand:joint('Hand'),
        upper,lower,a:upper.length(),b:lower.length(),toe:point(ski).sub(point(foot)),
        thighRest:orientation(thigh),shinRest:orientation(knee),
        footRest:orientation(foot),skiRest:orientation(ski)}
    })
    this.clips=samples(scene,animations,this.bones,this.fit[0])
  }

  sample(p){
    const {frames,rest,telemark}=this.clips
    const n=Math.floor(p.frame),a=frames[n],b=frames[Math.ceil(p.frame)]
    const t=p.frame-n
    this.body.position.lerpVectors(a.centre,b.centre,t)
    this.head.position.lerpVectors(a.head,b.head,t).lerp(telemark.head,p.landing).lerp(rest.head,p.seat)
    for(const mesh of this.fit)mesh.morphTargetInfluences[0]=mix(a.fit,b.fit,t)*(1-p.seat)*(1-p.landing)
    this.bones.forEach((bone,i)=>{
      const arm=/^(UpperArm|Forearm|Hand)/.test(bone.name)
      const leg=/^(Pelvis|Thigh|Shin|Foot|Binding)/.test(bone.name)
      bone.quaternion.slerpQuaternions(a.rotation[i],b.rotation[i],t)
        .slerp(telemark.rotation[i],leg?0:arm?p.arms:p.landing)
        .slerp(rest.rotation[i],p.seat+(arm?p.stand:0))
    })
  }

  // Solve the two bone lengths from the planted toe back to the hip.
  // This keeps the boot and heel cup on the same binding during a split.
  plant(leg,ankle,boot,blade){
    const {thigh,knee,foot,ski,upper,lower,a,b}=leg
    const hip=point(thigh),axis=hip.clone().sub(ankle)
    const length=axis.length()
    axis.normalize()
    const along=(length*length+b*b-a*a)/(2*length)
    const bend=V(axis.y,-axis.x,0).normalize()
    const joint=ankle.clone().addScaledVector(axis,along)
      .addScaledVector(bend,Math.sqrt(Math.max(0,b*b-along*along)))
    const aim=(from,to)=>Q().setFromUnitVectors(from.clone().normalize(),to.normalize())
    orient(thigh,aim(upper,joint.clone().sub(hip)).multiply(leg.thighRest))
    orient(knee,aim(lower,ankle.clone().sub(joint)).multiply(leg.shinRest))
    orient(foot,boot.multiply(leg.footRest))
    orient(ski,blade.multiply(leg.skiRest))
  }

  crouch(p){
    const centre=V(-.33,.68,0).applyAxisAngle(Z,-p.pitch)
    const hips=point(this.body).lerp(centre,p.seat)
    hips.y+=p.rise-.24*p.load
    move(this.body,hips)
    rotate(this.body,turn(Z,(-p.pitch-.27)*p.seat))
    for(const leg of this.limbs){
      // Solve in the ski plane so the shin leans forward even on steep gates.
      const ankle=V(0,.12,leg.s*.145)
      if(p.seat){
        const kneeY=ankle.y+leg.b*Math.sin(seatedShin)
        const kneeX=centre.x+Math.sqrt(leg.a**2-(kneeY-centre.y)**2)
        ankle.x=(kneeX-leg.b*Math.cos(seatedShin))*p.seat
      }
      this.plant(leg,ankle,Q(),Q())
      if(!p.seat)continue
      // The palms leave the beam as the shoulders come forward.
      const reach=V(-.33,.68,leg.s*.33).applyAxisAngle(Z,-p.pitch).sub(point(leg.arm)).normalize()
      const current=point(leg.hand).sub(point(leg.arm)).normalize()
      rotate(leg.arm,Q().slerp(Q().setFromUnitVectors(current,reach),p.seat))
    }
  }

  extend(frame){
    // Share knee extension between thigh and shin from the first frame.
    // Rotate both chains about the ankles and leave the bindings in place.
    const {thigh,knee,foot}=this.limbs[0]
    const ankle=point(foot),shin=point(knee).sub(ankle)
    const bend=shin.clone().negate().angleTo(point(thigh).sub(point(knee)))
    const progress=clamp((T.MathUtils.radToDeg(bend)-53.7)/116.3)
    const target=T.MathUtils.degToRad(47.2+22.9*progress)
    const delta=(target-Math.atan2(shin.y,shin.x))*smooth(frame)*(1-smooth((frame-9)/5))+driveLean(frame)
    for(const leg of this.limbs){
      rotate(leg.thigh,turn(Z,delta))
      rotate(leg.foot,turn(Z,-delta))
    }
    move(this.body,point(this.body).add(ankle.sub(point(foot))))
  }

  swing(leg,p,weight){
    // Measure lift in the table plane. The elbow rises first while the
    // forearm stays along the track, then the wrist catches up at release.
    const reach=point(leg.hand).sub(point(leg.arm)).normalize()
    const stroke=p.frame/releaseFrame
    const lift=Math.atan2(reach.y,-reach.x)
    const guideWeight=smooth(stroke/.4)
    const forearm=mix(lift,.20*smooth((stroke-.5)/.5),guideWeight)
    const guide=(joint,end,angle)=>{
      const direction=point(end).sub(point(joint)).normalize()
      const target=reach.clone().applyAxisAngle(Z,angle)
      rotate(joint,Q().slerp(Q().setFromUnitVectors(direction,target),weight))
    }
    guide(leg.arm,leg.elbow,lift-forearm-p.elbow)
    guide(leg.elbow,leg.hand,lift-forearm)
  }

  releaseArm(leg,p,j){
    // The later hand trails the shoulder. Ignore near-simultaneous releases
    // and cap the excursion even if one button was held through takeoff.
    const strength=smooth((leg.s*j.armDelay-.006)/.06)
    const t=j.air-j.armStart
    if(!strength || t<0 || t>=.68)return
    const pulse=age=>strength*smooth(age/.15)*(1-smooth((age-.15)/.47))*(1-p.arms)
    const shoulder=pulse(t),forearm=pulse(t-.045)
    rotate(leg.arm,turn(Y,leg.s*.36*shoulder))
    rotate(leg.arm,turn(Z,-.50*shoulder))
    rotate(leg.elbow,turn(Z,.17*(shoulder-forearm)))
    rotate(leg.elbow,turn(Y,leg.s*.12*forearm))
  }

  balanceArm(leg,p,j){
    const t=j.air,side=leg.s,seed=(j.motionSeed??0)+side*17+j.wind+3*j.quality
    const bank=j.shoulderBank??j.balance
    const reach=clamp(side*bank*1.65)
    const burst=smooth(.42+.8*drift(t*3.6,seed+1))
    const flutter=(.008+.024*burst+.025*reach)*drift(t*14,seed+2)
    const out=.30*reach+.055*drift(t*2.7,seed)+flutter+side*.045*j.gust
    const lift=.27+.059*drift(t*3.2,seed+3)+.018*drift(t*8,seed+4)
    // Lift along the rolled torso so a raised arm still reaches outwards.
    const across=Z.clone().applyAxisAngle(X,p.twist)
    const up=Y.clone().applyAxisAngle(X,p.twist)
    rotate(leg.arm,turn(up,side*out*p.correction))
    rotate(leg.arm,turn(across,-lift*p.correction))
    rotate(leg.elbow,turn(up,side*(.04*drift(t*5,seed+5)+flutter)*p.correction))
    rotate(leg.elbow,turn(across,.05*drift(t*4.2,seed+6)*p.correction))

    // Small independent wrist bends, with a faster tremor after a flick.
    const tremor=.035+.035*burst+.20*(j.wristShake??0)
    const bend=.09*drift(t*4.8,seed+7)+tremor*drift(t*21,seed+8)
    const sway=.075*drift(t*6.2,seed+9)+.72*tremor*drift(t*17,seed+10)
    rotate(leg.hand,turn(across,bend*p.correction))
    rotate(leg.hand,turn(up,side*sway*p.correction))
  }

  fly(p,j){
    // Keep the head above the hips across the full trim band. Lift the
    // chest as the jumper settles into flight, leaving the skis alone.
    rotate(this.spine,turn(Z,p.hinge+.16*p.flight+p.flexion))
    if(p.twist)rotate(this.spine,turn(X,p.twist))
    if(p.hinge)rotate(this.neck,turn(Z,-p.hinge))
    for(const leg of this.limbs){
      const sweep=leg.s<0?p.leftSweep:p.rightSweep
      if(sweep)this.swing(leg,p,sweep)
      if(p.correction)this.balanceArm(leg,p,j)
      if(j.armDelay && j.phase==='air')this.releaseArm(leg,p,j)
      // Fan out from the hip, leaving the straight knee and toe pin intact.
      const seed=leg.s>0?51:62
      const ripple=(.008*drift(j.air*3,seed)+.004*drift(j.air*9,seed+1))*p.correction*smooth((j.untilLand-.5)/.15)
      const shift=leg.s*p.transfer
      const fan=ripple-.16*shift
      const tuck=.09*shift+.008*drift(j.air*4,seed+2)*p.correction
      const drop=.07*p.gap-tuck
      const extra=(p.spread-T.MathUtils.degToRad(13))*p.flight+fan
      rotate(leg.thigh,turn(Y,leg.s*extra))
      rotate(leg.thigh,turn(Z,drop))
      rotate(leg.foot,turn(Z,p.boot-p.pitch-drop))
      // Moving the ankle inward must also narrow the V at the tip.
      rotate(leg.foot,turn(Y,-1.45*leg.s*fan))
      // Rolling a V would otherwise pitch one tip down and the other up.
      const axis=Y.clone().applyQuaternion(orientation(leg.ski))
      const bank=Math.asin(clamp(Math.tan(p.roll)*axis.z/Math.hypot(axis.x,axis.y),-1,1))*p.flight
      rotate(leg.ski,turn(Z,p.ski-p.boot+bank+.32*tuck))
      rotate(leg.ski,turn(Y,leg.s*p.close*.21))
    }
  }

  land(j,p){
    const {landing,telemark,stand,fall,dive,reach,plough,edging,pressure,crossing,flex,pitch}=p
    const tilt=-pitch
    // Start from the actual flying bindings. A direct blend of local knee
    // rotations would sweep the skis backwards through the snow.
    const feet=this.limbs.map(leg=>{
      const front=leg.s===j.frontFoot
      // Let the leading binding move out first, then bring the heel up.
      const stride=telemark*(1-fall)*(1+(front?.52:-.22)*(1-telemark))
      const x=(front?.22:-.49)*stride+(front?0:.026*p.drift)
      const slip=front?0:p.slip
      // The trailing foot opens first. Pull the tails back in as the
      // pressure on the edges falls, keeping the tips apart.
      const wedge=edging*(1+(front?-1:1)*.34*(1-plough))
      // Slide apart from the hips before the tips fan out. Keep each
      // boot aligned with its ski and leave clearance between the tails.
      const slide=(dive+fall)*(front?.94:1)
      const z=leg.s*(.145-.017*telemark+.23*wedge+.036*slip+.24*slide)
      const yaw=turn(Y,leg.s*(.15*crossing+.16*wedge-.16*slide*slide-(front?0:.036*p.wobble)))
      // As the shin rolls forward the heel must follow, pivoting at the toe.
      const heelAngle=j.missedLanding?66*smooth(j.runout/.27):front?0:20*stride
      const heel=turn(Z,-T.MathUtils.degToRad(heelAngle))
      const pin=V(.199,.032,0).applyQuaternion(yaw).add(V(x,0,z))
      const blade=orientation(leg.ski).multiply(leg.skiRest.clone().invert()).slerp(yaw,landing+(front?.16:-.16)*telemark*(1-landing))
      const boot=orientation(leg.foot).multiply(leg.footRest.clone().invert()).slerp(yaw.multiply(heel),landing)
      const ankle=point(leg.ski).lerp(pin,landing).sub(leg.toe.clone().applyQuaternion(boot))
      return {leg,ankle,boot,blade,front,pin}
    })
    this.body.quaternion.slerp(this.clips.telemark.rotation[this.bones.indexOf(this.body)],landing)
    const target=V(-.19*tilt-.06*(1-telemark)-.065*flex+.017*p.extraLoad-.045*pressure,
      .79+.156*stand-.123*flex-.032*edging-.067*pressure,0)
    if(reach){
      const pivot=feet.find(f=>f.front).ankle
      const axis=V(pivot.x,pivot.y,0)
      target.sub(axis).applyAxisAngle(Z,-.66*reach*(1-telemark)).add(axis)
    }
    // Roll over the boots before stretching out along the snow.
    if(dive){
      target.lerp(V(.977,.14,0),dive)
      target.x+=.16*Math.sin(Math.PI*dive)
      target.y+=.12*Math.sin(Math.PI*dive)
    }
    if(fall)target.lerp(V(-.61,.14,0),fall)
    // Swing around the leading ankle. A straight line cuts across the arc,
    // folding the knee in midair and extending it again before touchdown.
    const centre=target.clone()
    if(landing<1){
      const {leg,ankle,pin}=feet.find(f=>f.front)
      const start=point(this.body).sub(point(leg.foot))
      const end=target.clone().sub(pin).add(leg.toe)
      const angle=mix(Math.atan2(start.y,start.x),Math.atan2(end.y,end.x),landing)
      const radius=mix(Math.hypot(start.x,start.y),Math.hypot(end.x,end.y),landing*landing)
      centre.set(ankle.x+radius*Math.cos(angle),ankle.y+radius*Math.sin(angle),0)
    }
    // While the feet separate, let the rear boot follow the arc of the
    // leading leg instead of pulling the trailing knee straight again.
    if(telemark && landing<1){
      const lead=feet.find(f=>f.front).ankle
      const rear=feet.find(f=>!f.front).ankle
      const length=Math.hypot(centre.x-rear.x,centre.y-rear.y)
      const limit=Math.hypot(centre.x-lead.x,centre.y-lead.y)
      if(length>limit)rear.lerp(V(centre.x,centre.y,rear.z),1-limit/length)
    }
    for(const {leg,ankle} of feet){
      const reach=Math.sqrt((leg.a+leg.b-.0001)**2-(leg.s*.098-ankle.z)**2)
      const d=Math.hypot(centre.x-ankle.x,centre.y-ankle.y)
      if(d>reach)centre.lerp(V(ankle.x,ankle.y,0),1-reach/d)
    }
    move(this.body,centre)
    const upright=tilt*.83-.14*flex-p.forwardLean-.14*p.recovery+.18*stand-.09*edging-.14*pressure
    const torso=mix(upright,mix(tilt-1.14,-1.44,dive),reach)
    rotate(this.spine,turn(Z,mix(torso,1.65,fall)*landing))
    rotate(this.spine,turn(X,j.frontFoot*((.04+.06*flex)*telemark+.12*fall)))
    for(const {leg,ankle,boot,blade} of feet){
      this.plant(leg,ankle,boot,blade)
      if(dive){
        for(const [joint,end,down] of [[leg.arm,leg.elbow,.38],[leg.elbow,leg.hand,.16]]){
          const from=point(end).sub(point(joint)).normalize()
          const to=V(1,-down,leg.s*.26).normalize()
          rotate(joint,Q().slerp(Q().setFromUnitVectors(from,to),dive))
        }
      }
      if(plough){
        rotate(leg.arm,turn(X,leg.s*.22*plough))
        rotate(leg.arm,turn(Z,.08*edging))
        rotate(leg.elbow,turn(Z,.17*plough+.22*pressure))
      }
    }
  }

  slide(j,p){
    // Work in the slope plane. The hips carry the turn, shoulders and
    // limbs lag behind it. Distance stops accumulating when the body stops.
    const d=j.slideDistance
    const seed=j.motionSeed??0
    const side=Math.abs(j.balance)>.08?Math.sign(j.balance):Math.cos(seed)>0?1:-1
    const spin=side*(1.9+.45*Math.sin(seed)+.45*j.hardness)*(1-Math.exp(-d/16))
    const drag=(1-Math.exp(-d/2))*Math.exp(-d/23)
    const pivot=point(this.body)
    pivot.z+=side*.54*(1-Math.exp(-d/14))
    move(this.body,pivot)
    rotate(this.spine,turn(Y,-side*.35*drag))
    for(const leg of this.limbs){
      const swing=Math.sin(.48*d+leg.s)*drag
      rotate(leg.arm,turn(Y,-leg.s*(.65*drag+.2*swing)))
      rotate(leg.elbow,turn(Y,-leg.s*.36*drag))
      rotate(leg.knee,turn(Z,(j.missedLanding?-1:1)*(.46*drag+.17*swing)))
      rotate(leg.foot,turn(Z,.32*drag))
    }
    rotate(this.body,turn(Y,spin))
    // Binding bones are children of the boots. Override their transforms
    // after moving the body so each blade follows its own patch of snow.
    j.looseSkis.forEach((ski,i)=>{
      if(!ski)return
      const leg=this.limbs[i]
      const pos=V(ski.x-j.x,j.h.ground(ski.x)-j.y,ski.z).applyAxisAngle(Z,-p.pitch)
      pos.y+=.032
      move(leg.ski,pos)
      const pitch=Math.atan(j.h.grade(ski.x))-p.pitch
      orient(leg.ski,turn(Z,pitch).multiply(turn(Y,-ski.yaw)).multiply(leg.skiRest))
    })
  }

  pose(j,firstPerson=false) {
    const p=posture(j)
    this.position.set(0,0,0)
    this.rotation.set(0,0,0)
    this.limbs.forEach((leg,i)=>{
      leg.ski.position.copy(leg.pinRest)
      for(const {mesh,attached,free} of leg.boots)mesh.geometry=j.looseSkis?.[i]?free:attached
    })
    this.sample(p)
    for(const leg of this.limbs)leg.arm.position.copy(leg.armRest)
    for(const leg of this.limbs){
      const flex=skiFlex(j,leg.s<0?'left':'right')
      for(const blade of leg.blades)blade.morphTargetInfluences[0]=flex
    }
    if(p.seat||p.load||p.rise)this.crouch(p)
    if(p.frame>0 && p.frame<releaseFrame+20)this.extend(p.frame)
    if(p.lean)rotate(this.spine,turn(X,-p.lean))
    if(p.leftSweep || p.rightSweep || p.hinge || p.boot!==p.pitch || p.flight)this.fly(p,j)
    if(j.phase==='air' && p.flight){
      // Adjust the authored gaze by up to one degree as the descent steepens.
      const descent=T.MathUtils.radToDeg(Math.atan2(-j.vy,j.vx))
      const nod=2*smooth((descent-20)/20)-1
      rotate(this.head,turn(Z,-(glideLift+T.MathUtils.degToRad(nod))*p.flight*(1-p.landing)))
    }
    let offset
    if(j.phase==='air' && p.frame>=releaseFrame){
      // The Blender clip pivots about fixed bindings. In the air the legs
      // swing behind the jumper, not the jumper around stationary boots.
      // Transfer the reference from release to glide in the same clip time.
      const start=this.clips.frames[releaseFrame].hip.clone().applyAxisAngle(Z,p.releasePitch)
      const end=this.clips.frames[flightFrame].hip.clone().applyAxisAngle(Z,p.pitch)
      const glide=V(mix(end.x,.16,.76),mix(end.y,.72,.72),0)
      const progress=smooth((p.frame-releaseFrame)/(flightFrame-releaseFrame))
      offset=start.lerp(glide,progress).sub(point(this.body).applyAxisAngle(Z,p.pitch))
    }
    if(p.shoulderLift){
      const lift=V(0,p.shoulderLift,0).applyAxisAngle(Z,-p.pitch)
      for(const {arm} of this.limbs)move(arm,point(arm).add(lift))
    }
    if(p.landing)this.land(j,p)
    if(j.fallen)this.slide(j,p)
    this.helmet.visible=this.suit.visible=!firstPerson
    // Bank around the longitudinal ski axis even when the boots pitch up.
    this.rotation.set(p.roll,0,p.boot,'ZXY')
    this.rotateZ(p.pitch-p.boot)
    this.position.set(j.x,j.y+.015,0)
    if(offset)this.position.addScaledVector(offset,1-p.landing)
    if(j.phase==='air'){
      // Rotating the legs around the bindings would lift the hips a
      // second time. Let the skis drop instead, within the available gap.
      this.position.y-=1.2*p.landing*(1-p.landing)*smooth(j.clearance/.85)
      const tail=this.position.x-.96*Math.cos(p.ski)
      // Fade the last bit of tail support as the ski clears the lip.
      // Dropping it in a single frame makes an early jump snap down.
      const support=smooth(j.air/.04)*(1-smooth(tail/(.14*j.vx)))
      if(support){
        const floor=j.h.inrun(tail)+.96*Math.sin(p.ski)+.015
        this.position.y+=support*Math.max(0,floor-this.position.y)
      }
    }
  }
}

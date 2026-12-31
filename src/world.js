import * as T from 'three'
import {Athlete} from './athlete.js'
import {course} from './course.js'
import {aisle,runHalfWidth} from './retroStart.js'
import {clamp} from './physics.js'
import {complex} from './terrain.js'
import {forestHorizon} from './horizon.js'
import {judge30} from './training.js'
import {judge} from './k50.js'
import {towerSite} from './retro.js'
import {maidan} from './valley.js'

const V = (x,y,z)=>new T.Vector3(x,y,z)
const mix=T.MathUtils.lerp

function sky() {
  const geo=new T.SphereGeometry(340,100,64)
  const pos=geo.attributes.position, uv=geo.attributes.uv
  const tint=[]
  // Keep the sphere seam continuous at the back of the panorama.
  for(let i=0;i<pos.count;i++) {
    const a=Math.PI*(1-2*uv.getX(i))
    uv.setXY(i,.72+a/Math.PI,.5+Math.asin(clamp(pos.getY(i)/340,-1,1))*3/Math.PI)
    // Below the panorama fade to haze instead of stretching its last
    // row into vertical stripes during the high aerial view.
    tint.push(1,1,1,T.MathUtils.smoothstep(uv.getY(i),.018,.135))
  }
  geo.setAttribute('color',new T.Float32BufferAttribute(tint,4))
  const map=new T.TextureLoader().load('/valley.png')
  map.wrapS=T.MirroredRepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  return new T.Mesh(geo,new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false,vertexColors:true,transparent:true}))
}

export function followCamera(camera,j,mode,aspect) {
  const {x,y,h}=j
  const portrait=aspect<1
  const flight=T.MathUtils.smoothstep(j.air,0,.68)
  const start=1-T.MathUtils.smoothstep(j.time,0,1.15)
  const stop=T.MathUtils.smoothstep(j.runout,0,1.35)
  const incline=x<0?-h.runGrade(x): -h.grade(x)
  let eye,aim
  if(mode===0) {
    const back=3.55+flight*.9+stop*.8-(h.k===50?1.32:h.retro?.76:0)*start
    const above=Math.max(2.1,back*incline+.97)+flight*.5-(h.k===50?.33*start:0)
    eye=V(x-back,y+above,.68*start+1.4*flight+.85*stop)
    aim=V(x+1.55,y+.49+start*.12,0)
    camera.fov=portrait?76:65
  } else if(mode===1) {
    const scale=portrait && h.k!==50?1/aspect:1
    // Reduce perspective tilt of the near ski in the side view.
    const glide=flight*(1-T.MathUtils.smoothstep(j.runout,0,.65))
    eye=V(x+.78,y+1.01-.60*glide,3.42*scale)
    // Keep the outstretched hands above the landing message on a fall.
    const dive=j.missedLanding?T.MathUtils.smoothstep(j.runout,0,.42):0
    aim=V(x+.56+.15*dive,y+.28+.34*stop-dive*(.27+.34*stop+.60*incline),0)
    // On narrow screens widen the lens instead of backing into the bank.
    camera.fov=portrait && h.k===50?2*Math.atan(Math.tan(27*Math.PI/180)/aspect)*180/Math.PI:
      portrait?54:49+2*stop
  } else if(mode===3) {
    // At the lip, facing uphill across the inrun, then pan with the jumper.
    const transition=T.MathUtils.smoothstep(x,-3.3,1.9)
    eye=V(Math.max(1.85,x+.25),mix(.47,y+1.6,transition),-mix(1.18,4.35,transition)*(portrait?1.32:1))
    aim=V(x+.25,y+.63,mix(.92,0,transition))
    camera.fov=portrait?68:46
  } else if(mode===4) {
    // Look uphill, holding the skier against the slope rather than the sky.
    const distance=portrait?6.35:4.62+.75*stop
    const low=T.MathUtils.smoothstep(j.air,0,.54)*(1-T.MathUtils.smoothstep(j.runout,0,.7))
    const offset=1.22-incline*distance*.46-low*1.52
    const floor=x+distance<0 ? h.inrun(x+distance) : h.ground(x+distance)
    eye=V(x+distance,Math.max(floor+.43,y+offset),.33+stop*1.14)
    aim=V(x+.3,y+.31+.14*stop,0)
    camera.fov=portrait?65:49
  } else {
    eye=V(x+.4+flight*.69,y+.98+.5*start+.57*stop,0)
    const pitch=j.pitch*.18*flight*(1-stop)
    aim=V(eye.x+9,eye.y-9*(mix(incline,.38,flight*(1-stop))*.83+.085+pitch),0)
    camera.fov=portrait?87:78
  }
  camera.aspect=aspect
  camera.updateProjectionMatrix()
  camera.position.copy(eye)
  camera.lookAt(aim)
  if(mode===2) camera.rotateZ(-j.balance*.32*flight*(1-stop))
}

export function overviewCamera(camera,site,aspect,view) {
  const {origin}=site
  const {h}=origin
  camera.aspect=aspect
  if(h.tagil){
    const {both,yaw:a,elevation:tilt,zoom}=view
    const target=both?V(52-origin.x,51-origin.y,-origin.z):V(-h.fullLength*.5,h.inrun(-h.fullLength)*.58,0)
    const radius=(both?206:h.fullLength*1.42)*zoom*Math.max(1,.86/aspect)
    camera.position.set(Math.sin(a)*Math.cos(tilt),Math.sin(tilt),Math.cos(a)*Math.cos(tilt)).multiplyScalar(radius).add(target)
    camera.lookAt(target)
    camera.fov=both?48:44
  }else if(h.retro){
    // Close up, frame the selected truss. Pulling back centres both hills.
    const {yaw=.31,elevation=.36,zoom=1,both=false}=view??{}
    const angle=both?yaw+origin.heading:yaw
    const wide=both?1:T.MathUtils.smoothstep(zoom,1,2.55)
    const centre=V(-31-origin.x,58-origin.y,-origin.z).applyAxisAngle(V(0,1,0),origin.heading)
    const close=1-T.MathUtils.smoothstep(zoom,.34,1)
    const target=V(-h.length*(.51+.205*close),h.inrun(-h.length)*.43,0).lerp(centre,wide)
    const radius=Math.min(275,(both?197:h.length*1.55)*zoom*Math.max(1,.82/aspect))
    const horizontal=radius*Math.cos(elevation)
    camera.position.set(horizontal*Math.sin(angle),radius*Math.sin(elevation),horizontal*Math.cos(angle)).add(target)
    camera.lookAt(target)
    camera.fov=42
  }else{
    camera.position.set(65-origin.x,5-origin.y,-origin.z)
    camera.fov=2*Math.atan(Math.tan(.304)*Math.max(1,1.38/aspect))*180/Math.PI
    camera.lookAt(-origin.x,18-origin.y,-origin.z)
  }
  camera.updateProjectionMatrix()
}

// Angles belong to the viewer, independent of flight controls and replay time.
export function orbitCamera(camera,j,site,aspect,{yaw,elevation,distance}){
  const {origin,height}=site
  const aim=V(j.x+.18,j.y+.72,0)
  const radius=distance*Math.cos(elevation)
  const offset=V(radius*Math.sin(yaw),distance*Math.sin(elevation),radius*Math.cos(yaw))
  // Keep the entire sight line clear of the uphill bank, including when
  // the camera is beyond the crest. Only lift the free camera.
  for(let i=1;i<=12;i++){
    const t=i/12, x=aim.x+offset.x*t,z=offset.z*t
    const [px,pz]=origin.h.retro?origin.toWorld(x,z):[origin.x+x,origin.z+z]
    let floor=height(px,pz)-origin.y
    if(x<0 && Math.abs(z)<1)floor=Math.max(floor,j.h.inrun(Math.max(-j.h.length,x)))
    if(j.h.k===50 && x<-j.h.length){
      // The three benches and rear guardrail stand above the terrain mesh.
      const rise=Math.min(2.25,-x-j.h.length)
      const rail=j.h.inrun(-j.h.length-rise)+.35+.30*rise
      floor=Math.max(floor,mix(rail,floor,T.MathUtils.smoothstep(Math.abs(z),1.85,2.7)))
    }
    offset.y=Math.max(offset.y,(floor+.32-aim.y)/t)
  }
  camera.aspect=aspect
  camera.fov=2*Math.atan(Math.tan(Math.PI/7)/Math.min(aspect,1))*180/Math.PI
  camera.updateProjectionMatrix()
  camera.position.copy(aim).add(offset)
  // Pan ahead at wide zoom while keeping the eye on the same orbit.
  // Fade back to the athlete during flight, including an early release.
  const ahead=.18*distance*T.MathUtils.smoothstep(distance,8,22)*
    (1-T.MathUtils.smoothstep(j.air,0,.85))
  if(ahead>0){
    aim.x+=ahead
    aim.y+=j.h.inrun(Math.min(0,j.x+ahead))-j.h.inrun(Math.min(0,j.x))
  }
  camera.lookAt(aim)
}

// Convert the actual roof or open platform to the active track's frame.
function judgesEye({origin:o,height,slopes,judges90,judgingBays}){
  const h=o.h
  if(h.retro){
    const {x,z}=towerSite
    const across=o.across(x,z)
    return V(o.along(x,z)+.6,height(x,z)+17.8-o.y,across-Math.sign(across)*.65)
  }
  if(h.tagil){
    if(h.k===90){
      const {x,z,eye,length,width}=judges90
      return V(x-length/4-o.x,eye+3.45-o.y,z-width/2-o.z)
    }
    const {x,z}=judgingBays[h.k===120?1:0]
    return V(x-o.x,height(x,z)+9.5-o.y,z-o.z-Math.sign(z-o.z)*2.65)
  }
  if(h.k===50){
    const {along,across,deck}=judge
    return V(along,height(o.x+along,o.z+across)+deck+1.65-o.y,across-.55)
  }
  const {x,y,z}=judge30(slopes[1])
  return V(x-o.x,y+4.15-o.y,z-o.z-Math.sign(z-o.z))
}

export function spectatorCamera(camera,j,site,mode,aspect){
  const {h,x,y}=j
  const aim=V(x,y+.76,0)
  const eye=mode===6?V(.35,2.1,-3):judgesEye(site)
  // Keep the eye at table height through takeoff. Once the jumper
  // clears the table, lift above the convex knoll without cutting the snow.
  if(mode===6 || (mode===8 && h.retro)){
    const rise=T.MathUtils.smoothstep(x/h.k,.08,.60)
    eye.y+=rise*(mode===6?.14*h.k:.25*h.k)
  }
  let span
  if(mode===7 && h.k>=70){
    // Track the descent so the view stays low even at the bottom of the hill.
    const moving=T.MathUtils.smoothstep(j.time,0,1.3)
    const flight=T.MathUtils.smoothstep(j.air,0,.6)
    eye.set(x+4,y+1.42+moving*(1.4-flight),7.5)
    aim.x+=.2+1.8*moving
    aim.y+=.75*(1-moving)
    aim.y+=h.inrun(Math.min(0,aim.x))-h.inrun(Math.min(0,x))
    span=(7+2*moving)/Math.min(1,aspect)
  }else if(mode===7){
    const k=h.k
    // Keep the side view level with the seated jumper at the selected gate.
    // Move around the towers and neighbouring inruns in plan, not upwards.
    const height=h.inrun(h.startX)+1.42
    const along=k===20 ? .67 : .37
    eye.set(along*k,height,Math.sign(eye.z)*(.61*k+8))
    if(k===10)eye.set(-2,height,-8)
    if(k===40)eye.set(11,height,21.25)
    const ahead=.105*k*Math.tanh((.39*k-x)/(.31*k))
    aim.x+=ahead
    aim.y-=.42*ahead
    span=(k+12)*Math.max(.30,.52/aspect)
  }
  const distance=eye.distanceTo(aim)
  if(mode===8 && h.k>=70)span=Math.min(11,5.8+.08*distance)/Math.min(1,aspect)
  else if(mode!==7)span=(mode===6?3.9+.105*distance:5.8+.14*distance)/Math.min(1,aspect)
  camera.aspect=aspect
  camera.position.copy(eye)
  camera.lookAt(aim)
  camera.fov=T.MathUtils.radToDeg(2*Math.atan(span/(2*distance)))
  camera.updateProjectionMatrix()
}

// A detached camera uses the same local coordinates as the skier. Flight
// controls never change the jumper, the replay clock or the saved F1 view.
export class FreeCamera {
  free=true
  speed=9
  eye=V(0,0,0)
  constructor(h,site=complex(h)){
    this.h=h
    this.site=site
    this.go(1)
  }
  go(spot){
    const h=this.h,top=-h.length
    this.fov=59
    const target=V(top+3.2,h.inrun(top)-2.4,-2.25)
    this.eye.set(top+11,h.inrun(top)+8.4,-14)
    if(spot===1 && h.k>=70){
      const y=h.inrun(h.startX)
      this.eye.set(h.startX+4,y+1.42,7.5)
      target.set(h.startX+1,y+.65,0)
    }else if(spot===2){
      const x=top*.75
      target.set(x,h.inrun(x)-(h.k===90?7:3),0)
      this.eye.set(x+6,target.y+1.6,h.k===90?18:13)
    }else if(spot===3){
      target.set(-2,-1.3,0)
      this.eye.set(5,2.1,14)
    }else if(spot===4){
      if(h.k===90 && !h.tagil){
        this.eye.set(-9.45,.35,0)
        target.set(top,h.inrun(top)-.83,0)
      }else{
        const z=h.k===70?-runHalfWidth(h)-aisle/2:-1.3
        this.eye.set(1.35,.17,z)
        target.set(-h.length*.43,h.inrun(-h.length*.43)+1.2,z)
      }
    }else if(spot===5 && h.tagil && h.k>=90){
      const rear=-h.fullLength-8.6
      this.eye.set(rear+16,h.inrun(rear)-5,23)
      target.set(rear,h.inrun(rear)-9,0)
    }else if(spot===5){
      this.eye.set(top-7.9,h.inrun(top)+6.8,-5.3)
      target.set(top-1.6,h.inrun(top)-.4,-2.72)
    }else if(h.tagil && spot>=6){
      const {x,y,z}=this.site.origin
      const origin=V(x,y,z)
      const c=this.site.coaches.find(p=>p.lane.h.k===Math.max(60,h.k))
      const [eye,aim]=[
        [[c.x+14,c.deck+8,c.z+(h.k<90?-12:12)],[c.x,c.deck-2,c.z]], [[175,54,-87],[249,8,-14]],
        [[229,94,-37],[311,0,-66]], [[327,15,-97],[370,5,-69]],
        [[-102,144,-43],[190,38,-22]]
      ][spot-6]
      this.eye.set(...eye).sub(origin)
      target.set(...aim).sub(origin)
    }else if(!h.retro && spot>=6){
      const {x,y,z}=this.site.origin
      const offset=V(x,y,z)
      // The K50 bank hides the road and town from the lower gates.
      const gate=spot>=9?this.site.lanes.at(-1):this.site.origin
      const start=-gate.h.length
      this.eye.set(gate.x+start,gate.y+gate.h.inrun(start)+2.4,gate.z-(gate.h.k===50?5:1.6)).sub(offset)
      target.set(h.k===50?5:48,-6,-230).sub(offset)
      this.fov=h.k===50?50:59
      if(spot===7){
        this.eye.set(-16,39,-42).sub(offset)
        target.set(maidan.x,6,maidan.z-20).sub(offset)
        this.fov=48
      }else if(spot===8){
        this.eye.set(220,136,-177).sub(offset)
        target.set(76,0,-103).sub(offset)
        this.fov=46
      }else if(spot===9){
        target.set(-311,-3,-482).sub(offset)
        this.fov=29
      }else if(spot===10){
        target.set(-435,7,-795).sub(offset)
        this.fov=12
      }
    }
    const dir=target.sub(this.eye).normalize()
    this.yaw=Math.atan2(-dir.x,-dir.z)
    this.elevation=Math.asin(dir.y)
  }
  move(keys,dt){
    const axis=(a,b)=>Number(keys.has(a))-Number(keys.has(b))
    const speed=this.speed*(keys.has('ShiftLeft')||keys.has('ShiftRight')?3:1)
    const forward=V(0,0,-1).applyEuler(new T.Euler(this.elevation,this.yaw,0,'YXZ'))
    const motion=forward.multiplyScalar(axis('KeyW','KeyS'))
    motion.addScaledVector(V(Math.cos(this.yaw),0,-Math.sin(this.yaw)),axis('KeyD','KeyA'))
    motion.y+=axis('KeyE','KeyQ')
    this.eye.addScaledVector(motion.clampLength(0,1),speed*clamp(dt,0,.15))
  }
  apply(camera,aspect){
    camera.position.copy(this.eye)
    camera.rotation.set(this.elevation,this.yaw,0,'YXZ')
    camera.aspect=aspect
    camera.fov=aspect<1?this.fov+20:this.fov
    camera.near=this.h.retro?.04:.28
    camera.updateProjectionMatrix()
  }
}

export class World {
  static async create(canvas,url) {
    return new World(canvas,await Athlete.load(url))
  }
  constructor(canvas,athlete) {
    this.renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
    this.renderer.shadowMap.enabled=true
    this.renderer.shadowMap.type=T.PCFShadowMap
    this.scene=new T.Scene()
    this.camera=new T.PerspectiveCamera(65,1,.04,500)
    this.scene.background=new T.Color(0xaccfe8)
    this.sky=sky()
    this.tagilSky=new T.TextureLoader().load('/tagil.png')
    this.tagilSky.wrapS=T.MirroredRepeatWrapping
    this.tagilSky.colorSpace=T.SRGBColorSpace
    this.tagilSky.offset.y=-.065
    this.horizon=forestHorizon(this.tagilSky)
    this.valley=this.sky.material.map
    this.sky.renderOrder=-10
    this.athlete=athlete
    this.sun=new T.DirectionalLight(0xffefd7,2.1)
    this.sun.castShadow=true
    const shadow=this.sun.shadow
    shadow.mapSize.set(2048,2048)
    Object.assign(shadow.camera,{left:-22,right:22,top:22,bottom:-22,near:.5,far:115})
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias=.018
    shadow.bias=-.00015
    this.fill=new T.HemisphereLight(0xc9ddff,0xd4e3ff,1.87)
    this.scene.add(this.sky,this.horizon,this.athlete,this.fill,this.sun,this.sun.target)
  }
  freeCamera(replay,orbit){
    const free=new FreeCamera(this.h,this.track.userData.site)
    if(replay?.snapshot){
      // A seek or camera change may still be waiting for the next draw.
      const {camera}=this
      if(orbit)orbitCamera(camera,replay.snapshot,this.track.userData.site,camera.aspect,orbit)
      else if(replay.camera>=6)spectatorCamera(camera,replay.snapshot,free.site,replay.camera,camera.aspect)
      else followCamera(camera,replay.snapshot,replay.camera,camera.aspect)
      free.eye.copy(camera.position)
      const direction=camera.getWorldDirection(new T.Vector3())
      if(replay.camera===2)free.eye.addScaledVector(direction,-3.5).y+=.65
      free.yaw=Math.atan2(-direction.x,-direction.z)
      free.elevation=Math.asin(clamp(direction.y,-1,1))
    }
    return free
  }
  build(h) {
    if(this.track) {
      this.scene.remove(this.track)
      this.track.traverse(obj=>{
        if(obj.isInstancedMesh) obj.dispose()
        obj.geometry?.dispose()
        obj.material?.map?.dispose()
        obj.material?.dispose()
      })
    }
    this.track=course(h)
    this.scene.add(this.track)
    this.h=h
    this.renderer.localClippingEnabled=true
    // Clear foreground foliage without trimming the landing surface or railings.
    this.broadcastPlane=new T.Plane(V(0,0,1),10000)
    this.track.traverse(obj=>{
      if(obj.userData.foliage || obj.userData.canopy)obj.material.clippingPlanes=[this.broadcastPlane]
    })
    this.sun.color.set(h.retro?0xffdebc:0xfff6eb)
    this.sun.intensity=h.k===10?1.38:2.1
    this.fill.intensity=h.k===10?2.12:1.87
    this.fill.color.set(h.retro?0xb6cff1:0xc9ddff)
    this.scene.background.set(h.retro?0xc7d8e6:0xaccfe8)
    this.sky.material.color.set(h.retro?0xffeee0:0xffffff)
    this.horizon.material.color.copy(this.sky.material.color)
    this.sky.scale.setScalar(h.retro?1:6)
    this.camera.far=h.retro?500:2400
    this.scene.fog=new T.FogExp2(h.retro?0xc8d7e6:0xd9e8f6,.008)
    this.sky.material.map=h.tagil?this.tagilSky:this.valley
    this.sky.rotation.y=h.tagil?-.58:h.retro?.1:0
  }
  draw(j,mode,overview=false,orbit=null) {
    const width=innerWidth,height=innerHeight
    const dpr=Math.min(devicePixelRatio,1.7,Math.sqrt(3000000/(width*height)))
    if(width!==this.width || height!==this.height || this.dpr!==dpr) {
      this.width=width
      this.height=height
      this.dpr=dpr
      this.renderer.setPixelRatio(dpr)
      this.renderer.setSize(width,height,false)
    }
    this.athlete.pose(j,!overview && mode===2)
    this.camera.near=j.h.retro?(overview?1:.04):.14
    if(overview instanceof FreeCamera)overview.apply(this.camera,width/height)
    else if(overview) overviewCamera(this.camera,this.track.userData.site,width/height,overview)
    else if(orbit) orbitCamera(this.camera,j,this.track.userData.site,width/height,orbit)
    else if(mode>=6)spectatorCamera(this.camera,j,this.track.userData.site,mode,width/height)
    else followCamera(this.camera,j,mode,width/height)
    const broadcast=mode>=6 && !overview && !orbit
    const cut=this.broadcastPlane
    if(broadcast){
      this.camera.getWorldDirection(cut.normal)
      const clearance=2
      cut.constant=clearance-cut.normal.dot(V(j.x,j.y+.76,0))
    }else cut.constant=10000
    if(j.h.tagil){
      // Only clip foreground trees. Keep the table and rails visible in front of the skier.
      const plane=this.track.userData.site.forestPlane
      this.camera.getWorldDirection(plane.normal)
      const depth=orbit && !overview?Math.max(0,orbit.distance-6):0
      plane.constant=broadcast?cut.constant:-plane.normal.dot(this.camera.position)-depth
    }
    this.scene.fog.density=broadcast?.001:j.h.tagil?(overview?.00155:.0029):j.h.retro?(overview?.0025:.0041):.00095
    this.sky.position.copy(this.camera.position)
    this.horizon.position.copy(this.camera.position)
    if(overview instanceof FreeCamera){
      this.camera.getWorldDirection(this.sun.target.position).multiplyScalar(14).add(this.camera.position)
    }else if(overview && j.h.retro)this.sun.target.position.set(-j.h.length*.53,j.y*.36,0)
    else this.sun.target.position.set(j.x+5,j.y-2,0)
    const span=overview && j.h.retro?43:22
    const shadow=this.sun.shadow.camera
    if(shadow.right!==span){
      Object.assign(shadow,{left:-span,right:span,top:span,bottom:-span})
      shadow.updateProjectionMatrix()
    }
    this.sun.position.copy(this.sun.target.position).add(V(14,j.h.retro?24:42,36))
    this.renderer.render(this.scene,this.camera)
  }
}

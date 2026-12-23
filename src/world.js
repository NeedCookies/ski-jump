import * as T from 'three'
import {Athlete} from './athlete.js'
import {course} from './course.js'
import {clamp} from './physics.js'
import {channelDepth} from './terrain.js'

const V = (x,y,z)=>new T.Vector3(x,y,z)
const mix=T.MathUtils.lerp

function sky() {
  const geo=new T.SphereGeometry(340,100,64)
  const pos=geo.attributes.position, uv=geo.attributes.uv
  // Wrap a 180° panorama across both camera directions. Mirror behind the course.
  for(let i=0;i<pos.count;i++) {
    const a=Math.atan2(pos.getZ(i),pos.getX(i))
    uv.setXY(i,.72+a/Math.PI,.5+Math.asin(clamp(pos.getY(i)/340,-1,1))*3/Math.PI)
  }
  const map=new T.TextureLoader().load('/valley.png')
  map.wrapS=T.MirroredRepeatWrapping
  map.colorSpace=T.SRGBColorSpace
  return new T.Mesh(geo,new T.MeshBasicMaterial({map,side:T.BackSide,fog:false,depthWrite:false}))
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
    const back=3.55+flight*.9+stop*.8-(h.k===50?1.32*start:0)
    const above=Math.max(2.1,back*incline+.97)+flight*.5-(h.k===50?.33*start:0)
    eye=V(x-back,y+above,.68*start+1.4*flight+.85*stop)
    aim=V(x+1.55,y+.49+start*.12,0)
    camera.fov=portrait?76:65
  } else if(mode===1) {
    const scale=portrait?1/aspect:1
    // Keep the side camera clear of both snow banks in the K-50 channel.
    const bank=h.k===50?channelDepth(h,-x)*scale:0
    eye=V(x+.78,y+1.01+2.32*bank,3.42*scale)
    aim=V(x+.56,y+.28+.34*stop,0)
    camera.fov=portrait?54:49+2*stop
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

export function overviewCamera(camera,site,aspect) {
  const {origin}=site
  const retro=origin.h.retro
  camera.position.set((retro?118:65)-origin.x,(retro?22:5)-origin.y,-origin.z)
  camera.aspect=aspect
  camera.fov=2*Math.atan(Math.tan(.304)*Math.max(1,1.38/aspect))*180/Math.PI
  camera.updateProjectionMatrix()
  camera.lookAt(-origin.x,(retro?35:18)-origin.y,-origin.z)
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
    this.scene.add(this.sky,this.athlete,this.fill,this.sun,this.sun.target)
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
    this.sun.color.set(h.retro?0xffb47c:0xfff6eb)
    this.sun.intensity=h.k===10?1.38:2.1
    this.fill.intensity=h.k===10?2.12:1.87
    this.fill.color.set(h.retro?0xb7b9fa:0xc9ddff)
    this.sky.material.color.set(h.retro?0xffbea4:0xffffff)
    this.scene.fog=new T.FogExp2(h.retro?0xecd8db:0xd9e8f6,.008)
    this.sky.rotation.y=h.retro?.1:0
  }
  draw(j,mode,overview=false) {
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
    if(overview) overviewCamera(this.camera,this.track.userData.site,width/height)
    else followCamera(this.camera,j,mode,width/height)
    this.scene.fog.density=overview?.0038:.007
    this.sky.position.copy(this.camera.position)
    this.sun.target.position.set(j.x+5,j.y-2,0)
    this.sun.position.copy(this.sun.target.position).add(V(14,j.h.retro?24:42,36))
    this.renderer.render(this.scene,this.camera)
  }
}

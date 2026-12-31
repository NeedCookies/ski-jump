import {tagilProfile} from './tagilProfile.js'
export const hills = [10, 20, 30, 50, 70, 90]
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const step = 1 / 120
const g = 9.81
export const smooth = t => clamp(t)**2*(3-2*clamp(t))
// Seconds to the lip. The HUD, audio cue and leg drive use the same window.
// The impulse peaks before the last 1/60 s of extension. The knees
// finish opening in the air when there is still table left under the skis.
const extend=t=>-.063+1.063*clamp((t-.032)/.15)**1.39
const stroke=.20
const pushWindow={early:.44,late:.08,cue:.5,drive:stroke-1/60}
// Approximate counter-slope from the club footage. Ease into the climb
// and back onto the concrete apron over the first and last three metres.
const uphillLength=30, blend=3, uphillGrade=Math.tan(5*Math.PI/180)

// Coordinates in metres, with the origin on the lip. Both profiles have continuous tangents.
export class Hill {
  constructor(k,city="almet",gate) {
    this.city=city
    this.tagil=city==="tagil"
    this.k = k
    this.pushWindow=pushWindow
    this.retro = !this.tagil && k > 50
    this.length = k===10 ? 10.4 : k * .55 + 1.4
    // K20 and K30 use different inruns but share a continuous landing slope.
    this.landingScale = k===20 || k===30 ? 25 : k
    this.bottomX = 1.45*this.landingScale
    this.flatX = this.bottomX + (k<=30?uphillLength:0)
    // On K-10 the raised concrete apron starts at the end of the climb.
    this.brakeX=this.flatX-(k===10?15:0)
    this.drop = .38 + .015 * this.landingScale
    this.width = 3.2 + k * .083
    this.transition = this.landingScale * .46
    this.pitch = k===10 ? .225 : .44 + k * .001
    if(this.tagil)Object.assign(this,tagilProfile(k,gate))
    else {
      this.gates=this.retro?10:3
      this.gateSpacing=this.retro?1/Math.hypot(1,this.runGrade(-this.length)):.8
      const original=k===50?1:this.gates
      this.gate=Number.isInteger(gate)&&gate>=1&&gate<=this.gates?gate:original
      // Moving the start bar must leave the curve and the deck in place.
      this.startX=-this.length+(original-this.gate)*this.gateSpacing
    }
    if(this.tagil)this.startX=-this.length
    // Integrate along the landing slope so the red line is K metres down the hill.
    this.metres = [0]
    for (let i = 1; i <= 20 * (k * 1.8 + 50); i++) {
      this.metres.push(this.metres[i-1] + Math.hypot(1, this.grade((i-.5)/20)) / 20)
    }
    if(this.tagil){
      // Anchor painted distances to the surveyed K point on the fitted profile.
      const arc=this.distance(this.n)
      this.metres=this.metres.map(m=>m+(k-arc)*clamp(m/arc))
    }
  }
  inrun(x) {
    const d = -x, flat = this.length * .085, r = this.length * .46 - 2*flat
    const u = Math.max(0, d-flat)
    return .15*d + this.pitch * (u > r ? u - r/2 : u*u/(2*r))
  }
  runGrade(x) {
    return -.15 - this.pitch * clamp((-x / this.length - .085) / .29)
  }
  grade(x) {
    if(x>=this.flatX) return 0
    if(x>=this.bottomX)return uphillGrade*Math.min(1,(x-this.bottomX)/blend,(this.flatX-x)/blend)
    return -.28 - .39 * clamp(x / this.transition) + .67 * clamp((x / this.landingScale - .89) / .56)
  }
  ground(x) {
    const t = this.transition
    const u = clamp(x - .89*this.landingScale, 0, .56*this.landingScale)
    const d=Math.min(x,this.bottomX)
    const climb=clamp(x-this.bottomX,0,this.flatX-this.bottomX)
    const rise=climb<blend?climb*climb/(2*blend):
      climb-blend/2-Math.max(0,climb-uphillLength+blend)**2/(2*blend)
    return -this.drop - .28*d - .39 * (d < t ? d*d/(2*t) : d-t/2)
      + .67 * u*u / (1.12*this.landingScale) + uphillGrade*rise
  }
  distance(x) {
    const i = Math.floor(Math.max(x,0)*20)
    if(this.tagil && i+1<this.metres.length)return this.metres[i]+(20*x-i)*(this.metres[i+1]-this.metres[i])
    return (this.metres[i] ?? this.metres.at(-1)) + (20*x-i)/20 * Math.hypot(1,this.grade(x))
  }
  atDistance(m) {
    return this.metres.findIndex(d => d >= m) / 20
  }
}

// A comparison index for the HUD only. Use the same range on every hill.
export function difficulty({gate,gates},wind){
  const bar=.16-.32*(gate-1)/(gates-1)
  const air=-.05*wind
  return {bar,air,total:1+bar+air}
}

export class Jump {
  constructor(hill, wind = 1.2, spread = 1) {
    this.h = hill
    this.wind = wind
    this.spread = spread
    this.frontFoot = 1
    this.skiAngle=Math.atan(hill.runGrade(0))
    this.skiTrim=this.skiBank=this.shoulderBank=0
    this.mouseTravel=this.wristShake=0
    this.skiRate=this.opening=this.openRate=this.gust=0
    this.bottomTime = this.brakeTime = this.stopped = this.hardness = this.crossing = 0
    this.landingLoad = 0
    this.slideDistance=0
    this.looseSkis=[null,null]
    this.fallen = this.missedLanding = this.parallel = false
    this.lowLanding = this.highLanding = 0
    this.phase = 'ready'
    this.x = hill.startX
    this.y = hill.inrun(this.x)
    this.time = this.speed = this.vx = this.vy = this.air = this.runout = 0
    this.pitchRate = this.impact = this.balance = this.pitch = this.target = this.quality = this.average = 0
    this.left = this.right = this.landing = null
    this.clearance = this.distance = 0
  }
  get remaining() { return -this.x / Math.max(this.speed, .01) }
  // Positive wind is a headwind. Dynamic air pressure and a well-timed
  // take-off help the jumper keep the ski plane close to the body.
  get skiPressure() {
    // Scale by the squared head-on airspeed. Falling faster shouldn't
    // pull the tips towards the chest late in the flight.
    const flow=clamp((this.vx+this.wind)/20)
    return flow*flow*(.32+.68*this.quality)
  }
  get support() {
    return clamp(.31+.15*this.wind+.35*this.quality-.2*Math.abs(this.balance))*(.48+.52*this.skiPressure)
  }
  get halfV() {
    const base=this.h.k===10 ? .228 : .267
    return base*this.spread*(.81+.22*this.quality+.09*this.support)
  }
  get canRestart() { return this.phase==='result' || (this.phase==='out' && (this.fallen ? this.runout>=.65 : this.bottomTime>0)) }
  get plough() {
    if(this.fallen)return 0
    // On the counter-slope the jumper has already stood up by the time
    // the snow levels out. A fast entry needs longer to open the tails.
    const opening=smooth(Math.min(this.brakeTime,this.bottomTime-.48)/(.40+.011*this.speed))
    return opening*(.48+.52*smooth(this.speed/2.8))*(1-smooth(this.stopped/.38))
  }
  get edging() { return this.plough*(.72+.28*clamp(this.speed/27)) }
  get optimal() { return .30+.045*this.wind+.11*this.gust }
  get error() { return this.pitch - this.optimal }
  get efficiency() {
    // Small corrections inside the HUD band cost little. Sustained errors
    // outside it increase drag and reduce lift together.
    // Give the player time to trim after leaving the K120 table.
    const large=this.h.tagil && this.h.k===120
    const response=large?.6+.4*smooth((this.air-.12)/.3):1
    const pitch=Math.abs(this.error)*response, bank=Math.abs(this.balance)
    const loss=(large?.45:1.15)*pitch**2+1.1*bank**2+12*Math.max(0,pitch-.15)**2+8*Math.max(0,bank-.19)**2
    return Math.exp(-loss)
  }
  get untilLand() {
    // Relative closing speed and remaining height give a short-range landing cue.
    const v = this.vy - this.h.grade(this.x)*this.vx
    return (v + Math.sqrt(v*v + 16*this.clearance)) / 8
  }
  // Time spent opening up for landing. A premature click must not make
  // the jumper stand upright or lock the mouse high above the slope.
  get preparation() {
    if(this.landing===null)return 0
    const elapsed=this.air+this.runout-this.landing
    return this.phase==='air' ? Math.max(0,Math.min(elapsed,.50-this.untilLand)) : elapsed
  }
  start() {
    if (this.phase === 'ready') this.phase = 'run'
  }
  // Only the signed interval and its animation start belong in the replay.
  #mouseUp={}
  releaseMouse(side,stamp){
    if(this.#mouseUp[side]!==null || (this.phase!=='run' && !(this.phase==='air' && this.air<.25)))return
    this.#mouseUp[side]=stamp
    const {left,right}=this.#mouseUp
    if(left==null || right==null)return
    this.armDelay=(right-left)/1000
    this.armStart=this.air
  }
  press(side,mouse=false) {
    if (this.phase === 'run') {
      if(this[side]!==null)return
      this[side]=this.time
      const {cue,drive}=this.h.pushWindow
      // Start loading immediately. The second leg can finish its own
      // stroke if the buttons were pressed a few ticks apart.
      if(this.remaining<=cue){
        if(mouse)this.#mouseUp[side]=null
        const end=this.time+drive
        this.takeoffAt=Math.min(end,(this.takeoffAt??end)+.05)
      }
    }
    else if (this.phase === 'air' && this.air > .22 && this.untilLand<.62) {
      // Mouse buttons arrive separately even when pressed together.
      if(this.landing!==null){
        if(!this.parallel && this.air-this.landing<=.06 && this.frontFoot!==(side==='left'?-1:1)){
          this.parallel=true
          this.pairDelay=this.air-this.landing
        }
        return
      }
      this.landing=this.air
      // Height relative to this hill's approach speed. A click close to
      // the snow should not add load even on a very slow approach.
      // Remember the approach at input, before clearance falls to zero.
      this.lowLanding=1-smooth((this.untilLand-.20)/.065)*smooth((this.clearance-.55)/.35)
      this.highLanding=smooth((this.untilLand-.27)/.16)*smooth(this.clearance/1.2)
      this.frontFoot=side==='left'?-1:1
    }
  }
  pointer(dx,dy,sensitivity=100) {
    // Screen y grows downward. Positive pitch lowers the chest towards the skis.
    // Integrate short mouse bursts even when the browser splits a flick
    // across several events. This only affects the visible hand motion.
    if(this.phase==='air' && !this.preparation)
      this.mouseTravel=Math.min(80,this.mouseTravel+Math.hypot(dx,dy)*sensitivity/100)
    this.steer(dy*.006*sensitivity/100,dx*.004*sensitivity/100)
  }
  steer(forward, right) {
    if (this.phase !== 'air' || this.preparation>0) return
    this.target = clamp(this.target + forward, -.65, 1.25)
    this.balance = clamp(this.balance + right, -1, 1)
  }
  // The leg drive generates momentum only while the skis are in contact.
  // Only shorten the stroke for late presses. The clip reaches its
  // release pose at 160 ms on its internal clock.
  leg(t) {
    if(t===null) return {extension:0,power:0}
    const {late,drive}=this.h.pushWindow
    const elapsed=this.time-t
    const lead=elapsed+(this.phase==='run'?Math.max(0,this.remaining):(this.releaseRemaining??0)-this.air)
    const duration=clamp(lead,late,stroke)
    const age=.16*elapsed/duration
    // On large hills reserve about three metres for visible extension
    // plus the first two, nearly stationary frames of the tuck.
    const release=.16*Math.min(1,drive/duration)
    let extension
    if(this.h.k>=70 && age<release){
      const span=this.speed*Math.min(duration,drive)
      const preload=clamp(1-3.8/Math.max(.01,span),.04,.24)
      const phase=age/release
      const u=clamp((phase-preload)/(1-preload))
      const dip=.063*preload/.24
      // Ease out of the dip, retaining the original pose at release.
      const rise=1.055*u*u/(u+.055)
      extension=-dip*smooth(phase/preload)+(extend(release)+dip)*rise
    }else{
      extension=age<.032 ? -.063*smooth(age/.032) : extend(age)*(1-smooth((age-.245)/.19))
    }
    const peak=Math.min(.158,release)
    const power=clamp((age-.032)/(peak-.032))**1.35*Math.exp(-(Math.max(0,age-.21)**2)/.009)
    return {extension,power}
  }
  launch() {
    const {left:l, right:r, speed:v} = this
    const left=this.leg(l),right=this.leg(r)
    const a=left.power,b=right.power
    const both=l!==null && r!==null
    const sync=both ? Math.exp(-((l-r)**2)/.01) : 0
    this.quality=(a+b)*(.29+.21*sync)
    this.balance=.58*(a-b)+(both ? clamp((r-l)*2,-.25,.25) : 0)
    this.x=Math.min(0,this.x)
    this.y=this.h.inrun(this.x)
    this.releaseRemaining=this.remaining
    this.releaseX=this.x
    const table=Math.atan(this.h.runGrade(this.x))
    this.skiAngle=table
    const forward=v+.46*this.quality
    // Keep a shallow downhill path at high speed instead of cancelling
    // all vertical velocity. The impulse still ends at release.
    const impulse=(-forward*Math.tan(table)-.025-1.72*smooth((v-10)/12))*this.quality
    this.vx=forward*Math.cos(table)-impulse*Math.sin(table)
    this.vy=forward*Math.sin(table)+impulse*Math.cos(table)
    // Above the reference launch speed, taper lift growth to keep the
    // extra speed from a high gate from turning into a second climb.
    this.liftFactor=this.h.glideSpeed?1/(1+.094*Math.max(0,v-this.h.glideSpeed)):1
    this.releaseDrive=(left.extension+right.extension)*.5
    this.pitchRate=2.7*this.quality-.82
    this.target=.12*this.quality-.09
    this.pushLeft=a
    this.pushRight=b
    this.skiTrim=this.error
    this.skiBank=this.shoulderBank=this.balance
    this.phase = 'air'
    this.clearance = this.y+this.h.drop
  }
  slideAfterFall(dt){
    const t=this.runout-(this.missedLanding?.38:.49)
    if(t<0)return
    this.slideDistance+=dt*this.speed*smooth((t-.07)/.24)
    // New values per tick: replay frames share the old array.
    this.looseSkis=this.looseSkis.map((ski,i)=>{
      const side=i?1:-1,first=side===this.frontFoot
      if(!ski){
        if(!first && t<.07)return null
        const scale=first?.94:1
        const yaw=side*.16*scale**2
        return {x:this.x+.199/Math.hypot(1,this.h.grade(this.x)),
          z:side*(.145+.24*scale)+.199*Math.sin(yaw),speed:this.speed,yaw}
      }
      if(!ski.speed)return ski
      const {x,z,yaw,speed}=ski
      const grade=this.h.grade(x),cos=1/Math.hypot(1,grade)
      const travel=speed*dt
      const edge=first?.63:1.04
      const brake=g*(edge+.24*Math.abs(Math.sin(yaw))+grade*cos)+.005*speed**2
      return {x:x+travel*cos,z:z+side*travel*.14*Math.exp(-.6*(t-.07)),
        yaw:yaw+side*travel*(first?.034:.092)*Math.exp(-t),
        speed:Math.max(0,speed-dt*brake)}
    })
  }
  tick(dt = step) {
    const h = this.h
    if (this.phase === 'ready' || this.phase === 'result') return
    this.time += dt
    if (this.phase === 'run') {
      const m = h.runGrade(this.x)
      const c = 1 / Math.hypot(1,m)
      const large=Boolean(h.glideSpeed)
      this.speed += (g*(-m-(large?.012:.025))*c - (large?.0014:.0028)*this.speed**2)*dt
      this.x += this.speed*c*dt
      this.y = h.inrun(this.x)
      if (this.x >= 0 || (this.takeoffAt!==undefined && this.time+1e-9>=this.takeoffAt)) this.launch()
    } else if (this.phase === 'air') {
      this.air += dt
      // Airflow torques the skis separately from the torso. An impulse
      // at release and a short delay in spreading the heels are visible
      // even with the mouse stationary.
      const relative=Math.hypot(this.vx+this.wind,this.vy)
      const pressure=clamp(relative/20,.4,1.45)
      this.gust=(.16+.075*Math.abs(this.wind))*Math.sin(8*this.air+.6*this.wind)
      const path=Math.atan2(this.vy,this.vx+this.wind)
      const freeTrim=clamp(path+.235+.177*this.support+.034*this.pitch+.055*this.gust,-.47,.205)
      const trim=this.skiAngle+(freeTrim-this.skiAngle)*smooth((this.x-this.releaseX-.48)/.69)*smooth(this.air/(.12+.09*pressure))
      this.skiRate+=((trim-this.skiAngle)*(215+60*pressure)-this.skiRate*26)*dt
      this.skiAngle+=this.skiRate*dt
      const open=this.air>.068 ? .8+.2*this.quality : 0
      this.openRate+=((open-this.opening)*236-22*this.openRate)*dt
      this.opening+=this.openRate*dt
      // Airflow gradually opens the stance. Drawing the mouse back keeps
      // the chest close to the skis. Stop trimming as landing begins.
      if(!this.preparation){
        const pull=smooth((this.air-.24)/.42)*smooth((this.untilLand-.34)/.32)
        this.target=Math.max(-.65,this.target-dt*pull*(.12+.09*pressure+.12*this.gust))
      }
      this.pitchRate+=((this.target-this.pitch)*434-this.pitchRate*28+pressure*(3*this.gust-5*this.error))*dt
      this.pitch+=this.pitchRate*dt
      this.balance+=dt*(.24*this.gust+.16*(this.pushLeft-this.pushRight)*Math.exp(-this.air*3)-.19*this.balance)
      // Fixed-step pose state travels with each replay snapshot. The shoulders
      // respond first and the skis follow with a longer settling time.
      const flick=smooth((this.mouseTravel-9)/36)
      this.wristShake+=(flick-this.wristShake)*(1-Math.exp(-dt/(flick>this.wristShake?.022:.12)))
      this.mouseTravel*=Math.exp(-dt/.045)
      this.shoulderBank+=(this.balance-this.shoulderBank)*(1-Math.exp(-dt/.045))
      this.skiBank+=(this.shoulderBank-this.skiBank)*(1-Math.exp(-dt/.135))
      this.skiTrim+=(this.error-this.skiTrim)*(1-Math.exp(-dt/.12))
      const form = this.efficiency
      this.average += (form-this.average)*dt/this.air
      const dx = this.vx + this.wind, dy = this.vy, v = Math.hypot(dx,dy)
      const flare = smooth(this.preparation/.35)
      const opening=this.opening
      const angle=this.skiAngle-path
      const area=(.74+.26*opening+opening*(this.spread-1)*.24)*Math.exp(-3.2*(angle-.39)**2)
      // At high speed build lift progressively as the skis open and
      // the trajectory descends. Avoid floating above the knoll.
      const speedFactor=smooth((this.vx-20)/5)
      const glide=smooth((this.air-.14)/.55)*smooth((-path-.12)/.43)
      const windTrim=h.glideSpeed ? .007*this.liftFactor**6 : .015-.005*speedFactor
      const liftScale=1-.14*this.quality+form*(.317-.042*speedFactor-windTrim*this.wind)*glide
      let efficiency=h.glideSpeed?this.liftFactor*(1+.068*glide*form):1
      if(h.tagil && h.k===120){
        // An early release spends some of the glide above the table.
        // Restore support progressively, easing the speed cap only in flight.
        const early=.42*this.releaseRemaining*this.liftFactor**2
        const carry=.52*(1-this.liftFactor)*smooth((this.air-.7)/.8)
        efficiency+=form*this.quality*smooth(this.air/.42)*(.011+early+carry)
      }
      if(h.retro){
        // Build support after takeoff on the slower Almet inruns.
        // Taper it with speed so the highest gate still has a low arc.
        const support=.29-.19*smooth((this.vx-17)/4)
        efficiency+=support*form*smooth((this.air-.48)/.85)
      }
      const lift = efficiency*liftScale*(.0015 + .0065*area*form / (1+.012*Math.max(h.k-50,0))) * v * (1-.64*flare)
      const drag = (.0078 - .0055*form + .008*flare + .0007*(area-1)) * v
      this.vx += (-dx*drag - dy*lift)*dt
      this.vy += (dx*lift - dy*drag - g)*dt
      const gap = this.clearance
      this.x += this.vx*dt
      this.y += this.vy*dt
      if(this.x<0 && this.y<h.inrun(this.x)){
        // A weak early push can skim the track again. It cannot deliver
        // another impulse at the lip or score a landing on the inrun.
        this.y=h.inrun(this.x)
        this.vy=this.vx*h.runGrade(this.x)
      }
      this.speed = Math.hypot(this.vx,this.vy)
      this.clearance = this.y-h.ground(Math.max(0,this.x))
      if (this.clearance <= 0) {
        this.x += this.vx*dt*this.clearance / (gap-this.clearance)
        this.y = h.ground(this.x)
        // Preserve the tangential component of velocity at contact.
        const m=h.grade(this.x), norm=Math.hypot(1,m)
        this.impact=(m*this.vx-this.vy)/norm
        this.speed=(this.vx+m*this.vy)/norm
        this.distance = Math.round(h.distance(this.x)*2)/2
        const lead = this.landing === null ? 0 : this.air-this.landing
        // Compare normal impact energy with the stance's absorption budget.
        // On flatter snow more of the descent goes into the impact.
        this.missedLanding=this.landing===null
        const split=!this.parallel && lead>=.07
        const limit=(split?9.8:11.6)*(1-.16*clamp(Math.abs(this.balance)))
        this.landingLoad=(this.impact/limit)**2
        this.fallen=this.missedLanding || this.landingLoad>1
        this.unstable=this.fallen || Math.abs(this.balance)>.50 || Math.abs(this.error)>.77
        this.telemark=!this.unstable && split
        // A controlled low approach is intentional. Keep the late penalty
        // for an off-balance touchdown, not for extending a clean flight.
        const control=1-smooth((Math.max(Math.abs(this.balance),Math.abs(this.error))-.08)/.19)
        const late=1-smooth((lead-.045)/.17)
        this.hardness=clamp(.47*(this.impact-2.6)/5+.67*late+.46*Math.abs(this.balance))
        this.crossing=!this.telemark ? 0 : smooth((this.hardness-.62)/.28)*(1-control*this.lowLanding)
        const landingScore=this.unstable ? 0 : (this.telemark ? 7 : 3)-1.5*this.crossing
        this.style=Math.round(10*(5*this.quality+8*this.average+landingScore))/10
        this.phase = 'out'
      } else if(this.x>=0)this.distance = h.distance(this.x)
    } else {
      this.runout += dt
      const m=h.grade(this.x)
      if (this.x>=h.bottomX) this.bottomTime+=dt
      if (this.x>=h.brakeX) this.brakeTime+=dt
      const brake=.32+g*(this.fallen ? .85*smooth(this.runout/.34) : .66*this.edging)
      this.speed = Math.max(0, this.speed + dt*(-g*m/Math.hypot(1,m)-brake-.004*this.speed**2))
      this.x += this.speed*dt / Math.hypot(1,h.grade(this.x))
      this.y = h.ground(this.x)
      if(this.fallen)this.slideAfterFall(dt)
      if(this.speed===0 && !this.looseSkis.some(s=>s?.speed)) this.stopped+=dt
      if(this.stopped>.5) this.phase='result'
    }
  }
}

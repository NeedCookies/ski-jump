let context, volume, filter, noise
export function audioOn() {
  if (!window.AudioContext) return
  if (context) return context.resume()
  context = new AudioContext()
  const buffer = context.createBuffer(1, context.sampleRate*3, context.sampleRate)
  noise=buffer
  const data = buffer.getChannelData(0)
  for (let i=0; i<data.length; i++) data[i] = Math.random()*2-1
  const source = context.createBufferSource()
  source.loop = true
  source.buffer = buffer
  filter = context.createBiquadFilter()
  volume = context.createGain()
  volume.gain.value = 0
  source.connect(filter).connect(volume).connect(context.destination)
  source.start()
}
export function windSound(speed, air) {
  if (!context) return
  volume.gain.setTargetAtTime(speed*.013, context.currentTime, .08)
  filter.frequency.setTargetAtTime((air ? 150 : 600)+speed*26,context.currentTime,.08)
}
export function beep(freq,duration=.1) {
  if (!context) return
  const osc = context.createOscillator(), gain = context.createGain(), now = context.currentTime
  osc.frequency.value = freq
  gain.gain.value = .085
  gain.gain.exponentialRampToValueAtTime(.0001,now+duration)
  osc.connect(gain).connect(context.destination)
  osc.start()
  osc.stop(now + duration)
}

// Two short transients across the lip and a separately weighted impact.
// Reuse the wind noise buffer so no network fetch is needed.
export function snowContact(strength,landing=false) {
  if(!context)return
  const t=context.currentTime
  for(const high of [false,true]){
    const src=context.createBufferSource()
    src.buffer=noise
    const eq=context.createBiquadFilter(),level=context.createGain()
    const duration=high?(landing?.33:.084):.117
    eq.type=high?'bandpass':'lowpass'
    eq.frequency.value=high?2710:245
    eq.frequency.exponentialRampToValueAtTime(high?720:75,t+duration)
    level.gain.setValueAtTime(0,t)
    level.gain.linearRampToValueAtTime((high?.24:1.55)*strength,t+.004)
    level.gain.exponentialRampToValueAtTime(.0001,t+duration)
    src.connect(eq).connect(level).connect(context.destination)
    src.start(t,high?.4:.9,duration)
  }
}

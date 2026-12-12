export function lakeSounds() {
  let ctx, master
  function noise(hz, volume, duration = 0) {
    const data = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate)
    const out = data.getChannelData(0)
    for (let i = 0; i < out.length; i++) out[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      amp = ctx.createGain()
    filter.type = 'bandpass'
    filter.frequency.value = hz
    filter.Q.value = 0.64
    src.buffer = data
    src.loop = true
    src.connect(filter).connect(amp).connect(master)
    amp.gain.value = volume
    src.start()
    if (duration) {
      amp.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration)
      src.stop(ctx.currentTime + duration)
    } else {
      const lfo = ctx.createOscillator(),
        depth = ctx.createGain()
      lfo.frequency.value = 0.12 + Math.random() * 0.21
      depth.gain.value = volume * 0.46
      lfo.connect(depth).connect(amp.gain)
      lfo.start()
    }
  }
  return {
    toggle(on) {
      if (!ctx) {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.connect(ctx.destination)
        noise(230, 0.064)
        noise(970, 0.018)
        noise(2350, 0.009)
      }
      if (on) ctx.resume()
      else ctx.suspend()
    },
    cue(name) {
      if (!ctx || ctx.state !== 'running') return
      if (name === 'splash' || name === 'bite' || name === 'catch') noise(700, 0.28, 0.65)
      if (name === 'cast' || name === 'hook') noise(2000, 0.065, 0.42)
    },
  }
}

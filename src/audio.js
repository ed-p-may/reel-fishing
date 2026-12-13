import clips from '../data/sounds.json' with { type: 'json' }

// One context for the tab. Decode the embedded bank only on the first speaker tap.
export function mixer() {
  let ctx, bank, master, filter, suspendTimer
  let enabled = false, paused = false, submerged = false
  const loops = new Map()
  const playing = new Set()
  const audible = () => enabled && !paused && !document.hidden

  function breeze() {
    const noise = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    for (const [hz, volume, pan] of [[230, 0.043, 0], [970, 0.012, -0.38], [2350, 0.006, 0.38]]) {
      const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter()
      const amp = ctx.createGain(), stereo = ctx.createStereoPanner()
      src.buffer = noise
      src.loop = true
      filter.type = 'bandpass'
      filter.frequency.value = hz
      filter.Q.value = 0.64
      amp.gain.value = volume
      stereo.pan.value = pan
      src.connect(filter).connect(amp).connect(stereo).connect(master)
      src.start(0, Math.random() * noise.duration)
      const lfo = ctx.createOscillator(), depth = ctx.createGain()
      lfo.frequency.value = 0.09 + Math.random() * 0.15
      depth.gain.value = volume * 0.4
      lfo.connect(depth).connect(amp.gain)
      lfo.start()
    }
  }

  function sync() {
    if (!ctx) return
    clearTimeout(suspendTimer)
    const now = ctx.currentTime
    if (audible()) {
      // A rapid second tap can beat the fade-out or a hidden tab's timer.
      for (const voice of playing) voice.src.stop(now)
      ctx.resume()
      master.gain.setTargetAtTime(1, now, 0.035)
    } else {
      master.gain.setTargetAtTime(0, now, 0.008)
      // Discard the old action before suspending, including any pending bird call.
      for (const voice of playing) voice.src.stop(now + 0.05)
      loops.clear()
      suspendTimer = setTimeout(() => ctx.suspend(), 100)
    }
  }

  function toggle(on) {
    enabled = on
    if (on && !ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = 0
      filter = ctx.createBiquadFilter()
      filter.type = 'lowpass'
      filter.frequency.value = 22000
      master.connect(filter).connect(ctx.destination)
      breeze()
      document.addEventListener('visibilitychange', sync)
      const bytes = Uint8Array.from(atob(document.getElementById('sounds').textContent), c => c.charCodeAt(0))
      ctx.decodeAudioData(bytes.buffer).then(data => { bank = data })
        .catch(error => console.error('Could not decode lake effects', error))
    }
    sync()
  }

  function play(name, volume, rate = 1, pan = 0, tone, loop = false) {
    const [start, end] = clips[name]
    const src = ctx.createBufferSource(), amp = ctx.createGain(), stereo = ctx.createStereoPanner()
    src.buffer = bank
    src.playbackRate.value = rate
    stereo.pan.value = pan
    amp.gain.value = loop ? 0 : volume
    if (tone) {
      const filter = ctx.createBiquadFilter()
      filter.type = 'peaking'
      filter.frequency.value = tone
      filter.Q.value = 2
      filter.gain.value = 8
      src.connect(filter).connect(amp)
    } else src.connect(amp)
    amp.connect(stereo).connect(master)
    const voice = { name, src, amp, stereo, volume: amp.gain.value, rate, pan }
    playing.add(voice)
    src.onended = () => playing.delete(voice)
    if (loop) {
      src.loop = true
      src.loopStart = start
      src.loopEnd = end
      src.start(0, start)
    } else src.start(0, start, end - start)
    return voice
  }

  function fade(voice, coast = false) {
    if (!playing.has(voice)) return
    const now = ctx.currentTime
    if (coast) voice.src.playbackRate.setTargetAtTime(voice.rate * 0.64, now, 0.12)
    voice.amp.gain.setTargetAtTime(0, now, coast ? 0.09 : 0.023)
    voice.src.stop(now + (coast ? 0.54 : 0.14))
  }

  function loop(key, name, volume, rate, pan = 0) {
    let voice = loops.get(key)
    if (voice && (!volume || name !== voice.name)) {
      fade(voice, key === 'engine')
      loops.delete(key)
      voice = null
    }
    if (!volume) return
    if (!voice) {
      voice = play(name, volume, rate, pan, null, true)
      loops.set(key, voice)
    }
    const now = ctx.currentTime
    if (volume !== voice.volume) voice.amp.gain.setTargetAtTime(volume, now, 0.04)
    if (rate !== voice.rate) voice.src.playbackRate.setTargetAtTime(rate, now, 0.06)
    if (pan !== voice.pan) voice.stereo.pan.setTargetAtTime(pan, now, 0.06)
    voice.volume = volume
    voice.rate = rate
    voice.pan = pan
  }

  return {
    toggle, play, loop, fade,
    underwater(on) {
      if (!filter || submerged === on) return
      submerged = on
      filter.frequency.setTargetAtTime(on ? 650 : 22000, ctx.currentTime, 0.065)
    },
    get active() {
      return !!bank && audible() && ctx.state === 'running'
    },
    pause(value) {
      if (value === paused) return
      paused = value
      sync()
    },
  }
}

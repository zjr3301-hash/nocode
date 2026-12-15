// Entire soundtrack is generated at the output device's sample rate.
export function createAudio() {
  let ac, enabled = false, paused = false, flying = false, sleepTimer
  let master, mix, score, rhythm, ocean, jet, motor, jetFilter, turbine, wake
  let water, silk, glass, origin, step = 0, lastMix = -1, thrust = false
  const pitch = n => 440 * 2 ** ((n - 69) / 12)
  const rand = () => 2 * Math.random() - 1
  const beat = 0.75
  // Bass, middle voices, colour tones, then the five-note pool for the celesta.
  const chords = [
    [38,45,53,60,64, 65,69,72,76,77],
    [34,41,53,57,62, 65,69,72,74,77],
    [36,43,53,57,62, 64,65,69,72,74],
    [36,43,52,55,62, 64,67,69,72,74],
    [33,45,53,60,62, 65,69,72,74,81],
    [31,43,53,58,62, 65,67,70,74,81],
    [34,41,53,57,60, 65,69,72,74,79],
    [36,43,50,55,57, 62,67,69,72,76]
  ]
  function level(dest, value) {
    const g = ac.createGain()
    g.gain.value = value
    g.connect(dest)
    return g
  }
  function filter(dest, type, hz, q) {
    const b = ac.createBiquadFilter()
    b.type = type
    b.frequency.value = hz
    b.Q.value = q
    b.connect(dest)
    return b
  }
  function pan(dest, x) {
    if (!ac.createStereoPanner) return dest
    const p = ac.createStereoPanner()
    p.pan.value = x
    p.connect(dest)
    return p
  }
  function init() {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return
    ac = new Context()
    master = level(ac.destination, 0)
    const limiter = ac.createDynamicsCompressor()
    limiter.threshold.value = -15
    limiter.knee.value = 9
    limiter.ratio.value = 5
    limiter.attack.value = 0.004
    limiter.release.value = 0.26
    limiter.connect(master)
    mix = level(limiter, 1)
    score = level(mix, paused ? 0.22 : 1)
    rhythm = level(score, 0)
    const sr = ac.sampleRate
    // Diffuse, dark stereo reflections with a brief pre-delay.
    const ir = ac.createBuffer(2, Math.floor(sr * 2.3), sr)
    water = ac.createBuffer(2, Math.floor(sr * 3.8), sr)
    for (let c = 0; c < 2; c++) {
      const r = ir.getChannelData(c), w = water.getChannelData(c)
      for (let i = Math.ceil(sr * 0.034); i < r.length; i++) r[i] = rand() * (1 - i / r.length) ** 3.8
      for (let i = 0; i < w.length; i++) w[i] = rand()
    }
    const reverb = ac.createConvolver()
    reverb.buffer = ir
    reverb.connect(level(limiter, 1.25))
    mix.connect(filter(filter(reverb, 'highpass', 180, 0.55), 'lowpass', 3700, 0.5))
    const wave = harmonics => ac.createPeriodicWave(new Float32Array(harmonics.length), new Float32Array(harmonics))
    silk = wave([0, 1, 0.23, 0.165, 0.07, 0.032, 0.02])
    glass = wave([0, 1, 0.16, 0.025, 0.01, 0.08])
    const sea = ac.createBufferSource()
    sea.buffer = water
    sea.loop = true
    ocean = level(mix, 0.48)
    sea.connect(filter(ocean, 'lowpass', 320, 0.78))
    jet = level(mix, 0)
    jetFilter = filter(jet, 'bandpass', 320, 0.84)
    sea.connect(jetFilter)
    wake = level(mix, 0)
    sea.connect(filter(wake, 'bandpass', 2200, 1.12))
    sea.start()
    motor = level(mix, 0)
    turbine = ac.createOscillator()
    turbine.setPeriodicWave(wave([0, 1, 0.4, 0.1, 0, 0.02, 0, 0.028]))
    turbine.frequency.value = 43
    turbine.connect(motor)
    turbine.start()
    origin = ac.currentTime + 0.03
  }

  function enable(on) {
    enabled = !!on
    if (enabled && !ac) init()
    if (!ac) return
    clearTimeout(sleepTimer)
    if (enabled) {
      if (ac.state !== 'running') ac.resume().catch(() => {})
      score.gain.setTargetAtTime(paused ? 0.22 : 1, ac.currentTime, 0.05)
      lastMix = -1
    } else {
      // Let existing voices die under the mute so no chime resumes mid-note.
      sleepTimer = setTimeout(() => { if (!enabled) ac.suspend().catch(() => {}) }, 9000)
    }
    master.gain.setTargetAtTime(enabled ? 0.62 : 0, ac.currentTime, enabled ? 0.045 : 0.004)
  }

  function envelope(dest, t, amp, attack, life, pad = false) {
    const g = level(dest, 0)
    const v = g.gain
    v.setValueAtTime(0, t)
    v.linearRampToValueAtTime(amp, t + attack)
    if (pad) v.linearRampToValueAtTime(amp * 0.75, t + life - 2.5)
    v.exponentialRampToValueAtTime(0.00005, t + life)
    v.linearRampToValueAtTime(0, t + life + 0.01)
    return g
  }
  function tone(bus, t, hz, amp, attack, life, x = 0, shape, endHz = hz, pad = false) {
    const osc = ac.createOscillator()
    if (shape) osc.setPeriodicWave(shape)
    osc.frequency.setValueAtTime(hz, t)
    if (hz !== endHz) osc.frequency.exponentialRampToValueAtTime(endHz, t + life * 0.78)
    osc.connect(envelope(x ? pan(bus, x) : bus, t, amp, attack, life, pad))
    osc.start(t)
    osc.stop(t + life + 0.02)
  }
  function wash(t, from, to, amp, life) {
    const s = ac.createBufferSource()
    s.buffer = water
    const b = filter(envelope(mix, t, amp, life * 0.24, life), 'bandpass', from, 1.15)
    b.frequency.exponentialRampToValueAtTime(to, t + life * 0.85)
    s.connect(b)
    s.start(t, Math.random(), life)
  }
  function bell(bus, t, note, amp, x = 0) {
    const f = pitch(note)
    tone(bus, t, f, amp, 0.012, 2.45, x, glass, f * 0.998)
    tone(bus, t, f * 2.008, amp * 0.2, 0.006, 0.86, -x)
    tone(bus, t + 0.388, f * 1.003, amp * 0.19, 0.04, 1.65, -x * 0.7)
  }
  function schedule(n, t) {
    const bar = Math.floor(n / 16), k = n % 16, c = chords[bar % 8]
    if (!k) {
      for (let i = 0; i < 5; i++) {
        const f = pitch(c[i]), x = [0, -0.22, 0.45, -0.56, 0.28][i]
        tone(score, t + i * 0.08, f, [0.095, 0.059, 0.044, 0.031, 0.029][i], 1.5, 8, x, silk, f * 1.002, true)
        if (i >= 2) tone(score, t, f * 0.996, 0.023, 1.9, 8, -x, undefined, f * 1.001, true)
      }
    }
    const idx = (bar % 2 ? { 1:3, 4:1, 11:2 } : { 0:1, 3:3, 6:4, 10:2, 12:0 })[k]
    if (idx !== undefined) bell(score, t, c[5 + idx], 0.032, rand() * 0.66)
    if (flying && !paused) {
      const root = pitch(c[0] + 12)
      if (k % 4 === 0) tone(rhythm, t, root * 1.25, 0.081, 0.02, 0.84, 0, silk, root)
      tone(rhythm, t, pitch(c[[1,3,2,4,1,2,3,2][k % 8]]), 0.045, 0.04, 0.72, k % 2 ? 0.34 : -0.34, silk)
    }
    if (k === 5 || k === 14) {
      const x = rand() * 0.8, f = 340 + Math.random() * 410
      for (let i = 0; i < 3; i++) {
        const v = f * (1 + i * 0.38)
        tone(score, t + i * 0.105, v, 0.012, 0.014, 0.18, x, undefined, v * 1.88)
      }
    }
  }
  function update(dt, speed = 0, boost = 0) {
    if (!enabled || !ac || ac.state !== 'running') return
    const t = ac.currentTime
    const tick = beat * 0.5
    // Anchor to the audio clock. Skip stale events after tab suspension.
    if (origin + step * tick < t - 0.08) step = Math.ceil((t - origin) / tick)
    while (origin + step * tick < t + 0.45) {
      schedule(step, Math.max(t, origin + step * tick))
      step++
    }
    if (t - lastMix < 0.03) return
    lastMix = t
    const s = paused ? 0 : Math.max(0, Math.min(1, speed || 0))
    const b = paused ? 0 : Math.max(0, Math.min(1, boost || 0))
    jetFilter.frequency.setTargetAtTime(180 + s * 445 + b * 520, t, 0.13)
    jet.gain.setTargetAtTime(0.23 * s + b * 0.08, t, 0.11)
    wake.gain.setTargetAtTime(0.055 * b, t, 0.08)
    ocean.gain.setTargetAtTime(paused ? 0.14 : 0.44 + Math.sin(t * 0.73) * 0.075, t, 0.2)
    turbine.frequency.setTargetAtTime(43 + 29 * s + b * 22, t, 0.15)
    motor.gain.setTargetAtTime(0.041 * s + b * 0.013, t, 0.1)
    rhythm.gain.setTargetAtTime(flying ? 0.8 * s + b * 0.35 : 0, t, 0.23)
    if (b > 0.45 && !thrust) {
      wash(t, 180, 1800, 0.52, 1.05)
      thrust = true
    } else if (b < 0.15) thrust = false
  }
  function cue(type, index = 0) {
    if (type === 'start' || type === 'resume') { flying = true; paused = false }
    if (type === 'pause') paused = true
    if (type === 'finish') { flying = false; paused = false }
    if (!enabled || !ac) return
    const t = ac.currentTime
    score.gain.setTargetAtTime(paused ? 0.22 : 1, t, 0.24)
    const phrase = (notes, gap, amp) => notes.forEach((n, i) =>
      bell(mix, t + i * gap, n, amp * (1 - i * 0.046), i % 2 ? 0.25 : -0.25))
    switch (type) {
      case 'start':
        wash(t, 110, 1550, 0.7, 2.1)
        tone(mix, t, 100, 0.17, 0.018, 2.3, 0, silk, pitch(38))
        phrase([62,69,74,76,81], 0.125, 0.1)
        break
      case 'gate': {
        const n = [62,65,67,69,72,74,69,72,74,77,79,81][index % 12] || 74
        wash(t, 1240, 240, 0.33, 0.68)
        tone(mix, t, pitch(n - 12), 0.11, 0.012, 1.1, 0, silk)
        phrase([n,n+12], 0.105, 0.128)
        break
      }
      case 'miss':
        wash(t, 500, 90, 0.58, 0.81)
        tone(mix, t, 208, 0.14, 0.04, 0.9, 0, silk, 84)
        tone(mix, t + 0.14, 144, 0.11, 0.03, 1.2, 0, silk, 72)
        break
      case 'finish':
        wash(t, 220, 1100, 0.48, 2.24)
        phrase([50,57,62,65,69,72,74,81,86], 0.12, 0.116)
        ;[38,50,57,65,69,76].forEach((n, i) =>
          tone(mix, t + 0.27 + i * 0.067, pitch(n), 0.076 - i * 0.009, 0.36, 5, 0, silk))
        break
      case 'pause': case 'resume':
        lastMix = -1
        update(0, 0, 0)
        phrase(type === 'pause' ? [74,69] : [69,74], 0.08, 0.066)
        break
      case 'click':
        tone(mix, t, 730, 0.062, 0.005, 0.135, 0, undefined, 1140)
    }
  }
  return { enable, update, cue }
}

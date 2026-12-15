// 五声音阶频率（Hz）。每个音由基频和逐渐衰减的泛音合成。
const scaleHz = [
  146.83, 164.81, 185, 220, 246.94, 293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.26, 739.99,
  880, 987.77, 1174.66,
];
let sound,
  playing = false,
  clock,
  step = 0,
  beat = 0;
function makeAudio(ac) {
  let master = ac.createGain(),
    bus = ac.createGain(),
    echo = ac.createDelay(),
    feedback = ac.createGain(),
    tone = ac.createBiquadFilter(),
    comp = ac.createDynamicsCompressor();
  master.gain.value = 0.69;
  master.connect(comp);
  comp.connect(ac.destination);
  bus.connect(master);
  echo.delayTime.value = 0.367;
  feedback.gain.value = 0.24;
  tone.frequency.value = 2300;
  bus.connect(echo);
  echo.connect(tone);
  tone.connect(feedback);
  feedback.connect(echo);
  feedback.connect(master);
  let noise = ac.createBuffer(1, ac.sampleRate * 6, ac.sampleRate),
    buf = noise.getChannelData(0);
  for (let i = 0; i < buf.length; i++) buf[i] = Math.random() * 2 - 1;
  function wind(freq, level, lfoHz) {
    let src = ac.createBufferSource(),
      f = ac.createBiquadFilter(),
      g = ac.createGain(),
      amp = ac.createGain(),
      mod = ac.createOscillator();
    src.buffer = noise;
    src.loop = true;
    f.type = "lowpass";
    f.frequency.value = freq;
    f.Q.value = -3;
    g.gain.value = level;
    mod.frequency.value = lfoHz;
    amp.gain.value = level * 0.19;
    mod.connect(amp);
    amp.connect(g.gain);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start();
    mod.start();
    return g;
  }
  let stream = wind(520, 0.055, 0.162),
    rain = wind(6500, 0, 0.21);
  function climate(s, at = ac.currentTime) {
    rain.gain.setTargetAtTime(s === 1 ? 0.047 : 0, at, 0.52);
    stream.gain.setTargetAtTime([0.058, 0.074, 0.032][s], at, 0.65);
  }
  function note(index, when = ac.currentTime, vol = 0.11, pan = 0) {
    let freq = scaleHz[index],
      p = ac.createStereoPanner();
    p.pan.value = pan;
    p.connect(bus);
    for (let [ratio, weight, dur] of [
      [1, 1, 3.75],
      [2.001, 0.44, 1.62],
      [3.007, 0.21, 0.91],
      [4.02, 0.09, 0.36],
      [6.01, 0.038, 0.19],
    ]) {
      let o = ac.createOscillator(),
        g = ac.createGain();
      o.frequency.setValueAtTime(freq * ratio * 1.008, when);
      o.frequency.exponentialRampToValueAtTime(freq * ratio, when + 0.083);
      o.connect(g);
      g.connect(p);
      g.gain.setValueAtTime(0.00001, when);
      g.gain.exponentialRampToValueAtTime(weight * vol, when + 0.009);
      g.gain.exponentialRampToValueAtTime(0.00001, when + dur * (index < 5 ? 1.42 : 1));
      o.start(when);
      o.stop(when + dur * 1.5 + 0.1);
    }
  }
  return { ac, master, climate, note };
}
// 每行对应一个场景，数字为音阶下标，-1 表示休止。
const themes = [
  [
    5, -1, 8, 9, 10, -1, 8, -1, 6, 5, 3, -1, 1, -1, -1, -1, 3, -1, 5, 6, 8, -1, 6, 5, 3, -1, 1, -1,
    0, -1, -1, -1,
  ],
  [
    6, 8, 10, -1, 9, 8, 6, -1, 5, -1, 3, 5, 6, -1, -1, -1, 8, 9, 11, -1, 10, 9, 8, -1, 6, -1, 5, 3,
    5, -1, -1, -1,
  ],
  [
    10, -1, -1, 8, 9, -1, 5, -1, 3, -1, 5, -1, 1, -1, -1, -1, 5, -1, 8, -1, 10, -1, 13, -1, 11, 10,
    8, -1, 5, -1, -1, -1,
  ],
];
function score(rack, s, n, when) {
  let a = themes[s][n % 32];
  if (a >= 0) rack.note(a, when, 0.087 + (n % 4 === 0 ? 0.027 : 0), 0.14 * sin(n));
  if (n % 8 === 0) {
    rack.note([0, 1, 3, 0][floor((n % 32) / 8)], when, 0.12, -0.18);
    rack.note([3, 4, 5, 3][floor((n % 32) / 8)], when + 0.113, 0.05, 0.32);
  }
}
function music() {
  if (!playing) return;
  let now = sound.ac.currentTime;
  if (beat < now - 0.2) beat = now + 0.02;
  while (beat < now + 0.28) {
    score(sound, scene, step++, beat);
    beat += [0.485, 0.42, 0.61][scene];
  }
}
async function toggleSound() {
  if (!sound) sound = makeAudio(new (window.AudioContext || window.webkitAudioContext)());
  playing = !playing;
  let { ac, master } = sound;
  if (playing) {
    await ac.resume();
    sound.climate(scene);
    step = 0;
    beat = ac.currentTime + 0.05;
    clock = setInterval(music, 100);
    music();
  } else {
    clearInterval(clock);
  }
  master.gain.cancelScheduledValues(ac.currentTime);
  master.gain.setTargetAtTime(playing ? 0.69 : 0, ac.currentTime, 0.09);
  $("sound").setAttribute("aria-pressed", playing);
  $("sound").lastChild.textContent = playing ? "静音" : "听江";
}
let lastNote = -1;
function pluck(x) {
  if (playing && t - lastNote > 0.125) {
    sound.note(3 + floor(clamp(x) * 11), sound.ac.currentTime, 0.16, x - 0.5);
    lastNote = t;
  }
}

// 输入事件、动画计时、场景切换和壁纸导出。
let toastTimer,
  pressed = false,
  moved = false,
  startX = 0,
  startY = 0,
  last = 0,
  pt = 0;
function tell(text, ms = 2600) {
  clearTimeout(toastTimer);
  $("msg").textContent = text;
  $("msg").classList.add("show");
  toastTimer = setTimeout(() => $("msg").classList.remove("show"), ms);
}
function swap(i) {
  if (scene === i) return;
  prev = t - change > 0.88 ? scene : prev;
  scene = i;
  change = t;
  nav.forEach((n, j) => n.setAttribute("aria-pressed", j === i));
  if (playing) {
    sound.climate(i);
    step = 0;
    beat = sound.ac.currentTime + 0.1;
  }
  ty = max(ty, coords(scene).water / H + 0.066);
}
// 用秒作为积分单位，船速平滑追踪目标位置。
function tick(dt) {
  t += dt;
  if (drift) tx = 0.44 + 0.055 * sin(t * 0.152 - 0.69);
  let delta = tx - bx;
  speed = mix(speed, clamp(delta * 0.96, -0.136, 0.136), 1 - Math.exp(-3.6 * dt));
  if (abs(speed) > 0.012 && Math.sign(speed) !== heading) heading = Math.sign(speed);
  bx += speed * dt;
  by += (ty - by) * (1 - Math.exp(-dt * 1.6));
  if (t - lastRipple > 0.83 && abs(speed) > 0.012) {
    ring(bx - heading * 0.067 * min(H / W, 1.8), by, 0.41);
    lastRipple = t;
  }
  rings = rings.filter((r) => t - r.time < 2.55);
  lamps = lamps.filter((l) => t - l.time < 48);
}
function frame(now) {
  if (!last) last = now;
  let dt = (now - last) * 0.001;
  if (dt >= 0.023) {
    last = now;
    tick(min(0.09, dt));
    paint(canvas, !clean);
  }
  requestAnimationFrame(frame);
}
function sail(x, y) {
  let bankY = coords(scene).water / H;
  if (y < bankY - 0.018) {
    if (!moved) tell("轻点下方江面，让小舟驶向那里");
    return;
  }
  let margin = min(0.225, (0.166 * H) / W);
  tx = clamp(x, margin, 1 - margin);
  ty = clamp(y, bankY + 0.063, aspect < 0.88 ? 0.807 : 0.865);
  drift = false;
  document.body.classList.add("started");
  ring(x, max(y, bankY), moved ? 0.58 : 1);
  pluck(x);
}
canvas.onpointerdown = (e) => {
  if (!ready) return;
  pressed = true;
  moved = false;
  startX = e.clientX;
  startY = e.clientY;
  canvas.setPointerCapture(e.pointerId);
  pt = t;
  if (!clean) sail(startX / innerWidth, startY / innerHeight);
};
canvas.onpointermove = (e) => {
  if (!pressed || !ready) return;
  if (Math.hypot(e.clientX - startX, e.clientY - startY) > 5) moved = true;
  if (moved && t - pt > 0.068) {
    pt = t;
    sail(e.clientX / innerWidth, e.clientY / innerHeight);
  }
};
canvas.onpointerup = () => {
  if (clean && pressed && !moved) hide();
  pressed = false;
};
canvas.onpointercancel = () => (pressed = false);
function hide() {
  clean = !clean;
  document.body.classList.toggle("clean", clean);
  if (clean) tell("轻点画面或按空格返回", 2100);
}
function floatLamp(text) {
  let x = clamp(bx + (bx > 0.57 ? -0.162 : 0.162), 0.18, 0.82),
    y = clamp(by + 0.052, 0.73, 0.85);
  if (lamps.length >= 28) lamps.shift();
  lamps.push({ x, y, time: t, k: 1.18, phase: 0, text });
  ring(x, y, 0.69);
  for (let i = 0; i < 5; i++)
    lamps.push({
      x: 0.06 + 0.88 * rng(i + 137 + t),
      y: coords(scene).water / H + 0.032 + rng(i + 335 + t) * 0.135,
      time: t - 0.5 - rng(i + 88) * 9,
      k: 0.42 + rng(i + 110) * 0.47,
      phase: i + 1,
    });
  lamps = lamps.slice(-30);
  document.body.classList.add("started");
  if (playing)
    [5, 8, 10, 13].forEach((n, i) => sound.note(n, sound.ac.currentTime + i * 0.162, 0.13));
}
$("lantern").onclick = () => {
  $("wish").showModal();
};
$("cancel").onclick = () => $("wish").close();
$("wish").querySelector("form").onsubmit = (e) => {
  e.preventDefault();
  $("wish").close();
  floatLamp($("words").value.trim());
  $("words").value = "";
};
async function saveArt() {
  if (!ready) return;
  const out = document.createElement("canvas"),
    k = 3840 / max(innerWidth, innerHeight);
  out.width = Math.round(k * innerWidth);
  out.height = Math.round(k * innerHeight);
  paint(out, false);
  paint(canvas, !clean);
  out.toBlob((b) => {
    if (!b) {
      tell("未能存画，请重试");
      return;
    }
    const url = URL.createObjectURL(b),
      a = document.createElement("a");
    a.href = url;
    a.download = "一叶江湖·" + names[scene] + ".png";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    tell("已生成壁纸 · " + out.width + " × " + out.height);
  }, "image/png");
}
$("save").onclick = saveArt;
$("sound").onclick = toggleSound;
$("hide").onclick = hide;
$("full").onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    tell("当前浏览器不支持全屏，可使用纯画面模式");
  }
};
if (!document.fullscreenEnabled) $("full").hidden = true;
nav.forEach((b, i) => (b.onclick = () => swap(i)));
window.onkeydown = (e) => {
  if ($("wish").open || e.ctrlKey || e.metaKey || e.altKey || !ready) return;
  if (e.code === "Space") {
    e.preventDefault();
    if (!e.repeat) hide();
    return;
  }
  let key = e.key.toLowerCase();
  if (key === "escape" && clean) hide();
  if ("123".includes(key) && key.length === 1) swap(+key - 1);
  if (key === "m") toggleSound();
  if (key === "s") saveArt();
  if (key === "l") $("lantern").click();
  if (key === "f") $("full").click();
  if (key === "arrowleft" || key === "arrowright") {
    e.preventDefault();
    sail(clamp(tx + (key === "arrowleft" ? -0.066 : 0.066)), ty);
  }
};
window.onresize = size;
document.onvisibilitychange = () => {
  if (!sound || !playing) return;
  if (document.hidden) sound.ac.suspend();
  else sound.ac.resume();
};
Promise.all(images.map((i) => i.decode()))
  .then(() => {
    inkTitle = titleAsset([24, 35, 33]);
    whiteTitle = titleAsset([255, 241, 207]);
    ready = true;
    size();
    requestAnimationFrame(frame);
  })
  .catch(() => tell("画卷载入失败，请用最新版浏览器打开", 60000));

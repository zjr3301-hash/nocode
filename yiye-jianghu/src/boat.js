const hull = document.createElement("canvas");
hull.width = 900;
hull.height = 330;
// 船体先在离屏画布绘制，再按水波相位分条绘制倒影。
function drawHull(night) {
  const c = ctx;
  ctx = hull.getContext("2d");
  ctx.setTransform(3, 0, 0, 3, 456, 285);
  ctx.clearRect(-152, -95, 300, 110);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const dark = night ? "#0c1827" : "#1a2321",
    mid = night ? "#343140" : "#483024",
    rim = night ? "#d89458" : "#d99242",
    wave = sin(t * 2.2),
    pull = sin(t * 1.6);
  path("M-114 -21 Q-15 -3 111 -22 Q98 -1 72 -1 L-70 -1 Q-103 -4 -114 -21", dark);
  path("M-109 -18 Q-40 -6 103 -18 Q55 -5 -79 -9Z", "#785039");
  path("M-104 -17 Q-20 -5 105 -18 L86 -8 L-79 -8Z", mid);
  for (let i = -74; i < 90; i += 13) line(i, -12, i + 8, -8, "#ad6a36", 0.75);
  path("M-51 -12 L-50 -30 Q-47 -50 -33 -51 L13 -50 Q29 -48 32 -12Z", dark);
  path("M-53 -16 Q-54 -49 -37 -52 L15 -51 Q3 -47 4 -13Z", mid);
  for (let j = 0; j < 38; j++) {
    let x = -52 + j * 1.5;
    ctx.beginPath();
    ctx.moveTo(x, -15);
    ctx.quadraticCurveTo(x - 1, -45, x + 12, -51);
    ctx.strokeStyle = ["#805138", "#523723", "#a16b37", "#302a1e", "#553f29"][floor(rng(j) * 5)];
    ctx.lineWidth = 1.35;
    ctx.stroke();
  }
  for (let i = 0; i < 5; i++) {
    let x = -53 + i * 14;
    path("M" + x + " -14 q-1 -32 12 -38", dark, 2.6);
    path("M" + (x + 1) + " -21 q0 -26 12 -31", "#cf8d4a", 0.68);
  }
  path("M-41 -52 Q-8 -54 16 -51 Q33 -50 33 -14", rim, 1.45);
  path("M9 -16 Q7 -46 17 -47 Q28 -46 29 -16Z", "#140f13");
  path("M21 -18 Q29 -40 18 -47 Q30 -45 30 -16Z", "#a96731");
  line(7, -17, 31, -17, "#c47935", 1);
  path("M-80 -12 L-78 -34 L-76 -34 L-71 -12 M-62 -13 L-65 -36 L-59 -36 L-56 -13", dark);
  ctx.save();
  ctx.translate(-68, -34);
  ctx.rotate(0.09 * pull - 0.05);
  path("M-4 -25 Q-11 -19 -10 -8 L-18 8 Q-8 12 12 8 L6 -10 L4 -25Z", dark);
  path("M-5 -25 L1 -24 L5 -19 L-11 3 L-8 -17Z", "#525444");
  path("M-5 -25 Q-12 -20 -14 -8 L-18 -7 L-11 -4 L0 -20 L8 -21Z", "#876542");
  for (let i = 0; i < 8; i++)
    line(-5 + i * 1.3, -23, -18 + i * 1.9, -6 + rng(i) * 3, "#b88950", 0.7);
  oval(0, -28, 5.7, 7, "#231d1b");
  path("M2 -30 L7 -27 L5 -26 L5 -23 L1 -23Z", "#b77748");
  path("M-16 -29 Q-10 -34 -1 -40 Q6 -35 15 -31 Q7 -28 -16 -29", dark);
  path("M-15 -30 L-1 -41 L15 -31 L3 -33 L-1 -37Z", "#bb8240");
  line(-14, -30, 14, -31, "#d29546", 0.9);
  path(
    "M-6 -24 Q-14 -23 -21 " +
      (-21 + wave * 2) +
      " T-37 " +
      (-24 - wave * 3) +
      " Q-23 " +
      (-15 + wave * 2) +
      " 4 -21 L4 -24Z",
    "#b7391e"
  );
  line(-5, -24, 4, -24, "#ff7941", 1);
  ctx.restore();
  let px = -113 + pull * 20,
    py = 3 + cos(t * 1.6) * 2,
    ox = -48 + pull * 5,
    oy = -59 + wave * 2;
  line(px, py, ox, oy, "#271f1c", 2.2);
  line(px, py - 1, ox, oy - 1, "#b68a57", 0.6);
  line(px, py, px + (ox - px) * 0.16, py + (oy - py) * 0.16, dark, 4.2);
  for (let f of [0.67, 0.9]) {
    let ex = mix(px, ox, f),
      ey = mix(py, oy, f);
    line(-67, -52, ex, ey, dark, 5.4);
    line(-66, -53, ex, ey - 1, "#8d5930", 1);
    oval(ex, ey, 2.3, 2.2, "#bf8352");
  }
  path(
    "M-115 -21 Q-57 -9 40 -13 Q84 -14 112 -24 Q98 -3 71 -1 Q0 1 -76 -1 Q-102 -5 -115 -21Z",
    dark
  );
  path("M-113 -20 Q-49 -6 52 -13 Q92 -16 112 -24 L108 -20 Q35 1 -109 -16Z", "#774329");
  path("M-114 -21 Q-51 -7 53 -14 Q92 -17 112 -24", rim, 1.35);
  path("M-96 -12 Q-19 2 94 -13 M-79 -5 Q8 1 84 -6", "#65402b", 0.8);
  for (let i = 0; i < 10; i++)
    oval(-84 + i * 18, -5 - 4 * pow((i - 5) / 5, 2), 0.8, 0.8, "#ba7a3d");
  line(56, -15, 58, -58, dark, 2.4);
  line(58, -55, 82, -60, dark, 1.8);
  line(58, -45, 67, -57, mid, 1.4);
  let lx = 76 + 1.6 * wave;
  line(76, -59, lx, -51, dark, 1);
  line(lx, -32, lx, -26, "#b53014", 1.8);
  glow(lx, -42, night ? 51 : 33, "#ff9937b5");
  oval(lx, -42, 7.5, 10.3, "#dc450e");
  oval(lx, -42, 5.7, 9.6, "#ffad25");
  oval(lx, -42, 3.8, 8.2, "#fff4a3");
  line(lx - 4, -52, lx + 4, -52, dark, 2);
  line(lx - 4, -32, lx + 4, -32, dark, 2);
  glow(lx, -42, 19, "#ffce5b6b");
  ctx = c;
}
function boat() {
  let x = bx * W,
    y = by * H + sin(t * 2) * 1.25 * U,
    k = min(W / 345, U * (0.8 + (by - 0.67) * 1.98));
  drawHull(scene === 2);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k * heading, k);
  oval(0, 0, 102, 4, "#15292b55");
  glow(74, 5, 48, "#ff932487", 0.23);
  for (let i = 0; i < 34; i++) {
    let f = i / 34,
      j = sin(i * 15.4 + t * 2.6) * (1 + f * 6) + sin(i * 2.9 - t * 3) * 3;
    ctx.globalAlpha = (0.46 - f * 0.4) * (0.58 + rng(i) * 0.42);
    ctx.drawImage(hull, 0, 283 - i * 7, 900, 7, -152 + j, i * 1.68, 300, 1.8);
    ctx.globalAlpha = (1 - f) * 0.87;
    oval(76 + j * 1.4, 3 + i * 1.74, 2 + rng(i + 80) * 8, 0.75, "#ffbe58");
  }
  ctx.globalAlpha = 1;
  for (let j = 0; j < 60; j++) {
    let u = fract(rng(j + 991) + t * 0.16),
      a = 1 - u;
    ctx.globalAlpha = a * 0.74;
    let dx = (j % 2 ? 1 : -1) * (79 + u * 79) - u * min(80, abs(speed) * 680);
    oval(
      dx,
      (rng(j + 541) - 0.39) * (9 + u * 17),
      rng(j) * 14 + 1,
      0.39 + rng(j) * 0.55,
      j % 3 ? "#ffebbc" : "#344747"
    );
  }
  ctx.globalAlpha = 1;
  ctx.rotate(0.009 * sin(t * 1.7));
  ctx.drawImage(hull, -152, -95, 300, 110);
  ctx.restore();
}
function ring(x, y, strength = 1) {
  rings.push({ x, y, time: t, strength });
  if (rings.length > 42) rings.shift();
}
function ripples() {
  ctx.save();
  for (let r of rings) {
    let u = (t - r.time) / 2.5;
    if (u < 0 || u >= 1) continue;
    for (let i = 0; i < 3; i++) {
      let v = u - i * 0.073;
      if (v <= 0) continue;
      let a = U * (3 + 110 * (1 - pow(1 - v, 2))) * r.strength,
        b = a * (0.18 + r.y * 0.07);
      ctx.globalAlpha = pow(1 - v, 2) * 0.84;
      oval(r.x * W, r.y * H + 1.5 * U, a, b, "#263d456f", 1.7 * U);
      oval(r.x * W, r.y * H, a, b, "#ffefc7", U * 1.28);
    }
  }
  ctx.restore();
}
function lantern(l) {
  let age = t - l.time;
  if (age < 0 || age > 48) return;
  let q = age / 48,
    k = U * l.k * (1 - 0.67 * q) * (0.1 + 0.9 * smooth(age * 2)),
    x = (l.x + sin(age * 0.39 + l.phase) * 0.018 + age * 0.0028) * W,
    y =
      mix(l.y, coords(scene).water / H + 0.026, 1 - pow(1 - q, 1.55)) * H +
      sin(t * 1.8 + l.phase) * U;
  ctx.save();
  ctx.globalAlpha = 1 - smooth((q - 0.82) / 0.18);
  ctx.translate(x, y);
  ctx.scale(k, k);
  glow(0, -8, 49 + sin(t * 4) * 2, "#ff902d9e");
  glow(0, 2, 41, "#ffa1308c", 0.22);
  for (let j = 0; j < 16; j++) {
    let u = j / 16;
    oval(
      4 * sin(j * 3 + t * 3),
      2 + j * 1.85,
      1 + rng(j) * 10 * (1 - u),
      0.81,
      "rgba(255,176,65," + (1 - u) + ")"
    );
  }
  path("M-16 -8 Q-12 3 0 1 Q12 2 16 -8 Q7 -6 4 -3 L0 -9 L-5 -4Z", "#dc4016");
  path("M-10 -11 Q-12 -3 0 -1 Q-7 -5 -10 -11 M10 -11 Q12 -3 0 -1 Q7 -5 10 -11", "#ffbb46");
  oval(0, -7, 5, 5, "#ffbe37");
  path("M0 -6 Q-6 -9 1 -18 Q0 -14 3 -12 Q5 -7 0 -6", "#fffad0");
  glow(0, -10, 14, "#ffe976ae");
  ctx.restore();
  if (l.text && age < 10) {
    ctx.save();
    ctx.globalAlpha = smooth(age * 1.7) * (1 - smooth((age - 6) / 4));
    ctx.font =
      clamp(U * 21, (15 * W) / innerWidth, (32 * W) / innerWidth) + "px KaiTi,STKaiti,serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "#fff9df";
    ctx.shadowColor = "#03131b";
    ctx.shadowBlur = 5 * U;
    let w = min(W * 0.87, ctx.measureText(l.text).width),
      cx = clamp(x, w / 2 + 14, W - w / 2 - 14);
    for (let n = 0; n < 3; n++)
      ctx.fillText(l.text, cx, y - (42 + age * 3) * U - (aspect < 1 ? 68 * U : 0), W * 0.87);
    ctx.restore();
  }
}
function lettering(s, opacity) {
  if (opacity < 0.004) return;
  ctx.save();
  let night = s === 2,
    scale = min(H / 895, W / 1130),
    w = 88 * scale,
    x = 0.078 * W,
    y = 0.079 * H;
  if (aspect < 1) {
    scale = min(W / 525, H / 940);
    w = 83 * scale;
    x = 0.147 * W;
    y = 0.101 * H;
  }
  ctx.globalAlpha = opacity;
  if (s === 1) {
    ctx.shadowBlur = 7 * scale;
    ctx.shadowColor = "#fff7e1";
  }
  ctx.drawImage(night ? whiteTitle : inkTitle, x, y, w, w * 3);
  let ink = night ? "#ffefcf" : "#262821";
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "500 " + 19 * scale + "px KaiTi, STKaiti, SimSun, serif";
  poems[s].forEach((row, j) => {
    Array.from(row).forEach((ch, i) =>
      ctx.fillText(ch, x - (j * 27 + 13) * scale, y + (45 + i * 25 + j * 22) * scale)
    );
  });
  ctx.translate(x - 37 * scale, y + 223 * scale);
  ctx.scale(scale, scale);
  ctx.rotate(-0.043);
  ctx.fillStyle = "#b03520";
  ctx.beginPath();
  ctx.roundRect(-10, -13, 20, 35, 3);
  ctx.fill();
  ctx.strokeStyle = "#f9d5a3";
  ctx.lineWidth = 0.73;
  ctx.strokeRect(-8, -11, 16, 31);
  ctx.fillStyle = "#ffe3ae";
  ctx.font = "bold 13px KaiTi,serif";
  ctx.fillText("山", 0, -3);
  ctx.fillText("水", 0, 12);
  ctx.restore();
}
function titleAsset(c) {
  let el = document.createElement("canvas");
  el.width = 360;
  el.height = 1080;
  let p = el.getContext("2d");
  p.drawImage(images[3], 0, 0, 360, 1080);
  let a = p.getImageData(0, 0, 360, 1080);
  for (let i = 0; i < a.data.length; i += 4) {
    a.data[i + 3] = clamp((247 - a.data[i]) / 241) * 255;
    for (let j = 0; j < 3; j++) a.data[i + j] = c[j];
  }
  p.putImageData(a, 0, 0);
  return el;
}
let inkTitle, whiteTitle;
// 互动和壁纸共用渲染入口。按水面纵坐标决定河灯和船的遮挡顺序。
function paint(el, titles = true) {
  ctx = el.getContext("2d", { alpha: false });
  W = el.width;
  H = el.height;
  aspect = W / H;
  U = min(H / 900, W / 715);
  let f = smooth((t - change) / 1.8);
  if (f < 1) background(prev, 1);
  if (f > 0) background(scene, f);
  for (let [s, o] of [
    [prev, 1 - f],
    [scene, f],
  ])
    if (o > 0) {
      water(s, o);
      birds(s, o);
    }
  ripples();
  for (let l of lamps) if (l.y < by) lantern(l);
  boat();
  for (let l of lamps) if (l.y >= by) lantern(l);
  weather(prev, 1 - f);
  weather(scene, f);
  if (titles) {
    lettering(prev, 1 - f);
    lettering(scene, f);
  }
}

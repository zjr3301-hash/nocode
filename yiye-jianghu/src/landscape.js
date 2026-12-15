// 共享画布、归一化坐标和场景数据。ASSETS 由构建脚本按落霞、烟雨、雪夜、题字的顺序注入。

const $ = (id) => document.getElementById(id),
  canvas = $("river"),
  images = ASSETS.map((src) => {
    const i = new Image();
    i.src = src;
    return i;
  }),
  nav = [...document.querySelectorAll("nav button")];
const { sin, cos, pow, abs, min, max, PI, floor } = Math,
  TAU = PI * 2,
  clamp = (v, a = 0, b = 1) => max(a, min(b, v)),
  mix = (x, y, u) => x + (y - x) * u,
  smooth = (x) => ((x = clamp(x)), x * x * (3 - 2 * x)),
  fract = (x) => x - floor(x),
  rng = (n) => fract(sin(n * 122.213 + 137.3) * 43758.5453);
let ctx = canvas.getContext("2d", { alpha: false }),
  W,
  H,
  U,
  aspect,
  t = 0,
  scene = 0,
  prev = 0,
  change = -8,
  bx = 0.405,
  by = 0.788,
  tx = bx,
  ty = by,
  speed = 0,
  heading = 1,
  drift = true,
  rings = [],
  lamps = [],
  lastRipple = -1,
  ready = false,
  clean = false;
const names = ["落霞", "烟雨", "雪夜"],
  poems = [
    ["一篙撑破斜阳", "满船都是金光"],
    ["桥下半篙春水", "篷前几缕炊烟"],
    ["一盏生于雪里", "千山共此微明"],
  ],
  bank = [0.652, 0.56, 0.593];
function size() {
  const k = min(2, devicePixelRatio || 1, 2560 / max(innerWidth, innerHeight));
  canvas.width = Math.round(innerWidth * k);
  canvas.height = Math.round(innerHeight * k);
  if (ready) paint(canvas, !clean);
}
function line(x, y, a, b, color, w = 1) {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(a, b);
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.stroke();
}
function oval(x, y, a, b, color, stroke = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, a, b, 0, 0, TAU);
  if (stroke) {
    ctx.strokeStyle = color;
    ctx.lineWidth = stroke;
    ctx.stroke();
  } else {
    ctx.fillStyle = color;
    ctx.fill();
  }
}
function path(d, c, w = 0) {
  let p = new Path2D(d);
  if (w) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.stroke(p);
  } else {
    ctx.fillStyle = c;
    ctx.fill(p);
  }
}
function glow(x, y, r, c, k = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, k);
  let g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  g.addColorStop(0, c);
  g.addColorStop(1, "#ff9e3000");
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, 2 * r, 2 * r);
  ctx.restore();
}
// 以水岸线为基准裁切画面，窄屏时调整横向焦点，给题字留出空间。
function coords(s) {
  let w = max(W, H * 1.777),
    h = w / 1.777;
  if (aspect > 1.9) {
    w = W;
    h = H * min(1.23, aspect / 1.85);
  }
  let ratio = clamp((1.77 - aspect) / 1.2),
    a = mix([0.604, 0.688, 0.634][s], [0.574, 0.54, 0.555][s], ratio),
    x = (W - w) * a,
    y = (H - h) * 0.57;
  return { w, h, x, y, water: y + h * bank[s], sun: x + w * [0.603, 0.64, 0.55][s] };
}
function background(s, alpha) {
  let q = coords(s);
  ctx.globalAlpha = alpha;
  ctx.drawImage(images[s], q.x, q.y, q.w, q.h);
  ctx.globalAlpha = 1;
}
// 复用由序号确定的采样点，只改变亮度和位置，避免每帧随机闪烁。
function water(s, opacity) {
  if (opacity < 0.005) return;
  let { water: y, sun } = coords(s),
    night = s === 2;
  ctx.save();
  ctx.globalCompositeOperation = "screen";
  for (let i = 0; i < 1200; i++) {
    const p = rng(i + 11),
      v = y + p * (H - y),
      w = 0.2 + p * 0.95,
      f = t * (0.75 + 1.4 * rng(i + 1701)) + i * 42,
      lit = s !== 1 && i < 480,
      x = lit ? sun + (rng(i + 71) + rng(i + 349) - 1) * (0.03 + 0.119 * p) * H : W * rng(i + 91),
      a = sin(f);
    if (a < -0.15 || x < 0 || x > W) continue;
    let z = (0.2 + 0.8 * rng(i + 910)) * w;
    ctx.globalAlpha = opacity * pow((a + 0.15) / 1.15, 3) * (lit ? 0.84 : 0.31);
    oval(
      x + sin(f * 0.41) * U * 8,
      v + cos(f * 0.77) * U * w * 1.6,
      U * (1 + z * 12),
      U * (0.34 + z * 0.86),
      lit ? (night ? "#fff4b4" : "#fff5aa") : night ? "#7ca5dd" : "#ffeeca"
    );
  }
  ctx.restore();
  if (s === 1) {
    ctx.save();
    for (let i = 0; i < 150; i++) {
      let a = fract(t * (0.6 + rng(i) * 0.9) + i * 0.28),
        v = rng(122 + i),
        r = U * (2 + 12 * a) * (0.45 + v * 0.62);
      ctx.globalAlpha = (1 - a) * 0.65 * opacity;
      oval(W * rng(i + 517), y + v * (H - y), r, r * 0.24, "#effff3", U * 0.86);
    }
    ctx.restore();
  }
}
function weather(s, opacity) {
  if (opacity < 0.005) return;
  ctx.save();
  if (s === 1) {
    ctx.strokeStyle = "#eefff9";
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = (0.14 + j * 0.065) * opacity;
      ctx.lineWidth = U * (0.6 + j * 0.23);
      ctx.beginPath();
      for (let i = j; i < 690; i += 3) {
        let q = fract(rng(2 * i) + t * (0.72 + j * 0.2)),
          x = W * fract(rng(i + 15) - (q * 0.14 * H) / W - t * 0.018),
          y = (H + 35 * U) * q,
          l = (9 + 9 * rng(i + 19) + j * 3) * U;
        ctx.moveTo(x, y);
        ctx.lineTo(x + l * 0.16, y - l);
      }
      ctx.stroke();
    }
  } else if (s === 2) {
    for (let i = 0; i < 465; i++) {
      let z = rng(i + 19),
        a = t * (0.023 + 0.09 * z) + rng(i + 331),
        y = fract(a) * (H + 10) - 5,
        x = fract(rng(i + 505) - t * (0.008 + z * 0.012) + sin(t * 0.65 + i) * 0.013) * W;
      ctx.globalAlpha = opacity * (0.3 + 0.65 * rng(i + 9));
      oval(x, y, U * (0.5 + z * z * 2), U * (0.6 + z * z * 2.4), "#f5fcff");
    }
  } else {
    for (let i = 0; i < 28; i++) {
      let x = fract(rng(i + 8) + t * 0.022) * W,
        y = fract(rng(i + 167) + t * 0.036) * H;
      ctx.globalAlpha = opacity * (0.3 + 0.3 * sin(t * 1.7 + i));
      oval(x, y, 1.8 * U, U, "#fff3ab");
    }
  }
  ctx.restore();
}
function birds(s, opacity) {
  if (s === 2 || opacity < 0.005) return;
  ctx.save();
  ctx.globalAlpha = opacity * (s === 0 ? 0.84 : 0.58);
  ctx.fillStyle = "#232c2a";
  for (let i = 0; i < 9; i++) {
    let g = fract((t + 19) / 73) * 1.55 - 0.1,
      x = g * W + (i ? (i % 2 === 0 ? -1 : 1) * i * 15 : 0) * U,
      y = H * (0.3 + 0.035 * sin(t * 0.17)) + (i * 7 + rng(i) * 18 + sin(t * 0.7 + i) * 4) * U;
    let k = (0.6 + rng(i + 52) * 0.58) * U,
      ang = sin(t * (2.1 + rng(i + 6) * 0.8) + i * 13) * 0.76 - 0.21;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.07 * sin(i + t * 0.3));
    ctx.scale(k, k);
    for (let j of [-1, 1]) {
      ctx.save();
      ctx.scale(j, 1);
      ctx.beginPath();
      ctx.moveTo(0, 1.2);
      ctx.quadraticCurveTo(4, ang * 8, 11, ang * 7 - 1);
      ctx.quadraticCurveTo(5.5, ang * 9 - 2, 0, -1.1);
      ctx.fill();
      ctx.restore();
    }
    oval(0, 0, 1.4, 2, "#232c2a");
    ctx.restore();
  }
  ctx.restore();
}

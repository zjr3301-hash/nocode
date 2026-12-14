/**
 * 接单定制 + 极光版视觉（在 Timo8848 的 Grand Luxury Tree 底版上加的功能）。
 *
 * 包含：URL 参数定制（to/msg/from/color/title/subtitle/date）、祝福输入面板、
 * 生成专属链接、🎬 代码秀、Web Audio 合成《Jingle Bells》、极光天空 + 雪山 +
 * 雪地、树下礼物盒、圣诞倒计时、捏合大金色圆形相框。
 * 只读底版导出的模块，不改底版逻辑；新加的 3D 对象都挂在 scene / mainGroup 上。
 */
import * as THREE from 'three';
import { CONFIG, STATE, TUNING } from './config.js';
import { scene, mainGroup, camera, renderer, setBrightness, setBloomStrength } from './scene.js';
import { particleSystem, Particle, GROWTH, spiralPoint, SPIRAL_TURNS } from './particle.js';
import { photoSources, recolorFrames, setPhotosChangedCallback, setPhotosVisible, setPhotoLimit, setPhotoGlowVisible } from './photos.js';
import { applyTreeTheme, swapStarToGlowStar, getShowStar, restoreStar, setStarVisible, setOrnamentDensity, setDustCount, setNebulaBrightness, setOrnamentsVisible, setWreathBowVisible, setWreathBaseVisible, setLoveDecorVisible, updateSpiralOpacity, setSpiralColor } from './tree.js';
import { setMode } from './modes.js';
import { toggleGestures } from './gestures.js';
import { toggleFullscreen } from './ui.js';
import { createSnowflakeTexture } from './utils.js';

const $ = (id) => document.getElementById(id);

/* ================= 可改的默认值（都在这里改，也可以在页面输入面板里改） ================= */
const DEFAULT_TITLE = '把回忆，藏进一树星光。';
const DEFAULT_SUBTITLE = '把想念的人，放进这棵会发光的树里';

const CUSTOM = {
    title: DEFAULT_TITLE,
    subtitle: DEFAULT_SUBTITLE,
    to: '',
    msg: '圣诞快乐，愿你平安喜乐，万事顺意！',
    from: '',
    color: 'gold',      // gold | pink | blue | ice
    countdownDate: '',  // 留空 = 每年 12 月 25 日；填 YYYY-MM-DD 则倒数到那一天
};

/** 3 条祝福语预设（点一下填进祝福语框）。 */
const PRESETS = [
    '圣诞快乐，愿你平安喜乐，万事顺意！',
    '把想念的人，放进这棵会发光的树里，愿你们的冬天都有光。',
    '愿你的冬天有暖阳，圣诞有惊喜，新年有好运。',
];

/** 代码秀逐行打出的 noel.js：照着 Felix 那个粉色圣诞树视频左侧的代码写的。
 * 8 行，约 7 秒打完，正好打到星星飞到顶。 */
const CODE_LINES = [
    '// Christmas Eve',
    'const tree = new Pine();',
    'const light = gift.open();',
    'await light.spiral();',
    'const dust = light.scatter();',
    'await dust.gather();',
    'tree.formFrom(dust);',
    'await dust.trace(ribbon);',
];

/* ================= 主题：gold 金色 / pink 粉色 / blue 蓝色 / ice 冰雪 ================= */
const THEMES = {
    gold: {
        label: '金色', bg: 0x02040a, fog: 0x02040a,
        gold: 0xffd966, goldEmissive: 0x664400,
        star: 0xffdd88, starEmissive: 0xffaa00, dust: 0xffeebb, frame: 0xffd966,
        accent: '#d4af37', accentRgb: '212, 175, 55',
        title: '#fceea7', title2: '#eebb66',
        aurora: ['#6fbf8a', '#5aa894', '#8f86c2'],
        skyTop: '#000208', skyMid: '#020812', skyBot: '#02060d',
    },
    pink: {
        label: '粉色', bg: 0x0a030c, fog: 0x0a030c,
        gold: 0xff9ecf, goldEmissive: 0x772244,
        star: 0xffd1e8, starEmissive: 0xff6fae, dust: 0xffc7e0, frame: 0xff9ecf,
        accent: '#ff9ecf', accentRgb: '255, 158, 207',
        title: '#ffe3f1', title2: '#ff9ecf',
        aurora: ['#d89ab5', '#a78bc9', '#cda6cf'],
        skyTop: '#05010a', skyMid: '#08050f', skyBot: '#05030a',
    },
    blue: {
        label: '蓝色', bg: 0x01060f, fog: 0x01060f,
        gold: 0x7cc4ff, goldEmissive: 0x103d70,
        star: 0xbfe3ff, starEmissive: 0x3f8cff, dust: 0xcfe8ff, frame: 0x7cc4ff,
        accent: '#7cc4ff', accentRgb: '124, 196, 255',
        title: '#dff0ff', title2: '#7cc4ff',
        aurora: ['#6aa8cc', '#5fb2c4', '#7d8cc9'],
        skyTop: '#000510', skyMid: '#020c18', skyBot: '#020910',
    },
    ice: {
        label: '冰雪', bg: 0x040a14, fog: 0x040a14,
        gold: 0xeaf6ff, goldEmissive: 0x335066,
        star: 0xffffff, starEmissive: 0x9fd8ff, dust: 0xffffff, frame: 0xeaf6ff,
        accent: '#bfe3ff', accentRgb: '191, 227, 255',
        title: '#ffffff', title2: '#bfe3ff',
        aurora: ['#9fd4de', '#c3d9e8', '#aebfe0'],
        skyTop: '#01060f', skyMid: '#030e18', skyBot: '#020a12',
    },
};

const skyTextureCache = {};
const auroraRibbons = [];
const giftGroups = [];
/** 地面纹理（换主题时重画）、松树剪影材质（换主题时改色）。 */
let groundCtx = null;
let groundTex = null;
let pineMat = null;

/** '#rrggbb' + 透明度 → 'rgba(r,g,b,a)'。 */
function hexA(hex, a) {
    const n = parseInt(hex.slice(1), 16);
    return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/* ================= URL 参数：?to=&msg=&from=&color=&title=&subtitle=&date= ================= */
function readUrlParams() {
    const q = new URLSearchParams(location.search);
    const to = q.get('to');
    if (to !== null) CUSTOM.to = to;
    const msg = q.get('msg');
    if (msg !== null) CUSTOM.msg = msg;
    const from = q.get('from');
    if (from !== null) CUSTOM.from = from;
    const color = q.get('color');
    if (color && THEMES[color]) CUSTOM.color = color;
    const title = q.get('title');
    if (title !== null) CUSTOM.title = title;
    const subtitle = q.get('subtitle');
    if (subtitle !== null) CUSTOM.subtitle = subtitle;
    const date = q.get('date');
    if (date !== null) CUSTOM.countdownDate = date;
    syncInputsFromCustom();
    applyTitleTexts();
}

function applyTitleTexts() {
    $('page-title').textContent = CUSTOM.title || DEFAULT_TITLE;
    $('page-subtitle').textContent = CUSTOM.subtitle;
    document.title = `${CUSTOM.title || DEFAULT_TITLE} · 手势控制 3D 圣诞树`;
}

/* ================= 主题切换 ================= */
function applyTheme(name) {
    const theme = THEMES[name] || THEMES.gold;
    CUSTOM.color = THEMES[name] ? name : 'gold';
    document.body.dataset.theme = CUSTOM.color;
    const root = document.documentElement;
    root.style.setProperty('--accent', theme.accent);
    root.style.setProperty('--accent-rgb', theme.accentRgb);
    root.style.setProperty('--title', theme.title);
    root.style.setProperty('--title2', theme.title2);
    if (scene) {
        scene.background = getSkyTexture(CUSTOM.color);
        if (scene.fog) scene.fog.color.set(theme.fog);
    }
    applyTreeTheme(theme);
    recolorFrames(theme.frame);
    setSpiralColor(theme.dust);
    if (groundCtx) {
        drawGroundTexture(theme);
        if (groundTex) groundTex.needsUpdate = true;
    }
    if (pineMat) pineMat.color.set(theme.aurora[0]).multiplyScalar(0.22);
    for (const r of auroraRibbons) {
        if (r.userData.redraw) r.userData.redraw(theme);
    }
    document.querySelectorAll('.swatch').forEach((b) => {
        b.classList.toggle('active', b.dataset.color === CUSTOM.color);
    });
}

function getSkyTexture(name) {
    if (!skyTextureCache[name]) skyTextureCache[name] = createSkyTexture(THEMES[name]);
    return skyTextureCache[name];
}

/** 纯星空：近黑渐变 + 星星，不画极光带，树直接浮在星空里。 */
function createSkyTexture(theme) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 512;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#04060d');
    grad.addColorStop(0.5, '#01020a');
    grad.addColorStop(1, '#000000');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);
    // 星星（铺满整个夜空）
    for (let i = 0; i < 520; i++) {
        ctx.globalAlpha = 0.25 + Math.random() * 0.65;
        ctx.fillStyle = '#ffffff';
        const r = Math.random() < 0.85 ? 1 : 2;
        ctx.fillRect(Math.random() * 1024, Math.random() * 512, r, r);
    }
    ctx.globalAlpha = 1;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/* ================= 极光带（两条会摆动的半透明光带，挂在 scene 上不跟树转） ================= */
function drawRibbonTexture(ctx, color) {
    const g = ctx.createLinearGradient(0, 0, 512, 0);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.5, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 128);
    // 上下边缘也渐隐，带子不是一条硬边
    ctx.globalCompositeOperation = 'destination-in';
    const v = ctx.createLinearGradient(0, 0, 0, 128);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(0.35, 'rgba(0,0,0,1)');
    v.addColorStop(0.65, 'rgba(0,0,0,1)');
    v.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 512, 128);
    ctx.globalCompositeOperation = 'source-over';
}

function createAuroraRibbons() {
    const theme = THEMES[CUSTOM.color] || THEMES.gold;
    for (let i = 0; i < 2; i++) {
        const c = document.createElement('canvas');
        c.width = 512;
        c.height = 128;
        const ctx = c.getContext('2d');
        const color = theme.aurora[i % theme.aurora.length];
        drawRibbonTexture(ctx, color);
        const tex = new THREE.CanvasTexture(c);
        tex.colorSpace = THREE.SRGBColorSpace;
        const mat = new THREE.MeshBasicMaterial({
            map: tex, transparent: true, opacity: 0.09,
            blending: THREE.AdditiveBlending, depthWrite: false,
            side: THREE.DoubleSide, fog: false,
        });
        const geo = new THREE.PlaneGeometry(56, 2.2, 48, 1);
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(i === 0 ? -6 : 8, i === 0 ? 31 : 28, -28);
        mesh.rotation.x = -0.25;
        mesh.userData.phase = i * 2.4;
        mesh.userData.base = geo.attributes.position.array.slice();
        mesh.userData.redraw = (t) => {
            drawRibbonTexture(ctx, t.aurora[i % t.aurora.length]);
            tex.needsUpdate = true;
        };
        scene.add(mesh);
        auroraRibbons.push(mesh);
    }
}

/* ================= 雪山 + 雪地 ================= */
/** 雪山纹理：蓝灰纵向渐变山体 + 小而柔的雪顶高光，不再是纯白平板。 */
function ridgeTexture(topColor, bottomColor, snowAlpha) {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d');
    const peaks = [];
    let x = 0;
    while (x < 1024) {
        const w = 90 + Math.random() * 130;
        const y = 50 + Math.random() * 110;
        peaks.push({ x, y, w });
        x += w;
    }
    // 山体：纵向蓝灰渐变
    const body = ctx.createLinearGradient(0, 0, 0, 256);
    body.addColorStop(0, topColor);
    body.addColorStop(1, bottomColor);
    ctx.beginPath();
    ctx.moveTo(0, 256);
    for (const p of peaks) {
        ctx.lineTo(p.x + p.w / 2, p.y);
        ctx.lineTo(p.x + p.w, 256);
    }
    ctx.lineTo(1024, 256);
    ctx.closePath();
    ctx.fillStyle = body;
    ctx.fill();
    // 雪顶：小三角亮盖，向下渐隐，边缘柔和
    for (const p of peaks) {
        const cx = p.x + p.w / 2;
        const cy = p.y;
        const g = ctx.createLinearGradient(0, cy, 0, cy + 34);
        g.addColorStop(0, `rgba(255,255,255,${snowAlpha})`);
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx - 20, cy + 34);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + 20, cy + 34);
        ctx.closePath();
        ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

function createMountains() {
    const far = new THREE.Mesh(
        new THREE.PlaneGeometry(230, 46),
        new THREE.MeshBasicMaterial({
            map: ridgeTexture('#16283d', '#050b14', 0.7), transparent: true, fog: false, depthWrite: false,
        })
    );
    far.position.set(0, -22, -55);
    scene.add(far);

    const near = new THREE.Mesh(
        new THREE.PlaneGeometry(185, 37),
        new THREE.MeshBasicMaterial({
            map: ridgeTexture('#0e1c2e', '#03070d', 0.75), transparent: true, fog: false, depthWrite: false,
        })
    );
    near.position.set(0, -21, -38);
    scene.add(near);

    // 雪地：深蓝灰圆盘（画法见 drawGroundTexture：暖光池 + 极光反光 + 树底闪光环）
    const gc = document.createElement('canvas');
    gc.width = 512;
    gc.height = 512;
    groundCtx = gc.getContext('2d');
    drawGroundTexture(THEMES[CUSTOM.color] || THEMES.gold);
    groundTex = new THREE.CanvasTexture(gc);
    groundTex.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(
        new THREE.CircleGeometry(46, 48),
        new THREE.MeshBasicMaterial({
            map: groundTex, transparent: true, fog: false, depthWrite: false,
        })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -12.6, 0);
    scene.add(ground);
}

/** 画地面纹理：底色 + 树下暖光池 + 极光反光 + 树底三圈闪光环（跟主题走）。 */
function drawGroundTexture(theme) {
    const ctx = groundCtx;
    if (!ctx) return;
    ctx.clearRect(0, 0, 512, 512);
    // 底：深蓝灰圆盘，中央微亮、四周渐隐（黑底电影感）
    const g = ctx.createRadialGradient(256, 256, 20, 256, 256, 256);
    g.addColorStop(0, 'rgba(30,44,62,0.9)');
    g.addColorStop(0.55, 'rgba(16,26,42,0.55)');
    g.addColorStop(1, 'rgba(16,26,42,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    ctx.globalCompositeOperation = 'lighter';
    // 树下暖光池：主题色的暖光晕在地面上铺开（金树视频里树底那圈暖光）
    const pool = ctx.createRadialGradient(256, 256, 8, 256, 256, 150);
    pool.addColorStop(0, hexA(theme.accent, 0.30));
    pool.addColorStop(0.5, hexA(theme.accent, 0.10));
    pool.addColorStop(1, hexA(theme.accent, 0));
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, 512, 512);
    // 极光在地面上的反光：两道横向的柔光（跟主题走），很淡，只是让地面不死黑
    const refl1 = ctx.createLinearGradient(0, 300, 0, 360);
    refl1.addColorStop(0, hexA(theme.aurora[0], 0));
    refl1.addColorStop(0.5, hexA(theme.aurora[0], 0.10));
    refl1.addColorStop(1, hexA(theme.aurora[0], 0));
    ctx.fillStyle = refl1;
    ctx.fillRect(40, 300, 432, 60);
    const refl2 = ctx.createLinearGradient(0, 380, 0, 430);
    refl2.addColorStop(0, hexA(theme.aurora[2], 0));
    refl2.addColorStop(0.5, hexA(theme.aurora[2], 0.06));
    refl2.addColorStop(1, hexA(theme.aurora[2], 0));
    ctx.fillStyle = refl2;
    ctx.fillRect(80, 380, 352, 50);
    // 树底闪光环：三圈虚线圆（螺旋星树视频里地面上那圈圈亮点）
    ctx.setLineDash([2, 8]);
    const rings = [[56, 0.28], [84, 0.18], [112, 0.12]];
    for (const [r, a] of rings) {
        ctx.strokeStyle = hexA(theme.accent, a);
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(256, 256, r, 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalCompositeOperation = 'source-over';
}

/* ================= 中景松树剪影 + 弯月 + 近处雪堆（场景景深层） ================= */
/** 雪山前的一排松树剪影：一个 InstancedMesh 画 16 棵，1 次 draw call。 */
function createPineLine() {
    const theme = THEMES[CUSTOM.color] || THEMES.gold;
    pineMat = new THREE.MeshBasicMaterial({ color: 0x0a1a24, fog: false });
    pineMat.color.set(theme.aurora[0]).multiplyScalar(0.22);
    const coneGeo = new THREE.ConeGeometry(1.8, 7, 6);
    const count = 16;
    const inst = new THREE.InstancedMesh(coneGeo, pineMat, count);
    inst.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
        const x = -64 + (i / (count - 1)) * 128 + (Math.random() - 0.5) * 4;
        const z = -36 - Math.random() * 10;
        const sc = 1.2 + Math.random() * 1.8;
        p.set(x, -12.6 + 3.5 * sc, z);
        s.set(sc, sc, sc);
        q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI, 0));
        m.compose(p, q, s);
        inst.setMatrixAt(i, m);
    }
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
}

/** 右上角一弯新月（金树视频里右上角那弯月亮），淡金白，四个主题通用。 */
function createMoon() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 52);
    g.addColorStop(0, 'rgba(255, 250, 230, 1)');
    g.addColorStop(0.7, 'rgba(255, 244, 214, 0.9)');
    g.addColorStop(1, 'rgba(255, 244, 214, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, 64, 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(84, 52, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({
        map: tex, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const moon = new THREE.Sprite(mat);
    moon.position.set(36, 30, -60);
    moon.scale.setScalar(8);
    scene.add(moon);
}

/** 近处雪堆：6 个压扁的雪丘，一个 InstancedMesh，1 次 draw call。 */
function createSnowdrifts() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x16283d, roughness: 0.9, metalness: 0 });
    const geo = new THREE.SphereGeometry(1, 12, 8);
    const spots = [
        [-24, 7, 1.6, 6], [26, 8, 1.8, 2], [-16, 6, 1.4, -14],
        [18, 5, 1.2, -12], [-30, 5, 1.2, -6], [30, 6, 1.5, 10],
    ];
    const inst = new THREE.InstancedMesh(geo, mat, spots.length);
    inst.frustumCulled = false;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const p = new THREE.Vector3();
    spots.forEach(([x, sx, sy, z], i) => {
        p.set(x, -12.6, z);
        s.set(sx, sy, sx * 0.7);
        q.setFromEuler(new THREE.Euler(0, Math.random() * Math.PI, 0));
        m.compose(p, q, s);
        inst.setMatrixAt(i, m);
    });
    inst.instanceMatrix.needsUpdate = true;
    scene.add(inst);
}

/* ================= 树下礼物盒（12 个，堆三层；张开手会跟着粒子一起飞散） ================= */
const GIFT_WRAPS = [0xc0392b, 0x1e6b3a, 0x2c5f8a, 0xd4af37];

function createGiftBoxes() {
    for (let i = 0; i < 12; i++) {
        const layer = i < 5 ? 0 : (i < 9 ? 1 : 2);
        const idx = layer === 0 ? i : (layer === 1 ? i - 5 : i - 9);
        const per = layer === 0 ? 5 : (layer === 1 ? 4 : 3);
        const angle = (idx / per) * Math.PI * 2 + layer * 0.55 + Math.random() * 0.3;
        const r = layer === 0 ? 2.8 : (layer === 1 ? 4.6 : 6.4);
        const x = Math.cos(angle) * r;
        const z = Math.sin(angle) * r;
        const y = layer === 1 ? -10.35 : -11.6;
        const s = 0.9 + (i % 3) * 0.25;

        const wrapColor = GIFT_WRAPS[i % GIFT_WRAPS.length];
        const wrap = new THREE.MeshStandardMaterial({
            color: wrapColor, roughness: 0.55, metalness: 0.15,
            emissive: wrapColor, emissiveIntensity: 0.22,
        });
        // 金色十字丝带：全部用金色、带自发光，远看也认得出是包好的礼物
        const ribbonMat = new THREE.MeshStandardMaterial({
            color: 0xffd966, roughness: 0.25, metalness: 0.8,
            emissive: 0x664400, emissiveIntensity: 0.6,
        });

        const group = new THREE.Group();
        const box = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), wrap);
        const lid = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.18, 1.38), wrap);
        lid.position.y = 0.68;
        const strap1 = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.14, 0.3), ribbonMat);
        strap1.position.y = 0.8;
        const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 1.34), ribbonMat);
        strap2.position.y = 0.8;
        const bow = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), ribbonMat);
        bow.position.y = 0.95;
        bow.scale.set(1, 0.7, 0.7);
        const bow2 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 12, 10), ribbonMat);
        bow2.position.y = 0.95;
        bow2.scale.set(0.7, 0.7, 1);
        group.add(box, lid, strap1, strap2, bow, bow2);
        group.position.set(x, y, z);
        group.scale.setScalar(s);
        group.userData.baseScale = s;
        mainGroup.add(group);

        // 注册成粒子：树形位置固定在树下礼物堆，散开位置随机；
        // 这样握拳聚拢、张手炸开时礼物盒会跟着一起动。
        const p = new Particle(group, 'GIFT');
        p.posTree.set(x, y, z);
        particleSystem.push(p);
        giftGroups.push(group);
    }
}

/* ================= 圣诞倒计时 ================= */
function getCountdownTarget() {
    if (CUSTOM.countdownDate) {
        const d = new Date(`${CUSTOM.countdownDate}T00:00:00`);
        if (!Number.isNaN(d.getTime()) && d.getTime() > Date.now()) return d;
    }
    const now = new Date();
    let target = new Date(now.getFullYear(), 11, 25, 0, 0, 0);
    if (now.getTime() > target.getTime()) target = new Date(now.getFullYear() + 1, 11, 25, 0, 0, 0);
    return target;
}

function refreshCountdown() {
    const el = $('countdown');
    if (!el) return;
    const target = getCountdownTarget();
    let diff = Math.max(0, target.getTime() - Date.now());
    const days = Math.floor(diff / 86400000);
    diff -= days * 86400000;
    const hours = Math.floor(diff / 3600000);
    diff -= hours * 3600000;
    const mins = Math.floor(diff / 60000);
    diff -= mins * 60000;
    const secs = Math.floor(diff / 1000);
    const isChristmas = target.getMonth() === 11 && target.getDate() === 25;
    el.textContent = `${isChristmas ? '距圣诞还有' : '距那天还有'} ${days}天 ${hours}小时 ${mins}分 ${secs}秒`;
}

/* ================= 祝福输入面板 + 专属链接 ================= */
function syncInputsFromCustom() {
    $('input-to').value = CUSTOM.to;
    $('input-msg').value = CUSTOM.msg;
    $('input-from').value = CUSTOM.from;
    $('input-title').value = CUSTOM.title;
    $('input-subtitle').value = CUSTOM.subtitle;
    $('input-date').value = CUSTOM.countdownDate || '';
}

function buildShareLink() {
    const base = location.href.split('?')[0];
    const p = new URLSearchParams();
    if (CUSTOM.to) p.set('to', CUSTOM.to);
    if (CUSTOM.msg) p.set('msg', CUSTOM.msg);
    if (CUSTOM.from) p.set('from', CUSTOM.from);
    p.set('color', CUSTOM.color);
    if (CUSTOM.title && CUSTOM.title !== DEFAULT_TITLE) p.set('title', CUSTOM.title);
    if (CUSTOM.subtitle && CUSTOM.subtitle !== DEFAULT_SUBTITLE) p.set('subtitle', CUSTOM.subtitle);
    if (CUSTOM.countdownDate) p.set('date', CUSTOM.countdownDate);
    return `${base}?${p.toString()}`;
}

function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => fallbackCopy(text));
    } else {
        fallbackCopy(text);
    }
}

function fallbackCopy(text) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* 复制失败就让用户手动复制 */ }
    document.body.removeChild(ta);
}

function initPanel() {
    $('input-to').addEventListener('input', (e) => { CUSTOM.to = e.target.value; });
    $('input-msg').addEventListener('input', (e) => { CUSTOM.msg = e.target.value; });
    $('input-from').addEventListener('input', (e) => { CUSTOM.from = e.target.value; });
    $('input-title').addEventListener('input', (e) => { CUSTOM.title = e.target.value; applyTitleTexts(); });
    $('input-subtitle').addEventListener('input', (e) => { CUSTOM.subtitle = e.target.value; applyTitleTexts(); });
    $('input-date').addEventListener('change', (e) => { CUSTOM.countdownDate = e.target.value; refreshCountdown(); });

    document.querySelectorAll('.preset-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
            CUSTOM.msg = PRESETS[Number(btn.dataset.preset)] || '';
            $('input-msg').value = CUSTOM.msg;
        });
    });

    // 面板默认收起：左上角只留一个小按钮，点开才弹出
    const openBtn = $('blessing-open-btn');
    const openPanel = () => {
        $('blessing-panel').classList.remove('collapsed');
        openBtn.classList.add('hidden');
    };
    const closePanel = () => {
        $('blessing-panel').classList.add('collapsed');
        openBtn.classList.remove('hidden');
    };
    openBtn.addEventListener('click', openPanel);
    $('panel-toggle').addEventListener('click', closePanel);

    $('link-btn').addEventListener('click', () => {
        const link = buildShareLink();
        $('link-output').value = link;
        copyText(link);
        $('link-hint').textContent = '已复制 ✓ 发给对方，打开就是定制版。';
        setTimeout(() => {
            $('link-hint').textContent = '链接里带有名字、祝福、落款和配色，对方打开就是定制版。';
        }, 2000);
    });

    $('link-output').addEventListener('click', () => {
        const out = $('link-output');
        if (!out.value) return;
        out.select();
        copyText(out.value);
        $('link-hint').textContent = '已复制 ✓';
    });

    document.querySelectorAll('.swatch').forEach((b) => {
        b.addEventListener('click', () => applyTheme(b.dataset.color));
    });
}

/* ================= 音乐：Web Audio 合成《Jingle Bells》，不依赖外部音频文件 ================= */
// [midi 音高, 长度（单位：八分音符）]，E4=64 起
const MELODY = [
    [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
    [64, 1], [67, 1], [72, 1], [74, 1], [76, 2],
    [77, 1], [77, 1], [77, 1], [77, 1], [77, 1], [76, 1], [76, 1], [76, 1],
    [74, 1], [74, 1], [76, 1], [74, 2], [67, 2],
    [64, 1], [64, 1], [64, 2], [64, 1], [64, 1], [64, 2],
    [64, 1], [67, 1], [72, 1], [74, 1], [76, 2],
    [77, 1], [77, 1], [77, 1], [77, 1], [77, 1], [76, 1], [76, 1], [76, 1],
    [79, 1], [79, 1], [77, 1], [74, 1], [72, 2], [67, 2],
];
const EIGHTH = 0.22; // 一个八分音符 0.22 秒

let audioCtx = null;
let masterGain = null;
let musicTimer = null;
let musicOn = false;
let noteIndex = 0;
let nextNoteTime = 0;

function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
}

function scheduleNote(midi, time, dur) {
    const osc = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.value = midiToFreq(midi);
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(0.16, time + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, time + Math.max(0.05, dur * 0.95));
    osc.connect(g);
    g.connect(masterGain);
    osc.start(time);
    osc.stop(time + dur + 0.05);
}

function musicScheduler() {
    if (!audioCtx || !musicOn) return;
    while (nextNoteTime < audioCtx.currentTime + 0.4) {
        const [midi, beats] = MELODY[noteIndex];
        scheduleNote(midi, nextNoteTime, beats * EIGHTH);
        nextNoteTime += beats * EIGHTH;
        noteIndex = (noteIndex + 1) % MELODY.length;
    }
}

function setMusic(on) {
    musicOn = on;
    const btn = $('music-btn');
    if (on) {
        if (!audioCtx) {
            audioCtx = new (window.AudioContext || window.webkitAudioContext)();
            masterGain = audioCtx.createGain();
            masterGain.gain.value = 0.5;
            masterGain.connect(audioCtx.destination);
        }
        audioCtx.resume();
        noteIndex = 0;
        nextNoteTime = audioCtx.currentTime + 0.1;
        musicScheduler();
        musicTimer = setInterval(musicScheduler, 120);
        btn.textContent = '🎵 音乐：开';
    } else {
        if (musicTimer) {
            clearInterval(musicTimer);
            musicTimer = null;
        }
        if (audioCtx) audioCtx.suspend();
        btn.textContent = '🎵 音乐：关';
    }
}

function initMusic() {
    $('music-btn').addEventListener('click', () => setMusic(!musicOn));
}

/* ================= 🎬 代码秀：按螺旋星树视频做的开场动画 =================
 * 流程（和视频一一对应）：
 *  0 空场景 → 1 礼物盒脉冲 → 2 星星沿螺旋线从下往上飞，身后拖出细亮粉光带，
 *    光带经过的地方银白粒子跟着长出来，树从下往上长成 → 3 亮雪 → 4 雪落 →
 *  5 星星到顶迸柔光芒 → 6 Merry Christmas 大字 → 7 信件。
 * 播完停在成型画面，再点一次代码秀重播；点“结束代码秀”回到正常模式。
 */
let showRunId = 0;
let showPhase = -1;
const activeEffects = [];

/** 代码秀生长动画时长（秒）：星星飞 + 粉光带画 + 树长成，全程同步（视频 0–7 秒）。 */
const GROW_DUR = 7.0;
/** 秀期间树的配色：粉色圣诞树（Felix 那个视频），不管当前主题是什么。 */
const SHOW_PINK = {
    gold: 0xffd7e8, goldEmissive: 0xff7fae,
    star: 0xfff0f5, starEmissive: 0xff9ec4, dust: 0xffc7dd,
};

function sleep(ms, runId) {
    return new Promise((resolve) => {
        const t0 = performance.now();
        (function check() {
            if (runId !== showRunId) return resolve(false);
            if (performance.now() - t0 >= ms) return resolve(true);
            setTimeout(check, 16);
        })();
    });
}

function fillLetter() {
    $('letter-to').textContent = CUSTOM.to || '你';
    $('letter-body').textContent = CUSTOM.msg || '圣诞快乐！';
    $('letter-from').textContent = CUSTOM.from || '圣诞老人';
}

/**
 * 一行代码拆成逐字打出的片段：注释整行变暗，def / return 关键字提亮，
 * 照着视频左侧面板的配色（暗灰绿底字、关键字亮一点）。
 * 返回 { lineEl, segs }，segs 按顺序往 el 里逐字追加。
 */
function buildCodeLine(line) {
    const lineEl = document.createElement('span');
    if (line.startsWith('#')) {
        lineEl.className = 'cl-comment';
        return { lineEl, segs: [{ el: lineEl, text: line }] };
    }
    const mDef = line.match(/^(def )(.+)$/);
    if (mDef) {
        const kw = document.createElement('span');
        kw.className = 'cl-kw';
        const rest = document.createElement('span');
        lineEl.append(kw, rest);
        return { lineEl, segs: [{ el: kw, text: 'def ' }, { el: rest, text: mDef[2] }] };
    }
    const mRet = line.match(/^(\s*)(return )(.+)$/);
    if (mRet) {
        const ind = document.createElement('span');
        const kw = document.createElement('span');
        kw.className = 'cl-kw';
        const rest = document.createElement('span');
        lineEl.append(ind, kw, rest);
        return { lineEl, segs: [{ el: ind, text: mRet[1] }, { el: kw, text: 'return ' }, { el: rest, text: mRet[3] }] };
    }
    return { lineEl, segs: [{ el: lineEl, text: line }] };
}

/** 代码逐字打出：每次 sleep 打 2 个字，约 6 秒打完（和星星飞行并行）。 */
async function typeCode(runId) {
    const codeText = $('code-text');
    for (const line of CODE_LINES) {
        const { lineEl, segs } = buildCodeLine(line);
        codeText.appendChild(lineEl);
        for (const seg of segs) {
            for (let c = 0; c < seg.text.length; c += 2) {
                seg.el.textContent += seg.text.slice(c, c + 2);
                if (!(await sleep(8, runId))) return false;
            }
        }
        codeText.appendChild(document.createTextNode('\n'));
        if (!(await sleep(80, runId))) return false;
    }
    return true;
}

/**
 * 代码秀时间轴（照着 20 秒螺旋星树视频）：
 *  0 秒  星星从地面起飞画螺旋 + 代码开始逐字打（并行）
 *  7 秒  星星到顶，爆开十字光芒 + 火花 + 亮雪
 *  8 秒  小挂件一个一个淡入（约 3 秒）
 *  8.5 秒 底部中央 Merry Christmas 花体字淡入
 *  13 秒 左侧信件淡入
 *  20 秒 演完，停在成型画面，等用户点“结束代码秀”
 * 阶段号：0=未开始，1=飞行，2=顶端爆开，3=挂件，4=Merry，5=信件，6=完成。
 */
async function startShow() {
    if (STATE.showActive) {
        endShow();
        return;
    }
    STATE.showActive = true;
    showRunId += 1;
    const runId = showRunId;
    showPhase = 0;
    document.body.classList.add('show-mode');
    $('show-btn').textContent = '结束代码秀';
    $('merry-overlay').hidden = true;
    $('letter-overlay').hidden = true;
    $('bottom-merry').classList.remove('visible');
    restoreStar();
    // 秀期间树换成视频里的粉色
    applyTreeTheme(SHOW_PINK);
    // 开场是空场景：树隐形、树顶星星藏起来，等螺旋从下往上画
    GROWTH.active = true;
    GROWTH.k = 0;
    setStarVisible(false);
    STATE.mode = 'TREE';
    STATE.focusTarget = null;

    const codeBox = $('code-box');
    const codeText = $('code-text');
    codeBox.hidden = false;
    codeText.textContent = '';

    // 0 秒：星星立刻起飞画螺旋（和打字并行，不等打完）；礼物盒脉冲一下
    showPhase = 1;
    const growP = growSpiral(runId);
    giftPulse();
    sparkBurst(new THREE.Vector3(0, -11, 3), 0xffc7dd, 40, 8);
    const typeP = typeCode(runId);

    // 7 秒：星星到顶（growSpiral 里已换光星 + 迸火花）→ 亮雪
    const grown = await growP;
    if (!grown) return;
    showPhase = 2;
    snowSparkle();

    // 8 秒：视频里的粉色树不挂小挂件，跳过挂件淡入，直接进下一阶段
    if (!(await sleep(1000, runId))) return;
    showPhase = 3;

    // 8.5 秒：底部中央 Merry Christmas 花体字淡入（视频 8–11 秒）
    if (!(await sleep(500, runId))) return;
    showPhase = 4;
    $('bottom-merry').classList.add('visible');

    // 13 秒：左侧信件淡入（收信人、内容、落款自动套用当前填的）
    if (!(await sleep(4500, runId))) return;
    showPhase = 5;
    fillLetter();
    $('letter-overlay').hidden = false;

    // 20 秒：演完停在成型画面，等用户点“结束代码秀”
    await typeP; // 正常情况下代码早打完了，只是兜底
    showPhase = 6;
}

function endShow() {
    showRunId += 1;
    STATE.showActive = false;
    showPhase = -1;
    document.body.classList.remove('show-mode');
    $('show-btn').textContent = '🎬 代码秀';
    $('code-box').hidden = true;
    $('merry-overlay').hidden = true;
    $('letter-overlay').hidden = true;
    $('bottom-merry').classList.remove('visible');
    restoreStar();
    // 树换回当前主题的配色
    applyTreeTheme(THEMES[CUSTOM.color] || THEMES.gold);
    setStarVisible(true);
    GROWTH.active = false;
    GROWTH.k = 1;
    clearEffects();
    setMode('TREE');
}

function initShow() {
    $('show-btn').addEventListener('click', () => {
        if (STATE.showActive) endShow();
        else startShow();
    });
}

/* ---------- 代码秀特效：火花迸溅 / 亮雪 / 螺旋光带 / 礼物盒脉冲 ---------- */
function sparkBurst(origin, colorHex, count, speed) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i++) {
        positions[i * 3] = origin.x;
        positions[i * 3 + 1] = origin.y;
        positions[i * 3 + 2] = origin.z;
        const a = Math.random() * Math.PI * 2;
        const b = Math.acos(2 * Math.random() - 1);
        const s = speed * (0.4 + Math.random() * 0.8);
        velocities.push(new THREE.Vector3(
            Math.sin(b) * Math.cos(a) * s,
            Math.abs(Math.cos(b)) * s * 0.9 + 2,
            Math.sin(b) * Math.sin(a) * s
        ));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
        color: colorHex, size: 0.55, map: createSnowflakeTexture(),
        transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    mainGroup.add(points);
    const life = 1.5;
    let age = 0;
    activeEffects.push({
        obj: points,
        update(dt) {
            age += dt;
            const arr = geo.attributes.position.array;
            for (let i = 0; i < count; i++) {
                velocities[i].y -= 9 * dt;
                arr[i * 3] += velocities[i].x * dt;
                arr[i * 3 + 1] += velocities[i].y * dt;
                arr[i * 3 + 2] += velocities[i].z * dt;
            }
            geo.attributes.position.needsUpdate = true;
            mat.opacity = Math.max(0, 1 - age / life);
            return age < life;
        },
    });
}

function snowSparkle() {
    const count = 120;
    const positions = new Float32Array(count * 3);
    const speeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * 40;
        positions[i * 3 + 1] = 14 + Math.random() * 14;
        positions[i * 3 + 2] = (Math.random() - 0.5) * 30;
        speeds[i] = 5 + Math.random() * 7;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
        color: 0xffc7dd, size: 0.5, map: createSnowflakeTexture(),
        transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    mainGroup.add(points);
    const life = 2.5;
    let age = 0;
    activeEffects.push({
        obj: points,
        update(dt) {
            age += dt;
            const arr = geo.attributes.position.array;
            for (let i = 0; i < count; i++) {
                arr[i * 3 + 1] -= speeds[i] * dt;
                arr[i * 3] += Math.sin(age * 2 + i) * 0.6 * dt;
            }
            geo.attributes.position.needsUpdate = true;
            mat.opacity = Math.max(0, 0.95 * (1 - age / life));
            return age < life;
        },
    });
}

/**
 * 代码秀第 2 阶段：螺旋生长（约 7 秒，和视频同步）。
 * 一颗发光银白星星沿 5 圈螺旋线从地面飞到树顶，身后拖出一条细亮的白色光带
 * （管芯 + 柔光晕），光带画到哪、银白粒子就长到哪（GROWTH.k 0→1），树从下往上长成。
 * 星星到顶迸火花，树顶换成银白光星（带长十字光芒），小挂件随后由时间轴触发淡入。
 * 返回的 Promise 在长完后 resolve(true)，中途被打断则 resolve(false)。
 */
function growSpiral(runId) {
    return new Promise((resolve) => {
        let settled = false;
        let watcher = null;
        const done = (ok) => {
            if (settled) return;
            settled = true;
            if (watcher) clearInterval(watcher);
            resolve(ok);
        };
        // 保险：用户中途点“结束代码秀”时，clearEffects 会把生长特效直接清掉，
        // 它的 update 再也不会跑，Promise 必须靠这个哨兵 resolve，否则 startShow 永远挂起
        watcher = setInterval(() => {
            if (runId !== showRunId) done(false);
        }, 50);

        // 飞行的星星：粉白四角星 ✦ + 柔光晕 + 柔光芒（视频里那颗星从一开始就带光线）
        const starMat = new THREE.MeshBasicMaterial({ color: 0xffe3ee });
        const starShape = new THREE.Shape();
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI) / 4 + Math.PI / 2;
            const r = i % 2 === 0 ? 0.7 : 0.28;
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            if (i === 0) starShape.moveTo(x, y);
            else starShape.lineTo(x, y);
        }
        starShape.closePath();
        const starGeo = new THREE.ShapeGeometry(starShape);
        const star = new THREE.Mesh(starGeo, starMat);
        star.frustumCulled = false;
        mainGroup.add(star);
        const haloMat = new THREE.SpriteMaterial({
            map: createGlowTexture(),
            color: 0xffc7dd, transparent: true, opacity: 0.85,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const halo = new THREE.Sprite(haloMat);
        halo.scale.setScalar(4);
        star.add(halo);
        const flyFlareMat = new THREE.MeshBasicMaterial({
            color: 0xffc7dd, transparent: true, opacity: 0.85,
            blending: THREE.AdditiveBlending, depthWrite: false,
            side: THREE.DoubleSide, fog: false,
        });
        const flyRayH = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.22), flyFlareMat);
        const flyRayV = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 5), flyFlareMat);
        star.add(flyRayH, flyRayV);

        // 粉色螺旋光带：细亮管芯 + 外层柔光晕（视频里那条又亮又带辉光的粉带），
        // 按 GROWTH.k 一点一点画出来，秀结束后再淡出
        const turns = SPIRAL_TURNS;
        const segs = 220;
        const pts = [];
        for (let i = 0; i <= segs; i++) pts.push(spiralPoint(i / segs, turns));
        const ribbonCurve = new THREE.CatmullRomCurve3(pts);
        const coreGeo = new THREE.TubeGeometry(ribbonCurve, 220, 0.09, 6, false);
        const coreMat = new THREE.MeshBasicMaterial({
            color: 0xffb3d1, transparent: true, opacity: 0.95,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.frustumCulled = false;
        mainGroup.add(core);
        const glowGeo = new THREE.TubeGeometry(ribbonCurve, 220, 0.3, 6, false);
        const glowMat = new THREE.MeshBasicMaterial({
            color: 0xff9ec4, transparent: true, opacity: 0.2,
            blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const glow = new THREE.Mesh(glowGeo, glowMat);
        glow.frustumCulled = false;
        mainGroup.add(glow);

        let age = 0;
        activeEffects.push({
            obj: null,
            keepOnEnd: true, // 粉光带在秀结束时自己淡出，不由 clearEffects 直接删
            update(dt) {
                // 先判秀结束：淡出（0.8 秒）再清掉，不要瞬间消失
                if (!STATE.showActive) {
                    coreMat.opacity -= dt / 0.8;
                    glowMat.opacity -= dt / 0.8;
                    if (coreMat.opacity <= 0) {
                        mainGroup.remove(core);
                        mainGroup.remove(glow);
                        return false;
                    }
                    return true;
                }
                if (runId !== showRunId) {
                    mainGroup.remove(core);
                    mainGroup.remove(glow);
                    return false;
                }
                // 跟着 GROWTH.k 画：k 到哪，光带就画到哪
                coreGeo.setDrawRange(0, Math.max(6, Math.floor(GROWTH.k * coreGeo.index.count)));
                glowGeo.setDrawRange(0, Math.max(6, Math.floor(GROWTH.k * glowGeo.index.count)));
                return true;
            },
        });

        // 生长驱动：星星飞 + GROWTH.k 推进
        activeEffects.push({
            obj: star,
            update(dt) {
                if (runId !== showRunId) {
                    done(false);
                    return false;
                }
                age += dt;
                const k = Math.min(1, age / GROW_DUR);
                GROWTH.k = k;
                star.position.copy(spiralPoint(k, turns));
                star.rotation.z += dt * 2;
                // 扁平星星要始终朝向镜头，不然树一转就只剩一条边
                if (camera) star.lookAt(camera.position);
                if (age >= GROW_DUR) {
                    // 到顶：迸火花，树顶换成粉色光星（带长十字光芒），树彻底长成；
                    // 光星先放大闪一下（0.6 秒回到正常大小），就是视频里那一下爆开
                    sparkBurst(new THREE.Vector3(0, CONFIG.particles.treeHeight / 2 + 1.2, 0), 0xffc7dd, 60, 10);
                    swapStarToGlowStar();
                    const topStar = getShowStar();
                    let burstAge = 0;
                    activeEffects.push({
                        obj: null,
                        update(dt) {
                            burstAge += dt;
                            const k = Math.min(1, burstAge / 0.6);
                            if (topStar) topStar.scale.setScalar(1 + 0.3 * (1 - k));
                            if (burstAge >= 0.6) {
                                if (topStar) topStar.scale.setScalar(1);
                                return false;
                            }
                            return true;
                        },
                    });
                    GROWTH.active = false;
                    GROWTH.k = 1;
                    done(true);
                    return false;
                }
                return true;
            },
        });
    });
}

/** 树顶光星用的柔光晕纹理（和 tree.js 里那张同款，本地再画一张）：中性白，颜色由材质 tint 定。 */
function createGlowTexture() {
    const c = document.createElement('canvas');
    c.width = 128;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255, 255, 255, 1)');
    g.addColorStop(0.35, 'rgba(235, 242, 255, 0.45)');
    g.addColorStop(1, 'rgba(220, 235, 255, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * 小挂件一个一个淡入（视频 8–11 秒的画面）：金色小铃铛、红小球、金小球、
 * 雪花、绿点，各 4 个，共 20 个，错开 0.12 秒依次出现。
 * 秀结束时再依次淡出；中途换一轮秀（runId 变了）也淡出，不留残影。
 */
function spawnShowOrnaments(runId) {
    const items = [];
    const snowTex = createSnowflakeTexture();
    for (let i = 0; i < 20; i++) {
        const kind = i % 5;
        let obj;
        let mat;
        if (kind === 0) {
            // 金色小铃铛：小锥体 + 底下一颗小球
            mat = new THREE.MeshStandardMaterial({
                color: 0xffd966, metalness: 0.9, roughness: 0.25,
                emissive: 0x664400, emissiveIntensity: 0.6,
                transparent: true, opacity: 0,
            });
            obj = new THREE.Group();
            const cone = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.55, 12), mat);
            const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), mat);
            clapper.position.y = -0.32;
            obj.add(cone, clapper);
        } else if (kind === 1) {
            mat = new THREE.MeshPhysicalMaterial({
                color: 0xcc0000, metalness: 0.3, roughness: 0.2, clearcoat: 1.0,
                emissive: 0x330000, transparent: true, opacity: 0,
            });
            obj = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 16), mat);
        } else if (kind === 2) {
            mat = new THREE.MeshStandardMaterial({
                color: 0xffd966, metalness: 1.0, roughness: 0.15,
                emissive: 0x885500, emissiveIntensity: 0.6,
                transparent: true, opacity: 0,
            });
            obj = new THREE.Mesh(new THREE.SphereGeometry(0.26, 16, 16), mat);
        } else if (kind === 3) {
            mat = new THREE.SpriteMaterial({
                map: snowTex, color: 0xffffff, transparent: true, opacity: 0,
                blending: THREE.AdditiveBlending, depthWrite: false,
            });
            obj = new THREE.Sprite(mat);
            obj.scale.setScalar(0.9);
        } else {
            mat = new THREE.MeshStandardMaterial({
                color: 0x2fae5f, metalness: 0.4, roughness: 0.3,
                emissive: 0x0a4418, emissiveIntensity: 0.6,
                transparent: true, opacity: 0,
            });
            obj = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 12), mat);
        }
        // 挂在树锥面上
        const t = Math.pow(Math.random(), 0.8);
        const y = -12 + 24 * t;
        const r = Math.max(CONFIG.particles.treeRadius * (1 - t), 0.5) * 0.95;
        const a = Math.random() * Math.PI * 2;
        obj.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        obj.frustumCulled = false;
        mainGroup.add(obj);
        items.push({ obj, mat, delay: 0.15 + i * 0.12, age: 0, base: 1 });
    }

    activeEffects.push({
        obj: null,
        keepOnEnd: true, // 秀结束时自己淡出，不由 clearEffects 直接删
        update(dt) {
            // 先判秀结束：淡出（0.5 秒）再清掉，不要瞬间消失
            if (!STATE.showActive) {
                let anyLeft = false;
                for (const it of items) {
                    it.mat.opacity = Math.max(0, it.mat.opacity - dt / 0.5);
                    if (it.mat.opacity > 0) anyLeft = true;
                }
                if (!anyLeft) {
                    for (const it of items) mainGroup.remove(it.obj);
                    return false;
                }
                return true;
            }
            if (runId !== showRunId) {
                // 换了一轮秀：旧挂件直接清掉
                for (const it of items) mainGroup.remove(it.obj);
                return false;
            }
            for (const it of items) {
                it.age += dt;
                const k = Math.min(1, Math.max(0, (it.age - it.delay) / 0.6));
                it.mat.opacity = it.base * k;
            }
            return true;
        },
    });
}

function giftPulse() {
    const dur = 0.7;
    let age = 0;
    activeEffects.push({
        obj: null,
        update(dt) {
            age += dt;
            const k = Math.min(1, age / dur);
            const s = 1 + 0.25 * Math.sin(k * Math.PI);
            for (const g of giftGroups) g.scale.setScalar(g.userData.baseScale * s);
            if (age >= dur) {
                for (const g of giftGroups) g.scale.setScalar(g.userData.baseScale);
                return false;
            }
            return true;
        },
    });
}

function clearEffects() {
    // keepOnEnd 的特效（粉光带、小挂件）在秀结束时自己淡出清掉，这里不直接删
    const kept = [];
    for (const e of activeEffects) {
        if (e.keepOnEnd) {
            kept.push(e);
            continue;
        }
        if (e.obj) mainGroup.remove(e.obj);
    }
    activeEffects.length = 0;
    activeEffects.push(...kept);
}

/* ================= 捏合：大金色相框（监听 FOCUS 模式，可翻页） ================= */
let pinchShown = false;
let pinchMesh = null;
let pinchIndex = -1;
let lastFocusMesh = null;

function updatePinch() {
    const focused = STATE.mode === 'FOCUS' && STATE.focusTarget;
    if (focused && !pinchShown) showPinch(STATE.focusTarget);
    else if (!focused && pinchShown) hidePinch();
    // 焦点换了就同步左上角缩略图的高亮
    if (STATE.focusTarget !== lastFocusMesh) {
        lastFocusMesh = STATE.focusTarget;
        syncPhotoThumbs();
    }
}

/** 按下标显示第 i 张照片（翻页用），同时把 3D 焦点也切过去。 */
function setPinchPhoto(i) {
    const n = photoSources.length;
    if (!n) return;
    pinchIndex = ((i % n) + n) % n;
    const entry = photoSources[pinchIndex];
    const img = $('pinch-img');
    if (entry && entry.source) {
        img.src = entry.source;
    } else if (entry && entry.texture && entry.texture.image) {
        try {
            img.src = entry.texture.image.toDataURL();
        } catch {
            img.removeAttribute('src');
        }
    } else {
        img.removeAttribute('src');
    }
    $('pinch-counter').textContent = `${pinchIndex + 1} / ${n}`;
    // 树上的焦点也跟着翻页
    if (pinchMesh) pinchMesh.visible = true;
    pinchMesh = entry.mesh;
    pinchMesh.visible = false;
    setMode('FOCUS', entry.mesh);
    lastFocusMesh = entry.mesh;
    syncPhotoThumbs();
}

function showPinch(mesh) {
    const idx = photoSources.findIndex((p) => p.mesh === mesh);
    pinchIndex = idx >= 0 ? idx : 0;
    const entry = photoSources[pinchIndex];
    if (entry) {
        pinchMesh = entry.mesh;
        pinchMesh.visible = false;
    }
    const img = $('pinch-img');
    if (entry && entry.source) {
        img.src = entry.source;
    } else if (entry && entry.texture && entry.texture.image) {
        try {
            img.src = entry.texture.image.toDataURL();
        } catch {
            img.removeAttribute('src');
        }
    } else {
        img.removeAttribute('src');
    }
    $('pinch-counter').textContent = `${pinchIndex + 1} / ${photoSources.length}`;
    $('pinch-overlay').hidden = false;
    pinchShown = true;
    syncPhotoThumbs();
}

function hidePinch() {
    $('pinch-overlay').hidden = true;
    if (pinchMesh) pinchMesh.visible = true;
    pinchMesh = null;
    pinchShown = false;
    pinchIndex = -1;
}

function initPinch() {
    $('pinch-prev').addEventListener('click', (e) => {
        e.stopPropagation();
        setPinchPhoto(pinchIndex - 1);
    });
    $('pinch-next').addEventListener('click', (e) => {
        e.stopPropagation();
        setPinchPhoto(pinchIndex + 1);
    });
}

/* ================= 主循环（只驱动本文件加的东西，不碰底版渲染循环） ================= */
const tickState = { last: performance.now() };

function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min((now - tickState.last) / 1000, 0.1);
    tickState.last = now;
    const t = now / 1000;

    // 极光带摆动
    for (const r of auroraRibbons) {
        const base = r.userData.base;
        const pos = r.geometry.attributes.position;
        const arr = pos.array;
        for (let i = 0; i < pos.count; i++) {
            arr[i * 3 + 1] = base[i * 3 + 1] + Math.sin(arr[i * 3] * 0.12 + t * 0.35 + r.userData.phase) * 0.7;
        }
        pos.needsUpdate = true;
        r.material.opacity = 0.08 + 0.03 * Math.sin(t * 0.25 + r.userData.phase);
    }

    // 螺旋光带粒子：跟着模式一起散开聚拢；开关关掉或代码秀进行中时淡出
    updateSpiralOpacity((!TUNING.showSpiral || STATE.showActive) ? 0 : 0.95, dt);

    // 代码秀进行到聚拢阶段后，钉住 TREE 形态，防止手势打断表演
    if (STATE.showActive && showPhase >= 3) {
        STATE.mode = 'TREE';
        STATE.focusTarget = null;
    }

    // 特效推进
    for (let i = activeEffects.length - 1; i >= 0; i--) {
        const alive = activeEffects[i].update(dt);
        if (!alive) {
            if (activeEffects[i].obj) mainGroup.remove(activeEffects[i].obj);
            activeEffects.splice(i, 1);
        }
    }

    updatePinch();

    // 花环模式才显示顶上的大红蝴蝶结和深绿松针底托
    setWreathBowVisible(STATE.mode === 'WREATH');
    setWreathBaseVisible(STATE.mode === 'WREATH');
    // 爱心模式才显示底下的光柱和底环
    setLoveDecorVisible(STATE.mode === 'LOVE');

    // 底部 Merry Christmas 花体字：树成型时淡入，代码秀期间按时间轴出现（秀里第 4 阶段）
    const bottomMerry = $('bottom-merry');
    if (bottomMerry) {
        bottomMerry.classList.toggle('visible',
            (STATE.mode === 'TREE' && !STATE.showActive) || (STATE.showActive && showPhase >= 4));
    }
}

/* ================= 右侧设置面板：滑杆 + 开关，滑了立刻生效 ================= */
function initSettings() {
    const bindRange = (id, valId, fmt, apply) => {
        const input = $(id);
        const label = $(valId);
        if (!input) return;
        const update = () => {
            const v = Number(input.value);
            label.textContent = fmt(v);
            apply(v);
        };
        input.addEventListener('input', update);
        update();
    };

    bindRange('set-size', 'set-size-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.treeScale = v;
        mainGroup.scale.setScalar(v);
    });
    bindRange('set-density', 'set-density-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.density = v;
        setOrnamentDensity(v);
    });
    bindRange('set-spin', 'set-spin-val', (v) => v.toFixed(2), (v) => {
        TUNING.spin = v;
    });
    bindRange('set-brightness', 'set-brightness-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.brightness = v;
        setBrightness(v);
    });
    bindRange('set-dust', 'set-dust-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.dust = v;
        setDustCount(v);
    });

    $('toggle-photos').addEventListener('change', (e) => {
        TUNING.showPhotos = e.target.checked;
        setPhotosVisible(e.target.checked);
    });
    $('toggle-spiral').addEventListener('change', (e) => {
        TUNING.showSpiral = e.target.checked;
    });
    bindRange('set-photos', 'set-photos-val', (v) => `${v} 颗`, (v) => {
        TUNING.photoLimit = v;
        setPhotoLimit(v);
    });
    bindRange('set-nebula', 'set-nebula-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.nebula = v;
        setNebulaBrightness(v);
    });
    bindRange('set-glow', 'set-glow-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.glow = v;
        setBloomStrength(v);
    });
    bindRange('set-twinkle', 'set-twinkle-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.twinkle = v;
    });
    bindRange('set-camsize', 'set-camsize-val', (v) => `${Math.round(v * 100)}%`, (v) => {
        TUNING.camSize = v;
        const w = document.getElementById('webcam-wrapper');
        if (w) {
            w.style.width = `${220 * v}px`;
            w.style.height = `${165 * v}px`;
        }
    });

    $('toggle-star').addEventListener('change', (e) => {
        TUNING.showStar = e.target.checked;
        setStarVisible(e.target.checked);
    });
    $('toggle-ornaments').addEventListener('change', (e) => {
        TUNING.showOrnaments = e.target.checked;
        setOrnamentsVisible(e.target.checked);
    });
    $('toggle-photoglow').addEventListener('change', (e) => {
        TUNING.showPhotoGlow = e.target.checked;
        setPhotoGlowVisible(e.target.checked);
    });
    $('toggle-bell').addEventListener('change', (e) => {
        TUNING.bell = e.target.checked;
    });
    $('reset-settings').addEventListener('click', resetSettings);

    // 面板默认收起，只留右上角一排小按钮
    $('settings-toggle').addEventListener('click', () => {
        const panel = $('settings-panel');
        const collapsed = panel.classList.toggle('collapsed');
        $('settings-toggle').textContent = collapsed ? '⚙️ 设置' : '✕ 收起';
    });
}

/** 设置面板：恢复默认（滑杆回默认值，开关回默认状态）。 */
function resetSettings() {
    const defaults = {
        'set-size': '1', 'set-density': '1', 'set-spin': '0.3',
        'set-brightness': '1', 'set-dust': '1', 'set-photos': '50',
        'set-nebula': '1', 'set-glow': '1', 'set-twinkle': '1', 'set-camsize': '1',
    };
    for (const [id, v] of Object.entries(defaults)) {
        const el = $(id);
        if (el) {
            el.value = v;
            el.dispatchEvent(new Event('input'));
        }
    }
    const checks = {
        'toggle-photos': true, 'toggle-spiral': true, 'toggle-star': true,
        'toggle-ornaments': true, 'toggle-photoglow': true, 'toggle-bell': false,
    };
    for (const [id, v] of Object.entries(checks)) {
        const el = $(id);
        if (el) {
            el.checked = v;
            el.dispatchEvent(new Event('change'));
        }
    }
}

/* ================= 右上角：摄像头手势开关 ================= */
// 开机 main.js 会自动试一次 initGestures()；失败不堵按钮，点它能重新再开。
// 开关状态（文字、禁用、停流）都在 js/gestures.js 的 toggleGestures() 里管。
function initGestureButton() {
    $('gesture-btn').addEventListener('click', () => {
        toggleGestures();
    });
}

/* ================= 右上角：全屏开关 ================= */
// 切换逻辑与按钮文字同步都在 js/ui.js（toggleFullscreen / fullscreenchange 监听）。
function initFullscreenButton() {
    $('fullscreen-btn').addEventListener('click', () => {
        toggleFullscreen();
    });
}

/* ================= 点树上的照片：射线检测放大看 ================= */
// 只认“按下到抬起几乎没动”的点击，拖拽旋转不触发；点中照片圆球就进 FOCUS，
// tick 里的 updatePinch() 看到 FOCUS 就会弹大金框（和点左侧缩略图同一条路）。
// 不 preventDefault、不碰滚轮和双击，所以不影响 OrbitControls 的旋转/缩放。
const photoRaycaster = new THREE.Raycaster();
const photoPointer = new THREE.Vector2();
let photoDownPos = null;

function initPhotoClick() {
    const el = renderer.domElement;
    el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        photoDownPos = { x: e.clientX, y: e.clientY };
    });
    el.addEventListener('pointerup', (e) => {
        if (!photoDownPos || e.button !== 0) return;
        const dx = e.clientX - photoDownPos.x;
        const dy = e.clientY - photoDownPos.y;
        photoDownPos = null;
        // 移动超过 6px 就是拖拽旋转，不算点击
        if (dx * dx + dy * dy >= 36) return;
        // 大金框看照片时不重复触发（画布本来也被遮住）；代码秀进行中不打断表演
        if (STATE.mode === 'FOCUS' || STATE.showActive) return;
        const entry = pickPhotoAt(e.clientX, e.clientY);
        if (entry) setMode('FOCUS', entry.mesh);
    });
    // 按下后指针滑出画布再抬起：不留一个陈旧的按下位置
    el.addEventListener('pointerleave', () => { photoDownPos = null; });
}

/** 对照片圆球做射线检测：命中就返回那张照片的 entry，没命中返回 null。 */
function pickPhotoAt(clientX, clientY) {
    if (!photoSources.length) return null;
    const rect = renderer.domElement.getBoundingClientRect();
    photoPointer.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
    );
    photoRaycaster.setFromCamera(photoPointer, camera);
    const hits = photoRaycaster.intersectObjects(
        photoSources.map((e) => e.mesh),
        true // 递归：圆球是 Group，真正被射中的是里面的 glow/ring/photo 子网格
    );
    for (const hit of hits) {
        // 命中点是子网格，沿父级往上找，直到找到某个 entry 的 mesh（Group）
        let o = hit.object;
        while (o) {
            const entry = photoSources.find((e) => e.mesh === o);
            if (entry) return entry;
            o = o.parent;
        }
    }
    return null;
}

/* ================= 底部模式按钮：圣诞树 / 星光 / 漫天星光 / 爱心 ================= */
function initModeBar() {
    document.querySelectorAll('.mode-btn').forEach((btn) => {
        btn.addEventListener('click', () => setMode(btn.dataset.mode));
    });
}

/* ================= 左侧照片栏：放入照片 + 缩略图（点一下聚焦那张） ================= */
function photoThumbSrc(entry) {
    if (entry.source) return entry.source;
    if (entry.texture && entry.texture.image) {
        try {
            return entry.texture.image.toDataURL();
        } catch {
            return '';
        }
    }
    return '';
}

function renderPhotoThumbs() {
    const wrap = $('photo-thumbs');
    if (!wrap) return;
    wrap.innerHTML = '';
    photoSources.forEach((entry) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'photo-thumb';
        btn.title = '点一下放大看这张';
        const img = document.createElement('img');
        img.alt = '照片';
        img.src = photoThumbSrc(entry);
        btn.appendChild(img);
        btn.addEventListener('click', () => {
            setMode('FOCUS', entry.mesh);
            syncPhotoThumbs();
        });
        wrap.appendChild(btn);
    });
    syncPhotoThumbs();
}

function syncPhotoThumbs() {
    const wrap = $('photo-thumbs');
    if (!wrap) return;
    const thumbs = wrap.children;
    photoSources.forEach((entry, i) => {
        if (thumbs[i]) thumbs[i].classList.toggle('active', STATE.focusTarget === entry.mesh);
    });
}

function initPhotoBar() {
    $('add-photo-btn').addEventListener('click', () => $('file-input').click());
    setPhotosChangedCallback(renderPhotoThumbs);
    renderPhotoThumbs();
}

/* ================= 代码秀自动播一次：每会话第一次打开时播 =================
 * ?show=0 可关掉；演示模式、省流模式（prefers-reduced-motion）不播；
 * 首次引导弹着时等用户点了“开始”再播。
 */
function maybeAutoplayShow() {
    const q = new URLSearchParams(location.search);
    if (q.get('show') === '0') return;
    if (q.get('demo') === '1') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    try {
        if (sessionStorage.getItem('grand-luxury-tree:show-autoplayed') === '1') return;
        sessionStorage.setItem('grand-luxury-tree:show-autoplayed', '1');
    } catch {
        return;
    }
    const play = () => setTimeout(() => {
        if (!STATE.showActive) startShow();
    }, 900);
    const onboarding = document.getElementById('onboarding');
    if (onboarding && !onboarding.hidden) {
        document.getElementById('onboarding-close').addEventListener('click', play, { once: true });
    } else {
        play();
    }
}

/* ================= 启动 ================= */
function initCustom() {
    readUrlParams();
    applyTheme(CUSTOM.color);
    // 场景就是一片星空：不画极光、不摆雪山松树月亮、不铺地面、不放礼物盒，
    // 树/花环/爱心直接浮在星空里，和参考视频一样
    refreshCountdown();
    setInterval(refreshCountdown, 1000);
    initPanel();
    initMusic();
    initShow();
    initGestureButton();
    initFullscreenButton();
    initPhotoClick();
    initPinch();
    initSettings();
    initModeBar();
    initPhotoBar();
    $('pinch-overlay').addEventListener('click', () => {
        setMode('TREE');
    });
    // 祝福面板默认收起（HTML 里已带 collapsed 类），只留左上角小按钮。
    maybeAutoplayShow();
    requestAnimationFrame(tick);
}

initCustom();

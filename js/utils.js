import * as THREE from 'three';

/**
 * 帧率无关的阻尼系数。
 *
 * 原来到处写的 `lerp(a, b, k * dt)` 在高刷屏上会明显更快/更慢，
 * 用 1 - e^(-k·dt) 才能保证 60Hz 和 144Hz 下的手感一致。
 */
export function damp(k, dt) {
    return 1 - Math.exp(-k * dt);
}

/** 生成拐杖糖的红白斜条纹贴图。 */
export function createCaneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#880000';
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 128);
        ctx.lineTo(i + 16, 128);
        ctx.lineTo(i - 16, 0);
    }
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
    return texture;
}

/** 生成一个软边圆点，用作雪花贴图。 */
export function createSnowflakeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 32, 32);

    return new THREE.CanvasTexture(canvas);
}

/**
 * 四角星闪光贴图（✦，上下左右四个尖角、带柔光芒）：
 * 白芯 + 四个尖角的星形 + 外层柔光 + 四道锥形渐隐的柔光芒。
 * 画成白色，颜色由使用它的材质 tint 定；供树身星星粒子用，不是圆形的柔光点。
 */
export function createStarSparkleTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const cx = 64;
    const cy = 64;

    // 1. 外层柔光
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 62);
    glow.addColorStop(0, 'rgba(255,255,255,0.85)');
    glow.addColorStop(0.35, 'rgba(255,255,255,0.28)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 128, 128);

    ctx.globalCompositeOperation = 'lighter';
    // 2. 柔光芒：四道短而渐细的光芒，根部亮、尖端收成一点，不到画布边
    // （原来是通到底的等宽直线，看着像生硬的十字架；改成锥形渐隐才自然）
    const softRay = (dx, dy, len, baseW, peakA) => {
        const tx = cx + dx * len, ty = cy + dy * len;
        // 外层宽而淡的柔边
        const g1 = ctx.createLinearGradient(cx, cy, tx, ty);
        g1.addColorStop(0, `rgba(255,255,255,${peakA * 0.35})`);
        g1.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.moveTo(cx - dy * baseW, cy + dx * baseW);
        ctx.lineTo(tx, ty);
        ctx.lineTo(cx + dy * baseW, cy - dx * baseW);
        ctx.closePath();
        ctx.fill();
        // 内层窄而亮的芯
        const g2 = ctx.createLinearGradient(cx, cy, tx, ty);
        g2.addColorStop(0, `rgba(255,255,255,${peakA})`);
        g2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.moveTo(cx - dy * baseW * 0.4, cy + dx * baseW * 0.4);
        ctx.lineTo(tx, ty);
        ctx.lineTo(cx + dy * baseW * 0.4, cy - dx * baseW * 0.4);
        ctx.closePath();
        ctx.fill();
    };
    softRay(1, 0, 46, 5, 0.8);
    softRay(-1, 0, 46, 5, 0.8);
    softRay(0, 1, 46, 5, 0.8);
    softRay(0, -1, 46, 5, 0.8);
    // 3. 四角星形：四个尖角，边缘内凹成弧线
    ctx.beginPath();
    ctx.moveTo(cx, 6);
    ctx.quadraticCurveTo(cx + 9, cy - 9, 122, cy);
    ctx.quadraticCurveTo(cx + 9, cy + 9, cx, 122);
    ctx.quadraticCurveTo(cx - 9, cy + 9, 6, cy);
    ctx.quadraticCurveTo(cx - 9, cy - 9, cx, 6);
    ctx.closePath();
    const body = ctx.createRadialGradient(cx, cy, 0, cx, cy, 60);
    body.addColorStop(0, 'rgba(255,255,255,1)');
    body.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    body.addColorStop(1, 'rgba(255,255,255,0.55)');
    ctx.fillStyle = body;
    ctx.fill();
    // 4. 亮芯
    const core = ctx.createRadialGradient(cx, cy, 0, cx, cy, 12);
    core.addColorStop(0, 'rgba(255,255,255,1)');
    core.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/**
 * 树顶星的柔光芒贴图：中心柔光 + 四道锥形渐隐的光芒（根部宽、尖端收成一点，
 * 边缘带柔边），再加四道很淡的斜向短芒破掉正十字感。
 * 不用等宽硬直线，远看像自然的星芒而不是十字架。
 */
export function createSoftFlareTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const cx = 128, cy = 128;

    // 中心柔光
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, 120);
    glow.addColorStop(0, 'rgba(255,255,255,0.55)');
    glow.addColorStop(0.4, 'rgba(255,255,255,0.12)');
    glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, 256, 256);

    ctx.globalCompositeOperation = 'lighter';
    const ray = (dx, dy, len, baseW, peakA) => {
        const tx = cx + dx * len, ty = cy + dy * len;
        const g1 = ctx.createLinearGradient(cx, cy, tx, ty);
        g1.addColorStop(0, `rgba(255,255,255,${peakA * 0.35})`);
        g1.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g1;
        ctx.beginPath();
        ctx.moveTo(cx - dy * baseW, cy + dx * baseW);
        ctx.lineTo(tx, ty);
        ctx.lineTo(cx + dy * baseW, cy - dx * baseW);
        ctx.closePath();
        ctx.fill();
        const g2 = ctx.createLinearGradient(cx, cy, tx, ty);
        g2.addColorStop(0, `rgba(255,255,255,${peakA})`);
        g2.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g2;
        ctx.beginPath();
        ctx.moveTo(cx - dy * baseW * 0.4, cy + dx * baseW * 0.4);
        ctx.lineTo(tx, ty);
        ctx.lineTo(cx + dy * baseW * 0.4, cy - dx * baseW * 0.4);
        ctx.closePath();
        ctx.fill();
    };
    // 主芒：横向稍长，纵向稍短
    ray(1, 0, 118, 9, 0.9);
    ray(-1, 0, 118, 9, 0.9);
    ray(0, 1, 96, 9, 0.9);
    ray(0, -1, 96, 9, 0.9);
    // 斜向淡芒：破掉正十字感
    const d = Math.SQRT1_2;
    ray(d, d, 52, 5, 0.35);
    ray(-d, d, 52, 5, 0.35);
    ray(d, -d, 52, 5, 0.35);
    ray(-d, -d, 52, 5, 0.35);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

/**
 * 生成一张占位「照片」。
 *
 * 当本地没有照片、外链示例图又加载不出来（网络不通，或者图床链接过期）时兜底，
 * 保证这棵树上永远挂得住东西 —— 项目 clone 下来离线也能完整看到效果。
 */
export function createPlaceholderTexture(index) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // 固定在金色区间，别再画成灰暗色块
    const hue = 42 + (index * 8) % 18;
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, `hsl(${hue}, 70%, 55%)`);
    gradient.addColorStop(1, `hsl(${(hue + 10) % 360}, 65%, 32%)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // 一颗简单的六角雪花
    ctx.strokeStyle = 'rgba(255, 240, 200, 0.95)';
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.translate(size / 2, size / 2);
    for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -70);
        ctx.moveTo(0, -45);
        ctx.lineTo(-20, -62);
        ctx.moveTo(0, -45);
        ctx.lineTo(20, -62);
        ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);

    ctx.fillStyle = 'rgba(255, 244, 210, 0.95)';
    ctx.font = '500 20px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('YOUR PHOTO HERE', size / 2, size - 28);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

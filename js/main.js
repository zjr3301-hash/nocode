/**
 * 入口：按顺序搭好场景，先跑起渲染循环，再去后台加载手势模型。
 */
import { CONFIG, STATE, TUNING, applyQuality } from './config.js';
import { initScene, composer, controls, mainGroup, clock } from './scene.js';
import { createTree, createDust, updateStar } from './tree.js';
import { initPhotos, loadInitialPhotos } from './photos.js';
import { updateParticles } from './particle.js';
import { initGestures } from './gestures.js';
import { initUI, hideLoader, setStatus } from './ui.js';
import { initDemo, isDemoMode, updateDemo } from './demo.js';
import { particleSystem } from './particle.js';

function boot() {
    try {
        bootInner();
    } catch (err) {
        console.error('[tree] 启动失败', err);
        hideLoader();
        const msg = '启动失败：' + (err && err.message ? err.message : String(err));
        setStatus(msg);
        // initUI 可能还没跑，statusEl 还是 null，直接写元素兜底
        const el = document.getElementById('status-info');
        if (el) el.textContent = msg;
    }
}

function bootInner() {
    const tier = applyQuality();
    console.info(
        `[tree] 画质档位：${tier}（装饰物 ${CONFIG.particles.count} / 金尘 ${CONFIG.particles.dustCount} / 雪花 ${CONFIG.particles.snowCount}）` +
        ' · 可用 ?quality=high|medium|low 强制指定'
    );

    // 要在 initUI 之前确定，否则首次引导会盖在演示画面上
    initDemo(pickRandomPhoto);

    initScene();
    createTree();
    createDust();
    initPhotos();
    initUI();

    // 关键：先让画面动起来再做别的。
    // 旧版本要 await 完 MediaPipe 才调 animate()，模型下载失败就是一片永久黑屏。
    animate();
    hideLoader();

    loadInitialPhotos();

    if (isDemoMode()) return;

    setStatus('正在加载手势模型…');
    initGestures().then((ok) => {
        if (ok) return;
        console.info('[tree] 手势不可用，可用鼠标拖拽旋转、滚轮缩放，T / S 切换形态');
    }).catch((err) => {
        console.warn('[tree] 手势初始化异常，仅鼠标模式可用', err);
        setStatus('手势模型加载失败，仅鼠标可用');
    });
}

/** 随机挑一张照片作为 FOCUS 目标。 */
function pickRandomPhoto() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    return photos.length ? photos[Math.floor(Math.random() * photos.length)].mesh : null;
}

function animate(now) {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1); // 切回标签页时 dt 会很大，钳一下防止粒子瞬移

    updateFps(now);
    updateDemo(dt, pickRandomPhoto);
    updateRotation(dt);

    // 必须在 updateParticles 之前刷新：FOCUS 模式要把世界坐标换算回 mainGroup
    // 的局部坐标，而 matrixWorld 默认要等到 render() 才更新 —— 那样用的就是上一帧
    // 的朝向，被选中的照片在树旋转时会跟着飘而不是钉在镜头前。
    mainGroup.updateMatrixWorld(true);

    updateParticles(dt, STATE.mode, STATE.focusTarget);
    updateStar();

    controls.update();
    composer.render();
}

/** 手势散开时由手的位置驱动旋转，否则缓慢自转（速度接设置面板的滑杆）。 */
function updateRotation(dt) {
    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.25;
        STATE.rotation.y += (targetY - STATE.rotation.y) * 3.0 * dt;
        STATE.rotation.x += (targetX - STATE.rotation.x) * 3.0 * dt;
    } else if (!STATE.userControllingCamera) {
        const spin = STATE.mode === 'TREE' ? TUNING.spin : 0.1;
        STATE.rotation.y += spin * dt;
        if (STATE.mode === 'TREE') {
            STATE.rotation.x += (0 - STATE.rotation.x) * 2.0 * dt;
        }
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

/** 右上角 FPS：实测帧数，每秒刷新一次；只报 FPS，不编 GPU/CPU。 */
let fpsFrames = 0;
let fpsLast = 0;

function updateFps(now) {
    if (typeof now !== 'number') return;
    fpsFrames += 1;
    if (now - fpsLast >= 1000) {
        const el = document.getElementById('fps-meter');
        if (el) el.textContent = `FPS ${fpsFrames}`;
        fpsFrames = 0;
        fpsLast = now;
    }
}

boot();

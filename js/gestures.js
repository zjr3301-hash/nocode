/**
 * MediaPipe 手势识别（本地化：bundle、WASM、模型都在 js/vendor/mediapipe/ 里，不走 CDN）。
 *
 * 设计前提：这一整块都是「锦上添花」。没有摄像头、用户拒绝授权、本地模型
 * 加载失败，都只会让手势失效，绝不能影响 3D 场景的渲染。
 */
import { CONFIG, STATE } from './config.js';
import { particleSystem } from './particle.js';
import { setMode } from './modes.js';
import { setStatus, setDebug } from './ui.js';

// 路径是相对本模块（js/gestures.js）写的。注意：WASM 加载器是 <script> 标签、
// 模型是 fetch，都会按页面地址解析，所以用 import.meta.url 转成绝对地址再传，
// 否则会按 index.html 所在目录解析成 /vendor/... 而 404。
const WASM_PATH = new URL('./vendor/mediapipe/wasm', import.meta.url).href;
const MODEL_PATH = new URL('./vendor/mediapipe/hand_landmarker.task', import.meta.url).href;

const MODE_LABEL = {
    TREE: '握拳 · 聚成树',
    SCATTER: '张开 · 星云',
    STARS: '漫天星光',
    LOVE: '四指 · 爱心',
    WREATH: '花环',
    FOCUS: '捏合 · 看照片',
};

// 连续出错多少帧才提示用户（偶发单帧失败不值得打扰）
const ERROR_LIMIT = 30;

let handLandmarker = null;
let video = null;
let lastVideoTime = -1;
let consecutiveErrors = 0;
let gesturesOn = false; // 摄像头 + 识别循环是否在跑
let initPromise = null; // 进行中的一次初始化（防重复调用开出两个视频流）

/**
 * 开启手势。可重复调用：已开着直接返回 true；正在开则等同一份初始化；
 * 开机自动调用失败后状态已清零，点按钮能重新再开。
 * @returns {Promise<boolean>} 手势是否成功启用
 */
export async function initGestures() {
    if (gesturesOn) return true;
    if (initPromise) return initPromise;
    initPromise = initGesturesInner();
    try {
        return await initPromise;
    } finally {
        initPromise = null;
    }
}

async function initGesturesInner() {
    video = document.getElementById('webcam');

    try {
        // 动态加载本地 bundle：文件缺失/损坏时这里抛错，由下方 catch 接住
        // 降级为鼠标模式，而不是在模块加载阶段就让整个页面起不来。
        const { FilesetResolver, HandLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
        const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 1,
        });
    } catch (err) {
        console.warn('[tree] 手势模型加载失败，仅鼠标模式可用', err);
        disableWebcamUI('手势模型加载失败 · 鼠标仍可操作');
        return false;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        disableWebcamUI('此浏览器不支持摄像头 · 鼠标仍可操作');
        return false;
    }

    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
        });
        video.srcObject = stream;
        lastVideoTime = -1;
        gesturesOn = true;
        // 摄像头真开起来了才显示右下角小窗；没摄像头 / 没授权时一直藏着，不留黑框
        const wrapper = document.getElementById('webcam-wrapper');
        if (wrapper) wrapper.style.display = 'block';
        video.addEventListener('loadeddata', predictWebcam, { once: true });
        setStatus('摄像头已开启，伸手试试');
        syncGestureButton();
        return true;
    } catch (err) {
        console.warn('[tree] 摄像头不可用', err);
        // 拒绝授权是最常见的情况：告诉用户去地址栏点相机图标允许，再点一次按钮重试
        if (err?.name === 'NotAllowedError' || err?.name === 'SecurityError') {
            disableWebcamUI('摄像头被拒绝了 · 点地址栏的相机图标允许后，再点一次“开启手势”');
        } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
            disableWebcamUI('没找到摄像头 · 请确认笔记本摄像头可用');
        } else {
            disableWebcamUI('摄像头不可用 · 鼠标仍可操作');
        }
        return false;
    }
}

/** 停掉摄像头与识别循环（模型留在内存里，下次开启不用重新加载）。 */
export function stopGestures() {
    gesturesOn = false;
    if (video?.srcObject) {
        video.srcObject.getTracks().forEach((t) => t.stop());
        video.srcObject = null;
    }
    const wrapper = document.getElementById('webcam-wrapper');
    if (wrapper) wrapper.style.display = 'none';
    STATE.hand.detected = false;
    setStatus('手势已关闭 · 鼠标仍可操作');
    syncGestureButton();
}

/** 右上角按钮用的开关：开着就关，关着就开；开启过程中按钮禁用防重复点。 */
export async function toggleGestures() {
    if (gesturesOn) {
        stopGestures();
        return false;
    }
    const btn = document.getElementById('gesture-btn');
    if (btn) {
        btn.disabled = true;
        btn.textContent = '📷 开启中…';
    }
    const ok = await initGestures();
    if (btn) {
        btn.disabled = false;
        btn.textContent = ok ? '📷 关闭手势' : '📷 开启手势';
    }
    return ok;
}

/** 按当前开关状态同步按钮文字（开机自动开启成功时也要变成“关闭手势”）。 */
function syncGestureButton() {
    const btn = document.getElementById('gesture-btn');
    if (!btn || btn.disabled) return;
    btn.textContent = gesturesOn ? '📷 关闭手势' : '📷 开启手势';
}

function disableWebcamUI(message) {
    const wrapper = document.getElementById('webcam-wrapper');
    if (wrapper) wrapper.style.display = 'none';
    setStatus(message);
}

function predictWebcam() {
    // 手势已关（点了“关闭手势”）：不再排下一帧，识别循环就此停下；
    // 下次开启时由 loadeddata 监听重新排起。
    if (!gesturesOn) return;
    // rAF 必须排在最前：一旦 detectForVideo 抛错（video 尚未就绪、GPU 上下文
    // 丢失、ROI 异常），循环就再也排不上队，手势会在余下的整个会话里静默失效。
    requestAnimationFrame(predictWebcam);

    if (!handLandmarker || video.currentTime === lastVideoTime) return;
    lastVideoTime = video.currentTime;

    try {
        processGestures(handLandmarker.detectForVideo(video, performance.now()));
    } catch (err) {
        // 偶发一帧失败无所谓，下一帧再来；连续失败才值得提醒
        if (++consecutiveErrors === ERROR_LIMIT) {
            console.warn(`[tree] 手势识别连续 ${ERROR_LIMIT} 帧出错，已降级为鼠标操作`, err);
            setStatus('手势识别异常 · 鼠标仍可操作');
        }
        return;
    }

    consecutiveErrors = 0;
}

/**
 * 用「相对比例」而非绝对像素距离判定手势，
 * 这样手离摄像头远近不同也能稳定识别。
 */
function processGestures(result) {
    if (!result.landmarks?.length) {
        STATE.hand.detected = false;
        setStatus('未检测到手');
        setDebug('—');
        return;
    }

    const lm = result.landmarks[0];
    const wrist = lm[0];
    const middleMCP = lm[9];   // 中指指根

    // 以「手腕→中指指根」为基准长度，抵消远近带来的尺度差异。
    // 这道门槛必须在写 STATE.hand 之前：手太小说明人离得很远或识别不稳，
    // 此时的坐标抖得厉害，一旦写进去就会直接甩动 SCATTER 模式下的视角。
    const handSize = Math.hypot(middleMCP.x - wrist.x, middleMCP.y - wrist.y);
    if (handSize < CONFIG.gestures.minHandSize) {
        STATE.hand.detected = false;
        return;
    }

    STATE.hand.detected = true;

    // 取负号做镜像：预览画面用 CSS scaleX(-1) 翻转过（照镜子的直觉），
    // 而 MediaPipe 给的是未翻转的原始坐标。不翻的话，用户看着预览里手往右移，
    // 树却往反方向转 —— 画面和操作对不上。
    STATE.hand.x = -(middleMCP.x - 0.5) * 2;
    STATE.hand.y = (middleMCP.y - 0.5) * 2;

    const tips = [lm[8], lm[12], lm[16], lm[20]];
    const avgTipDist =
        tips.reduce((sum, t) => sum + Math.hypot(t.x - wrist.x, t.y - wrist.y), 0) / tips.length;

    const extensionRatio = avgTipDist / handSize;
    const pinchRatio = Math.hypot(lm[4].x - lm[8].x, lm[4].y - lm[8].y) / handSize;
    // 四指爱心：除拇指外四指都伸开，拇指尖贴在中指指根附近（收起）
    const thumbFold = Math.hypot(lm[4].x - lm[9].x, lm[4].y - lm[9].y) / handSize;
    const fourExtended = tips.every((t) => Math.hypot(t.x - wrist.x, t.y - wrist.y) / handSize > g.fourFingerTipRatio);

    setDebug(
        `size ${handSize.toFixed(3)} · ext ${extensionRatio.toFixed(2)} · pinch ${pinchRatio.toFixed(2)}`
    );

    // 代码秀进行中：手势不打断表演
    if (STATE.showActive) return;

    const g = CONFIG.gestures;

    // 先判握拳：否则大拇指贴近食指时会被误判成「捏合」
    if (extensionRatio < g.fistExtensionRatio) {
        setMode('TREE');
    } else if (pinchRatio < g.pinchRatio) {
        if (STATE.mode !== 'FOCUS') {
            const photos = particleSystem.filter((p) => p.type === 'PHOTO');
            setMode('FOCUS', photos.length
                ? photos[Math.floor(Math.random() * photos.length)].mesh
                : null);
        }
    } else if (fourExtended && thumbFold < g.fourFingerThumbRatio) {
        setMode('LOVE');
    } else if (extensionRatio > g.openExtensionRatio) {
        setMode('SCATTER');
    }

    setStatus(MODE_LABEL[STATE.mode] ?? STATE.mode);
}

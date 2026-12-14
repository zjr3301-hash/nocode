/**
 * 模式切换中心：圣诞树 / 星光 / 漫天星光 / 爱心 / 捏合看照片。
 *
 * 手势、键盘、底部模式按钮、演示模式都走这里，状态只在一个地方改，
 * 按钮高亮和“聚拢”提示也在这里同步。
 * 单独成模块的原因：config.js 不能反过来 import particle.js（会循环），
 * 而 custom.js 又不能被 gestures.js / ui.js import（它在 main.js 之后才初始化）。
 */
import { STATE, TUNING } from './config.js';
import { burstScatter, calmScatter } from './particle.js';

let burstTimer = null;
let bellCtx = null;

/** 轻铃音：切换形态时叮一声（高频正弦 + 快速衰减），开关在设置面板。 */
function playBell() {
    if (!TUNING.bell) return;
    try {
        bellCtx = bellCtx || new (window.AudioContext || window.webkitAudioContext)();
        if (bellCtx.state === 'suspended') bellCtx.resume();
        const t = bellCtx.currentTime;
        const osc = bellCtx.createOscillator();
        const g = bellCtx.createGain();
        osc.type = 'sine';
        osc.frequency.value = 1567;
        g.gain.setValueAtTime(0.12, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
        osc.connect(g);
        g.connect(bellCtx.destination);
        osc.start(t);
        osc.stop(t + 0.9);
    } catch {
        // 没音频权限就不响，别打断切换
    }
}

/**
 * 切模式。FOCUS 要带上目标照片 mesh（setMode('FOCUS', mesh)），
 * 其他模式 focusTarget 自动清空。
 * 代码秀进行中直接忽略，不打断表演。
 */
export function setMode(mode, focusTarget = null) {
    if (STATE.showActive) return;

    const prev = STATE.mode;
    STATE.mode = mode;
    STATE.focusTarget = mode === 'FOCUS' ? focusTarget : null;

    if (prev !== mode) playBell();

    // 张手散开：先爆成满屏金色粒子，1.5 秒后再收回正常星野
    if (mode === 'SCATTER' && prev !== 'SCATTER') {
        burstScatter();
        clearTimeout(burstTimer);
        burstTimer = setTimeout(calmScatter, 1500);
    }

    // 从散开聚回成树：底部浮现一句“让美好，慢慢聚拢”
    if (mode === 'TREE' && (prev === 'SCATTER' || prev === 'STARS')) {
        showGatherTip();
    }

    syncModeButtons();
}

/** 底部模式按钮高亮跟上当前模式（FOCUS 不是按钮，谁都不亮）。 */
export function syncModeButtons() {
    document.querySelectorAll('.mode-btn').forEach((b) => {
        b.classList.toggle('active', b.dataset.mode === STATE.mode);
    });
}

function showGatherTip() {
    const el = document.getElementById('gather-tip');
    if (!el) return;
    el.classList.add('visible');
    clearTimeout(showGatherTip._t);
    showGatherTip._t = setTimeout(() => el.classList.remove('visible'), 2600);
}

/**
 * 全局配置与运行时状态。
 * 想调效果基本只改这一个文件就够了。
 */

export const CONFIG = {
    colors: {
        bg: 0x02040a,            // 近黑的深夜蓝（电影感黑底）
        fog: 0x02040a,
        champagneGold: 0xffd966,
        deepGreen: 0x03180a,
        accentRed: 0x990000,
    },

    /**
     * 粒子数量按设备能力分档。
     * 全部装饰物 + 金尘都走 InstancedMesh，所以数量再大也只有个位数 draw call，
     * 真正的瓶颈是每帧要在 JS 里合成多少个矩阵 —— 手机上降档就是降这个。
     */
    quality: {
        high:   { count: 3000, dustCount: 3600, snowCount: 1000, pixelRatio: 2 },
        medium: { count: 2200, dustCount: 2800, snowCount: 600,  pixelRatio: 1.5 },
        low:    { count: 1500, dustCount: 2000, snowCount: 400,  pixelRatio: 1 },
    },

    particles: {
        // count / dustCount / snowCount 由 applyQuality() 在启动时按设备填入
        treeHeight: 24,
        treeRadius: 8,
    },

    render: {
        // pixelRatio 同样由 applyQuality() 填入
    },

    camera: {
        z: 50,
        minDistance: 15,
        maxDistance: 120,
    },

    photos: {
        maxCount: 200,           // 上限，防止选中一个上千张的文件夹后显存爆掉
        loops: 5,                // 照片沿树身螺旋绕几圈（5 圈，配合 200 张上限）
        placeholderCount: 8,     // 一张照片都加载不到时挂几张占位图
    },

    preload: {
        /**
         * 把照片放进 ./images/，再建一个 images/manifest.json 列出文件名即可自动加载。
         * 参考 images/manifest.example.json。没有这个文件就静默跳过 —— 不会产生 404 刷屏。
         */
        manifest: './images/manifest.json',

        // 没有任何本地照片时的兜底示例图（来自 Unsplash，6 张都实测可达）
        fallbackImages: [
            'https://images.unsplash.com/photo-1543589077-47d81606c1bf?q=80&w=600',
            'https://images.unsplash.com/photo-1576919228236-a097c32a5cd4?q=80&w=600',
            'https://images.unsplash.com/photo-1512389142860-9c449e58a543?q=80&w=600',
            'https://images.unsplash.com/photo-1544967082-d9d25d867d66?q=80&w=600',
            'https://images.unsplash.com/photo-1482517967863-00e15c9b44be?q=80&w=600',
            'https://images.unsplash.com/photo-1544816155-12df9643f363?q=80&w=600',
        ],
    },

    gestures: {
        fistExtensionRatio: 1.5,   // 低于此值判定为握拳
        openExtensionRatio: 1.7,   // 高于此值判定为张开
        pinchRatio: 0.35,          // 低于此值判定为捏合
        fourFingerTipRatio: 1.6,   // 四指指尖都要超过此值才算伸开
        fourFingerThumbRatio: 0.9, // 拇指尖离中指指根低于此值才算收起
        minHandSize: 0.02,         // 手太小（太远）时忽略，避免抖动
    },
};

/** 运行时状态，模块之间共享读写。 */
export const STATE = {
    mode: 'TREE',                  // TREE | SCATTER | STARS | LOVE | WREATH | FOCUS
    focusTarget: null,
    hand: { detected: false, x: 0, y: 0 },
    rotation: { x: 0, y: 0 },
    userControllingCamera: false,  // 鼠标拖拽期间暂停自转
    showActive: false,             // 代码秀进行中：手势 / 模式按钮 / 快捷键不打断表演
};

/** 设置面板里的可调参数（滑杆改这里，改完立刻生效）。 */
export const TUNING = {
    spin: 0.3,        // TREE 模式自转速度
    brightness: 1,    // 亮度倍率（Bloom + 曝光）
    treeScale: 1,     // 树整体大小
    density: 1,       // 装饰物密度（0.4–1）
    dust: 1,          // 金尘数量（0.3–1）
    showPhotos: true, // 显示照片挂件
    showSpiral: true, // 显示螺旋光带
    photoLimit: 50,   // 照片球数量（0–50，50 = 全部）
    nebula: 1,        // 星云亮度（0.5–1.5）
    glow: 1,          // 柔光光晕（0.5–1.5）
    twinkle: 1,       // 星芒闪烁（0–1.5）
    camSize: 1,       // 实时镜头大小（0.5–2）
    showStar: true,   // 枝头水晶（树顶星星）
    showOrnaments: true, // 节日挂饰
    showPhotoGlow: true, // 照片枝光（金圈 + 光晕）
    bell: false,      // 轻铃音（切换形态时叮一声）
};

/**
 * 按设备能力挑一档画质，并把结果写回 CONFIG.particles。
 *
 * 判断依据有意保守：手机上跑满 1500 个装饰物 + 2000 粒金尘 + Bloom 会直接掉到
 * 十几帧，宁可少一点也要保证顺滑 —— 卡顿比粒子少更劝退。
 * 想强制某一档可以加 URL 参数：?quality=high|medium|low
 */
export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    // 必须用 hasOwnProperty：CONFIG.quality 是普通对象字面量，?quality=toString
    // 之类会顺着原型链取到函数，通过真值判断后解构出一堆 undefined，
    // 最终 setPixelRatio(NaN) 把画布尺寸变成 0，用户看到的是一片空白。
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();

    const { count, dustCount, snowCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, dustCount, snowCount });
    Object.assign(CONFIG.render, { pixelRatio });
    CONFIG.activeQuality = tier;

    return tier;
}

function detectTier() {
    // 粗略指针 = 触摸屏，基本等同于手机 / 平板
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 500;

    if (isTouch && (narrow || cores <= 4)) return 'low';
    if (isTouch || cores <= 4) return 'medium';
    return 'high';
}

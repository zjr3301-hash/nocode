/**
 * 照片：加载、做成发光圆球挂件、沿树身螺旋排布。
 * 圆形照片 + 金色光环（圆环几何体 + 自发光），浮在树表外层，看得见。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { createPlaceholderTexture } from './utils.js';

/**
 * 黄金角。照片沿螺旋排布时只按高度算角度会退化：
 * 当照片数正好是 loops 的倍数（例如 3 张 / 3 圈），每张相差整圈，
 * 结果所有照片叠在同一条竖线上。叠加黄金角可以保证任意数量都均匀散开。
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const photoMeshGroup = new THREE.Group();
const textureLoader = new THREE.TextureLoader();

// 圆球挂件：圆形照片 + 金色光环 + 外层辉光环（几何体共享，每张照片只新建一个圆面）
const ORB_RADIUS = 1.05;
const ORB_GEO = new THREE.CircleGeometry(ORB_RADIUS, 48);
const RING_GEO = new THREE.TorusGeometry(ORB_RADIUS + 0.07, 0.07, 12, 64);
const RING_MAT = new THREE.MeshBasicMaterial({ color: CONFIG.colors.champagneGold });
const GLOW_GEO = new THREE.RingGeometry(ORB_RADIUS + 0.12, ORB_RADIUS + 0.42, 48);
const GLOW_MAT = new THREE.MeshBasicMaterial({
    color: CONFIG.colors.champagneGold,
    transparent: true, opacity: 0.3, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
});

let layoutQueued = false;

/** 捏合大圆框用：每张照片对应的 <img> 地址。source 为 null 时是占位图，取用时用 texture.image 转 dataURL。 */
export const photoSources = [];

/** 照片增减时通知定制层重画缩略图（custom.js 里登记）。 */
let onPhotosChanged = null;
export function setPhotosChangedCallback(fn) {
    onPhotosChanged = fn;
}

function notifyPhotosChanged() {
    if (onPhotosChanged) onPhotosChanged();
}

/** 设置面板：显示 / 隐藏全部照片挂件。 */
export function setPhotosVisible(v) {
    photoMeshGroup.visible = v;
}

/** 设置面板：照片球数量（0–50），只显示前 n 张照片圆球。 */
export function setPhotoLimit(n) {
    let i = 0;
    for (const p of particleSystem) {
        if (p.type !== 'PHOTO') continue;
        p.mesh.visible = i < n;
        i++;
    }
}

/** 设置面板：照片枝光（金圈 + 光晕）显示 / 隐藏。 */
export function setPhotoGlowVisible(v) {
    for (const g of photoMeshGroup.children) {
        if (g.children[0]) g.children[0].visible = v; // 光晕
        if (g.children[1]) g.children[1].visible = v; // 金圈
    }
}

export function initPhotos() {
    mainGroup.add(photoMeshGroup);
}

export function photoCount() {
    return photoMeshGroup.children.length;
}

/**
 * 启动时加载照片。
 *
 * 旧版本会盲扫 `./images/(1..200).jpg`，失败再试 `.png` —— 每次打开页面最多
 * 400 个 404，控制台和 Network 面板直接被刷满。现在改成读一个可选的
 * manifest.json：文件不存在就静默回退到示例图。
 */
export async function loadInitialPhotos() {
    const local = await readManifest();

    if (local.length) {
        await Promise.all(local.map((name) => loadPhoto(`./images/${name}`)));
    } else {
        await Promise.all(CONFIG.preload.fallbackImages.map((url) => loadPhoto(url)));
    }

    // 一张都没加载成功（离线、或者外链图床挂了）就用本地生成的占位图兜底
    if (photoCount() === 0) {
        console.info('[tree] 未加载到任何照片，已挂上占位图。把照片放进 ./images/ 并列进 manifest.json 即可替换。');
        for (let i = 0; i < CONFIG.photos.placeholderCount; i++) {
            addPhotoToScene(createPlaceholderTexture(i), null);
        }
    }
}

async function readManifest() {
    try {
        const res = await fetch(CONFIG.preload.manifest, { cache: 'no-cache' });
        if (!res.ok) return [];
        const list = await res.json();
        return Array.isArray(list) ? list.filter((n) => typeof n === 'string') : [];
    } catch {
        // 没有 manifest 是完全正常的情况，不值得打扰用户
        return [];
    }
}

/** 加载一张图；无论成功失败都 resolve，这样调用方可以等「全部尝试完毕」。 */
function loadPhoto(url) {
    return new Promise((resolve) => {
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture, url);
                resolve(true);
            },
            undefined,
            () => {
                console.warn(`[tree] 照片加载失败：${url}`);
                resolve(false);
            }
        );
    });
}

export function addPhotoToScene(texture, source = null) {
    if (photoCount() >= CONFIG.photos.maxCount) {
        texture.dispose();
        return false;
    }

    // 方形裁剪：圆面按外接正方形取 UV，非方形照片居中裁掉多余部分，不拉变形
    if (texture.image) {
        const aspect = texture.image.width / texture.image.height;
        if (aspect > 1) {
            texture.repeat.set(1 / aspect, 1);
            texture.offset.set((1 - 1 / aspect) / 2, 0);
        } else if (aspect < 1) {
            texture.repeat.set(1, aspect);
            texture.offset.set(0, (1 - aspect) / 2);
        }
    }

    const photo = new THREE.Mesh(
        ORB_GEO,
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );

    const ring = new THREE.Mesh(RING_GEO, RING_MAT);
    ring.position.z = 0.03;

    const glow = new THREE.Mesh(GLOW_GEO, GLOW_MAT);
    glow.position.z = 0.02;

    const group = new THREE.Group();
    group.add(glow, ring, photo);
    group.scale.setScalar(1.1);

    photoMeshGroup.add(group);
    photoSources.push({ mesh: group, source, texture });
    particleSystem.push(new Particle(group, 'PHOTO'));

    queueLayout();
    notifyPhotosChanged();
    return true;
}

/**
 * 沿树的锥面把照片排成螺旋。
 * 每加一张就重排一次是 O(n²)，所以合并到下一个微任务里只跑一次。
 */
function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    queueMicrotask(() => {
        layoutQueued = false;
        updatePhotoLayout();
    });
}

export function updatePhotoLayout() {
    const photos = particleSystem.filter((p) => p.type === 'PHOTO');
    if (!photos.length) return;

    const fullH = CONFIG.particles.treeHeight;
    const n = photos.length;
    // 照片多了自动把圆球收小一点，避免挤成一团
    const orbScale = n > 120 ? 0.85 : 1.1;

    photos.forEach((p, i) => {
        const u = n > 1 ? i / (n - 1) : 0.5;
        // 树是上窄下宽的锥形：高度用 0.8 次方映射，照片在宽的下半部密、
        // 在窄的顶部稀，表面密度才均匀，不会在树顶挤成一团
        const normalizedH = 0.05 + 0.9 * Math.pow(u, 0.8);
        const y = normalizedH * fullH - fullH / 2;

        // 比树身半径再外扩 5，让发光圆球浮在装饰物外面
        const r = Math.max(CONFIG.particles.treeRadius * (1.0 - normalizedH), 1.0) + 5.0;
        const angle = normalizedH * Math.PI * 2 * CONFIG.photos.loops + i * GOLDEN_ANGLE;

        p.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        p.baseScale = orbScale;
    });
}

export function handleImageUpload(event) {
    const files = Array.from(event.target.files || []).filter((f) => f.type.startsWith('image/'));

    // 必须在任何早退之前清空：否则用户选了一个筛完为空的文件夹（比如里面都是
    // 浏览器报不出 MIME 的 .heic），再选同一个文件夹时 change 事件根本不会触发，
    // 按钮看起来就像坏了。
    event.target.value = '';

    if (!files.length) return;

    const room = CONFIG.photos.maxCount - photoCount();
    if (room <= 0) {
        console.warn(`[tree] 已达到 ${CONFIG.photos.maxCount} 张上限，忽略本次选择`);
        return;
    }
    if (files.length > room) {
        console.warn(`[tree] 选中 ${files.length} 张，只加载前 ${room} 张（上限 ${CONFIG.photos.maxCount}）`);
    }

    files.slice(0, room).forEach((file) => {
        // 用 object URL 而不是 FileReader 的 base64：后者会把整张图以字符串
        // 形式多留一份在内存里，选文件夹时很容易把内存吃满。
        const url = URL.createObjectURL(file);
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                // 不释放这个 blob URL：捏合大圆框要直接用它当 <img> 地址。
                // 单页会话内最多 200 张，内存占用可接受。
                addPhotoToScene(texture, url);
            },
            undefined,
            () => {
                console.warn(`[tree] 无法读取 ${file.name}`);
                URL.revokeObjectURL(url);
            }
        );
    });
}

/** 接单定制：按主题改圆球金环颜色。 */
export function recolorFrames(colorHex) {
    RING_MAT.color.set(colorHex);
    GLOW_MAT.color.set(colorHex);
}

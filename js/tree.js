/**
 * 树身：密集的四角星闪光（星形贴图）+ 少量彩球/礼物盒挂件、
 * 顶端的五角大星（用户 2026-12-06 电话定：树顶用五角 ★；树身粒子才是四角 ✦，两者别混淆）、悬浮金尘。
 *
 * 树身星星和金尘全部走 InstancedMesh：同一种「几何体 + 材质」的组合只提交一次
 * draw call。合起来 3500 个粒子从 3500 次 draw call 降到 6 次，
 * 这是中低端设备能跑满帧的关键。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { createStarSparkleTexture, createSoftFlareTexture } from './utils.js';

let star = null;
let goldMaterial = null; // 金色装饰物材质（主题切换用）
let starGoldMaterial = null; // 金色星星粒子材质（主题切换用）
let spiralMaterial = null; // 螺旋光带粒子的材质（开关 / 淡入淡出 / 主题换色用）
let spiralMeshRef = null; // 螺旋光带粒子的 InstancedMesh（节日挂饰开关要跳过它）
let dustMaterial = null; // 金尘材质（主题切换用）
let dustBase = null; // 金尘本色（星云亮度滑杆以此为基准乘系数）
let showStar = null;  // 代码秀的光星（五角星+柔光晕），平时隐藏

/** 设置面板用：每种装饰物 InstancedMesh 的满额数量。 */
const ornamentMeshes = [];
let dustMesh = null;
let dustFull = 0;

/** 把两个同属性的几何体拼成一个（拼 position / normal / uv，有索引时索引也拼上）。 */
function mergeGeos(a, b) {
    const geo = new THREE.BufferGeometry();
    for (const name of ['position', 'normal', 'uv']) {
        if (!a.attributes[name] || !b.attributes[name]) continue;
        const arrA = a.attributes[name].array;
        const arrB = b.attributes[name].array;
        const out = new Float32Array(arrA.length + arrB.length);
        out.set(arrA, 0);
        out.set(arrB, arrA.length);
        geo.setAttribute(name, new THREE.BufferAttribute(out, a.attributes[name].itemSize));
    }
    if (a.index && b.index) {
        const idxA = a.index.array;
        const idxB = b.index.array;
        const off = a.attributes.position.count;
        const out = new Uint32Array(idxA.length + idxB.length);
        out.set(idxA, 0);
        for (let i = 0; i < idxB.length; i++) out[idxA.length + i] = idxB[i] + off;
        geo.setIndex(new THREE.BufferAttribute(out, 1));
    }
    return geo;
}

export function createTree() {
    // 树身主体：四角星闪光贴图（2026-12-06 晚定的最新样子：星形闪光，不是圆光点）：
    // canvas 画的 ✦（白芯 + 四个尖角 + 柔光 + 十字芒），贴在十字交叉的两片平面上；
    // 粒子绕 Y 轴自转时单片转到侧面会只剩一条边，十字交叉保证任何角度都看得到星形
    const starTex = createStarSparkleTexture();
    const starPlaneA = new THREE.PlaneGeometry(1, 1);
    const starPlaneB = starPlaneA.clone();
    starPlaneB.applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI / 2));
    const starGeo = mergeGeos(starPlaneA, starPlaneB);

    const geo = {
        sphere: new THREE.SphereGeometry(0.5, 32, 32),
        box: new THREE.BoxGeometry(0.55, 0.55, 0.55),
    };

    const mat = {
        gold: new THREE.MeshStandardMaterial({
            color: CONFIG.colors.champagneGold,
            metalness: 1.0, roughness: 0.1,
            envMapIntensity: 2.0,
            emissive: 0x885500, emissiveIntensity: 0.6,
        }),
        // 树身星星：星形闪光贴图 + additive，颜色由 color tint 定（白芯贴图本身是白的）；
        // 主体是圣诞树绿（人家参考视频里的树是绿的，不是银白），深绿做层次，金色点缀，少量银白当霜光
        starGreen: new THREE.MeshBasicMaterial({
            map: starTex, color: 0x2fae62, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        }),
        starDeepGreen: new THREE.MeshBasicMaterial({
            map: starTex, color: 0x1c7a44, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        }),
        starSilver: new THREE.MeshBasicMaterial({
            map: starTex, color: 0xf2f7ff, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        }),
        starGold: new THREE.MeshBasicMaterial({
            map: starTex, color: CONFIG.colors.champagneGold, transparent: true,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        }),
        red: new THREE.MeshPhysicalMaterial({
            color: CONFIG.colors.accentRed,
            metalness: 0.3, roughness: 0.2, clearcoat: 1.0,
            emissive: 0x330000,
        }),
    };

    // 每种装饰物的出现权重，加起来是 1
    // 树身主体是密密麻麻的四角星闪光（绿为主、深绿做层次，金色点缀、少量银白霜光）；
    // 彩球和礼物盒只是挂在外层的装饰，数量少、间距拉开
    const kinds = [
        { type: 'STAR_SPARKLE_GREEN',     geo: starGeo,    mat: mat.starGreen,     weight: 0.58 },
        { type: 'STAR_SPARKLE_DEEPGREEN', geo: starGeo,    mat: mat.starDeepGreen, weight: 0.12 },
        { type: 'STAR_SPARKLE_GOLD',      geo: starGeo,    mat: mat.starGold,      weight: 0.13 },
        { type: 'STAR_SPARKLE_SILVER',    geo: starGeo,    mat: mat.starSilver,    weight: 0.05 },
        { type: 'RED',                    geo: geo.sphere, mat: mat.red,           weight: 0.04 },
        { type: 'GOLD_SPHERE',            geo: geo.sphere, mat: mat.gold,          weight: 0.04 },
        { type: 'GOLD_BOX',               geo: geo.box,    mat: mat.gold,          weight: 0.04 },
    ];

    // InstancedMesh 的容量必须提前确定，所以先掷骰子决定每种各有几个
    const assignments = rollKinds(kinds, CONFIG.particles.count);

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);
        ornamentMeshes.push({ mesh: instanced, full: total });

        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            holder.scale.setScalar(0.35 + Math.random() * 0.35);
            holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            particleSystem.push(new Particle(holder, kind.type, false, { mesh: instanced, index: i }));
        }
    });

    // 螺旋光带粒子：沿螺旋线排布的金色小星星，代替原来那根光滑的管子；
    // 它们是粒子系统的一员，换模式时跟着一起散开、聚拢、编花环
    const spiralCount = 420;
    const spiralMat = new THREE.MeshBasicMaterial({
        map: starTex, color: CONFIG.colors.champagneGold, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    });
    const spiralMesh = makeInstancedMesh(starGeo, spiralMat, spiralCount);
    ornamentMeshes.push({ mesh: spiralMesh, full: spiralCount });
    spiralMaterial = spiralMat;
    spiralMeshRef = spiralMesh;
    for (let i = 0; i < spiralCount; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.3 + Math.random() * 0.25);
        holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
        particleSystem.push(new Particle(holder, 'SPIRAL', false, { mesh: spiralMesh, index: i }));
    }

    star = createStar();
    mainGroup.add(star);
    wreathBow = createWreathBow();
    mainGroup.add(wreathBow);
    // 花环没有实心底托：环身就是绿星星粒子自己拼的（和树一样），
    // 实心圆环看着像甜甜圈，已经拿掉了
    // 爱心底下的光柱 + 底环：只在爱心模式显示（参考视频里爱心底下那道光和椭圆环）
    loveColumn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 5.2, 16, 1, true),
        new THREE.MeshBasicMaterial({
            map: createBeamTexture(), transparent: true, opacity: 0.85,
            blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
        })
    );
    loveColumn.position.set(0, -9.8, 0);
    loveColumn.visible = false;
    mainGroup.add(loveColumn);
    loveRing = new THREE.Mesh(
        new THREE.TorusGeometry(8, 0.3, 10, 64),
        new THREE.MeshBasicMaterial({ color: 0xffd966, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    loveRing.rotation.x = Math.PI / 2;
    loveRing.position.set(0, -12.4, 0);
    loveRing.visible = false;
    mainGroup.add(loveRing);
    goldMaterial = mat.gold;
    starGoldMaterial = mat.starGold;
}

/** 按权重把 total 个名额分配给各种装饰物。 */
function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);

    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }

    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // 粒子散开后会远超初始包围球，交给 GPU 画就好，不值得每帧重算
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

/**
 * 让星星始终正对镜头。
 *
 * 星星是一个沿 Z 轴挤出的扁平五角星，而整棵树是持续自转的 —— 每转过 72°
 * 就会看到它的侧面，变成一块没有形状的金片。做成 billboard 之后，
 * 无论树怎么转、用户怎么拖动视角，星星都保持完整的五角形。
 */
export function updateStar() {
    // 代码秀期间光星代替普通星星，同样正对镜头、带呼吸脉动
    if (showStar && showStar.visible) {
        showStar.lookAt(camera.position);
        const pulse = Math.sin(clock.elapsedTime * 1.8);
        showStar.userData.starMat.emissiveIntensity = 1.0 + 0.3 * pulse;
        showStar.userData.haloMat.opacity = 0.7 + 0.15 * pulse;
        // 柔光芒跟着一起呼吸
        if (showStar.userData.flareMat) {
            showStar.userData.flareMat.opacity = 0.7 + 0.25 * pulse;
        }
        return;
    }

    if (!star) return;

    star.lookAt(camera.position);

    // 轻微的明暗呼吸，让树顶不至于死板
    const pulse = Math.sin(clock.elapsedTime * 1.6);
    star.userData.starMat.emissiveIntensity = 1.0 + 0.35 * pulse;
    if (star.userData.haloMat) star.userData.haloMat.opacity = 0.5 + 0.12 * pulse;
    if (star.userData.flareMat) star.userData.flareMat.opacity = 0.45 + 0.15 * pulse;
}

/** 代码秀开场：普通树顶星星先藏起来，等星星飞到顶再出现。 */
export function setStarVisible(v) {
    if (star) star.visible = v;
}

/**
 * 树顶五角星（★，用户 2026-12-06 电话定：树顶用五角，重新设计得更好看）：
 * 三层叠加——外层大五角星（金色、带倒角）+ 中层亮金五角星（提亮中心，
 * 远看像由深金向亮金渐变）+ 内层近白亮芯；外加柔光晕和锥形渐隐的柔光芒
 * （横向更长）。整个 group 做 billboard，正对镜头。
 * 注意：五角只用在树顶星；树身粒子是四角 ✦（createStarSparkleTexture），
 * 飞行的星星也是四角 ✦（custom.js growSpiral），都别跟着改。
 */
function createStar() {
    const group = new THREE.Group();

    // 经典五角星：内径 ≈ 外径 × 0.382（黄金比例），尖角最挺；
    // 外角尖用圆弧收一下，别那么扎眼，内角保持尖锐，星形才挺
    const makeStar5Shape = (outer, inner) => {
        const shape = new THREE.Shape();
        const pts = [];
        for (let i = 0; i < 10; i++) {
            const angle = (i * Math.PI) / 5 + Math.PI / 2;
            const r = i % 2 === 0 ? outer : inner;
            pts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
        }
        const round = 0.16; // 尖角处向内收的比例
        for (let i = 0; i < 10; i++) {
            const [x, y] = pts[i];
            const [px, py] = pts[(i + 9) % 10];
            const [nx, ny] = pts[(i + 1) % 10];
            if (i % 2 === 0) {
                const bx = px + (x - px) * (1 - round), by = py + (y - py) * (1 - round);
                const ax = x + (nx - x) * round, ay = y + (ny - y) * round;
                if (i === 0) shape.moveTo(bx, by);
                else shape.lineTo(bx, by);
                shape.quadraticCurveTo(x, y, ax, ay);
            } else {
                if (i === 0) shape.moveTo(x, y);
                else shape.lineTo(x, y);
            }
        }
        shape.closePath();
        return shape;
    };

    // 外层大星（五角，金色）
    const outerGeo = new THREE.ExtrudeGeometry(makeStar5Shape(1.5, 0.57), {
        depth: 0.4,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.1,
        bevelSegments: 2,
    });
    outerGeo.center();
    const starMat = new THREE.MeshStandardMaterial({
        color: 0xffd27a,
        emissive: 0xff9d00, emissiveIntensity: 1.0,
        metalness: 1.0, roughness: 0.15,
    });
    group.add(new THREE.Mesh(outerGeo, starMat));

    // 中层亮金五角星（贴在前面，中心提亮，远看像深金向亮金的渐变）
    const midGeo = new THREE.ExtrudeGeometry(makeStar5Shape(1.05, 0.40), {
        depth: 0.15,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 1,
    });
    midGeo.center();
    const midMesh = new THREE.Mesh(midGeo, new THREE.MeshBasicMaterial({ color: 0xffe6a3 }));
    midMesh.position.z = 0.26;
    group.add(midMesh);

    // 内层亮芯（五角，近白色，贴在最前面）
    const innerGeo = new THREE.ExtrudeGeometry(makeStar5Shape(0.6, 0.23), {
        depth: 0.15,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 1,
    });
    innerGeo.center();
    const innerMesh = new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({ color: 0xfffbe8 }));
    innerMesh.position.z = 0.42;
    group.add(innerMesh);

    // 柔光晕
    const haloMat = new THREE.SpriteMaterial({
        map: createGlowTexture(),
        color: 0xffcc55, transparent: true, opacity: 0.5,
        blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(6);
    group.add(halo);

    // 柔光芒：锥形渐隐的星芒贴图，不再用两条等宽硬直线（看着像十字架）
    const flareMat = new THREE.MeshBasicMaterial({
        map: createSoftFlareTexture(), color: 0xfff6cc, transparent: true, opacity: 0.55,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
    });
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 8.5), flareMat);
    group.add(flare);

    group.userData.starMat = starMat;
    group.userData.haloMat = haloMat;
    group.userData.flareMat = flareMat;
    group.position.set(0, CONFIG.particles.treeHeight / 2 + 1.2, 0);
    return group;
}

let wreathBow = null; // 花环顶上的大红蝴蝶结，只在花环模式显示
let wreathBase = null; // 花环底环：深绿松针底托，只在花环模式显示
let loveColumn = null; // 爱心底下的光柱，只在爱心模式显示
let loveRing = null; // 爱心底下的椭圆光环，只在爱心模式显示

/** 花环顶上的大红蝴蝶结：两个扁球当蝴蝶结耳 + 金球当结 + 两条细盒当飘带。 */
function createWreathBow() {
    const group = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: 0xe02030, emissive: 0x660000, emissiveIntensity: 0.6, metalness: 0.2, roughness: 0.35 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffd966, emissive: 0x664400, emissiveIntensity: 0.5, metalness: 0.8, roughness: 0.3 });
    const loopGeo = new THREE.SphereGeometry(1.5, 24, 16);
    // 两只耳张开一点，像真蝴蝶结那样斜着；耳要够大，顶在花环上才看得清
    const left = new THREE.Mesh(loopGeo, red);
    left.scale.set(3.0, 1.8, 0.8);
    left.position.set(-3.4, 1.0, 0);
    left.rotation.z = 0.42;
    const right = new THREE.Mesh(loopGeo, red);
    right.scale.set(3.0, 1.8, 0.8);
    right.position.set(3.4, 1.0, 0);
    right.rotation.z = -0.42;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(1.4, 20, 14), gold);
    knot.scale.set(1, 0.85, 0.6);
    // 两条飘带垂下来，搭在花环上
    const tailGeo = new THREE.BoxGeometry(1.1, 4.6, 0.15);
    const tailL = new THREE.Mesh(tailGeo, red);
    tailL.position.set(-1.6, -3.0, 0);
    tailL.rotation.z = 0.28;
    const tailR = new THREE.Mesh(tailGeo, red);
    tailR.position.set(1.6, -3.0, 0);
    tailR.rotation.z = -0.28;
    group.add(left, right, knot, tailL, tailR);
    group.position.set(0, 15.0, 1.5);
    group.visible = false;
    return group;
}

/** 花环模式才显示顶上的大红蝴蝶结，其他模式藏起来。 */
export function setWreathBowVisible(v) {
    if (wreathBow) wreathBow.visible = v;
}

/** 爱心光柱用的竖向渐变纹理：上亮下暗，底端渐隐。 */
function createBeamTexture() {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 128;
    const ctx = c.getContext('2d');
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, 'rgba(255, 240, 200, 1)');
    g.addColorStop(0.5, 'rgba(255, 220, 150, 0.45)');
    g.addColorStop(1, 'rgba(255, 220, 150, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 16, 128);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/** 花环模式才显示深绿松针底托，其他模式藏起来。 */
export function setWreathBaseVisible(v) {
    if (wreathBase) wreathBase.visible = v;
}

/** 爱心模式才显示底下的光柱和底环，其他模式藏起来。 */
export function setLoveDecorVisible(v) {
    if (loveColumn) loveColumn.visible = v;
    if (loveRing) loveRing.visible = v;
}

/** 螺旋光带粒子淡入淡出：开关关掉或代码秀进行中时淡出，平时淡入。 */
export function updateSpiralOpacity(target, dt) {
    if (!spiralMaterial) return;
    spiralMaterial.opacity += (target - spiralMaterial.opacity) * Math.min(1, dt * 2);
}

/** 主题换色：螺旋光带粒子跟着主题的 dust 色走。 */
export function setSpiralColor(c) {
    if (spiralMaterial) spiralMaterial.color.set(c);
}

/** 悬浮的金色尘埃，只在「散开」状态下可见。 */
export function createDust() {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.09, 0);
    const material = new THREE.MeshBasicMaterial({ color: 0xffeebb, transparent: true, opacity: 1.0 });
    dustMaterial = material;
    const instanced = makeInstancedMesh(geometry, material, count);
    dustMesh = instanced;
    dustFull = count;

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.5 + Math.random());
        particleSystem.push(new Particle(holder, 'DUST', true, { mesh: instanced, index: i }));
    }
}

/**
 * 设置面板：树密度（0.4–1）。InstancedMesh 的 count 可以直接改小，
 * 排在后面的实例不画出来，粒子本身不动，滑杆随时能调回来。
 */
export function setOrnamentDensity(f) {
    for (const { mesh, full } of ornamentMeshes) {
        mesh.count = Math.max(1, Math.floor(full * f));
    }
}

/** 设置面板：金尘数量（0.3–1），原理同上。 */
export function setDustCount(f) {
    if (dustMesh) dustMesh.count = Math.max(1, Math.floor(dustFull * f));
}

/** 设置面板：星云亮度（0.5–1.5），金尘颜色整体乘个系数，亮过 1 靠 Bloom 溢出。 */
export function setNebulaBrightness(f) {
    if (!dustMaterial) return;
    if (!dustBase) dustBase = new THREE.Color(0xffeebb);
    dustMaterial.color.copy(dustBase).multiplyScalar(f);
}

/** 设置面板：节日挂饰显示 / 隐藏（螺旋光带不算挂饰，不受这个开关影响）。 */
export function setOrnamentsVisible(v) {
    for (const { mesh } of ornamentMeshes) {
        if (mesh === spiralMeshRef) continue;
        mesh.visible = v;
    }
}

/**
 * 接单定制：按主题重着色（金色 / 粉色 / 蓝色 / 冰雪）。
 * 只改金色装饰物、树顶星星和金尘；红色彩球、拐杖糖保持原色。
 * t: { gold, goldEmissive, star, starEmissive, dust }
 */
export function applyTreeTheme(t) {
    if (goldMaterial) {
        goldMaterial.color.set(t.gold);
        goldMaterial.emissive.set(t.goldEmissive);
    }
    if (starGoldMaterial) starGoldMaterial.color.set(t.gold);
    if (star) {
        star.userData.starMat.color.set(t.star);
        star.userData.starMat.emissive.set(t.starEmissive);
        if (star.userData.haloMat) star.userData.haloMat.color.set(t.star);
    }
    if (dustMaterial) {
        dustMaterial.color.set(t.dust);
        if (!dustBase) dustBase = new THREE.Color(t.dust);
        else dustBase.set(t.dust);
    }
}

/** 代码秀：把树顶星星换成一颗更大的银白光星（五角星+柔光晕+柔光芒）。 */
export function swapStarToGlowStar() {
    if (!star) return;
    if (!showStar) {
        showStar = createShowStar();
        mainGroup.add(showStar);
    }
    star.visible = false;
    showStar.visible = true;
}

/** 代码秀顶端爆开时用：拿到光星 group，做一下放大闪的动画。 */
export function getShowStar() {
    return showStar;
}

/** 代码秀结束：光星换回普通星星。 */
export function restoreStar() {
    if (showStar) showStar.visible = false;
    if (star) star.visible = true;
}

/**
 * 银白光星：五角星挤出 + 银白自发光 + 一圈 additive 柔光晕 + 锥形渐隐的柔光芒。
 * 颜色照着螺旋星树视频里那颗银白星星（星体银白、横向光线很长、一直带着
 * 呼吸脉动）；形状按用户电话定的树顶五角 ★。飞行的星星仍是四角 ✦
 * （custom.js growSpiral），到顶爆开才换成这颗五角光星。
 * 星星和光晕装在同一个 group 里，挂在 mainGroup 上跟树一起转/散开聚拢；
 * updateStar() 每帧让它正对镜头，精灵光晕本身就永远朝向镜头。
 */
function createShowStar() {
    const group = new THREE.Group();

    // 经典五角星：内径 ≈ 外径 × 0.382（黄金比例）；外角尖用圆弧收一下，别那么扎眼
    const shape = new THREE.Shape();
    const points = 5;
    const outerRadius = 1.6;
    const innerRadius = 0.61;
    const spts = [];
    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? outerRadius : innerRadius;
        spts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
    }
    const sround = 0.16;
    for (let i = 0; i < points * 2; i++) {
        const [x, y] = spts[i];
        const [px, py] = spts[(i + 9) % 10];
        const [nx, ny] = spts[(i + 1) % 10];
        if (i % 2 === 0) {
            const bx = px + (x - px) * (1 - sround), by = py + (y - py) * (1 - sround);
            const ax = x + (nx - x) * sround, ay = y + (ny - y) * sround;
            if (i === 0) shape.moveTo(bx, by);
            else shape.lineTo(bx, by);
            shape.quadraticCurveTo(x, y, ax, ay);
        } else {
            if (i === 0) shape.moveTo(x, y);
            else shape.lineTo(x, y);
        }
    }
    shape.closePath();

    const geometry = new THREE.ExtrudeGeometry(shape, {
        depth: 0.35,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.12,
        bevelSegments: 2,
    });
    geometry.center();

    const starMat = new THREE.MeshStandardMaterial({
        color: 0xfff0f5,
        emissive: 0xff9ec4, emissiveIntensity: 1.0,
        metalness: 1.0, roughness: 0,
    });
    group.add(new THREE.Mesh(geometry, starMat));

    // 内层亮芯（五角，近白，贴在前面，和常驻顶星同一层叠做法）
    const innerShape = new THREE.Shape();
    for (let i = 0; i < points * 2; i++) {
        const angle = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? 0.95 : 0.36;
        const x = Math.cos(angle) * r;
        const y = Math.sin(angle) * r;
        if (i === 0) innerShape.moveTo(x, y);
        else innerShape.lineTo(x, y);
    }
    innerShape.closePath();
    const innerGeo = new THREE.ExtrudeGeometry(innerShape, {
        depth: 0.15,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 1,
    });
    innerGeo.center();
    const innerMesh = new THREE.Mesh(innerGeo, new THREE.MeshBasicMaterial({ color: 0xffe3ee }));
    innerMesh.position.z = 0.28;
    group.add(innerMesh);

    // 柔光晕：径向渐变精灵，additive 混合，看起来是光不是色块
    const haloMat = new THREE.SpriteMaterial({
        map: createGlowTexture(),
        color: 0xffd7e8, transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.setScalar(8);
    group.add(halo);

    // 柔光芒：锥形渐隐的星芒贴图，不再用两条等宽硬直线（看着像十字架）
    const flareMat = new THREE.MeshBasicMaterial({
        map: createSoftFlareTexture(), color: 0xffc7dd, transparent: true, opacity: 0.65,
        blending: THREE.AdditiveBlending, depthWrite: false,
        side: THREE.DoubleSide, fog: false,
    });
    const flare = new THREE.Mesh(new THREE.PlaneGeometry(11, 11), flareMat);
    group.add(flare);

    group.userData.starMat = starMat;
    group.userData.haloMat = haloMat;
    group.userData.flareMat = flareMat;
    group.position.set(0, CONFIG.particles.treeHeight / 2 + 1.2, 0);
    group.visible = false;
    return group;
}

/** 径向渐变光晕纹理：中性白，颜色由使用它的材质 tint 定（金星晕金、白星晕白）。 */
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

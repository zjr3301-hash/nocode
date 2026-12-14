/**
 * 单个粒子的行为：在「树形」「散开」「聚焦」三种目标位置之间插值。
 */
import * as THREE from 'three';
import { CONFIG, TUNING } from './config.js';
import { camera, mainGroup, clock } from './scene.js';
import { damp } from './utils.js';

/**
 * 复用的临时对象。
 * 原来的实现每个粒子每帧都 `new THREE.Vector3(s,s,s)`，FOCUS 模式下还要再
 * `new THREE.Matrix4().invert()` —— 3500 个粒子 × 60fps 就是每秒二十多万个
 * 一次性对象，GC 压力全浪费在这上面了。
 */
const _tmpScale = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _invMatrix = new THREE.Matrix4();

/** FOCUS 模式下被选中照片飞到的位置（世界坐标）。 */
const FOCUS_WORLD_POS = new THREE.Vector3(0, 2, 35);

/** 螺旋圈数（视频约 5 圈）：光带粒子和代码秀的飞行星星共用同一条螺旋线。 */
export const SPIRAL_TURNS = 5;

/** 螺旋线上参数 t（0=树底，1=树顶）对应的点。 */
export function spiralPoint(t, turns = SPIRAL_TURNS) {
    const y = -12 + t * 24;
    const r = Math.max(CONFIG.particles.treeRadius * (1 - t), 0.5) + 1.3;
    const a = t * turns * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
}

export const particleSystem = [];

/** 代码秀生长动画：active 时粒子按高度从下往上依次显现，k = 0..1。 */
export const GROWTH = { active: false, k: 1 };

/** 所有 InstancedMesh，每帧统一置一次 needsUpdate。 */
export const instancedMeshes = [];

export function registerInstancedMesh(mesh) {
    instancedMeshes.push(mesh);
    return mesh;
}

export class Particle {
    /**
     * @param {THREE.Object3D} mesh
     *   照片是真正在场景图里的 Group；装饰物和金尘则是**游离的 Object3D**
     *   —— 它不进场景图，只当一个持久的变换容器（位置 / 旋转 / 缩放），
     *   每帧把合成好的矩阵写进对应 InstancedMesh 的第 index 个实例。
     *   这样 3500 个粒子从 3500 次 draw call 压缩到 6 次。
     * @param {{mesh: THREE.InstancedMesh, index: number} | null} instanced
     */
    constructor(mesh, type, isDust = false, instanced = null) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.instanced = instanced;

        this.posTree = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        this.posStars = new THREE.Vector3();
        this.posHeart = new THREE.Vector3();
        this.posWreath = new THREE.Vector3();
        this.baseScale = mesh.scale.x;

        const speedMult = type === 'PHOTO' ? 0.3 : 2.0;
        this.spinSpeed = new THREE.Vector3(
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult
        );

        this.calculatePositions();
    }

    calculatePositions() {
        this.randomizeScatterPosition(this.isDust ? 12 : 8, this.isDust ? 20 : 12);

        // 漫天星光模式：更宽的星野，铺满整个画面
        const rStars = 14 + Math.random() * 16;
        const thetaS = Math.random() * Math.PI * 2;
        const phiS = Math.acos(2 * Math.random() - 1);
        this.posStars.set(
            rStars * Math.sin(phiS) * Math.cos(thetaS),
            rStars * Math.sin(phiS) * Math.sin(thetaS),
            rStars * Math.cos(phiS)
        );

        // 爱心模式：经典心形参数曲线，铺在 XY 平面上，z 只给一点厚度
        // 照片挂在轮廓上（参考视频里照片排成一圈），其他粒子填满爱心内部
        const t = Math.random() * Math.PI * 2;
        const hx = 16 * Math.pow(Math.sin(t), 3);
        const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
        const bx = hx * 0.72, by = hy * 0.72 + 5;
        if (this.type === 'PHOTO' || Math.random() < 0.35) {
            // 照片 + 三成粒子留在轮廓上，描出爱心的边
            this.posHeart.set(bx, by, (Math.random() - 0.5) * 3);
        } else {
            // 其余填满爱心内部：从中心向轮廓点插值，sqrt 让面积分布均匀
            const f = Math.sqrt(Math.random());
            this.posHeart.set(bx * f, 5 + (by - 5) * f, (Math.random() - 0.5) * 3);
        }

        // 花环模式：粒子排成一圈，铺在 XY 平面上，正对镜头，顶上留给大红蝴蝶结
        // 环带放宽到 ±3.5，底下有深绿底托托着，粒子是上面的松针和装饰
        const wAngle = Math.random() * Math.PI * 2;
        const wR = 13 + (Math.random() - 0.5) * 7;
        this.posWreath.set(Math.cos(wAngle) * wR, Math.sin(wAngle) * wR + 1, (Math.random() - 0.5) * 5);

        if (this.type === 'SPIRAL') {
            // 螺旋光带粒子：沿绕树的螺旋线排布，本身就是一圈圈的光环
            this.posTree.copy(spiralPoint(Math.random(), SPIRAL_TURNS));
            return;
        }

        if (this.type === 'PHOTO') {
            // 照片的树形位置由 photos.js 的 updatePhotoLayout() 统一排布
            this.posTree.set(0, 0, 0);
            return;
        }

        const h = CONFIG.particles.treeHeight;
        let th = Math.pow(Math.random(), 0.8);
        const y = th * h - h / 2;

        const rMax = Math.max(CONFIG.particles.treeRadius * (1.0 - th), 0.5);
        const angle = th * 50 * Math.PI + Math.random() * Math.PI;
        const r = rMax * (0.85 + Math.random() * 0.25);

        this.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    /** 在一个球壳里均匀取点，作为散开时的位置。 */
    randomizeScatterPosition(minR, spread) {
        const r = minR + Math.random() * spread;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        this.posScatter.set(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.sin(phi) * Math.sin(theta),
            r * Math.cos(phi)
        );
    }

    update(dt, mode, focusTargetMesh) {
        const isFocused = mode === 'FOCUS' && this.mesh === focusTargetMesh;

        let target;
        if (isFocused) {
            // 把世界坐标换算回 mainGroup 的局部坐标，这样树怎么转照片都停在镜头前
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            target = _tmpTarget.copy(FOCUS_WORLD_POS).applyMatrix4(_invMatrix);
        } else if (mode === 'SCATTER' || mode === 'FOCUS') {
            target = this.posScatter;
        } else if (mode === 'STARS') {
            target = this.posStars;
        } else if (mode === 'LOVE') {
            target = this.posHeart;
        } else if (mode === 'WREATH') {
            target = this.posWreath;
        } else {
            target = this.posTree;
        }

        this.mesh.position.lerp(target, damp(isFocused ? 5.0 : 2.0, dt));

        if (mode === 'SCATTER' || mode === 'STARS') {
            this.mesh.rotation.x += this.spinSpeed.x * dt;
            this.mesh.rotation.y += this.spinSpeed.y * dt;
            this.mesh.rotation.z += this.spinSpeed.z * dt;
        } else if (mode === 'TREE' || mode === 'LOVE') {
            if (this.type === 'PHOTO') {
                this.mesh.lookAt(0, this.mesh.position.y, 0);
                this.mesh.rotateY(Math.PI);
            } else {
                const k = damp(1.0, dt);
                this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, 0, k);
                this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, k);
                this.mesh.rotation.y += 0.5 * dt;
            }
        }

        if (isFocused) this.mesh.lookAt(camera.position);

        // 代码秀生长动画：没长到的高度先缩到 0（树从下往上长出来）
        let grow = 1;
        if (GROWTH.active) {
            const h = CONFIG.particles.treeHeight;
            const hf = THREE.MathUtils.clamp((this.posTree.y + h / 2) / h, 0, 1);
            grow = hf <= GROWTH.k ? 1 : 0;
        }
        this.mesh.scale.lerp(_tmpScale.setScalar(this.targetScale(mode, isFocused) * grow), damp(4, dt));

        if (this.instanced) {
            this.mesh.updateMatrix();
            this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
        }
    }

    targetScale(mode, isFocused) {
        if (this.isDust) {
            // 散开时最亮；聚成树 / 爱心时留一半，围着造型当星光点缀
            if (mode === 'TREE' || mode === 'LOVE') return this.baseScale * 0.45;
            return this.baseScale * (0.8 + 0.4 * TUNING.twinkle * Math.sin(clock.elapsedTime * 4 + this.mesh.id));
        }
        if ((mode === 'SCATTER' || mode === 'STARS') && this.type === 'PHOTO') return this.baseScale * 2.5;
        if (mode === 'FOCUS') return isFocused ? 4.5 : this.baseScale * 0.8;
        // 花环模式：绿星星放大一倍当松针，环才够茂盛；底托已经拿掉了，别再提
        if (mode === 'WREATH' && this.type !== 'PHOTO') {
            if (this.type === 'STAR_SPARKLE_GREEN' || this.type === 'STAR_SPARKLE_DEEPGREEN') return this.baseScale * 2.0;
            return this.baseScale * 1.3;
        }
        return this.baseScale;
    }
}

/** 每帧更新全部粒子，最后统一提交实例矩阵。 */
export function updateParticles(dt, mode, focusTarget) {
    for (const p of particleSystem) p.update(dt, mode, focusTarget);
    for (const m of instancedMeshes) m.instanceMatrix.needsUpdate = true;
}

/**
 * 张手散开的爆发：先把所有散开位置重抽到一个很宽的壳层（铺满整个画面），
 * 1.5 秒后再收回正常星野。只重抽位置，不碰粒子本身。
 */
export function burstScatter() {
    for (const p of particleSystem) p.randomizeScatterPosition(18, 20);
}

/** 爆发后收回正常散开范围。 */
export function calmScatter() {
    for (const p of particleSystem) p.randomizeScatterPosition(p.isDust ? 12 : 8, p.isDust ? 20 : 12);
}

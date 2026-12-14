/**
 * 飘雪。挂在 scene 而非 mainGroup 上，所以树旋转时雪不会跟着转。
 *
 * 分近 / 中 / 远三层（金树视频里雪花就是近大远小）：
 * 近层少而大、软、慢（在镜头和树之间飘）；中层是原来的主力；
 * 远层小而密、快。三层总数和原来一档的数量一样，不多花性能。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, clock } from './scene.js';
import { createSnowflakeTexture } from './utils.js';

const RESET_BELOW = -30;
const RESET_TO = 30;

const LAYERS = [
    // 近：大、软、慢，z 靠近镜头
    { frac: 0.08, size: 1.5, opacity: 0.5, speed: [3, 6], sway: [0.3, 0.8], area: { x: 120, y: 60, z: 30 }, zOff: 20 },
    // 中：原来的主力层
    { frac: 0.62, size: 0.4, opacity: 0.8, speed: [6, 14], sway: [0.1, 0.5], area: { x: 100, y: 60, z: 60 }, zOff: 0 },
    // 远：小、密、快，z 靠后
    { frac: 0.30, size: 0.18, opacity: 0.7, speed: [8, 18], sway: [0.05, 0.2], area: { x: 100, y: 60, z: 60 }, zOff: -20 },
];

let snowLayers = null;

export function createSnow() {
    const total = CONFIG.particles.snowCount;
    const snowTex = createSnowflakeTexture();
    snowLayers = [];

    for (const layer of LAYERS) {
        const count = Math.round(total * layer.frac);
        const positions = new Float32Array(count * 3);
        const fallSpeeds = new Float32Array(count);
        const swayAmounts = new Float32Array(count);

        for (let i = 0; i < count; i++) {
            positions[i * 3] = THREE.MathUtils.randFloatSpread(layer.area.x);
            positions[i * 3 + 1] = THREE.MathUtils.randFloatSpread(layer.area.y);
            positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(layer.area.z) + layer.zOff;

            fallSpeeds[i] = layer.speed[0] + Math.random() * (layer.speed[1] - layer.speed[0]);
            swayAmounts[i] = layer.sway[0] + Math.random() * (layer.sway[1] - layer.sway[0]);
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const material = new THREE.PointsMaterial({
            color: 0xffffff,
            size: layer.size,
            map: snowTex,
            transparent: true,
            opacity: layer.opacity,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        scene.add(points);
        snowLayers.push({ points, count, fallSpeeds, swayAmounts, area: layer.area, zOff: layer.zOff });
    }
}

export function updateSnow(dt) {
    if (!snowLayers) return;
    const t = clock.elapsedTime;

    for (const layer of snowLayers) {
        const positions = layer.points.geometry.attributes.position.array;
        for (let i = 0; i < layer.count; i++) {
            // 乘 dt：原实现每帧固定位移，144Hz 屏幕上雪会下得比 60Hz 快一倍多
            positions[i * 3 + 1] -= layer.fallSpeeds[i] * dt;
            positions[i * 3] += Math.sin(t * 2 + i) * layer.swayAmounts[i] * dt;

            if (positions[i * 3 + 1] < RESET_BELOW) {
                positions[i * 3] = THREE.MathUtils.randFloatSpread(layer.area.x);
                positions[i * 3 + 1] = RESET_TO;
                positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(layer.area.z) + layer.zOff;
            }
        }
        layer.points.geometry.attributes.position.needsUpdate = true;
    }
}

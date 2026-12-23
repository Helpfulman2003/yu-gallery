import * as THREE from 'three';
import vertexShader from './shaders/egg.vert?raw';
import fragmentShader from './shaders/egg.frag?raw';

export const DEFAULT_EGG_PARAMS = {
  size: 640,
  // Bản gốc trong sketch-threejs đặt [80, 0, 0] để né chữ bên trái.
  // Ở đây để [0, 0, 0] cho nằm chính giữa; đổi lại nếu muốn giống hệt bố cục gốc.
  position: [0, 0, 0],
  noiseRange: null, // null = ngẫu nhiên (Math.random() * 3)
  speed: 0.08,
  circleOutStepMin: 0.1,
  circleOutStepMax: 1.0,
  circleInStepMin: 0.0,
  circleInStepMax: 0.3,
  noisePosition: 0.8,
  noiseSize: 0.5,
};

export default class Egg {
  constructor(options = {}) {
    const params = { ...DEFAULT_EGG_PARAMS, ...options };

    this.uniforms = {
      time: { value: 0 },
      noiseRange: {
        value: params.noiseRange ?? Math.random() * 3,
      },
      speed: { value: params.speed },
      circleOutStepMin: { value: params.circleOutStepMin },
      circleOutStepMax: { value: params.circleOutStepMax },
      circleInStepMin: { value: params.circleInStepMin },
      circleInStepMax: { value: params.circleInStepMax },
      noisePosition: { value: params.noisePosition },
      noiseSize: { value: params.noiseSize },
    };

    this.obj = this.createObj(params.size, params.position);
  }

  createObj(size, position) {
    const geometry = new THREE.PlaneGeometry(size, size);
    const material = new THREE.RawShaderMaterial({
      uniforms: this.uniforms,
      vertexShader,
      fragmentShader,
      transparent: true,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(position[0], position[1], position[2]);
    return mesh;
  }

  updateParams(params = {}) {
    for (const [key, value] of Object.entries(params)) {
      if (this.uniforms[key] !== undefined) {
        this.uniforms[key].value = value;
      }
    }
  }

  reset(randomizeNoise = false) {
    this.uniforms.time.value = 0;
    if (randomizeNoise) {
      this.uniforms.noiseRange.value = Math.random() * 3;
    }
  }

  render(deltaTime) {
    if (!this.obj.visible) return;
    this.uniforms.time.value += deltaTime;
  }

  dispose() {
    this.obj.geometry.dispose();
    this.obj.material.dispose();
  }
}

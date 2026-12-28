// What a player sees while aiming: a ring around the ball, a beam for direction and strength, and the strength on the page.
// The beam says nothing about where the ball ends up. It is always straight, also across walls.
import * as THREE from "./three.module.js";

const RADIUS = 0.2;
const QUARTERS = 4;
const START = 0.5; // From the middle of the ball, at the edge of the ring
const SHORTEST = 0.3; // Without any power it still points somewhere.
const LONGEST = 5.5;
const GAP = 0.07;
const CHIP = Math.atan(0.5 / 0.62); // How steeply a chip leaves
const STOPS = ["#7ee08a", "#ffd04d", "#ff8a3c", "#ff4a3d"].map((color) => new THREE.Color(color));

const reach = (power) => SHORTEST + power * (LONGEST - SHORTEST);
const halfWidth = (along) => 0.15 - (along / LONGEST) * 0.06;

function flat(geometry) {
  const material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.renderOrder = 4; // The balls come after it.
  mesh.frustumCulled = false;
  return mesh;
}

export class Aim {
  constructor(scene, meter) {
    this.ring = flat(new THREE.RingGeometry(0.33, 0.55, 48).rotateX(-Math.PI / 2));
    // One piece for each quarter of the power
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(QUARTERS * 12), 3).setUsage(THREE.DynamicDrawUsage));
    geometry.setIndex(Array.from({ length: QUARTERS }, (_, i) => [0, 1, 2, 2, 1, 3].map((n) => i * 4 + n)).flat());
    this.beam = flat(geometry);
    this.beam.position.x = START;
    this.group = new THREE.Group();
    this.group.add(this.ring, this.beam);
    scene.add(this.group);

    this.meter = meter;
    this.fill = meter.querySelector("i");
    this.number = meter.querySelector("output");
    this.hide();
  }

  hide() {
    this.group.visible = false;
    this.meter.hidden = true;
  }

  show(position, angle, power = 0, chip = false) {
    this.group.visible = true;
    this.group.position.set(position.x, position.y - RADIUS + 0.05, position.z);
    this.group.rotation.y = -angle;
    this.beam.rotation.z = chip ? CHIP : 0;
    this.beam.scale.x = chip ? 0.45 : 1; // Pointing up it would leave the screen.

    const corners = this.beam.geometry.attributes.position;
    for (let i = 0; i < QUARTERS; i++) {
      const from = i ? reach(i / QUARTERS) + GAP : 0;
      const to = Math.max(from, Math.min(reach(power), reach((i + 1) / QUARTERS)));
      [from, from, to, to].forEach((x, n) => corners.setXYZ(i * 4 + n, x, 0, x === to && to === from ? 0 : halfWidth(x) * (n % 2 ? 1 : -1)));
    }
    corners.needsUpdate = true;

    // From green to red, like the bar on the page
    const at = Math.min(0.999, power) * (STOPS.length - 1);
    const color = this.beam.material.color.copy(STOPS[Math.floor(at)]).lerp(STOPS[Math.floor(at) + 1], at % 1);
    this.ring.material.color.copy(color);

    this.meter.hidden = false;
    this.fill.style.clipPath = `inset(0 ${100 - power * 100}% 0 0)`;
    this.number.textContent = `${Math.round(power * 100)}%`;
  }
}

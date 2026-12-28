import { bust, skinOf } from "./character.js";
import { drawing } from "./drawing.js";

// A character on two long legs with big shoes. The legs are moved by hand, so that they can follow the typing speed.

const SHOES = ["#fffdf7", "#ff5f4a", "#ffd04d", "#5aa9ff", "#5fd38a", "#c58bff"];
const HIP = 196;
const THIGH = 42;
const SHIN = 40;

export function runner(avatar, number) {
  const skin = skinOf(avatar);
  const leg = `<g><path fill="none" stroke="${skin}" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M-14-12h22q3 9 20 12 10 2 9 13h-51z" fill="${SHOES[number % SHOES.length]}" stroke="#1b1a1f" stroke-width="4" stroke-linejoin="round"/></g>`;
  // The near leg is drawn over the body's edge, the far one behind it
  const svg = drawing("0 0 200 300", `<g class="far">${leg}</g><g class="body"></g><g class="near">${leg}</g>`);
  const body = svg.querySelector(".body");
  const picture = bust(avatar);
  picture.setAttribute("width", 200);
  picture.setAttribute("height", 200);
  body.append(picture);
  const legs = [...svg.querySelectorAll(".far > g, .near > g")].map((g, i) => ({ line: g.firstElementChild, shoe: g.lastElementChild, x: i ? 82 : 118 }));

  let step = number; // Not all in step with each other
  let effort = 0; // From 0, standing, to 1, sprinting
  const pose = () => {
    const bounce = Math.abs(Math.sin(step)) * 9 * effort;
    body.setAttribute("transform", `translate(0 ${-bounce}) rotate(${7 * effort} 100 190)`);
    legs.forEach(({ line, shoe, x }, i) => {
      const swing = step + i * Math.PI;
      const thigh = Math.sin(swing) * 0.95 * effort;
      // The knee bends while the leg comes forward
      const shin = thigh - (0.15 + Math.max(0, Math.cos(swing)) * 1.5) * effort;
      const [kx, ky] = [x + Math.sin(thigh) * THIGH, HIP - bounce + Math.cos(thigh) * THIGH];
      const [fx, fy] = [kx + Math.sin(shin) * SHIN, ky + Math.cos(shin) * SHIN];
      line.setAttribute("d", `M${x} ${HIP - 14 - bounce}L${x} ${HIP - bounce}L${kx} ${ky}L${fx} ${fy}`);
      shoe.setAttribute("transform", `translate(${fx} ${fy}) rotate(${(-shin * 180) / Math.PI})`);
    });
  };
  pose();
  return {
    svg,
    /** Moves the legs for `seconds` at a speed in characters per second. */
    move(seconds, speed) {
      const wanted = speed > 0.3 ? Math.min(1, 0.45 + speed / 14) : 0;
      if (!wanted && effort < 0.01) return;
      effort += (wanted - effort) * Math.min(1, seconds * 7);
      if (effort < 0.01) effort = 0;
      step += seconds * (4 + Math.min(speed, 16) * 1.3);
      pose();
    },
  };
}

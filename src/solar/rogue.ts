/** A wandering brown dwarf that falls through the system. Only the Sun pulls on it. */
import type { Vec3 } from "../physics/kerr";

/** The Sun's gravity, AU³ per day². */
export const SUN_GM = 0.01720209895 ** 2;
/** Its mass in Suns: about fifty Jupiters, a star that never lit. */
export const ROGUE_MASS = 0.05;

export interface Rogue {
  position: Vec3;
  velocity: Vec3;
}

export function launchRogue(): Rogue {
  const position: Vec3 = [-40, 13, 5];
  const towards: Vec3 = [2, -4, 0];
  const away = towards.map((v, i) => v - position[i]);
  const length = Math.hypot(...away);
  return { position, velocity: away.map((v) => (v / length) * 0.016) as Vec3 };
}

export function advanceRogue(rogue: Rogue, days: number): Rogue {
  let { position, velocity } = rogue;
  const steps = Math.max(1, Math.ceil(days / 2));
  const h = days / steps;
  const kick = (v: Vec3, at: Vec3) => {
    const pull = -SUN_GM / Math.hypot(...at) ** 3;
    return v.map((x, i) => x + at[i] * pull * (h / 2)) as Vec3;
  };
  for (let s = 0; s < steps; s++) {
    velocity = kick(velocity, position);
    position = position.map((x, i) => x + velocity[i] * h) as Vec3;
    velocity = kick(velocity, position);
  }
  return { position, velocity };
}

// A magnetar and its twisted magnetosphere, in stellar radii (12 km), the star at the centre spinning about z.
//
// The field lines are the twisted dipole's, read from a table solved on the CPU, and drawn as ribbons over
// the star and sky (vs_lines). The soft light round them is marched at half size (fs_volume): X-rays
// scattered where electrons resonate with them, and in a giant flare the trapped fireball and the shell of
// light thrown off. X-rays have no colour; rose, gold and violet stand for them.

import { milkyWay, starField } from "../render/sky.wgsl";

struct Scene {
  forward: vec3f,
  phase: f32,
  right: vec3f,
  tilt: f32,
  up: vec3f,
  /** 2GM/(Rc^2). */
  compactness: f32,
  eye: vec3f,
  time: f32,
  view: vec2f,
  resolution: vec2f,
  /** How far the star is lifted off the middle of the screen, as a share of its height. */
  lift: f32,
  volume: f32,
  /** How far the field is twisted, radians, and the radial power that goes with it. */
  twist: f32,
  power: f32,
  /** Radius above the equator where the field resonates with 1 keV X-rays. */
  resonant: f32,
  /** The giant flare as drawn: crust crack, brightness, fireball, and how far the shell has gone. */
  crack: f32,
  glow: f32,
  fireball: f32,
  shell: f32,
  nebula: f32,
}

@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var airMap: texture_2d<f32>;
@group(0) @binding(2) var airSampler: sampler;
/** Along mu = cos(colatitude) from equator to pole: line shape, how far round it has turned, and its lean. */
@group(0) @binding(3) var<storage, read> field: array<vec4f>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;
const ENTRIES: i32 = 64;
const STEPS: i32 = 96;

const MERIDIANS: u32 = 14u;
const SEGMENTS: u32 = 96u;

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

fn noise(p: vec3f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash(i), hash(i + vec3f(1, 0, 0)), u.x), mix(hash(i + vec3f(0, 1, 0)), hash(i + vec3f(1, 1, 0)), u.x), u.y),
    mix(mix(hash(i + vec3f(0, 0, 1)), hash(i + vec3f(1, 0, 1)), u.x), mix(hash(i + vec3f(0, 1, 1)), hash(i + vec3f(1, 1, 1)), u.x), u.y),
    u.z,
  );
}

fn fbm(p: vec3f) -> f32 {
  return noise(p) * 0.53 + noise(p * 2.1 + 5.0) * 0.27 + noise(p * 4.3 + 9.0) * 0.13 + noise(p * 8.7) * 0.07;
}

fn lineAt(mu: f32) -> vec3f {
  let at = clamp(abs(mu), 0.0, 1.0) * f32(ENTRIES - 1);
  let i = min(i32(at), ENTRIES - 2);
  return mix(field[i].xyz, field[i + 1].xyz, at - f32(i));
}

fn spinBy(p: vec3f, angle: f32) -> vec3f {
  let c = cos(angle);
  let s = sin(angle);
  return vec3f(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

/** A point carried into the frame in which the magnetic axis is z, turning with the star. */
fn magnetic(p: vec3f) -> vec3f {
  let q = spinBy(p, -scene.phase);
  let c = cos(scene.tilt);
  let s = sin(scene.tilt);
  return vec3f(c * q.x - s * q.z, q.y, s * q.x + c * q.z);
}

fn fromMagnetic(m: vec3f) -> vec3f {
  let c = cos(scene.tilt);
  let s = sin(scene.tilt);
  return spinBy(vec3f(c * m.x + s * m.z, m.y, -s * m.x + c * m.z), scene.phase);
}

/** How strongly current flows where a line leans this much. */
fn current(lean: f32) -> f32 {
  return clamp(lean * 1.6, 0.0, 1.0);
}

// The sky and the star ------------------------------------------------------------------------------------

const GALAXY: vec3f = vec3f(0.0, 0.868, 0.497);

/** Gas thrown off by the supernova that left the star. */
fn remnant(dir: vec3f) -> vec3f {
  let q = dir * 2.4;
  let warp = vec3f(fbm(q + 1.7), fbm(q + 5.2), fbm(q + 9.1)) - 0.5;
  let ridge = 1.0 - abs(2.0 * fbm(q * 3.4 + warp * 3.0) - 1.0);
  let strands = pow(smoothstep(0.9, 0.995, ridge), 1.5) * (0.4 + 0.6 * fbm(q * 1.5 + 11.0));
  let oxygen = smoothstep(0.45, 0.8, fbm(q * 1.3 + 6.0));
  return vec3f(0.02, 0.012, 0.035) * (0.4 + 1.4 * fbm(q * 0.8 + 2.0)) +
    mix(vec3f(1.0, 0.28, 0.14), vec3f(0.2, 0.75, 0.75), oxygen) * strands * 0.45;
}

fn sky(dir: vec3f, across: vec3f, down: vec3f) -> vec3f {
  var light = milkyWay(dir, GALAXY, fbm(dir * 5.0), fbm(dir * 11.0 + 3.0)) * 0.6 + starField(dir, across, down, GALAXY) * 0.8;
  if (scene.nebula > 0.0) {
    light += remnant(dir) * scene.nebula;
  }
  return light;
}

/** Thin bright lines where a warped noise folds: the seams of the crust. */
fn seams(p: vec3f, sharp: f32) -> f32 {
  let warp = vec3f(noise(p * 1.7), noise(p * 1.7 + 4.0), noise(p * 1.7 + 8.0)) - 0.5;
  return pow(1.0 - abs(2.0 * noise(p + warp * 1.6) - 1.0), sharp);
}

/** The light of the surface. `n` is the point and `emission` the cosine of the angle light leaves at. */
fn surface(n: vec3f, emission: f32) -> vec3f {
  let m = magnetic(n);
  let theta = acos(clamp(abs(m.z), 0.0, 1.0));
  let azimuth = atan2(m.y, m.x);
  let strength = clamp(scene.twist / 1.2, 0.0, 1.0);
  // Where twisted lines land, their currents heat the crust: a patchy ring round each magnetic pole.
  let ring = exp(-pow((theta - 0.46) / 0.14, 2.0));
  let patches = smoothstep(0.35, 0.8, fbm(m * 4.0 + vec3f(0.0, 0.0, scene.time * 0.05)));
  let hot = ring * (0.35 + 1.3 * patches) * (0.25 + 0.75 * strength);
  let pole = exp(-theta * theta / 0.03);

  let grain = 0.75 + 0.5 * fbm(m * 9.0);
  var face = vec3f(0.035, 0.022, 0.085) * grain + vec3f(0.12, 0.07, 0.26) * seams(m * 4.0, 14.0);
  face += vec3f(1.3, 0.28, 0.5) * hot * hot + vec3f(0.9, 0.75, 1.4) * pole * 0.45;

  // A giant flare: the crust gives way along a jagged belt and glows from the cracks.
  if (scene.crack > 0.0) {
    let belt = exp(-pow(m.z / 0.5, 2.0)) * (0.35 + 0.65 * exp(2.0 * (cos(azimuth) - 1.0)));
    let width = mix(40.0, 7.0, scene.crack);
    let split = seams(m * 3.2 + 7.0, width) * belt * scene.crack;
    face += vec3f(3.6, 1.5, 0.35) * split * 2.2 + vec3f(0.5, 0.14, 0.07) * belt * scene.fireball;
  }
  // Only the spike itself turns the whole face white.
  face += vec3f(2.4, 2.2, 2.6) * scene.glow * scene.glow * scene.glow;

  let g = sqrt(max(1.0 - scene.compactness, 0.01));
  let limb = pow(max(emission, 0.0), 0.6);
  let rim = vec3f(0.55, 0.22, 1.0) * pow(1.0 - clamp(emission, 0.0, 1.0), 4.0) * 0.55;
  return (face * limb + rim) * g * g * 1.5;
}

// The soft light ------------------------------------------------------------------------------------------

fn magnetosphere(origin: vec3f, dir: vec3f, farthest: f32, jitter: f32) -> vec4f {
  var light = vec3f(0.0);
  var clear = 1.0;
  var t = 0.0;
  let shellRadius = 1.0 + scene.shell * 55.0;
  let shellLight = sin(PI * clamp(scene.shell, 0.0, 1.0)) * (1.0 - scene.shell);
  for (var i = 0; i < STEPS; i++) {
    let p = origin + dir * t;
    let r = length(p);
    if (t > farthest || r < 1.0 || (r > scene.volume && t > -dot(origin, dir))) {
      break;
    }
    let step = max(0.065 * r, 0.05) * (0.8 + 0.4 * fract(jitter + f32(i) * 0.618034));
    let m = magnetic(p);
    let mu = m.z / r;
    let line = lineAt(mu);
    let flowing = current(line.z);
    let azimuth = atan2(m.y, m.x);

    // X-rays scattered by the current where the field resonates with them. The field is stronger over the
    // poles, so the surface bulges there.
    let res = scene.resonant * pow(1.0 + 3.0 * mu * mu, 0.5 / (2.0 + scene.power));
    let off = (r - res) / (0.24 * res);
    var scatter = 0.0;
    if (abs(off) < 2.5) {
      // Streaks lying along the twisted lines, drifting with the current.
      let turned = azimuth + sign(mu) * line.y + scene.time * 0.06;
      let at = vec3f(cos(turned) * 4.0, sin(turned) * 4.0, mu * 2.2 - sign(mu) * scene.time * 0.22);
      let strands = 1.0 - abs(2.0 * fbm(at) - 1.0);
      // Nothing is drawn right at the lens, where it would be a fog.
      let near = smoothstep(0.25, 0.9, t / res);
      scatter = exp(-off * off) * (0.04 + 0.96 * flowing) * pow(strands, 5.0) * near * 0.85 / res;
    }
    // Plasma crowded close to the star on the twisted lines.
    let plasma = exp(-(r - 1.0) / 1.4) * flowing * 0.22;

    var colour = vec3f(0.62, 0.2, 1.0) * scatter * 0.55 + vec3f(1.0, 0.25, 0.5) * plasma * 0.6;
    var thick = 0.0;

    // The fireball: pairs and light held in closed lines, mostly on one side, so the turning star pulses it.
    if (scene.fireball > 0.0 && r < 8.0) {
      let reach = r / max(line.x, 0.02);
      let held = 1.0 - smoothstep(2.0, 3.8, reach);
      if (held > 0.0) {
        let side = 0.08 + 0.92 * exp(3.0 * (cos(azimuth) - 1.0));
        let churn = fbm(m * 2.2 - vec3f(0.0, 0.0, scene.time * 1.6));
        let burning = held * side * smoothstep(1.0, 1.2, r) * (0.3 + 1.5 * churn * churn) * scene.fireball;
        colour += mix(vec3f(1.0, 0.24, 0.08), vec3f(1.5, 0.95, 0.45), clamp(held * side * churn * 1.4, 0.0, 1.0)) * burning * 0.75;
        thick = burning * 0.55;
      }
    }
    if (shellLight > 0.0) {
      let edge = (r - shellRadius) / (0.1 * shellRadius);
      if (abs(edge) < 2.5) {
        colour += vec3f(0.85, 0.75, 1.0) * exp(-edge * edge) * shellLight * (0.6 + 0.8 * noise(m / r * 9.0)) * 1.3 / shellRadius;
      }
    }
    light += clear * colour * step * 0.5;
    clear *= exp(-thick * step);
    t += step;
  }
  return vec4f(light, clear);
}

// The frame -----------------------------------------------------------------------------------------------

@vertex fn vs_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

fn rayAt(uv: vec2f) -> vec3f {
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0 - 2.0 * scene.lift) * scene.view;
  return normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
}

/** How far a ray runs before the star takes it, or to the far side of the picture. */
fn reach(origin: vec3f, dir: vec3f) -> f32 {
  let along = -dot(origin, dir);
  let b = length(origin + dir * along);
  if (b < 1.0 / sqrt(max(1.0 - scene.compactness, 0.01)) && along > 0.0) {
    return select(along, along - sqrt(max(1.0 - b * b, 0.0)), b < 1.0);
  }
  return 2.0 * scene.volume;
}

@fragment fn fs_volume(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let dir = rayAt(position.xy / scene.resolution);
  let jitter = fract(52.9829189 * fract(dot(position.xy, vec2f(0.06711056, 0.00583715))));
  return magnetosphere(scene.eye, dir, reach(scene.eye, dir), jitter);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  let dir = rayAt(uv);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;
  let origin = scene.eye;
  let along = -dot(origin, dir);
  let closest = origin + dir * along;
  let b = length(closest);
  let edge = 1.0 / sqrt(max(1.0 - scene.compactness, 0.01));
  let toward = normalize(origin);

  var colour = vec3f(0.0);
  var behind = 1.0;
  if (b < edge && along > 0.0) {
    // Light bends round the star, so more than half the surface shows.
    let sinE = b / edge;
    let cosE = sqrt(max(1.0 - sinE * sinE, 0.0));
    let cosPsi = 1.0 - (1.0 - cosE) / (1.0 - scene.compactness);
    let psi = acos(clamp(cosPsi, -1.0, 1.0));
    var side = closest - toward * dot(closest, toward);
    side = select(normalize(side), normalize(cross(toward, vec3f(0.0, 0.0, 1.0))), length(side) < 1e-5);
    let n = toward * cos(psi) + side * sin(psi);
    let cover = clamp((edge - b) / (pixel * max(along, 1.0)) + 0.5, 0.0, 1.0);
    colour = surface(n, cosE) * cover;
    behind = 1.0 - cover;
  }
  if (behind > 0.0) {
    var bent = dir;
    if (b >= edge && along > 0.0) {
      let rs = scene.compactness;
      let beta = min(2.0 * rs / b + 2.95 * rs * rs / (b * b), 1.45);
      bent = normalize(dir * cos(beta) - normalize(closest) * sin(beta));
    }
    let across = normalize(bent + scene.right * pixel) - bent;
    let down = normalize(bent - scene.up * pixel) - bent;
    colour += sky(bent, across, down) * behind;
  }

  let air = textureSampleLevel(airMap, airSampler, uv, 0.0);
  colour = colour * air.a + air.rgb;
  // The flare's glare spreads across the telescope: one swell and one fade.
  if (scene.glow > 0.0 && along > 0.0) {
    let angle = b / max(along, 1.0);
    colour += vec3f(0.95, 0.85, 1.0) * scene.glow * (0.3 * exp(-angle * 14.0) + 0.015 * exp(-angle * 2.0));
  }
  return vec4f(colour, 1.0);
}

// The field lines -----------------------------------------------------------------------------------------

struct Ribbon {
  @builtin(position) position: vec4f,
  @location(0) world: vec3f,
  @location(1) across: f32,
  @location(2) colour: vec3f,
}

/** A point of the line that crosses the equator at `shell`, from `theta` in the magnetic frame. */
fn onLine(shell: f32, azimuth: f32, theta: f32) -> vec3f {
  let mu = cos(theta);
  let line = lineAt(mu);
  let r = shell * line.x;
  // Turning one way in the north and the other in the south: that is the twist.
  let phi = azimuth - sign(mu) * line.y;
  return fromMagnetic(vec3f(sin(theta) * cos(phi), sin(theta) * sin(phi), mu) * r);
}

/** The colatitude at which a line of this size meets the surface. */
fn foot(shell: f32) -> f32 {
  let wanted = 1.0 / shell;
  for (var i = 1; i < ENTRIES; i++) {
    if (field[i].x < wanted) {
      let k = (field[i - 1].x - wanted) / max(field[i - 1].x - field[i].x, 1e-6);
      return acos(clamp((f32(i - 1) + k) / f32(ENTRIES - 1), 0.0, 1.0));
    }
  }
  return 0.05;
}

fn project(p: vec3f) -> vec3f {
  let rel = p - scene.eye;
  let depth = dot(rel, scene.forward);
  let ndc = vec2f(dot(rel, scene.right), dot(rel, scene.up)) / (max(depth, 0.01) * scene.view) + vec2f(0.0, 2.0 * scene.lift);
  return vec3f(ndc, depth);
}

@vertex fn vs_lines(@builtin(vertex_index) vertex: u32, @builtin(instance_index) instance: u32) -> Ribbon {
  var ends = array<vec2f, 6>(
    vec2f(0, -1), vec2f(1, -1), vec2f(0, 1), vec2f(0, 1), vec2f(1, -1), vec2f(1, 1),
  );
  let corner = ends[vertex % 6u];
  let segment = vertex / 6u;
  let shells = array<f32, 6>(1.6, 2.4, 3.6, 5.4, 8.2, 12.5);
  let ringIndex = instance / MERIDIANS;
  var shellTable = shells;
  let shell = shellTable[ringIndex];
  // Each ring of lines starts a little round from the last, so they do not stack into blades.
  let azimuth = (f32(instance % MERIDIANS) + f32(ringIndex) * 0.382) * TAU / f32(MERIDIANS);
  let from_ = foot(shell);
  let span = PI - 2.0 * from_;
  let here = from_ + span * (f32(segment) + corner.x) / f32(SEGMENTS);
  let p = onLine(shell, azimuth, here);
  let next = onLine(shell, azimuth, here + span / f32(SEGMENTS) * 0.5);

  let a = project(p);
  let b = project(next);
  var out: Ribbon;
  if (a.z <= 0.3) {
    out.position = vec4f(2.0, 2.0, 2.0, 1.0);
    return out;
  }
  let along = normalize((b.xy - a.xy) * scene.resolution + vec2f(1e-6, 0.0));
  let flowing = current(lineAt(cos(here)).z);
  let width = (1.6 + 1.6 * flowing) * scene.resolution.y / 900.0;
  let offset = vec2f(-along.y, along.x) * corner.y * width * 2.0;
  out.position = vec4f(a.xy + offset * 2.0 / scene.resolution, 0.0, 1.0);
  out.world = p;
  out.across = corner.y;

  // Beads of light run along the lines with the current; an untwisted line carries none.
  let arc = (here - from_) / max(span, 0.01);
  let seed = hash(vec3f(f32(instance), 3.0, 7.0));
  let beads = pow(0.5 + 0.5 * sin(TAU * (arc * (2.0 + floor(shell * 0.4)) - scene.time * (0.55 - 0.02 * shell) + seed)), 6.0);
  let calm = vec3f(0.22, 0.36, 1.0);
  let live = mix(vec3f(1.0, 0.08, 0.42), vec3f(1.5, 0.62, 0.12), beads);
  var colour = mix(calm * 0.34, live * (0.22 + 0.75 * beads), flowing);
  // Lines near the burst light up with it.
  colour += vec3f(1.6, 0.55, 0.15) * scene.fireball * exp(-(shell - 1.5) / 2.0) * 0.35;
  colour += vec3f(0.8, 0.7, 1.0) * scene.glow * 0.15;
  out.colour = colour * pow(1.0 + shell / 7.0, -1.0) * smoothstep(0.3, 2.0, a.z);
  return out;
}

@fragment fn fs_lines(in: Ribbon) -> @location(0) vec4f {
  // Hidden where the star stands in the way; behind it, bent light makes it look larger.
  let ray = in.world - scene.eye;
  let distance = length(ray);
  let dir = ray / distance;
  let along = -dot(scene.eye, dir);
  let miss = length(scene.eye + dir * along);
  let size = select(1.0, 1.0 / sqrt(max(1.0 - scene.compactness, 0.01)), distance > along);
  if (miss < size && distance > along - sqrt(max(size * size - miss * miss, 0.0))) {
    discard;
  }
  let soft = exp(-in.across * in.across * 3.5);
  return vec4f(in.colour * soft, 1.0);
}

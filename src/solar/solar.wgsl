// The solar system in one pass: each pixel's ray is tested against every sphere, Saturn's rings and
// the orbit lines. Positions arrive relative to the camera, which keeps tiny moons exact in f32.

import { milkyWay, starField } from "../render/sky.wgsl";

struct Scene {
  forward: vec3f,
  mixReal: f32,
  right: vec3f,
  compress: f32,
  up: vec3f,
  ringed: u32,
  view: vec2f,
  resolution: vec2f,
  sun: vec3f,
  count: u32,
  time: f32,
  textured: u32,
  dust: f32,
}

struct Body {
  center: vec3f,
  radius: f32,
  pole: vec3f,
  spin: f32,
  color: vec3f,
  surface: f32,
  layer: f32,
  /** The two shorter axes of a body that is not round, as shares of its radius. */
  flatY: f32,
  flatZ: f32,
}

struct Path {
  normal: vec3f,
  a: f32,
  axis: vec3f,
  e: f32,
}

@group(0) @binding(0) var<uniform> scene: Scene;
@group(0) @binding(1) var<storage, read> bodies: array<Body>;
@group(0) @binding(2) var<storage, read> paths: array<Path>;
@group(0) @binding(3) var maps: texture_2d_array<f32>;
@group(0) @binding(4) var wrap: sampler;

const TAU: f32 = 6.28318530718;
// Layers of `maps` beyond each body's own (see maps.ts).
const NIGHT: i32 = 10;
const CLOUDS: i32 = 11;
const RINGS: i32 = 12;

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

/** Distance along the ray to the sphere, or -1. Written to stay accurate for specks far away. */
fn sphere(origin: vec3f, dir: vec3f, center: vec3f, radius: f32) -> f32 {
  let c = center - origin;
  let along = dot(dir, c);
  let off = c - dir * along;
  let h = radius * radius - dot(off, off);
  if (along <= 0.0 || h < 0.0) {
    return -1.0;
  }
  return along - sqrt(h);
}

/** Saturn's rings by radius in planet radii: C, B, the Cassini gap, A. */
fn ringDensity(rho: f32) -> f32 {
  if (rho < 1.24 || rho > 2.27) {
    return 0.0;
  }
  var d = 0.22;
  if (rho > 1.525) { d = 0.9; }
  if (rho > 1.95) { d = 0.05; }
  if (rho > 2.025) { d = 0.66; }
  return d * (0.7 + 0.6 * noise(vec3f(rho * 70.0, 0.5, 0.5))) * smoothstep(1.24, 1.27, rho);
}

/** Saturn's rings at radius rho: colour and how much they block. */
fn ringAt(rho: f32) -> vec4f {
  if (rho < 1.24 || rho > 2.27) {
    return vec4f(0.0);
  }
  if (scene.textured == 0u) {
    let d = ringDensity(rho);
    return vec4f(mix(vec3f(0.35, 0.27, 0.18), vec3f(0.75, 0.66, 0.5), d), d);
  }
  let t = textureSampleLevel(maps, wrap, vec2f((rho - 1.24) / 1.03, 0.5), RINGS, 0.0);
  return vec4f(pow(t.rgb, vec3f(2.2)), t.a);
}

/** The direction n seen from the body's own turning frame: x at map longitude 0, z at the north pole. */
fn bodyFrame(b: Body, n: vec3f) -> vec3f {
  let e1 = normalize(cross(vec3f(0.0, 1.0, 0.0), b.pole));
  let e2 = cross(b.pole, e1);
  let c = cos(b.spin);
  let s = sin(b.spin);
  let x = dot(n, e1);
  let y = dot(n, e2);
  return vec3f(x * c + y * s, y * c - x * s, dot(n, b.pole));
}

fn mapUV(q: vec3f) -> vec2f {
  return vec2f(atan2(q.y, q.x) / TAU + 0.5, acos(clamp(q.z, -1.0, 1.0)) / (TAU * 0.5));
}

/** A map value in linear light. */
fn sampleMap(layer: i32, uv: vec2f, lod: f32) -> vec3f {
  return pow(textureSampleLevel(maps, wrap, uv, layer, lod).rgb, vec3f(2.2));
}

/** The colour of an unmapped surface at unit normal n, before lighting. */
fn surfaceColour(b: Body, n: vec3f) -> vec3f {
  let q = bodyFrame(b, n);
  let lat = q.z;
  let base = b.color;
  switch u32(b.surface) {
    case 0u: {
      return base * (2.2 + 2.0 * fbm(q * 14.0));
    }
    case 1u: {
      // Old dark plains, paler highlands, and bright splashes where young craters dug up clean ice.
      let plains = smoothstep(0.42, 0.62, fbm(q * 2.2 + 5.0));
      let splash = smoothstep(0.0, 0.012, craters(q.yzx, 6.0)) + smoothstep(0.0, 0.006, craters(q.zxy, 13.0));
      return base * (0.75 + 0.55 * fbm(q * 6.0)) * (1.0 - 0.35 * plains) * (1.0 + 0.5 * splash);
    }
    case 2u: {
      return base * (0.8 + 0.35 * fbm(vec3f(q.xy * 2.0, lat * 7.0 + fbm(q * 3.0) * 2.0)));
    }
    case 3u: {
      let land = smoothstep(0.52, 0.56, fbm(q * 2.6 + 3.0));
      var colour = mix(base, mix(vec3f(0.08, 0.2, 0.05), vec3f(0.34, 0.25, 0.12), noise(q * 6.0)), land);
      colour = mix(colour, vec3f(0.8), smoothstep(0.86, 0.92, abs(lat)));
      return mix(colour, vec3f(0.75), 0.7 * smoothstep(0.55, 0.75, fbm(q * vec3f(3.5, 3.5, 7.0) + 11.0)));
    }
    case 4u: {
      let dark = smoothstep(0.5, 0.65, fbm(q * 3.0 + 7.0));
      let colour = base * (1.0 - 0.45 * dark) * (0.8 + 0.4 * noise(q * 14.0));
      return mix(colour, vec3f(0.8, 0.76, 0.72), smoothstep(0.9, 0.93, abs(lat)));
    }
    case 5u: {
      let warp = fbm(q * 4.0) * 0.12;
      let band = sin((lat + warp) * 21.0) * 0.5 + 0.5;
      var colour = mix(base * 0.62, base * 1.35, band) * (0.85 + 0.3 * fbm(q * vec3f(5.0, 5.0, 24.0)));
      let spot = length(vec3f(q.x - 0.9, q.y - 0.25, (lat + 0.36) * 2.2));
      colour = mix(vec3f(0.5, 0.13, 0.06), colour, smoothstep(0.1, 0.24, spot));
      return colour;
    }
    case 6u: {
      let band = sin((lat + fbm(q * 3.0) * 0.05) * 26.0) * 0.5 + 0.5;
      return base * (0.85 + 0.25 * band);
    }
    case 7u: {
      return base * (0.92 + 0.12 * fbm(vec3f(q.xy, lat * 9.0)));
    }
    case 8u: {
      // Sulphur plains, pale frost and dark volcanic vents.
      var colour = mix(base, vec3f(0.62, 0.27, 0.05), smoothstep(0.45, 0.65, fbm(q * 3.5)));
      colour = mix(colour, vec3f(0.72, 0.68, 0.45), smoothstep(0.52, 0.7, fbm(q * 5.0 + 4.0)));
      colour = mix(colour, vec3f(0.06, 0.025, 0.01), smoothstep(0.66, 0.74, fbm(q * 9.0 + 2.0)));
      return colour * (0.9 + 0.2 * noise(q * 40.0));
    }
    case 9u: {
      let crack = 1.0 - smoothstep(0.0, 0.05, abs(fbm(q * 4.0) - 0.5));
      return mix(base, vec3f(0.3, 0.12, 0.05), crack * 0.7);
    }
    case 11u: {
      // Ceres: dark rock, with the bright salt beds of one young crater.
      let salt = smoothstep(0.16, 0.02, length(q - vec3f(0.77, 0.51, 0.34)));
      let crumbs = smoothstep(0.1, 0.01, length(q - vec3f(0.66, 0.63, 0.41)));
      let rock = base * (0.5 + 0.7 * fbm(q * 3.0) + 0.3 * noise(q * 22.0));
      return mix(rock, vec3f(0.95, 0.95, 0.9), max(salt, crumbs) * 0.9);
    }
    case 12u: {
      // Pluto: tan ice, a dark red band along the equator and the pale heart of frozen nitrogen.
      let ragged = fbm(q * 3.0);
      // Measured from the heart, which faces away from Charon. The dark band starts just west of it.
      let p = vec2f(atan2(-q.y, -q.x), asin(clamp(q.z, -1.0, 1.0)) - 0.22);
      let west = smoothstep(-2.9, -2.2, p.x) * smoothstep(-0.25, -0.55, p.x + (ragged - 0.5) * 0.8);
      let dark = smoothstep(0.34, 0.14, abs(q.z + 0.1 + (ragged - 0.5) * 0.5)) * west;
      var colour = base * (0.75 + 0.5 * fbm(q * 6.0));
      colour = mix(colour, vec3f(0.09, 0.035, 0.02), dark);
      let north = smoothstep(0.5, 0.9, q.z + (ragged - 0.5) * 0.4);
      colour = mix(colour, vec3f(0.6, 0.47, 0.3), north);
      let lobes = min(length((p - vec2f(-0.27, 0.12)) * vec2f(1.0, 1.15)), length((p - vec2f(0.27, 0.1)) * vec2f(1.15, 1.3)));
      let point = length((p - vec2f(-0.05, -0.2)) * vec2f(1.25, 1.0));
      let heart = smoothstep(0.44, 0.32, min(lobes, point) + (fbm(q * 9.0) - 0.5) * 0.3);
      return mix(colour, vec3f(0.92, 0.84, 0.72) * (0.92 + 0.16 * noise(q * 24.0)), heart);
    }
    case 13u: {
      // Haumea: bright water ice with one reddish patch.
      let patchRed = smoothstep(0.55, 0.2, length(q - vec3f(0.95, 0.2, 0.15)) + (fbm(q * 5.0) - 0.5) * 0.4);
      let ice = base * (0.45 + 0.6 * fbm(q * 3.0) + 0.25 * noise(q * 17.0));
      return mix(ice, vec3f(0.45, 0.2, 0.13), patchRed);
    }
    case 14u: {
      // Frozen methane, stained in broad dark blotches.
      let stain = smoothstep(0.45, 0.68, fbm(q * 2.4 + 8.0));
      return base * (1.0 - 0.6 * stain) * (0.6 + 0.6 * fbm(q * 7.0) + 0.25 * noise(q * 23.0));
    }
    case 15u: {
      let frost = smoothstep(0.42, 0.66, fbm(q * 2.5 + 4.0));
      return mix(base * vec3f(0.55, 0.47, 0.4), base * 0.9, frost) * (0.75 + 0.35 * fbm(q * 9.0) + 0.15 * noise(q * 31.0));
    }
    case 16u: {
      // Charon: grey, with a dark red cap at the north pole.
      let cap = smoothstep(0.55, 0.85, q.z + (fbm(q * 5.0) - 0.5) * 0.4);
      return mix(base * (0.75 + 0.5 * fbm(q * 6.0)), vec3f(0.2, 0.07, 0.04), cap);
    }
    case 17u: {
      // The rogue: a dark giant, still warm from its birth, banded and faintly glowing.
      let band = sin((lat + fbm(q * 4.0) * 0.14) * 17.0) * 0.5 + 0.5;
      return mix(base * 0.35, base * 1.2, band) * (0.8 + 0.4 * fbm(q * vec3f(5.0, 5.0, 20.0)));
    }
    default: {
      return base * (0.9 + 0.15 * fbm(q * 2.0));
    }
  }
}

/** Thin air seen edge-on: colour, and how far out it reaches in body radii. */
fn atmosphere(surface: u32) -> vec4f {
  switch surface {
    case 2u: { return vec4f(0.85, 0.65, 0.35, 0.05); }
    case 3u: { return vec4f(0.2, 0.45, 1.0, 0.07); }
    case 4u: { return vec4f(0.6, 0.35, 0.25, 0.03); }
    case 5u: { return vec4f(0.55, 0.45, 0.35, 0.02); }
    case 6u: { return vec4f(0.6, 0.5, 0.33, 0.02); }
    case 7u: { return vec4f(0.3, 0.6, 0.75, 0.04); }
    case 10u: { return vec4f(0.85, 0.45, 0.08, 0.12); }
    case 12u: { return vec4f(0.3, 0.45, 0.75, 0.05); }
    case 17u: { return vec4f(0.8, 0.25, 0.12, 0.1); }
    default: { return vec4f(0.0); }
  }
}

/** Earth's air turns orange where sunlight has crossed the most of it, along the line of dawn and dusk. */
fn airColour(surface: u32, day: vec3f, facing: f32) -> vec3f {
  if (surface != 3u) {
    return day;
  }
  return mix(vec3f(0.55, 0.36, 0.34), day, smoothstep(-0.05, 0.3, facing));
}

/** The ray's distance to a stretched body, found as to a ball in the body's own squashed frame; or -1. */
fn ellipsoid(b: Body, dir: vec3f) -> f32 {
  let squash = vec3f(1.0, b.flatY, b.flatZ) * b.radius;
  let o = bodyFrame(b, -b.center) / squash;
  let d = bodyFrame(b, dir) / squash;
  let a = dot(d, d);
  let half = dot(o, d);
  let inside = half * half - a * (dot(o, o) - 1.0);
  if (inside < 0.0) {
    return -1.0;
  }
  return (-half - sqrt(inside)) / a;
}

fn ellipsoidNormal(b: Body, p: vec3f) -> vec3f {
  let e1 = normalize(cross(vec3f(0.0, 1.0, 0.0), b.pole));
  let e2 = cross(b.pole, e1);
  let c = cos(b.spin);
  let s = sin(b.spin);
  let local = bodyFrame(b, p - b.center) / (vec3f(1.0, b.flatY * b.flatY, b.flatZ * b.flatZ) * b.radius * b.radius);
  return normalize((e1 * c + e2 * s) * local.x + (e2 * c - e1 * s) * local.y + b.pole * local.z);
}

fn shadeSun(b: Body, n: vec3f, mu: f32, lod: f32) -> vec3f {
  let q = bodyFrame(b, n);
  let t = scene.time;
  // Gas churns: the map is read through a slowly shifting warp, with fine granules on top.
  let warp = vec2f(noise(q * 9.0 + vec3f(t * 0.6, 0.0, 0.0)), noise(q * 9.0 + vec3f(0.0, t * 0.6, 4.0))) - 0.5;
  var colour = b.color;
  if (scene.textured == 1u) {
    colour = sampleMap(i32(b.layer), mapUV(q) + warp * 0.012, lod);
  }
  let granules = noise(q * 90.0 + vec3f(t * 1.5)) * 0.6 + noise(q * 37.0 - vec3f(t * 0.8)) * 0.4;
  let spots = smoothstep(0.7, 0.8, noise(q * 6.0 + 21.0)) * smoothstep(0.55, 0.3, abs(q.z));
  let surface = colour * (0.55 + 0.9 * granules) * (1.0 - 0.75 * spots) * 2.3;
  // The edge is dimmer and redder: there we see higher, cooler gas.
  return surface * mix(vec3f(0.5, 0.22, 0.08), vec3f(1.0), pow(mu, 0.55));
}

fn shadeBody(i: u32, dir: vec3f, p: vec3f) -> vec3f {
  let b = bodies[i];
  let kind = u32(b.surface);
  var n = normalize(p - b.center);
  if (b.flatY < 1.0) {
    n = ellipsoidNormal(b, p);
  }
  let mu = max(dot(n, -dir), 0.0);
  // Texels per pixel at the middle of the disc picks the smaller copy of the map.
  let pixel = 2.0 * scene.view.y / scene.resolution.y;
  let lod = log2(max(length(b.center) * pixel * 2048.0 / (TAU * b.radius), 1.0));
  if (kind == 0u) {
    return shadeSun(b, n, mu, lod);
  }

  let q = bodyFrame(b, n);
  let uv = mapUV(q);
  let mapped = scene.textured == 1u && b.layer >= 0.0;
  var colour: vec3f;
  if (mapped) {
    colour = sampleMap(i32(b.layer), uv, lod);
  } else {
    colour = surfaceColour(b, n);
  }
  let light = normalize(scene.sun - p);

  // Rock: treat brightness as height, so craters and valleys catch the low Sun.
  let rocky = kind == 1u || kind == 4u;
  if (mapped && rocky) {
    let step = vec2f(1.0 / 2048.0, 1.0 / 1024.0) * exp2(lod) * 1.5;
    let l = i32(b.layer);
    let east = textureSampleLevel(maps, wrap, uv + vec2f(step.x, 0.0), l, lod).g
      - textureSampleLevel(maps, wrap, uv - vec2f(step.x, 0.0), l, lod).g;
    let south = textureSampleLevel(maps, wrap, uv + vec2f(0.0, step.y), l, lod).g
      - textureSampleLevel(maps, wrap, uv - vec2f(0.0, step.y), l, lod).g;
    let across = normalize(cross(b.pole, n) + vec3f(1e-5));
    let up = cross(n, across);
    n = normalize(n - across * east * 2.2 + up * south * 2.2);
  }

  if (!mapped && (kind == 1u || kind == 11u || (kind >= 14u && kind <= 16u))) {
    let across = normalize(cross(b.pole, n) + vec3f(1e-5));
    let up = cross(n, across);
    let here = ground(q);
    let east = ground(bodyFrame(b, normalize(n + across * 0.006))) - here;
    let north = ground(bodyFrame(b, normalize(n + up * 0.006))) - here;
    n = normalize(n - (across * east + up * north) * 38.0);
  }

  let facing = dot(n, light);
  var lit = max(facing, 0.0);
  if (kind == 1u) {
    // Loose dust reflects evenly: the full disc looks flat, not like a shaded ball.
    lit = mix(lit, 2.0 * lit / (lit + mu + 0.05), 0.6);
  }
  if (atmosphere(kind).w > 0.0 && kind != 4u) {
    // Cloud decks and gas fade towards the edge and into the night.
    lit = smoothstep(-0.08, 0.9, facing) * (0.55 + 0.45 * sqrt(mu));
  }
  if (i == scene.ringed) {
    let s = dot(b.center - p, b.pole) / dot(light, b.pole);
    if (s > 0.0) {
      lit *= 1.0 - 0.85 * ringAt(length(p + light * s - b.center) / b.radius).a;
    }
  }
  var out = colour * (0.012 + 1.2 * lit);
  if (kind == 17u) {
    out += colour * 0.35;
  }

  if (kind == 3u && scene.textured == 1u) {
    let day = smoothstep(-0.12, 0.2, facing);
    let drift = vec2f(scene.time * 0.004, 0.0);
    let cloud = sampleMap(CLOUDS, uv + drift, lod).r;
    // The clouds nearer the Sun shade the ground.
    let towards = mapUV(normalize(q + bodyFrame(b, light) * 0.012));
    out *= 1.0 - 0.45 * sampleMap(CLOUDS, towards + drift, lod).r;
    // The Sun glints off water.
    let water = smoothstep(0.0, 0.05, colour.b - colour.r);
    let glint = pow(max(dot(reflect(-light, n), -dir), 0.0), 160.0);
    out += vec3f(1.0, 0.92, 0.75) * glint * water * (1.0 - cloud) * 0.6 * day;
    out = mix(out, vec3f(1.35 * lit + 0.004), min(cloud * 1.3, 0.95));
    out += sampleMap(NIGHT, uv, lod) * (1.0 - day) * (1.0 - cloud * 0.8) * 1.6;
  }

  // Air in front of the surface, thickest at the edge.
  let air = atmosphere(kind);
  if (air.w > 0.0) {
    let haze = pow(1.0 - mu, 2.5) * min(air.w * 12.0, 0.8);
    out = mix(out, airColour(kind, air.rgb, facing) * smoothstep(-0.2, 0.5, facing), haze);
  }
  return out;
}

/** The glow of air beyond a body's edge, lit on the side facing the Sun. */
fn halo(b: Body, dir: vec3f, pixel: f32) -> vec3f {
  let air = atmosphere(u32(b.surface));
  let along = dot(dir, b.center);
  if (air.w == 0.0 || along <= 0.0 || b.radius < 3.0 * pixel * along) {
    return vec3f(0.0);
  }
  let off = dir * along - b.center;
  var height = length(off) / b.radius - 1.0;
  if (height < -pixel * along / b.radius || height > air.w * 2.0) {
    return vec3f(0.0);
  }
  height = max(height, 0.0);
  let facing = dot(normalize(off), normalize(scene.sun - b.center));
  let day = smoothstep(-0.35, 0.5, facing);
  return airColour(u32(b.surface), air.rgb, facing) * exp(-height / (air.w * 0.4)) * day * 0.8;
}

/** The Sun's outer glow, with uneven streamers. */
fn corona(dir: vec3f, nearest: f32) -> vec3f {
  let sun = bodies[0];
  let along = dot(dir, sun.center);
  if (along <= 0.0 || nearest < along - sun.radius) {
    return vec3f(0.0);
  }
  let off = dir * along - sun.center;
  var x = length(off) / sun.radius;
  if (x < 0.97 || x > 6.0) {
    return vec3f(0.0);
  }
  x = max(x, 1.0);
  let around = off / length(off);
  let t = scene.time;
  let streamers = noise(around * 5.0 + vec3f(t * 0.15)) * 0.7 + noise(around * 14.0 - vec3f(t * 0.3)) * 0.3;
  // Tongues of gas just above the surface.
  let tongues = smoothstep(0.62, 0.85, noise(around * 9.0 + vec3f(x * 6.0 - t))) * exp(-(x - 1.0) * 14.0);
  let glow = exp(-(x - 1.0) * 5.0) * (0.35 + 0.9 * streamers) + 0.12 * streamers * streamers / (x * x * x);
  return (vec3f(1.0, 0.55, 0.18) * glow + vec3f(1.0, 0.25, 0.05) * tongues) * smoothstep(6.0, 3.0, x);
}

/** The galaxy's plane stands about 60 degrees to the planets'. */
const GALAXY: vec3f = vec3f(0.0, 0.868, 0.497);

fn stars(dir: vec3f, across: vec3f, down: vec3f) -> vec3f {
  let cloud = fbm(dir * 5.0);
  let dust = fbm(dir * 11.0 + 3.0);
  return milkyWay(dir, GALAXY, cloud, dust) * 0.7 + starField(dir, across, down, GALAXY) * 0.8;
}

/** Where a ray crosses the ring plane, in Saturn radii from its centre. */
fn ringRadius(dir: vec3f) -> f32 {
  let saturn = bodies[scene.ringed];
  let t = dot(saturn.center, saturn.pole) / dot(dir, saturn.pole);
  return length(dir * t - saturn.center) / saturn.radius;
}

/** Rings averaged across the width that one pixel covers, so that edges and thin gaps do not break up. */
fn ringOver(rho: f32, width: f32) -> vec4f {
  var sum = vec4f(0.0);
  for (var i = 0; i < 8; i++) {
    let sample = ringAt(rho + width * ((f32(i) + 0.5) / 8.0 - 0.5));
    sum += vec4f(sample.rgb * sample.a, sample.a);
  }
  return vec4f(sum.rgb / max(sum.a, 1e-4), sum.a / 8.0);
}

/** Height of cratered ground of one size at q on the unit globe: a bowl with a raised rim. */
fn craters(q: vec3f, scale: f32) -> f32 {
  let p = q * scale + scale * 0.37;
  let cell = floor(p);
  let centre = cell + 0.5 + 0.2 * (vec3f(hash(cell + 1.7), hash(cell + 4.3), hash(cell + 9.1)) - 0.5);
  let size = 0.08 + 0.2 * hash(cell + 2.9);
  let d = length(p - centre) / size;
  if (d > 1.6) {
    return 0.0;
  }
  let bowl = -(1.0 - d * d) * step(d, 1.0);
  return (bowl + 0.6 * exp(-(d - 1.0) * (d - 1.0) * 14.0)) * size / scale;
}

/** Broken, cratered ground for the moons that have no map. */
fn ground(q: vec3f) -> f32 {
  return craters(q, 3.0) + craters(q.yzx, 6.0) + craters(q.zxy, 13.0) + 0.008 * fbm(q * 11.0);
}

/** Fine dust along the belts, ground off their rocks: its glow where the ray crosses their plane. */
fn beltDust(dir: vec3f, nearest: f32) -> vec3f {
  let t = scene.sun.z / dir.z;
  if (t <= 0.0 || t > nearest) {
    return vec3f(0.0);
  }
  let q = (dir * t - scene.sun).xy;
  let r = length(q);
  let au = mix((r / scene.compress) * (r / scene.compress), r, scene.mixReal);
  // Thinned where Jupiter has cleared the belt.
  var main = smoothstep(2.0, 2.35, au) * smoothstep(3.5, 3.05, au);
  main *= 1.0 - 0.7 * exp(-pow((au - 2.5) * 22.0, 2.0)) - 0.55 * exp(-pow((au - 2.83) * 26.0, 2.0));
  let outer = smoothstep(36.0, 42.0, au) * smoothstep(52.0, 45.0, au);
  if (main + outer <= 0.0) {
    return vec3f(0.0);
  }
  // Lanes and clumps within it.
  let around = q / r;
  let lanes = 0.8 + 0.4 * noise(vec3f(au * 5.0, 0.5, 0.5));
  let clumps = 0.15 + 1.7 * fbm(vec3f(around * 3.5 + au, au * 3.0));
  // Seen edge-on there is more of it in the way. Close by it thins to nothing.
  let through = min(1.0 / max(abs(dir.z), 0.05), 2.0) * smoothstep(0.1, 2.0, t);
  let glow = vec3f(0.013, 0.01, 0.007) * main + vec3f(0.0022, 0.0028, 0.0045) * outer;
  return glow * lanes * clumps * through * scene.dust;
}

/** One triangle over the whole view. */
@vertex fn vs_main(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  return vec4f(f32((i << 1u) & 2u) * 2.0 - 1.0, f32(i & 2u) * 2.0 - 1.0, 0.0, 1.0);
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * scene.view;
  let dir = normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;

  var nearest = 1e9;
  var found = -1;
  var cover = 0.0;
  for (var i = 0u; i < scene.count; i++) {
    let c = bodies[i].center;
    let radius = bodies[i].radius;
    let along = dot(dir, c);
    let off = length(c - dir * along);
    let soft = along * pixel;
    if (along <= 0.0 || off > radius + 0.5 * soft) {
      continue;
    }
    // Pixels on the limb are only partly covered by the body.
    var t = along - sqrt(max(radius * radius - off * off, 0.0));
    var covered = clamp((radius - off) / soft + 0.5, 0.0, 1.0);
    if (bodies[i].flatY < 1.0) {
      t = ellipsoid(bodies[i], dir);
      covered = 1.0;
    }
    if (t > 0.0 && t < nearest) {
      nearest = t;
      found = i32(i);
      cover = covered;
    }
  }
  let across = normalize(dir + scene.right * pixel) - dir;
  let down = normalize(dir - scene.up * pixel) - dir;
  var colour = stars(dir, across, down);
  if (found >= 0) {
    colour = mix(colour, shadeBody(u32(found), dir, dir * nearest), cover);
  }
  // Glows fill what the body in this pixel leaves uncovered, and never show through a nearer one.
  colour += corona(dir, nearest) * select(1.0, 1.0 - cover, found == 0);
  for (var i = 1u; i < scene.count; i++) {
    if (i32(i) == found) {
      colour += halo(bodies[i], dir, pixel) * (1.0 - cover);
    } else if (dot(dir, bodies[i].center) < nearest) {
      colour += halo(bodies[i], dir, pixel);
    }
  }

  // Orbit lines. In visible scale the distance from the Sun is compressed, so each is drawn by angle.
  for (var j = 0u; j < arrayLength(&paths); j++) {
    let path = paths[j];
    let facing = dot(dir, path.normal);
    let t = dot(scene.sun, path.normal) / facing;
    // A line would cross the face of the planet that rides on it, so stop it just short.
    let onBody = found > 0 && length(dir * t - bodies[max(found, 0)].center) < 2.0 * bodies[max(found, 0)].radius;
    if (t > 0.0 && t < nearest && !onBody) {
      let q = dir * t - scene.sun;
      let r = length(q);
      let true_r = path.a * (1.0 - path.e * path.e) / (1.0 + path.e * dot(q, path.axis) / r);
      let drawn = mix(scene.compress * sqrt(true_r), true_r, scene.mixReal);
      let width = t * pixel / max(abs(facing), 0.1);
      // The dwarf planets' orbits, listed after the planets', are fainter.
      let strength = select(1.0, 0.45, j >= 8u);
      colour += strength * vec3f(0.05, 0.065, 0.11) * (1.0 - smoothstep(0.4 * width, 1.4 * width, abs(r - drawn)));
    }
  }

  colour += beltDust(dir, nearest);

  // Saturn's rings, lit by the Sun and shadowed by the planet.
  let saturn = bodies[scene.ringed];
  let t = dot(saturn.center, saturn.pole) / dot(dir, saturn.pole);
  if (t > 0.0 && t < nearest) {
    let p = dir * t;
    let rho = length(p - saturn.center) / saturn.radius;
    let width = abs(ringRadius(dir + across) - rho) + abs(ringRadius(dir + down) - rho);
    let ring = ringOver(rho, width);
    if (ring.a > 0.0) {
      let light = normalize(scene.sun - p);
      let shadow = select(1.0, 0.06, sphere(p, light, saturn.center, saturn.radius) > 0.0);
      // Seen from the side the Sun is not on, only the light that filters through shows.
      let sunSide = dot(light, saturn.pole) * dot(dir, saturn.pole) < 0.0;
      let lit = select(0.55 + 0.5 * (1.0 - ring.a), 1.25, sunSide);
      colour = mix(colour, ring.rgb * shadow * lit, ring.a);
    }
  }

  // Anything smaller than a few pixels still shows as a dot. Moons come last in the list, so draw
  // backwards to keep each planet on top of its own moons.
  for (var k = scene.count; k > 0u; k--) {
    let b = bodies[k - 1u];
    let least = pixel * select(2.2, 4.0, b.surface == 0.0);
    let away = length(b.center);
    if (b.radius / away < least && dot(dir, b.center) > 0.0 && away - b.radius < nearest) {
      let off = length(cross(dir, b.center / away));
      let glow = select(1.1, 5.0, b.surface == 0.0);
      colour = mix(colour, b.color * glow, 1.0 - smoothstep(least * 0.5, least, off));
    }
  }
  return vec4f(colour, 1.0);
}

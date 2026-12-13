// The solar system in one pass: each pixel's ray is tested against every sphere, Saturn's rings and
// the orbit lines. Positions arrive relative to the camera, which keeps tiny moons exact in f32.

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
}

struct Body {
  center: vec3f,
  radius: f32,
  pole: vec3f,
  spin: f32,
  color: vec3f,
  surface: f32,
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

/** The colour of the surface at unit normal n, before lighting. */
fn surfaceColour(b: Body, n: vec3f) -> vec3f {
  // Into the body's own turning frame.
  let e1 = normalize(cross(vec3f(0.0, 1.0, 0.0), b.pole));
  let e2 = cross(b.pole, e1);
  let c = cos(b.spin);
  let s = sin(b.spin);
  let x = dot(n, e1);
  let y = dot(n, e2);
  let q = vec3f(x * c + y * s, y * c - x * s, dot(n, b.pole));
  let lat = q.z;
  let base = b.color;
  switch u32(b.surface) {
    case 0u: {
      return base * (2.2 + 2.0 * fbm(q * 14.0));
    }
    case 1u: {
      let pits = smoothstep(0.62, 0.8, noise(q * 17.0));
      return base * (0.55 + 0.9 * fbm(q * 5.0)) * (1.0 - 0.35 * pits);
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
      let spots = smoothstep(0.58, 0.72, fbm(q * 6.0));
      return mix(base * (0.8 + 0.4 * noise(q * 11.0)), vec3f(0.16, 0.06, 0.02), spots);
    }
    case 9u: {
      let crack = 1.0 - smoothstep(0.0, 0.05, abs(fbm(q * 4.0) - 0.5));
      return mix(base, vec3f(0.3, 0.12, 0.05), crack * 0.7);
    }
    default: {
      return base * (0.9 + 0.15 * fbm(q * 2.0));
    }
  }
}

fn shadeBody(i: u32, dir: vec3f, p: vec3f) -> vec3f {
  let b = bodies[i];
  let n = normalize(p - b.center);
  let colour = surfaceColour(b, n);
  if (b.surface == 0.0) {
    // The Sun gives light; its edge is a little darker.
    return colour * (0.55 + 0.45 * max(dot(n, -dir), 0.0));
  }
  let light = normalize(scene.sun - p);
  var lit = max(dot(n, light), 0.0);
  if (i == scene.ringed) {
    let s = dot(b.center - p, b.pole) / dot(light, b.pole);
    if (s > 0.0) {
      lit *= 1.0 - 0.8 * ringDensity(length(p + light * s - b.center) / b.radius);
    }
  }
  return colour * (0.025 + 1.25 * lit);
}

fn stars(dir: vec3f) -> vec3f {
  let p = dir * 170.0;
  let cell = floor(p);
  if (hash(cell) > 0.06) {
    return vec3f(0.0);
  }
  let centre = cell + 0.25 + 0.5 * vec3f(hash(cell + 1.7), hash(cell + 4.3), hash(cell + 9.1));
  let spot = smoothstep(0.24, 0.0, length(p - centre));
  let tint = mix(vec3f(0.7, 0.8, 1.0), vec3f(1.0, 0.85, 0.65), hash(cell + 2.9));
  return tint * spot * (0.1 + 0.9 * pow(hash(cell + 5.5), 5.0));
}

@fragment fn fs_main(@builtin(position) position: vec4f) -> @location(0) vec4f {
  let uv = position.xy / scene.resolution;
  let screen = vec2f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0) * scene.view;
  let dir = normalize(scene.forward + scene.right * screen.x + scene.up * screen.y);
  let pixel = 2.0 * scene.view.y / scene.resolution.y;

  var nearest = 1e9;
  var found = -1;
  for (var i = 0u; i < scene.count; i++) {
    let t = sphere(vec3f(0.0), dir, bodies[i].center, bodies[i].radius);
    if (t > 0.0 && t < nearest) {
      nearest = t;
      found = i32(i);
    }
  }
  var colour = stars(dir);
  if (found >= 0) {
    colour = shadeBody(u32(found), dir, dir * nearest);
  }

  // Orbit lines. In visible scale the distance from the Sun is compressed, so each is drawn by angle.
  for (var j = 0u; j < arrayLength(&paths); j++) {
    let path = paths[j];
    let facing = dot(dir, path.normal);
    let t = dot(scene.sun, path.normal) / facing;
    if (t > 0.0 && t < nearest) {
      let q = dir * t - scene.sun;
      let r = length(q);
      let true_r = path.a * (1.0 - path.e * path.e) / (1.0 + path.e * dot(q, path.axis) / r);
      let drawn = mix(scene.compress * sqrt(true_r), true_r, scene.mixReal);
      let width = t * pixel / max(abs(facing), 0.1);
      colour += vec3f(0.05, 0.065, 0.11) * (1.0 - smoothstep(0.4 * width, 1.4 * width, abs(r - drawn)));
    }
  }

  // Saturn's rings, lit by the Sun and shadowed by the planet.
  let saturn = bodies[scene.ringed];
  let t = dot(saturn.center, saturn.pole) / dot(dir, saturn.pole);
  if (t > 0.0 && t < nearest) {
    let p = dir * t;
    let rho = length(p - saturn.center) / saturn.radius;
    let density = ringDensity(rho);
    if (density > 0.0) {
      let light = normalize(scene.sun - p);
      let shadow = select(1.0, 0.08, sphere(p, light, saturn.center, saturn.radius) > 0.0);
      let ring = mix(vec3f(0.35, 0.27, 0.18), vec3f(0.75, 0.66, 0.5), density) * shadow;
      colour = mix(colour, ring, min(density, 1.0));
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

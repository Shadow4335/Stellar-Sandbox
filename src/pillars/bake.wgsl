// Works out the gas once, at every point of the model's grid: how it is coloured, what it gives off and
// where its edge is. The view then only has to look these up.

struct Bake { lo: vec3f, voxel: f32, dims: vec3f, from_z: f32, light: vec3f, k: f32 }
@group(0) @binding(0) var<uniform> bake: Bake;
@group(0) @binding(1) var<storage, read> shape: array<u32>;
@group(0) @binding(2) var<storage, read> webbT: array<u32>;
@group(0) @binding(3) var<storage, read> bankT: array<u32>;
// r: how far the face is one Webb saw. g: light on it, over 1.4. b: which way it faces. a: distance to the edge, -2 to 6.
@group(0) @binding(4) var body: texture_storage_3d<rgba8unorm, write>;
// r, g: roots of the blue scatter and the boiling-off gas. b: lanes on unseen faces, over 2. a: density, over 1.6.
@group(0) @binding(5) var haze: texture_storage_3d<rgba8unorm, write>;

// Value noise from the small random texture of render/noise.wgsl. (Shaders here cannot share bindings.)
@group(0) @binding(6) var lattice: texture_3d<f32>;
@group(0) @binding(7) var wrap: sampler;
fn noise(p: vec3f) -> vec3f {
  let i = floor(p); let f = fract(p); let s = f * f * (3.0 - 2.0 * f);
  return textureSampleLevel(lattice, wrap, (i + s + 0.5) / 64.0, 0.0).rgb;
}
fn fbm(p: vec3f, octaves: i32) -> f32 {
  var q = p; var a = 0.5; var sum = 0.0;
  for (var i = 0; i < octaves; i++) { sum += a * noise(q).x; q = q * 2.07 + vec3f(11.3, 5.7, 7.9); a *= 0.5; }
  return sum / (1.0 - 2.0 * a);
}
// Thin bright lines of noise, for wisps and lanes.
fn ridge(p: vec3f) -> f32 {
  var q = p; var a = 0.5; var sum = 0.0;
  for (var i = 0; i < 4; i++) { let n = 1.0 - abs(2.0 * noise(q).y - 1.0); sum += a * n * n; q = q * 2.13 + vec3f(3.1, 9.2, 1.7); a *= 0.5; }
  return sum;
}

// Webb's picture, bent to fit the model: colour, and how dusty, on the model's own x and z.
fn texel(i: i32, j: i32) -> vec4f {
  let at = clamp(j, 0, 1007) * 1440 + clamp(i, 0, 719);
  return vec4f(unpack4x8unorm(webbT[at]).rgb, unpack4x8unorm(webbT[at + 720]).r);
}
fn webb(x: f32, z: f32) -> vec4f {
  let q = vec2f((x + 30.0) * 12.0, (50.0 - z) * 12.0) - 0.5;
  let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(texel(i.x, i.y), texel(i.x + 1, i.y), f.x), mix(texel(i.x, i.y + 1), texel(i.x + 1, i.y + 1), f.x), f.y);
}
// The point as Webb sees it, on the plane the picture was fitted to.
fn flat_(p: vec3f) -> vec2f {
  let eye = vec3f(-0.3, -222.5, 9.0);
  let f = 205.0 / max(p.y - eye.y, 1.0);
  return eye.xz + (p.xz - eye.xz) * f;
}
fn thickness(i: i32, j: i32) -> f32 { return unpack4x8unorm(bankT[clamp(j, 0, 503) * 360 + clamp(i, 0, 359)]).r * 7.5; }
fn bank(x: f32, z: f32) -> f32 {
  let q = vec2f((x + 30.0) * 6.0, (50.0 - z) * 6.0);
  let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(thickness(i.x, i.y), thickness(i.x + 1, i.y), f.x), mix(thickness(i.x, i.y + 1), thickness(i.x + 1, i.y + 1), f.x), f.y);
}
fn at(i: vec3i) -> f32 {
  let d = vec3i(bake.dims);
  let c = clamp(i, vec3i(0), d - 1);
  let n = u32(c.x + d.x * (c.y + d.y * c.z));
  return f32((shape[n >> 2u] >> ((n & 3u) * 8u)) & 255u) * (16.0 / 255.0) - 6.0;
}
fn sdf(p: vec3f) -> f32 {
  let g = (p - bake.lo) / bake.voxel - 0.5;
  let out = max(max(-g, g - (bake.dims - 1.0)), vec3f(0.0));
  let i = vec3i(floor(g)); let f = fract(g);
  let a = mix(mix(at(i), at(i + vec3i(1, 0, 0)), f.x), mix(at(i + vec3i(0, 1, 0)), at(i + vec3i(1, 1, 0)), f.x), f.y);
  let b = mix(mix(at(i + vec3i(0, 0, 1)), at(i + vec3i(1, 0, 1)), f.x), mix(at(i + vec3i(0, 1, 1)), at(i + vec3i(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z) + length(out) * bake.voxel;
}
fn normal(p: vec3f, e: f32) -> vec3f {
  return normalize(vec3f(
    sdf(p + vec3f(e, 0.0, 0.0)) - sdf(p - vec3f(e, 0.0, 0.0)),
    sdf(p + vec3f(0.0, e, 0.0)) - sdf(p - vec3f(0.0, e, 0.0)),
    sdf(p + vec3f(0.0, 0.0, e)) - sdf(p - vec3f(0.0, 0.0, e))) + vec3f(1e-5));
}
// How far down a pillar a point is: 0 at its head, 1 in the cloud at the base.
fn sunk(z: f32) -> f32 { return 1.0 - smoothstep(-24.0, 12.0, z); }

// The model's surface, bent and torn into streaks that run along the pillars. Returns density share and distance.
// The finest tearing is left to the view, which works at a finer spacing than this grid.
fn gas(p: vec3f) -> vec2f {
  let bend = noise(p * 0.11) - 0.5;
  let q = p + bend * (1.4 + 3.5 * sunk(p.z)) + (noise(p * 0.5 + 17.0) - 0.5) * 1.1;
  let model = sdf(q);
  // The cloud at the base, traced from Webb's picture. It is not part of NASA's model.
  let fl = flat_(q);
  let thick = bank(fl.x, fl.y);
  let cloud = select(20.0, abs(q.y + 21.0 + (noise(q * 0.17).x - 0.5) * 8.0) - thick, thick > 0.15);
  let base = min(model, cloud);
  if (base > 6.0) { return vec2f(0.0, base); }
  let flow = q + (noise(q * 0.23 + 5.0) - 0.5) * 4.5;
  let along = flow * vec3f(1.0, 1.0, 0.5);
  var d = base + (fbm(along * 0.45, 4) - 0.5) * (1.3 + 3.0 * sunk(p.z)) + (ridge(along * 0.7) - 0.45) * 0.9;
  let seen = webb(fl.x, fl.y);
  d -= (dot(seen.rgb, vec3f(0.35, 0.5, 0.15)) - 0.34) * 1.5;
  var share = 0.5 + 1.1 * smoothstep(0.34, 0.68, fbm(along * 0.8 + 40.0, 4));
  share *= mix(mix(0.07, 0.4, smoothstep(6.0, 20.0, p.z)), 1.0, smoothstep(0.08, 0.7, seen.a));
  return vec2f(share, d);
}
fn shadow(p: vec3f) -> f32 {
  var t = 0.5; var tau = 0.0; var step = 0.6;
  for (var i = 0; i < 9; i++) {
    let g = gas(p + bake.light * t);
    tau += smoothstep(0.22, -0.55, g.y) * g.x * step;
    step *= 1.35; t += step;
  }
  return exp(-tau * bake.k * 0.8);
}

@compute @workgroup_size(4, 4, 4)
fn cs_main(@builtin(global_invocation_id) id: vec3u) {
  let i = id + vec3u(0u, 0u, u32(bake.from_z));
  if (any(i >= vec3u(bake.dims))) { return; }
  let p = bake.lo + (vec3f(i) + 0.5) * bake.voxel;
  let g = gas(p);
  let d = g.y;
  var front = 0.0; var shade = 0.0; var side = 0.0; var lanes = 0.0; var halo = 0.0; var boil = 0.0;
  if (d < 1.4) {
    let lit = shadow(p);
    let n = normal(p, 0.8);
    let facing = smoothstep(-0.15, 0.9, dot(n, bake.light));
    let fl = flat_(p);
    let dust = webb(fl.x, fl.y).a;
    side = smoothstep(0.25, 0.75, abs(n.x));
    // Faces Webb never saw get lanes and ridges of their own.
    let drawn = (p + (noise(p * 0.21 + 5.0) - 0.5) * 5.0) * vec3f(1.0, 1.0, 0.45);
    lanes = 0.5 + 1.15 * smoothstep(0.36, 0.66, fbm(drawn * 0.6 + 70.0, 4));
    lanes *= 1.0 - 0.7 * smoothstep(0.46, 0.63, fbm(drawn * 0.95 + 23.0, 4));
    lanes *= 1.0 + 0.6 * pow(ridge(drawn * 1.3), 5.0) * (0.25 + lit);
    front = smoothstep(0.12, 0.72, -n.y) * mix(0.35, 1.0, max(smoothstep(0.1, 0.6, dust), smoothstep(0.55, 0.9, -n.y)));
    shade = 0.62 + 0.62 * lit * (0.45 + 0.55 * facing);
  }
  // Blue light scattered round the heads.
  if (d > -0.3 && d < 4.5) { halo = exp(-max(d, 0.0) * 0.9) * smoothstep(4.0, 34.0, p.z) * smoothstep(-0.3, 0.3, d); }
  // Gas boiling off the lit faces, drawn out toward the light.
  if (d > -0.2 && d < 4.0 && p.z > -12.0) {
    let drawn = p - bake.light * dot(p, bake.light) * 0.78;
    let facing = max(dot(normal(p, 1.0), bake.light), 0.0);
    boil = pow(ridge(drawn * 1.3), 3.0) * facing * exp(-max(d, 0.0) * 1.1) * smoothstep(-12.0, 4.0, p.z);
  }
  textureStore(body, i, vec4f(front, shade / 1.4, side, (clamp(d, -2.0, 6.0) + 2.0) / 8.0));
  textureStore(haze, i, vec4f(sqrt(clamp(halo, 0.0, 1.0)), sqrt(clamp(boil, 0.0, 1.0)), lanes / 2.0, g.x / 1.6));
}

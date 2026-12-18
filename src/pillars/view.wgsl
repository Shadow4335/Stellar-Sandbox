// Looks through the baked gas, with the sky behind it. Alpha carries how much of the sky gets through.

struct View {
  eye: vec3f, fov: f32, right: vec3f, aspect: f32, up: vec3f, stride: f32, forward: vec3f, lift: f32,
  lo: vec3f, k: f32, size: vec3f, turn: f32, shift: vec2f, sheet: vec2f,
}
@group(0) @binding(0) var<uniform> view: View;
@group(0) @binding(1) var body: texture_3d<f32>;
@group(0) @binding(2) var haze: texture_3d<f32>;
@group(0) @binding(3) var smooth_: sampler;
@group(0) @binding(4) var<storage, read> skyT: array<u32>;
@group(0) @binding(7) var<storage, read> detailT: array<u32>;

// Webb's picture bent onto the model, on the model's own x and z.
fn texel(i: i32, j: i32) -> vec3f {
  let size = vec2i(view.sheet);
  return unpack4x8unorm(detailT[clamp(j, 0, size.y - 1) * size.x + clamp(i, 0, size.x - 1)]).rgb;
}
fn webb(x: f32, z: f32) -> vec3f {
  // The sheet covers x -30 to 30 and z 50 down to -34, however many samples it has.
  let q = vec2f((x + 30.0) / 60.0, (50.0 - z) / 84.0) * view.sheet - 0.5;
  let i = vec2i(floor(q)); let f = fract(q);
  return mix(mix(texel(i.x, i.y), texel(i.x + 1, i.y), f.x), mix(texel(i.x, i.y + 1), texel(i.x + 1, i.y + 1), f.x), f.y);
}
// The point as Webb sees it, on the plane the picture was fitted to.
fn flat_(p: vec3f) -> vec2f {
  let eye = vec3f(-0.3, -222.5, 9.0);
  let f = 205.0 / max(p.y - eye.y, 1.0);
  return eye.xz + (p.xz - eye.xz) * f;
}
// A patch of Webb's own dust, for faces Webb never saw.
fn patchOf(a: f32, b: f32) -> vec3f {
  let t = abs(fract(vec2f(a / 22.0, b / 30.0)) * 2.0 - 1.0);
  return webb(-7.0 + t.x * 7.0, 2.0 + t.y * 10.0);
}

// Value noise from the small random texture of render/noise.wgsl. (Shaders here cannot share bindings.)
@group(0) @binding(5) var lattice: texture_3d<f32>;
@group(0) @binding(6) var wrap: sampler;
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

fn pane(i: i32, j: i32) -> vec3f { return unpack4x8unorm(skyT[clamp(j, 0, 259) * 150 + clamp(i, 0, 149)]).rgb; }
// Webb's broad colours, mirrored out past the picture's edges, with cloud drawn into them.
fn sky(dir: vec3f) -> vec3f {
  let a = atan2(dir.x, dir.y); let b = atan2(dir.z, length(dir.xy));
  // Ten repeats to a full turn, so there is no seam behind.
  let w = vec2f(-0.3 + a * (1200.0 / 6.2831853), 9.0 + b * 205.0);
  var t = vec2f((w.x + 30.0) / 60.0, (50.0 - w.y) / 84.0);
  t = 1.0 - abs(fract(t * 0.5) * 2.0 - 1.0);
  let q = t * vec2f(149.0, 259.0); let i = vec2i(floor(q)); let f = fract(q);
  let c = mix(mix(pane(i.x, i.y), pane(i.x + 1, i.y), f.x), mix(pane(i.x, i.y + 1), pane(i.x + 1, i.y + 1), f.x), f.y);
  // Cloud stretched along the way the pillars lean, only gently bent.
  let s = dir * vec3f(9.0, 9.0, 6.0);
  let bent = s + (noise(s * 0.45) - 0.5) * 0.7;
  let cloud = fbm(bent * 1.25, 6);
  var out = c * (0.4 + 1.1 * smoothstep(0.3, 0.75, cloud));
  out += c * pow(ridge(bent * 2.3 + 4.0), 4.0) * smoothstep(0.45, 0.7, cloud) * 0.7;
  out *= 1.0 - 0.5 * smoothstep(0.5, 0.68, fbm(bent * 2.6 + 31.0, 5));
  out *= 0.85 + 0.3 * fbm(bent * 7.0 + 13.0, 4);
  out += vec3f(0.10, 0.045, 0.030) * pow(smoothstep(0.45, 0.8, fbm(bent * 0.9 + 7.0, 5)), 2.0);
  return out;
}

// The finest tearing, drawn along the pillars: added to the distance to the gas's edge.
fn tear(p: vec3f) -> f32 {
  let flow = p + (noise(p * 0.23 + 5.0) - 0.5) * 4.5;
  return (ridge(flow * vec3f(1.0, 1.0, 0.75) * 1.8) - 0.45) * 0.6 + (fbm(flow * 2.7, 3) - 0.5) * 0.45
    + (noise(flow * 6.1).y - 0.5) * 0.09;
}
/** Toward the cluster above, which lights the pillars. */
const LIGHT = vec3f(-0.36, -0.36, 0.86);

@fragment fn fs_main(@location(0) uv: vec2f) -> @location(0) vec4f {
  let at_ = uv + view.shift;
  let ndc = vec2f(at_.x * 2.0 - 1.0, 1.0 - at_.y * 2.0 - 2.0 * view.lift);
  let dir = normalize(view.forward + view.right * ndc.x * view.fov * view.aspect + view.up * ndc.y * view.fov);
  let t0 = (view.lo - view.eye) / dir; let t1 = (view.lo + view.size - view.eye) / dir;
  let near = max(max(min(t0.x, t1.x), min(t0.y, t1.y)), min(t0.z, t1.z));
  let far = min(min(max(t0.x, t1.x), max(t0.y, t1.y)), max(t0.z, t1.z));
  var through = vec3f(1.0); var col = vec3f(0.0);
  if (far > near) {
    let jitter = fract(sin(dot(uv, vec2f(12.9898, 78.233))) * 43758.5453 + view.turn * 0.618);
    var t = max(near, 0.0) + jitter * view.stride;
    for (var i = 0; i < 1000; i++) {
      if (t > far || max(through.r, max(through.g, through.b)) < 0.006) { break; }
      let p = view.eye + dir * t;
      let at = (p - view.lo) / view.size;
      let b = textureSampleLevel(body, smooth_, at, 0.0);
      var d = b.a * 8.0 - 2.0;
      var step = view.stride;
      if (d > 3.0) { step = max(view.stride, (d - 2.6) * 0.45); }
      if (d < 4.5) {
        let h = textureSampleLevel(haze, smooth_, at, 0.0);
        col += through * (vec3f(0.05, 0.15, 0.40) * h.r * h.r * 0.075 + vec3f(0.16, 0.30, 0.48) * h.g * h.g * 0.55) * step;
        if (d < 1.2 && h.a > 0.002) {
          let torn = tear(p);
          d += torn;
          let rho = smoothstep(0.13, -0.33, d) * h.a * 1.6;
          if (rho > 0.002) {
            let fl = flat_(p);
            let warp = (noise(p * 0.22 + 61.0) - 0.5) * 9.0;
            var other = vec3f(0.0); var seen = vec3f(0.0);
            if (b.r < 0.99) {
              other = mix(patchOf((p.x + p.y * 0.6 + warp.x) * 1.7, (p.z + warp.y) * 1.7), patchOf((p.y + warp.x) * 1.7, (p.z + warp.z + 7.0) * 1.7), b.b) * h.b * 2.0;
            }
            if (b.r > 0.01) { seen = webb(fl.x, fl.y); }
            let e = (d + 0.2) / 0.45; let skin = exp(-e * e);
            let shade = b.g * 1.4;
            var glow = mix(other, seen, b.r) * shade;
            // A thin bright rim where the light from above catches the edge.
            glow += vec3f(0.55, 0.36, 0.17) * skin * smoothstep(0.95, 1.22, shade);
            glow = pow(glow, vec3f(1.22)) * 1.18;
            // Relief: a knot is bright where it thins toward the light and dark where more gas stands in the way.
            let relief = clamp((tear(p + LIGHT * 0.2) - torn) * 1.1, -0.3, 0.4);
            glow *= 1.0 + relief * (1.0 - 0.75 * b.r);
            // Grain for the faces the picture cannot supply it for.
            let grain = pow(ridge(p * vec3f(1.0, 1.0, 0.6) * 2.9 + (noise(p * 0.6) - 0.5) * 2.0), 3.0);
            glow *= 1.0 + 0.04 * (1.0 - b.r) - 0.45 * (1.0 - 0.85 * b.r) * smoothstep(0.12, 0.55, grain) * (1.0 - skin);
            let a = 1.0 - exp(-rho * view.k * step * vec3f(0.82, 1.0, 1.18));
            col += through * a * glow;
            through *= 1.0 - a;
          }
        }
      }
      t += step;
    }
  }
  return vec4f(col + through * sky(dir), dot(through, vec3f(0.333)));
}

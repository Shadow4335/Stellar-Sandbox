// The sky behind both views: stars as points and the glow of the Milky Way.

fn hash(p: vec3f) -> f32 {
  var q = fract(p * 0.1031);
  q += dot(q, q.zyx + 31.32);
  return fract((q.x + q.y) * q.z);
}

/** Which face of a cube round the sky a direction passes through. */
fn faceOf(d: vec3f) -> u32 {
  let a = abs(d);
  if (a.x >= a.y && a.x >= a.z) {
    return select(1u, 0u, d.x > 0.0);
  }
  if (a.y >= a.z) {
    return select(3u, 2u, d.y > 0.0);
  }
  return select(5u, 4u, d.z > 0.0);
}

/** Where a direction lands on a face. */
fn onFace(d: vec3f, face: u32) -> vec2f {
  if (face < 2u) {
    return d.yz / abs(d.x);
  }
  if (face < 4u) {
    return d.xz / abs(d.y);
  }
  return d.xy / abs(d.z);
}

/**
 * One size of star. jx and jy are how far across the face one pixel step reaches, so the star's offset can
 * be measured in pixels: it stays a round point however far lensing has stretched the sky around it.
 */
fn starLayer(uv: vec2f, face: u32, jx: vec2f, jy: vec2f, scale: f32, density: f32, flux: f32) -> vec3f {
  let cell = floor(uv * scale);
  let id = vec3f(cell, f32(face) * 17.0 + scale);
  if (hash(id) > density) {
    return vec3f(0.0);
  }
  // Where a pixel covers much of a cell, stars are too crowded to tell apart.
  let fade = 1.0 - smoothstep(0.13, 0.22, max(length(jx), length(jy)) * scale);
  let det = jx.x * jy.y - jy.x * jx.y;
  if (fade <= 0.0 || abs(det) < 1e-14) {
    return vec3f(0.0);
  }
  let centre = (cell + 0.25 + 0.5 * vec2f(hash(id + 1.7), hash(id + 4.3))) / scale;
  let d = centre - uv;
  let p = vec2f(d.x * jy.y - d.y * jy.x, jx.x * d.y - jx.y * d.x) / det;
  let tint = mix(vec3f(1.0, 0.76, 0.56), vec3f(0.72, 0.82, 1.0), smoothstep(0.15, 0.85, hash(id + 2.9)));
  // Many faint stars and very few bright ones.
  let brightness = flux * (0.07 + 3.2 * pow(hash(id + 5.5), 7.0));
  return tint * brightness * exp(-1.6 * dot(p, p)) * fade;
}

/** How deep into the Milky Way a direction looks; `pole` is the normal of its plane. */
fn inBand(dir: vec3f, pole: vec3f) -> f32 {
  let t = dot(dir, pole);
  return exp(-t * t * 22.0);
}

/** Stars along dir. `across` and `down` are how the direction changes over one pixel. */
export fn starField(dir: vec3f, across: vec3f, down: vec3f, pole: vec3f) -> vec3f {
  let face = faceOf(dir);
  let uv = onFace(dir, face);
  let jx = onFace(dir + across, face) - uv;
  let jy = onFace(dir + down, face) - uv;
  let crowd = 1.0 + 1.6 * inBand(dir, pole);
  return starLayer(uv, face, jx, jy, 30.0, 0.22 * crowd, 1.0) + starLayer(uv, face, jx, jy, 85.0, 0.16 * crowd, 0.3);
}

/** The glow of countless stars too far to resolve, crossed by lanes of dust. `cloud` and `dust` are noise. */
export fn milkyWay(dir: vec3f, pole: vec3f, cloud: f32, dust: f32) -> vec3f {
  let t = dot(dir, pole);
  let lane = smoothstep(0.42, 0.66, dust) * exp(-t * t * 110.0);
  let colour = mix(vec3f(0.014, 0.019, 0.034), vec3f(0.032, 0.029, 0.029), exp(-t * t * 80.0));
  return colour * inBand(dir, pole) * (0.25 + 2.2 * cloud * cloud) * (1.0 - 0.8 * lane);
}

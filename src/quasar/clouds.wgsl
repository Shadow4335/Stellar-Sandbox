// Things drawn as many small sprites. The broad-line clouds: gas on Keplerian orbits light-months from the
// hole, drawn as wisps stretched along their paths; those coming towards us are tinted blue and those going
// away red, which is what broadens the spectral lines. And the stars of the host galaxy.

struct Clouds {
  forward: vec3f,
  /** Camera distance in units of the clouds' typical orbit. */
  dist: f32,
  right: vec3f,
  weight: f32,
  up: vec3f,
  time: f32,
  eye: vec3f,
  lift: f32,
  view: vec2f,
  resolution: vec2f,
}

@group(0) @binding(0) var<uniform> clouds: Clouds;

struct Point {
  @builtin(position) position: vec4f,
  @location(0) corner: vec2f,
  @location(1) colour: vec3f,
}

fn random(n: u32) -> f32 {
  var x = n * 747796405u + 2891336453u;
  x = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u;
  return f32((x >> 22u) ^ x) / 4294967295.0;
}

@vertex fn vs_main(@builtin(vertex_index) vertex: u32, @builtin(instance_index) i: u32) -> Point {
  var corners = array<vec2f, 6>(
    vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1),
  );
  let corner = corners[vertex];
  let radius = exp((random(i * 6u) + random(i * 6u + 1u) - 1.0) * 0.85);
  // A thick, flared disk of orbits.
  let tilt = (random(i * 6u + 2u) - 0.5) * 1.1;
  let node = random(i * 6u + 3u) * 6.2831853;
  // Kepler: angular speed falls as r^-1.5.
  let angle = random(i * 6u + 4u) * 6.2831853 + clouds.time * 0.22 * pow(radius, -1.5);
  let flat_ = vec3f(cos(angle), sin(angle) * cos(tilt), sin(angle) * sin(tilt)) * radius;
  let c = cos(node);
  let s = sin(node);
  let at = vec3f(c * flat_.x - s * flat_.y, s * flat_.x + c * flat_.y, flat_.z);
  let way = vec3f(-sin(angle), cos(angle) * cos(tilt), cos(angle) * sin(tilt));
  let velocity = vec3f(c * way.x - s * way.y, s * way.x + c * way.y, way.z) / sqrt(radius);

  let rel = at - clouds.eye * clouds.dist;
  let depth = dot(rel, clouds.forward);
  var out: Point;
  if (depth <= 0.02 || clouds.weight <= 0.0) {
    out.position = vec4f(2.0, 2.0, 2.0, 1.0);
    return out;
  }
  let centre = vec2f(dot(rel, clouds.right), dot(rel, clouds.up)) / (depth * clouds.view) + vec2f(0.0, 2.0 * clouds.lift);
  let size = (0.004 + 0.011 * random(i * 6u + 5u)) / (depth * clouds.view.y);
  let pixels = size * clouds.resolution.y * 0.5;
  let drawn = clamp(pixels, 1.1, 11.0);
  // Stretched along the way it is heading across the screen.
  let heading = vec2f(dot(velocity, clouds.right), dot(velocity, clouds.up));
  let speed = length(heading);
  let lengthwise = select(vec2f(1.0, 0.0), heading / max(speed, 1e-4), speed > 1e-4);
  let crosswise = vec2f(-lengthwise.y, lengthwise.x);
  let stretch = 1.0 + 2.6 * min(speed, 1.0);
  let offset = (lengthwise * corner.x * stretch + crosswise * corner.y * 0.75) * drawn;
  out.position = vec4f(centre + offset * 2.0 / clouds.resolution, 0.0, 1.0);
  out.corner = corner;
  let towards = clamp(dot(velocity, clouds.eye), -1.0, 1.0);
  // Hydrogen's glow, shifted by the motion.
  let tint = mix(mix(vec3f(0.95, 0.62, 0.85), vec3f(0.4, 0.66, 1.0), max(towards, 0.0)), vec3f(1.0, 0.36, 0.27), max(-towards, 0.0));
  let lumpy = 0.3 + 1.4 * random(i * 6u + 7u) * random(i * 6u + 7u);
  // Too small to draw at size, a cloud fades; drawn huge, it thins so it does not flood the screen.
  out.colour = tint * lumpy * clouds.weight * min(pixels / drawn, 1.0) * min(11.0 / max(pixels, 1.0), 1.0)
    * smoothstep(0.05, 0.5, depth / clouds.dist) * 0.36 / sqrt(stretch);
  return out;
}

/** A star of the host galaxy. `clouds.dist` is then in units of the galaxy's reach. */
@vertex fn vs_stars(@builtin(vertex_index) vertex: u32, @builtin(instance_index) i: u32) -> Point {
  var corners = array<vec2f, 6>(
    vec2f(-1, -1), vec2f(1, -1), vec2f(-1, 1), vec2f(-1, 1), vec2f(1, -1), vec2f(1, 1),
  );
  let corner = corners[vertex];
  // Crowded to the middle, as an elliptical galaxy's are (Hernquist).
  let u = sqrt(random(i * 6u) * 0.93);
  let radius = 0.09 * u / (1.0 - u);
  let z = random(i * 6u + 1u) * 2.0 - 1.0;
  let phi = random(i * 6u + 2u) * 6.2831853;
  let flat_ = sqrt(1.0 - z * z);
  let at = vec3f(flat_ * cos(phi), flat_ * sin(phi), z * 0.66) * radius;
  let rel = at - clouds.eye * clouds.dist;
  let depth = dot(rel, clouds.forward);
  var out: Point;
  if (depth <= 0.02 * clouds.dist || clouds.weight <= 0.0) {
    out.position = vec4f(2.0, 2.0, 2.0, 1.0);
    return out;
  }
  let centre = vec2f(dot(rel, clouds.right), dot(rel, clouds.up)) / (depth * clouds.view) + vec2f(0.0, 2.0 * clouds.lift);
  let magnitude = random(i * 6u + 3u);
  let drawn = 1.0 + 1.2 * pow(magnitude, 6.0);
  out.position = vec4f(centre + corner * drawn * 2.0 / clouds.resolution, 0.0, 1.0);
  out.corner = corner;
  let tint = mix(vec3f(1.0, 0.68, 0.45), vec3f(1.0, 0.93, 0.85), random(i * 6u + 4u));
  out.colour = tint * clouds.weight * (0.018 + 0.3 * pow(magnitude, 5.0)) * smoothstep(0.02, 0.3, depth / clouds.dist)
    * clamp(1.0 / clouds.dist, 0.3, 1.0);
  return out;
}

@fragment fn fs_main(p: Point) -> @location(0) vec4f {
  return vec4f(p.colour * exp(-3.5 * dot(p.corner, p.corner)), 1.0);
}

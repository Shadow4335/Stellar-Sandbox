// One body of the belts, and where its orbit puts it. Mirrors smallPosition in belts.ts.

export struct Small {
  a: f32,
  e: f32,
  inc: f32,
  node: f32,
  peri: f32,
  anomaly: f32,
  n: f32,
  size: f32,
  kind: f32,
  swing: f32,
  swingRate: f32,
  phase: f32,
}

export struct Orbiting {
  position: vec3f,
  velocity: vec3f,
}

/** Position (AU) and velocity (AU a day) on an orbit swept at n radians a day. */
export fn onOrbit(p: Small, days: f32, n: f32) -> Orbiting {
  let M = p.anomaly + p.n * days + p.swing * sin(p.swingRate * days + p.phase);
  var E = M;
  for (var i = 0; i < 5; i++) {
    E -= (E - p.e * sin(E) - M) / (1.0 - p.e * cos(E));
  }
  let cw = cos(p.peri);
  let sw = sin(p.peri);
  let cn = cos(p.node);
  let sn = sin(p.node);
  let ci = cos(p.inc);
  let si = sin(p.inc);
  // Towards perihelion, and a quarter turn on.
  let axis = vec3f(cw * cn - sw * sn * ci, cw * sn + sw * cn * ci, sw * si);
  let side = vec3f(-sw * cn - cw * sn * ci, -sw * sn + cw * cn * ci, cw * si);
  let flat = p.a * sqrt(1.0 - p.e * p.e);
  let rate = n / (1.0 - p.e * cos(E));
  return Orbiting(
    axis * (p.a * (cos(E) - p.e)) + side * (flat * sin(E)),
    axis * (-p.a * sin(E) * rate) + side * (flat * cos(E) * rate),
  );
}

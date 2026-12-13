/** Limits drawing to `fps`, so a 120 Hz screen does not cost twice the work. */
export function createPacer(fps: number) {
  const interval = 1000 / fps;
  // Screen timestamps wobble; a refresh this close to due counts as due.
  const slack = 4;
  let due = 0;
  return (now: number) => {
    if (now < due - slack) return false;
    // After a stall, start again from here instead of catching up.
    due = now - due > interval ? now + interval : due + interval;
    return true;
  };
}

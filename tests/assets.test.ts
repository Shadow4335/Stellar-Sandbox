import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";
import { MAP_FILES } from "../src/solar/maps";

// A deploy gets only what git holds, so a file that is merely on this disk is a file the live site lacks.
it("keeps every file the site fetches in the repository", () => {
  const tracked = execFileSync("git", ["ls-files", "public"], { encoding: "utf8" }).split("\n");
  const fetched = [...MAP_FILES.map((file) => `public/textures/${file}`), "public/mediapipe/hand_landmarker.task"];
  expect(fetched.filter((file) => !tracked.includes(file))).toEqual([]);
});

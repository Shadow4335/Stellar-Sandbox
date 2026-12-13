import { describe, expect, test, vi } from "vitest";
import { createHandControl, errorMessage } from "../src/input/hand-control";

function fakes() {
  const track = Object.assign(new EventTarget(), { stop: vi.fn() });
  const stream = { getTracks: () => [track] } as unknown as MediaStream;
  const detector = { detect: vi.fn(() => []), close: vi.fn() };
  const video = { play: async () => {}, srcObject: null, currentTime: 0, readyState: 4 } as unknown as HTMLVideoElement;
  return { track, stream, detector, video };
}

describe("hand control", () => {
  test("stopping releases the camera and detector", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, () => {});
    expect(await control.start()).toBe(true);
    control.stop();
    expect(f.track.stop).toHaveBeenCalled();
    expect(f.detector.close).toHaveBeenCalled();
    expect(f.video.srcObject).toBeNull();
    expect(control.active).toBe(false);
  });

  test.each(["camera", "detector"])("stopping while the %s is pending leaves nothing running", async (stage) => {
    const f = fakes();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const control = createHandControl({
      openCamera: async () => { if (stage === "camera") await gate; return f.stream; },
      loadDetector: async () => { if (stage === "detector") await gate; return f.detector; },
    }, f.video, () => {});
    const started = control.start();
    await Promise.resolve();
    control.stop();
    release();
    expect(await started).toBe(false);
    expect(f.track.stop).toHaveBeenCalled();
    expect(control.active).toBe(false);
  });

  test("a failed load releases the camera", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => { throw new Error("x"); } }, f.video, () => {});
    await expect(control.start()).rejects.toThrow("x");
    expect(f.track.stop).toHaveBeenCalled();
    expect(control.active).toBe(false);
  });

  test("a camera that disappears turns control off and says so", async () => {
    const f = fakes();
    const ended = vi.fn();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, ended);
    await control.start();
    f.track.dispatchEvent(new Event("ended"));
    expect(control.active).toBe(false);
    expect(ended).toHaveBeenCalledWith("The camera stopped. Turn hand control on again.");
  });

  test("each camera frame is read once", async () => {
    const f = fakes();
    const control = createHandControl({ openCamera: async () => f.stream, loadDetector: async () => f.detector }, f.video, () => {});
    await control.start();
    (f.video as { currentTime: number }).currentTime = 0.1;
    expect(control.read(100)).toEqual([]);
    expect(control.read(116)).toBeNull();
  });

  test("errors are explained in plain words", () => {
    const named = (name: string) => Object.assign(new Error(), { name });
    expect(errorMessage(named("NotAllowedError"))).toBe("Camera access was blocked. Allow the camera for this page, then try again.");
    expect(errorMessage(named("NotFoundError"))).toBe("No camera was found.");
    expect(errorMessage(named("NotReadableError"))).toBe("The camera is in use by another app.");
    expect(errorMessage(new Error())).toBe("Hand tracking could not start. Reload the page and try again.");
  });
});

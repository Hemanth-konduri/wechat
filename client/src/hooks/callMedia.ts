export const microphone: MediaTrackConstraints = {
  echoCancellation: { ideal: true },
  noiseSuppression: { ideal: true },
  autoGainControl: { ideal: true },
  channelCount: { ideal: 1 },
  sampleRate: { ideal: 48000 },
};

export function camera(facing: "user" | "environment", exact = false): MediaTrackConstraints {
  return {
    facingMode: exact ? { exact: facing } : { ideal: facing },
    width: { ideal: 1280 },
    height: { ideal: 720 },
    frameRate: { ideal: 30, max: 30 },
  };
}

export function captureError(e: unknown) {
  if (e instanceof DOMException) {
    if (e.name === "NotAllowedError") return "Allow microphone or camera access in device settings.";
    if (e.name === "NotFoundError") return "Microphone or camera unavailable. Try a voice call.";
    if (e.name === "NotReadableError")
      return "Microphone or camera is busy. Close other calls and retry.";
  }
  return "Could not connect. Check your connection and device permissions.";
}

export type Quality = "Checking" | "Good" | "Fair" | "Weak";
export function qualityFor(loss: number, delay: number, jitter: number): Quality {
  if (loss > 0.075 || delay > 0.55 || jitter > 0.08) return "Weak";
  return loss > 0.025 || delay > 0.28 || jitter > 0.04 ? "Fair" : "Good";
}

async function tuneVideo(pc: RTCPeerConnection, quality: Quality) {
  const sender = pc.getSenders().find((s) => s.track?.kind === "video");
  if (!sender?.getParameters || !sender.setParameters) return;
  const params = sender.getParameters();
  const encoding = params.encodings?.[0];
  if (!encoding) return;
  const [rate, fps, height] =
    quality === "Weak" ? [240000, 12, 270] : quality === "Fair" ? [700000, 22, 480] : [2200000, 30, 720];
  const settings = sender.track?.getSettings();
  const shortSide = Math.min(settings?.height ?? 720, settings?.width ?? 720);
  encoding.maxBitrate = rate;
  encoding.maxFramerate = fps;
  encoding.scaleResolutionDownBy = Math.max(1, shortSide / height);
  await sender.setParameters(params);
}

// Measure recent packet loss rather than a cumulative average. Wait for
// sustained improvement before raising the video cap again.
export function monitor(pc: RTCPeerConnection, update: (quality: Quality, speaking: boolean) => void) {
  let closed = false,
    running = false,
    improving = 0;
  let last: Quality = "Checking";
  const previous = new Map<string, [number, number]>();
  async function sample() {
    if (running || closed || pc.connectionState !== "connected") return;
    running = true;
    try {
      const stats = await pc.getStats();
      if (closed) return;
      let loss = 0,
        delay = 0,
        jitter = 0,
        speaking = false,
        measured = false;
      stats.forEach((s) => {
        if (s.type === "candidate-pair" && s.nominated && s.state === "succeeded") {
          delay = Math.max(delay, s.currentRoundTripTime || 0);
        }
        if (s.type === "remote-inbound-rtp") {
          loss = Math.max(loss, s.fractionLost || 0);
          delay = Math.max(delay, s.roundTripTime || 0);
        }
        if (s.type !== "inbound-rtp") return;
        if (s.kind === "audio") speaking = s.audioLevel > 0.035;
        jitter = Math.max(jitter, s.jitter || 0);
        const before = previous.get(s.id);
        const lost = s.packetsLost || 0,
          received = s.packetsReceived || 0;
        if (before) {
          const missed = Math.max(0, lost - before[0]);
          const count = received - before[1] + missed;
          if (count > 5) {
            measured = true;
            loss = Math.max(loss, missed / count);
          }
        }
        previous.set(s.id, [lost, received]);
      });
      const next = measured ? qualityFor(loss, delay, jitter) : last;
      const levels = ["Checking", "Good", "Fair", "Weak"];
      if (next === last) improving = 0;
      else if (levels.indexOf(next) > levels.indexOf(last) || ++improving >= 6) {
        last = next;
        improving = 0;
        // Older WebViews can reject encoding changes. Leave native adaptation enabled.
        void tuneVideo(pc, last).catch(() => {});
      }
      update(last, speaking);
    } catch {
      /* Some browsers stop exposing stats when suspended. */
    } finally {
      running = false;
    }
  }
  const timer = window.setInterval(sample, 800);
  return () => {
    closed = true;
    clearInterval(timer);
  };
}

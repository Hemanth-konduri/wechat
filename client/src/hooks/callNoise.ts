import { loadRnnoise, RnnoiseWorkletNode } from "@sapphi-red/web-noise-suppressor";
import worklet from "@sapphi-red/web-noise-suppressor/rnnoiseWorklet.js?url";
import url from "@sapphi-red/web-noise-suppressor/rnnoise.wasm?url";
import simdUrl from "@sapphi-red/web-noise-suppressor/rnnoise_simd.wasm?url";

// Start with native echo/noise cancellation. Load the local model off the
// connection path so unsupported or suspended WebViews still send speech.
export function filterVoice(input: MediaStreamTrack, sender: RTCRtpSender) {
  let context: AudioContext | undefined;
  let filter: RnnoiseWorkletNode | undefined;
  let output: MediaStreamTrack | undefined;
  let stopped = false;
  const abort = new AbortController();

  function stop() {
    if (stopped) return;
    stopped = true;
    abort.abort();
    if (context) context.onstatechange = null;
    output?.stop();
    filter?.destroy();
    void context?.close().catch(() => {});
  }

  async function start() {
    if (!window.AudioContext || !window.AudioWorkletNode) return;
    const ctx = new AudioContext({ sampleRate: 48000, latencyHint: "interactive" });
    context = ctx;
    if (!ctx.audioWorklet || ctx.sampleRate !== 48000) return stop();
    const [wasmBinary] = await Promise.all([
      loadRnnoise({ url, simdUrl }, { signal: abort.signal }),
      ctx.audioWorklet.addModule(worklet),
      ctx.resume(),
    ]);
    if (stopped || ctx.state !== "running" || input.readyState !== "live") return stop();

    const source = ctx.createMediaStreamSource(new MediaStream([input]));
    const destination = ctx.createMediaStreamDestination();
    destination.channelCount = 1;
    filter = new RnnoiseWorkletNode(ctx, { maxChannels: 1, wasmBinary });
    source.connect(filter).connect(destination);
    output = destination.stream.getAudioTracks()[0];
    output.enabled = input.enabled;

    let failed = false;
    const sync = () => {
      if (stopped) return;
      const next = !failed && ctx.state === "running" ? output! : input;
      void sender.replaceTrack(next).then(() => {
        if (failed && next === input) stop();
      }).catch(() => {
        // A failed replacement leaves the previous sender track in place.
        if (sender.track === input) stop();
      });
    };
    filter.onprocessorerror = () => {
      failed = true;
      sync();
    };
    ctx.onstatechange = sync;
    sync();
  }
  void start().catch(stop);
  return {
    setMuted(muted: boolean) {
      if (output) output.enabled = !muted;
    },
    stop,
  };
}

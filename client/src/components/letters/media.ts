import { asData } from "./post";
import type { Piece } from "./model";

export function sizeOf(items: Piece[]) {
  return items.reduce((sum, item) => sum + Math.ceil((item.data?.split(",")[1]?.length ?? 0) * 0.75), 0);
}

async function compressVideo(file: File) {
  if (typeof MediaRecorder === "undefined" || !MediaRecorder.isTypeSupported("video/webm")) return file;
  const video = document.createElement("video") as HTMLVideoElement & {
    captureStream?: () => MediaStream;
  };
  if (!video.captureStream) return file;
  const url = URL.createObjectURL(file);
  try {
    video.muted = true;
    video.playsInline = true;
    video.src = url;
    await video.play();
    if (!Number.isFinite(video.duration) || video.duration > 120) return file;
    const stream = video.captureStream();
    if (!stream.getVideoTracks().length) return file;
    const recorder = new MediaRecorder(stream, { mimeType: "video/webm", videoBitsPerSecond: 1400000 });
    const parts: Blob[] = [];
    const compressed = await new Promise<Blob>((resolve, reject) => {
      const timer = setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
        reject(Error("Video conversion timed out."));
      }, 135000);
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onerror = () => {
        clearTimeout(timer);
        reject(Error("Video conversion failed."));
      };
      recorder.onstop = () => {
        clearTimeout(timer);
        resolve(new Blob(parts, { type: "video/webm" }));
      };
      video.onended = () => {
        if (recorder.state !== "inactive") recorder.stop();
      };
      recorder.start();
    });
    return compressed.size && compressed.size < file.size ? compressed : file;
  } catch {
    return file;
  } finally {
    video.pause();
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}
export async function attachment(file: File): Promise<Pick<Piece, "label" | "kind" | "data">> {
  if (file.size > 100 * 1024 * 1024 || !file.size) throw Error("Use a non-empty file under 100 MB.");
  let blob: Blob = file,
    kind: Piece["kind"] = "file";
  if (/^image\/(jpeg|png|webp|gif)$/.test(file.type)) {
    kind = "photo";
    if (file.type !== "image/gif") {
      const image = await createImageBitmap(file);
      const c = document.createElement("canvas"),
        s = Math.min(1, 1600 / Math.max(image.width, image.height));
      c.width = Math.max(1, image.width * s);
      c.height = Math.max(1, image.height * s);
      c.getContext("2d")!.drawImage(image, 0, 0, c.width, c.height);
      image.close();
      return { label: file.name, kind, data: c.toDataURL("image/webp", 0.84) };
    }
  } else if (/^video\/(mp4|webm)$/.test(file.type)) {
    kind = "video";
    if (file.size > 4 * 1024 * 1024) blob = await compressVideo(file);
  } else if (/^audio\/(mp4|mpeg|ogg|wav|webm)/.test(file.type)) {
    kind = "audio";
    blob = file.slice(0, file.size, file.type.split(";")[0]);
  } else if (file.type !== "application/pdf")
    throw Error("Choose an image, MP4, WebM, audio file or PDF.");
  if (blob.size > 25 * 1024 * 1024) throw Error("That attachment exceeds 25 MB. Trim it and try again.");
  return { label: file.name, kind, data: await asData(blob) };
}

export function rustle() {
  try {
    navigator.vibrate?.(28);
    const ctx = new AudioContext(),
      buf = ctx.createBuffer(1, ctx.sampleRate * 0.62, ctx.sampleRate);
    const sound = buf.getChannelData(0);
    for (let i = 0; i < sound.length; i++) {
      const t = i / sound.length;
      sound[i] =
        (Math.random() - 0.5) *
        (0.055 * Math.sin(Math.PI * t) ** 2 * (0.55 + 0.45 * Math.cos(t * 39)) +
          0.2 * Math.exp(-t * 80));
    }
    const source = ctx.createBufferSource();
    source.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 1300;
    source.connect(filter).connect(ctx.destination);
    source.onended = () => void ctx.close();
    source.start();
  } catch {
    /* Silent on unsupported browsers. */
  }
}

export async function exportPaper(root: HTMLElement, pdf: boolean, current: number) {
  const { toPng } = await import("html-to-image");
  const pages = Array.from(root.querySelectorAll<HTMLElement>(".ll-page"));
  await Promise.all(Array.from(root.querySelectorAll("img")).map((i) => i.decode().catch(() => {})));
  await document.fonts.ready;
  const capture = (el: HTMLElement) =>
    toPng(el, {
      pixelRatio: 2,
      preferredFontFormat: "woff2",
      filter: (n) => !["AUDIO", "VIDEO"].includes(n.nodeName),
    });
  if (!pdf) {
    const link = document.createElement("a");
    link.download = "Little-letter-" + (current + 1) + ".png";
    link.href = await capture(pages[current]);
    link.click();
    return;
  }
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: [600, 800] });
  for (const [k, page] of pages.entries()) {
    if (k) doc.addPage();
    doc.addImage(await capture(page), "PNG", 0, 0, 600, 800);
  }
  doc.save("Little-letter.pdf");
}

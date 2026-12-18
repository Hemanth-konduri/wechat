// Only resize display icons. Message files and encrypted bytes must remain exact.
export async function iconBytes(file: File): Promise<Uint8Array<ArrayBuffer>> {
  if (file.size > 100 * 1024 * 1024) throw new Error("Image exceeds the 100 MB upload limit.");
  if (file.size > 128 * 1024 && ["image/jpeg", "image/png"].includes(file.type)
      && typeof createImageBitmap === "function") {
    const image = await createImageBitmap(file).catch(() => null);
    if (image) {
      try {
        const scale = Math.min(1, 1024 / Math.max(image.width, image.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(image.width * scale));
        canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
          const compressed = await new Promise<Blob | null>(done => canvas.toBlob(done, "image/webp", 0.88));
          if (compressed && compressed.size < file.size) return new Uint8Array(await compressed.arrayBuffer());
        }
      } finally { image.close(); }
    }
  }
  return new Uint8Array(await file.arrayBuffer());
}

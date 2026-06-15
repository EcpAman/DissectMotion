import { readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const FRAME_RE = /^frame_\d{4}\.(jpe?g|webp|png)$/i;

export async function writeFrameManifest(framesDir = "public/frames") {
  const entries = await readdir(framesDir);
  const frames = entries.filter((entry) => FRAME_RE.test(entry)).sort();
  const firstFrame = frames[0] || "frame_0001.jpg";
  const extension = path.extname(firstFrame).replace(".", "") || "jpg";

  const manifest = {
    frameCount: frames.length,
    path: "/frames",
    extension,
    pad: 4,
  };

  await writeFile(
    path.join(framesDir, "manifest.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );

  return manifest;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const framesDir = process.argv[2] || "public/frames";
  const manifest = await writeFrameManifest(framesDir);
  console.log(`Wrote ${manifest.frameCount} frame entries to ${framesDir}/manifest.json`);
}

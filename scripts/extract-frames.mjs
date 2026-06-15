import { mkdir } from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import ffmpegPath from "ffmpeg-static";
import { writeFrameManifest } from "./write-frame-manifest.mjs";

const input = process.argv[2];
const outputDir = process.argv[3] || "public/frames";

if (!input) {
  console.error("Usage: npm run frames:extract -- input.mp4 [public/frames]");
  process.exit(1);
}

await mkdir(outputDir, { recursive: true });

const outputPattern = path.join(outputDir, "frame_%04d.jpg");
const args = ["-y", "-i", input, "-vf", "fps=30", outputPattern];

await new Promise((resolve, reject) => {
  const child = spawn(ffmpegPath, args, { stdio: "inherit" });

  child.on("error", reject);
  child.on("close", (code) => {
    if (code === 0) {
      resolve();
      return;
    }

    reject(new Error(`FFmpeg exited with code ${code}`));
  });
});

const manifest = await writeFrameManifest(outputDir);
console.log(`Extracted ${manifest.frameCount} frames into ${outputDir}`);

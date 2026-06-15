import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import TextReveal from "./TextReveal.jsx";

gsap.registerPlugin(ScrollTrigger);

const DEFAULT_FRAME_COUNT = 240;
const DEFAULT_FRAME_ROOT = "/frames";
const DEFAULT_EXTENSION = "jpg";
const DEFAULT_PAD = 4;
const MAX_DEVICE_PIXEL_RATIO = 3;
const MAX_CANVAS_PIXELS = 7680 * 4320;
const PRELOAD_CONCURRENCY = 8;
const LAST_FRAME_HOLD_START = 0.9;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeRoot(root) {
  const cleanRoot = String(root || DEFAULT_FRAME_ROOT).replace(/\/+$/, "");
  return cleanRoot.startsWith("/") ? cleanRoot : `/${cleanRoot}`;
}

function frameName(index, pad = DEFAULT_PAD) {
  return `frame_${String(index).padStart(pad, "0")}`;
}

function makeFrameSources(manifest) {
  if (Array.isArray(manifest.frames) && manifest.frames.length > 0) {
    return manifest.frames.map((frame) => {
      const src = String(frame);
      return src.startsWith("/") ? src : `/${src.replace(/^\/+/, "")}`;
    });
  }

  const frameCount = Number(manifest.frameCount) || DEFAULT_FRAME_COUNT;
  const frameRoot = normalizeRoot(manifest.path);
  const extension = String(manifest.extension || DEFAULT_EXTENSION).replace(/^\./, "");
  const pad = Number(manifest.pad) || DEFAULT_PAD;

  return Array.from(
    { length: frameCount },
    (_, index) => `${frameRoot}/${frameName(index + 1, pad)}.${extension}`,
  );
}

async function loadFrameManifest() {
  try {
    const response = await fetch("/frames/manifest.json", { cache: "no-store" });

    if (response.ok) {
      return makeFrameSources(await response.json());
    }
  } catch {
    // Falling back to the conventional frame_0001.jpg sequence keeps deploys simple.
  }

  return makeFrameSources({
    frameCount: DEFAULT_FRAME_COUNT,
    path: DEFAULT_FRAME_ROOT,
    extension: DEFAULT_EXTENSION,
    pad: DEFAULT_PAD,
  });
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Unable to load ${src}`));
    image.src = src;
  });
}

function resolveCanvasPixelRatio() {
  const desiredRatio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
  const viewportPixels = Math.max(1, window.innerWidth * window.innerHeight);
  const maxRatio = Math.sqrt(MAX_CANVAS_PIXELS / viewportPixels);

  return Math.max(1, Math.min(desiredRatio, maxRatio));
}

async function preloadFrames(sources, onProgress) {
  const images = new Array(sources.length);
  let nextIndex = 0;
  let loadedCount = 0;

  async function worker() {
    while (nextIndex < sources.length) {
      const index = nextIndex;
      nextIndex += 1;

      images[index] = await loadImage(sources[index]);
      loadedCount += 1;
      onProgress(loadedCount, sources.length);
    }
  }

  const workers = Array.from(
    { length: Math.min(PRELOAD_CONCURRENCY, sources.length) },
    () => worker(),
  );

  await Promise.all(workers);
  return images;
}

function drawBackdrop(ctx, width, height, progress) {
  const base = ctx.createLinearGradient(0, 0, width, height);
  base.addColorStop(0, "#030305");
  base.addColorStop(0.42, "#0b0c12");
  base.addColorStop(1, "#020203");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const spotlight = ctx.createRadialGradient(
    width * 0.62,
    height * 0.44,
    Math.min(width, height) * 0.04,
    width * 0.57,
    height * 0.48,
    Math.max(width, height) * (0.46 + progress * 0.08),
  );
  spotlight.addColorStop(0, "rgba(255, 244, 214, 0.2)");
  spotlight.addColorStop(0.28, "rgba(75, 100, 150, 0.18)");
  spotlight.addColorStop(0.58, "rgba(90, 74, 90, 0.09)");
  spotlight.addColorStop(1, "rgba(2, 2, 6, 0)");
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, width, height);
}

function drawImageContain(ctx, image, width, height, progress) {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const baseScale = Math.max(width / imageWidth, height / imageHeight);
  const scale = baseScale * (1.02 + progress * 0.045);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const desktopShift = width > height ? width * 0.055 : 0;
  const drawX = (width - drawWidth) * 0.5 + desktopShift;
  const drawY = (height - drawHeight) * 0.5 + height * (0.01 - progress * 0.02);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.filter = "brightness(0.74) contrast(1.12) saturate(1.16)";
  ctx.globalAlpha = 0.94;
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  ctx.restore();

  return { drawX, drawY, drawWidth, drawHeight };
}

function drawWatermarkGuard(ctx, geometry) {
  if (!geometry) {
    return;
  }

  const { drawX, drawY, drawWidth, drawHeight } = geometry;
  const patchX = drawX + drawWidth * 0.855;
  const patchY = drawY + drawHeight * 0.735;
  const patchWidth = drawWidth * 0.12;
  const patchHeight = drawHeight * 0.18;
  const patch = ctx.createRadialGradient(
    patchX + patchWidth * 0.52,
    patchY + patchHeight * 0.48,
    patchWidth * 0.08,
    patchX + patchWidth * 0.5,
    patchY + patchHeight * 0.5,
    Math.max(patchWidth, patchHeight) * 0.72,
  );

  patch.addColorStop(0, "rgba(106, 115, 122, 0.94)");
  patch.addColorStop(0.55, "rgba(96, 105, 113, 0.82)");
  patch.addColorStop(1, "rgba(80, 88, 96, 0)");

  ctx.save();
  ctx.fillStyle = patch;
  ctx.fillRect(patchX, patchY, patchWidth, patchHeight);
  ctx.restore();
}

function drawColorGrade(ctx, width, height, progress) {
  const leftShadow = ctx.createLinearGradient(0, 0, width, 0);
  leftShadow.addColorStop(0, "rgba(1, 1, 3, 0.9)");
  leftShadow.addColorStop(0.32, "rgba(1, 1, 3, 0.58)");
  leftShadow.addColorStop(0.58, "rgba(1, 1, 3, 0.12)");
  leftShadow.addColorStop(1, "rgba(1, 1, 3, 0.36)");
  ctx.fillStyle = leftShadow;
  ctx.fillRect(0, 0, width, height);

  const steelWash = ctx.createLinearGradient(0, height * 0.2, width, height);
  steelWash.addColorStop(0, "rgba(16, 24, 36, 0.1)");
  steelWash.addColorStop(0.54, "rgba(30, 47, 72, 0.22)");
  steelWash.addColorStop(1, "rgba(108, 83, 48, 0.16)");
  ctx.fillStyle = steelWash;
  ctx.fillRect(0, 0, width, height);

  const reflection = ctx.createLinearGradient(0, height * 0.67, width, height * 0.92);
  reflection.addColorStop(0, "rgba(0, 0, 0, 0)");
  reflection.addColorStop(0.55, "rgba(213, 180, 114, 0.08)");
  reflection.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = reflection;
  ctx.fillRect(0, 0, width, height);

  const finalHold = clamp((progress - 0.86) / 0.14, 0, 1);
  if (finalHold > 0) {
    ctx.fillStyle = `rgba(5, 5, 8, ${finalHold * 0.18})`;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawVignette(ctx, width, height) {
  const vignette = ctx.createRadialGradient(
    width * 0.58,
    height * 0.46,
    Math.min(width, height) * 0.2,
    width * 0.52,
    height * 0.5,
    Math.max(width, height) * 0.72,
  );

  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(0.62, "rgba(0, 0, 0, 0.16)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.84)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, width, height);
}

function drawFrame(canvas, image, progress) {
  const ctx = canvas.getContext("2d");

  if (!ctx || !image || canvas.width === 0 || canvas.height === 0) {
    return;
  }

  const width = canvas.width;
  const height = canvas.height;

  ctx.clearRect(0, 0, width, height);
  drawBackdrop(ctx, width, height, progress);
  const geometry = drawImageContain(ctx, image, width, height, progress);
  drawWatermarkGuard(ctx, geometry);
  drawColorGrade(ctx, width, height, progress);
  drawVignette(ctx, width, height);
}

export default function ScrollSequence() {
  const sectionRef = useRef(null);
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const framesRef = useRef([]);
  const currentFrameRef = useRef(0);
  const targetFrameRef = useRef(0);
  const lastRenderedFrameRef = useRef(-1);
  const needsRenderRef = useRef(true);

  const [loadState, setLoadState] = useState({
    ready: false,
    progress: 0,
    total: 0,
    error: "",
  });

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;

    if (!canvas) {
      return;
    }

    const pixelRatio = resolveCanvasPixelRatio();
    const width = Math.max(1, Math.round(window.innerWidth * pixelRatio));
    const height = Math.max(1, Math.round(window.innerHeight * pixelRatio));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      needsRenderRef.current = true;
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function prepareFrames() {
      try {
        const sources = await loadFrameManifest();

        if (cancelled) {
          return;
        }

        setLoadState({
          ready: false,
          progress: 0,
          total: sources.length,
          error: "",
        });

        const images = await preloadFrames(sources, (loaded, total) => {
          if (!cancelled) {
            setLoadState({
              ready: false,
              progress: Math.round((loaded / total) * 100),
              total,
              error: "",
            });
          }
        });

        if (cancelled) {
          return;
        }

        framesRef.current = images;
        currentFrameRef.current = 0;
        targetFrameRef.current = 0;
        lastRenderedFrameRef.current = -1;
        resizeCanvas();
        drawFrame(canvasRef.current, images[0], 0);

        setLoadState({
          ready: true,
          progress: 100,
          total: images.length,
          error: "",
        });

        ScrollTrigger.refresh();
      } catch (error) {
        if (!cancelled) {
          setLoadState({
            ready: false,
            progress: 0,
            total: 0,
            error: error instanceof Error ? error.message : "Frame sequence failed to load.",
          });
        }
      }
    }

    prepareFrames();

    return () => {
      cancelled = true;
      framesRef.current = [];
    };
  }, [resizeCanvas]);

  useEffect(() => {
    function handleResize() {
      resizeCanvas();
      ScrollTrigger.refresh();
    }

    handleResize();
    window.addEventListener("resize", handleResize);
    window.addEventListener("orientationchange", handleResize);

    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("orientationchange", handleResize);
    };
  }, [resizeCanvas]);

  useEffect(() => {
    const section = sectionRef.current;

    if (!loadState.ready || !section) {
      return undefined;
    }

    const setTargetFromProgress = (progress) => {
      const frames = framesRef.current;
      const maxFrame = Math.max(0, frames.length - 1);
      const frameProgress = clamp(progress / LAST_FRAME_HOLD_START, 0, 1);
      targetFrameRef.current = frameProgress * maxFrame;
      stageRef.current?.style.setProperty(
        "--sequence-progress",
        `${Math.round(progress * 10000) / 100}%`,
      );
    };

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: section,
        start: "top top",
        end: "bottom bottom",
        scrub: 0.65,
        invalidateOnRefresh: true,
        onRefresh: (self) => setTargetFromProgress(self.progress),
        onUpdate: (self) => setTargetFromProgress(self.progress),
      });
    }, section);

    return () => ctx.revert();
  }, [loadState.ready]);

  useEffect(() => {
    if (!loadState.ready) {
      return undefined;
    }

    let rafId = 0;

    function animate() {
      const canvas = canvasRef.current;
      const frames = framesRef.current;

      if (canvas && frames.length > 0) {
        const delta = targetFrameRef.current - currentFrameRef.current;
        currentFrameRef.current += delta * 0.16;

        if (Math.abs(delta) < 0.025) {
          currentFrameRef.current = targetFrameRef.current;
        }

        const frameIndex = clamp(
          Math.round(currentFrameRef.current),
          0,
          frames.length - 1,
        );

        if (frameIndex !== lastRenderedFrameRef.current || needsRenderRef.current) {
          const progress =
            frames.length > 1 ? currentFrameRef.current / (frames.length - 1) : 0;
          drawFrame(canvas, frames[frameIndex], clamp(progress, 0, 1));
          lastRenderedFrameRef.current = frameIndex;
          needsRenderRef.current = false;
        }
      }

      rafId = window.requestAnimationFrame(animate);
    }

    rafId = window.requestAnimationFrame(animate);

    return () => window.cancelAnimationFrame(rafId);
  }, [loadState.ready]);

  const loadingPercent = clamp(loadState.progress, 0, 100);

  return (
    <section id="experience" className="sequence-section" ref={sectionRef}>
      <div className="sticky-stage" ref={stageRef}>
        <canvas
          className="sequence-canvas"
          ref={canvasRef}
          role="img"
          aria-label="Scroll controlled mechanical watch product animation"
        />

        <div className="stage-polish" aria-hidden="true" />
        <div className="sequence-hud" aria-hidden="true">
          <div className="hud-spec">
            <span>8K Grade</span>
            <strong>Canvas Render</strong>
          </div>
          <div className="hud-spec">
            <span>Calibre</span>
            <strong>SX-600</strong>
          </div>
          <div className="hud-spec">
            <span>Material</span>
            <strong>Steel / Sapphire</strong>
          </div>
        </div>
        <div className="sequence-progress" aria-hidden="true">
          <span />
        </div>
        <TextReveal sectionRef={sectionRef} />

        <div
          className={`loading-screen ${loadState.ready ? "is-hidden" : ""}`}
          aria-live="polite"
          style={{ "--load-progress": `${loadingPercent}%` }}
        >
          <div className="loading-brand">HOROLOGE</div>
          <div className="loading-status">
            {loadState.error ? "Frame sequence unavailable" : "Preparing studio frames"}
          </div>
          <div className="loading-track" aria-hidden="true">
            <span />
          </div>
          <div className="loading-count">
            {loadState.error || `${loadingPercent}%`}
          </div>
        </div>
      </div>
    </section>
  );
}

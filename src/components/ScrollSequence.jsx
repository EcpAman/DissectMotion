import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import TextReveal from "./TextReveal.jsx";

gsap.registerPlugin(ScrollTrigger);

const DEFAULT_FRAME_COUNT = 240;
const DEFAULT_FRAME_ROOT = "/frames";
const DEFAULT_EXTENSION = "jpg";
const DEFAULT_PAD = 4;
const MAX_DEVICE_PIXEL_RATIO = 2;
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
  base.addColorStop(0, "#020206");
  base.addColorStop(0.5, "#070712");
  base.addColorStop(1, "#020204");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, width, height);

  const spotlight = ctx.createRadialGradient(
    width * 0.54,
    height * 0.45,
    Math.min(width, height) * 0.04,
    width * 0.5,
    height * 0.48,
    Math.max(width, height) * (0.58 + progress * 0.08),
  );
  spotlight.addColorStop(0, "rgba(255, 248, 224, 0.22)");
  spotlight.addColorStop(0.3, "rgba(70, 92, 162, 0.14)");
  spotlight.addColorStop(0.58, "rgba(84, 56, 143, 0.08)");
  spotlight.addColorStop(1, "rgba(2, 2, 6, 0)");
  ctx.fillStyle = spotlight;
  ctx.fillRect(0, 0, width, height);
}

function drawImageContain(ctx, image, width, height, progress) {
  const imageWidth = image.naturalWidth || image.width;
  const imageHeight = image.naturalHeight || image.height;
  const containScale = Math.min(width / imageWidth, height / imageHeight);
  const scale = containScale * (0.96 + progress * 0.05);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const drawX = (width - drawWidth) * 0.5;
  const drawY = (height - drawHeight) * 0.5 + height * (0.015 - progress * 0.025);

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.globalAlpha = 0.98;
  ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);
  ctx.restore();
}

function drawVignette(ctx, width, height) {
  const vignette = ctx.createRadialGradient(
    width * 0.5,
    height * 0.48,
    Math.min(width, height) * 0.2,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.75,
  );

  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(0.68, "rgba(0, 0, 0, 0.1)");
  vignette.addColorStop(1, "rgba(0, 0, 0, 0.64)");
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
  drawImageContain(ctx, image, width, height, progress);
  drawVignette(ctx, width, height);
}

export default function ScrollSequence() {
  const sectionRef = useRef(null);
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

    const pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_DEVICE_PIXEL_RATIO);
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
      <div className="sticky-stage">
        <canvas
          className="sequence-canvas"
          ref={canvasRef}
          role="img"
          aria-label="Scroll controlled mechanical watch product animation"
        />

        <div className="stage-polish" aria-hidden="true" />
        <TextReveal sectionRef={sectionRef} />

        <div
          className={`loading-screen ${loadState.ready ? "is-hidden" : ""}`}
          aria-live="polite"
          style={{ "--load-progress": `${loadingPercent}%` }}
        >
          <div className="loading-brand">HOROLOGE</div>
          <div className="loading-status">
            {loadState.error ? "Frame sequence unavailable" : "Loading sequence"}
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

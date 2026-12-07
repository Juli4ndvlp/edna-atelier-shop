"use client";

import { useEffect, useRef, useState } from "react";

type Props = {
  src: string;
  webmSrc?: string;
  poster: string;
  className?: string;
  ariaLabel: string;
  threshold?: number;
};

export function AutoPlayVideo({ src, webmSrc, poster, className, ariaLabel, threshold = 0.35 }: Props) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [userPaused, setUserPaused] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let observer: IntersectionObserver | null = null;

    const play = async () => {
      if (reduceMotion.matches || userPaused) return;
      try {
        await video.play();
      } catch {
        // Autoplay can be blocked; keep poster visible.
      }
    };
    const pause = () => {
      video.pause();
    };

    const start = () => {
      if (reduceMotion.matches || userPaused) {
        pause();
        return;
      }
      if (!("IntersectionObserver" in window)) {
        void play();
        return;
      }
      if (!observer) {
        observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.target !== video) continue;
              if (entry.isIntersecting && entry.intersectionRatio >= threshold) void play();
              else pause();
            }
          },
          { threshold: [0, threshold, 0.75] },
        );
      }
      observer.observe(video);
    };

    const stop = () => {
      observer?.disconnect();
      pause();
    };

    start();

    const onMotionChange = () => {
      if (reduceMotion.matches || userPaused) stop();
      else start();
    };
    reduceMotion.addEventListener?.("change", onMotionChange);

    return () => {
      reduceMotion.removeEventListener?.("change", onMotionChange);
      stop();
    };
  }, [threshold, src, userPaused]);

  function togglePlayback() {
    const video = ref.current;
    if (!video) return;
    if (userPaused || video.paused) {
      setUserPaused(false);
      void video.play().catch(() => {});
    } else {
      setUserPaused(true);
      video.pause();
    }
  }

  return (
    <div className="relative h-full w-full">
      <video
        ref={ref}
        muted
        loop
        playsInline
        autoPlay={false}
        preload="metadata"
        poster={poster}
        aria-label={ariaLabel}
        className={className}
        disablePictureInPicture
        controlsList="nodownload noplaybackrate noremoteplayback"
      >
        {webmSrc ? <source src={webmSrc} type="video/webm" /> : null}
        <source src={src} type="video/mp4" />
      </video>
      <button
        type="button"
        onClick={togglePlayback}
        aria-pressed={userPaused}
        aria-label={userPaused ? `Reproducir video: ${ariaLabel}` : `Pausar video: ${ariaLabel}`}
        className="absolute bottom-2 right-2 grid min-h-11 min-w-11 place-items-center rounded-md border border-white/40 bg-ink/85 px-2.5 text-xs font-bold text-white shadow backdrop-blur-sm transition hover:bg-ink"
      >
        {userPaused ? "▶" : "❚❚"}
      </button>
    </div>
  );
}

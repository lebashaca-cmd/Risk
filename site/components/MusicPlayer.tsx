"use client";

import { useEffect, useRef, useState, useCallback } from "react";

const TRACKS = [
  { title: "Add Track", artist: "Artist", src: "/music/track1.mp3", cover: "/music/cover1.png" },
];

function fmt(s: number) {
  if (!s || !isFinite(s)) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export default function MusicPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [open, setOpen] = useState(false);
  const [idx, setIdx] = useState(0);

  const track = TRACKS[idx];

  useEffect(() => {
    const a = new Audio();
    a.preload = "metadata";
    a.src = TRACKS[0].src;
    audioRef.current = a;

    a.addEventListener("timeupdate", () => {
      setCurrent(a.currentTime);
      if (a.duration) setProgress(a.currentTime / a.duration);
    });
    a.addEventListener("loadedmetadata", () => setDuration(a.duration));
    a.addEventListener("ended", () => {
      setIdx((i) => (i + 1) % TRACKS.length);
    });
    a.addEventListener("play", () => setPlaying(true));
    a.addEventListener("pause", () => setPlaying(false));

    return () => { a.pause(); a.src = ""; };
  }, []);

  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    const wasPlaying = !a.paused;
    a.src = TRACKS[idx].src;
    a.load();
    if (wasPlaying) a.play().catch(() => {});
  }, [idx]);

  const toggle = useCallback(() => {
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) {
      a.play().catch((e) => console.warn("play() blocked:", e));
    } else {
      a.pause();
    }
  }, []);

  const seek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const a = audioRef.current;
    if (!a || !a.duration) return;
    a.currentTime = Number(e.target.value) * a.duration;
  };

  const prev = () => setIdx((i) => (i - 1 + TRACKS.length) % TRACKS.length);
  const next = () => setIdx((i) => (i + 1) % TRACKS.length);

  return (
    <>
      <button className="mp-fab" onClick={() => setOpen((v) => !v)} aria-label="Music player">
        <svg viewBox="0 0 24 24" fill="currentColor" width="20" height="20">
          <path fillRule="evenodd" d="M19.952 1.651a.75.75 0 0 1 .298.599V16.303a3 3 0 0 1-2.176 2.884l-1.32.377a2.553 2.553 0 1 1-1.403-4.909l2.311-.66a1.5 1.5 0 0 0 1.088-1.442V6.994l-9 2.572v9.737a3 3 0 0 1-2.176 2.884l-1.32.377a2.553 2.553 0 1 1-1.402-4.909l2.31-.66a1.5 1.5 0 0 0 1.088-1.442V5.25a.75.75 0 0 1 .544-.721l10.5-3a.75.75 0 0 1 .658.122Z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <div className="mp-card">
          <span className="mp-now">Playing Now</span>

          <div className="mp-body">
            <div className="mp-cover">
              <img src={track.cover} alt={track.title} onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
            </div>

            <div className="mp-info">
              <div className="mp-meta">
                <span className="mp-title">{track.title}</span>
                <span className="mp-artist">{track.artist}</span>
              </div>

              <div className="mp-progress-wrap">
                <span className="mp-time">{fmt(current)}</span>
                <div className="mp-track">
                  <div className="mp-track-fill" style={{ width: `${progress * 100}%` }} />
                  <input type="range" min={0} max={1} step={0.001} value={progress} onChange={seek} className="mp-range" />
                </div>
                <span className="mp-time">{fmt(duration)}</span>
              </div>

              <div className="mp-controls">
                <button className="mp-btn mp-btn-ghost" onClick={prev} aria-label="Previous">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13">
                    <path d="M9.195 18.44c1.25.714 2.805-.189 2.805-1.629v-2.34l6.945 3.968c1.25.715 2.805-.188 2.805-1.628V8.69c0-1.44-1.555-2.343-2.805-1.628L12 11.029v-2.34c0-1.44-1.555-2.343-2.805-1.628l-7.108 4.061c-1.26.72-1.26 2.536 0 3.256l7.108 4.061Z"/>
                  </svg>
                </button>

                <button className="mp-btn mp-btn-play" onClick={toggle} aria-label={playing ? "Pause" : "Play"}>
                  {playing
                    ? <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path fillRule="evenodd" d="M6.75 5.25a.75.75 0 0 1 .75-.75H9a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H7.5a.75.75 0 0 1-.75-.75V5.25Zm7.5 0A.75.75 0 0 1 15 4.5h1.5a.75.75 0 0 1 .75.75v13.5a.75.75 0 0 1-.75.75H15a.75.75 0 0 1-.75-.75V5.25Z" clipRule="evenodd"/></svg>
                    : <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14"><path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd"/></svg>
                  }
                </button>

                <button className="mp-btn mp-btn-ghost" onClick={next} aria-label="Next">
                  <svg viewBox="0 0 24 24" fill="currentColor" width="13" height="13">
                    <path d="M5.055 7.06C3.805 6.347 2.25 7.25 2.25 8.69v8.122c0 1.44 1.555 2.343 2.805 1.628L12 14.471v2.34c0 1.44 1.555 2.343 2.805 1.628l7.108-4.061c1.26-.72 1.26-2.536 0-3.256L14.805 7.06C13.555 6.347 12 7.25 12 8.69v2.34L5.055 7.06Z"/>
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <style>{`
        .mp-fab {
          position: fixed;
          bottom: 28px;
          right: 28px;
          z-index: 200;
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: rgba(246,126,244,0.08);
          border: 1px solid #F67EF4;
          color: #F67EF4;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.2s, box-shadow 0.2s;
          box-shadow: 0 4px 20px rgba(246,126,244,0.15);
        }
        .mp-fab:hover {
          background: rgba(246,126,244,0.16);
          box-shadow: 0 4px 28px rgba(246,126,244,0.3);
        }
        .mp-card {
          position: fixed;
          bottom: 90px;
          right: 28px;
          z-index: 200;
          width: 320px;
          background: rgba(246,126,244,0.05);
          border: 1px solid #F67EF4;
          border-radius: 11px;
          padding: 16px;
          display: flex;
          flex-direction: column;
          gap: 14px;
          box-shadow: 0 8px 40px rgba(246,126,244,0.12);
          backdrop-filter: blur(16px);
        }
        .mp-now {
          font-family: 'Tactic Round', sans-serif;
          font-weight: 500;
          font-size: 14px;
          color: #F67EF4;
        }
        .mp-body {
          display: flex;
          gap: 14px;
          align-items: center;
        }
        .mp-cover {
          width: 75px;
          height: 75px;
          border-radius: 8px;
          flex-shrink: 0;
          overflow: hidden;
          background: rgba(114,84,129,0.3);
        }
        .mp-cover img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          display: block;
        }
        .mp-info {
          flex: 1;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .mp-meta { display: flex; flex-direction: column; gap: 2px; }
        .mp-title {
          font-family: 'Designer', sans-serif;
          font-size: 17px;
          line-height: 1.1;
          color: #fff;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .mp-artist {
          font-family: 'Tactic Round', sans-serif;
          font-size: 13px;
          color: rgba(255,255,255,0.6);
        }
        .mp-progress-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
        }
        .mp-time {
          font-family: 'Designer', sans-serif;
          font-size: 12px;
          color: rgba(255,255,255,0.65);
          flex-shrink: 0;
          min-width: 26px;
        }
        .mp-track {
          flex: 1;
          position: relative;
          height: 8px;
          background: rgba(255,255,255,0.05);
          border: 1px solid #D8D8D8;
          border-radius: 1px;
        }
        .mp-track-fill {
          position: absolute;
          left: 0; top: 0; bottom: 0;
          background: rgba(246,126,244,0.4);
          border-radius: 1px;
          pointer-events: none;
          min-width: 0;
        }
        .mp-range {
          position: absolute;
          inset: -4px 0;
          width: 100%;
          height: calc(100% + 8px);
          opacity: 0;
          cursor: pointer;
          margin: 0;
        }
        .mp-controls {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .mp-btn {
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: opacity 0.15s;
          padding: 0;
        }
        .mp-btn:hover { opacity: 0.75; }
        .mp-btn-ghost {
          width: 31px;
          height: 31px;
          border-radius: 2px;
          background: rgba(255,255,255,0.08);
          border: 1px solid #D8D8D8;
          color: #fff;
        }
        .mp-btn-play {
          width: 31px;
          height: 31px;
          border-radius: 2px;
          background: rgba(246,126,244,0.08);
          border: 1px solid #F67EF4;
          color: #fff;
        }
        @media (max-width: 400px) {
          .mp-card { width: calc(100vw - 32px); right: 16px; }
          .mp-fab { right: 16px; bottom: 16px; }
        }
      `}</style>
    </>
  );
}

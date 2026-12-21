"use client";

import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { Pause, Play, Volume2 } from "lucide-react";
import { formatDuration } from "@/lib/format";

export interface AudioPlayerHandle {
  seekTo: (seconds: number, autoPlay?: boolean) => void;
}

interface AudioPlayerProps {
  src: string;
  initialDurationSec?: number;
  compact?: boolean;
}

const SPEEDS = [1, 1.5, 2] as const;

export const AudioPlayer = forwardRef<AudioPlayerHandle, AudioPlayerProps>(
  function AudioPlayer({ src, initialDurationSec = 0, compact = false }, ref) {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(initialDurationSec);
    const [speed, setSpeed] = useState<number>(1);

    useEffect(() => {
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(initialDurationSec);
    }, [src, initialDurationSec]);

    useImperativeHandle(ref, () => ({
      seekTo(seconds: number, autoPlay = true) {
        const el = audioRef.current;
        if (!el) return;
        const target = Math.max(0, Math.min(seconds, el.duration || seconds));
        el.currentTime = target;
        setCurrentTime(target);
        if (autoPlay) {
          el.play()
            .then(() => setIsPlaying(true))
            .catch(() => {});
        }
      },
    }));

    const togglePlay = () => {
      const el = audioRef.current;
      if (!el) return;
      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
      } else {
        el.play()
          .then(() => setIsPlaying(true))
          .catch(() => {});
      }
    };

    const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
      const next = Number(e.target.value);
      setCurrentTime(next);
      if (audioRef.current) {
        audioRef.current.currentTime = next;
      }
    };

    const cycleSpeed = (nextSpeed: number) => {
      setSpeed(nextSpeed);
      if (audioRef.current) {
        audioRef.current.playbackRate = nextSpeed;
      }
    };

    const effectiveDuration = Math.max(duration || 1, 1);

    return (
      <div
        className={`rounded-xl bg-[#141414] text-white ${
          compact ? "px-3 py-2.5" : "px-4 py-3.5"
        }`}
      >
        <audio
          ref={audioRef}
          src={src}
          preload="metadata"
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (Number.isFinite(d) && d > 0) setDuration(d);
            e.currentTarget.playbackRate = speed;
          }}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onEnded={() => setIsPlaying(false)}
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        />

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={togglePlay}
            id="audio-play-toggle"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white text-black hover:bg-white/90 transition-transform active:scale-95"
            aria-label={isPlaying ? "Pause recording" : "Play recording"}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-black" strokeWidth={1.5} />
            ) : (
              <Play className="w-4 h-4 fill-black ml-0.5" strokeWidth={1.5} />
            )}
          </button>

          <div className="flex-1 min-w-0">
            <input
              type="range"
              min={0}
              max={effectiveDuration}
              step={0.1}
              value={Math.min(currentTime, effectiveDuration)}
              onChange={handleScrub}
              aria-label="Audio playback progress"
              className="w-full h-1.5 rounded-full appearance-none bg-white/20 accent-white cursor-pointer"
            />
            <div className="mt-1.5 flex items-center justify-between text-[11px] text-white/60 tabular-nums">
              <span className="flex items-center gap-1.5">
                <Volume2 className="w-3 h-3" strokeWidth={1.5} />
                {formatDuration(currentTime)}
              </span>
              <span>{formatDuration(duration)}</span>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0 bg-white/10 rounded-lg p-0.5">
            {SPEEDS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => cycleSpeed(s)}
                className={`px-2 py-1 text-[11px] font-semibold rounded-md transition-colors tabular-nums ${
                  speed === s
                    ? "bg-white text-black"
                    : "text-white/70 hover:text-white"
                }`}
              >
                {s}x
              </button>
            ))}
          </div>
        </div>
      </div>
    );
  }
);

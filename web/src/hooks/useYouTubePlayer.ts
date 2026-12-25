import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';

export interface YouTubePlayerState {
  ready: boolean;
  playing: boolean;
  ended: boolean;
  timeSec: number;
  durationSec: number;
  errorCode: number | null;
}

export interface YouTubePlayerControls {
  play(): void;
  pause(): void;
  toggle(): void;
  seek(sec: number): void;
  setRate(rate: number): void;
}

const INITIAL_STATE: YouTubePlayerState = {
  ready: false,
  playing: false,
  ended: false,
  timeSec: 0,
  durationSec: 0,
  errorCode: null,
};

let apiPromise: Promise<void> | null = null;

function loadYouTubeApi(): Promise<void> {
  if (window.YT?.Player) return Promise.resolve();
  if (apiPromise) return apiPromise;

  apiPromise = new Promise<void>((resolve) => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previous?.();
      resolve();
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    document.head.appendChild(script);
  });
  return apiPromise;
}

export function useYouTubePlayer(
  videoId: string,
  containerRef: RefObject<HTMLDivElement | null>,
): { state: YouTubePlayerState; controls: YouTubePlayerControls } {
  const [state, setState] = useState<YouTubePlayerState>(INITIAL_STATE);
  const playerRef = useRef<YTPlayer | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!videoId || !container) {
      setState(INITIAL_STATE);
      return;
    }

    let cancelled = false;
    let player: YTPlayer | null = null;
    let timer: number | null = null;

    const child = document.createElement('div');
    container.appendChild(child);
    setState(INITIAL_STATE);

    loadYouTubeApi().then(() => {
      if (cancelled || !window.YT?.Player) return;

      player = new window.YT.Player(child, {
        videoId,
        width: '100%',
        height: '100%',
        playerVars: { rel: 0, playsinline: 1 },
        events: {
          onReady: (event) => {
            if (cancelled) return;
            const p = event.target;
            playerRef.current = p;
            const duration = p.getDuration();
            setState((s) => ({
              ...s,
              ready: true,
              durationSec: Number.isFinite(duration) && duration > 0 ? duration : s.durationSec,
            }));
            timer = window.setInterval(() => {
              if (cancelled) return;
              const time = p.getCurrentTime();
              const d = p.getDuration();
              setState((s) => ({
                ...s,
                timeSec: Number.isFinite(time) ? time : s.timeSec,
                durationSec: Number.isFinite(d) && d > 0 ? d : s.durationSec,
              }));
            }, 200);
          },
          onStateChange: (event) => {
            if (cancelled) return;
            const d = event.target.getDuration();
            setState((s) => ({
              ...s,
              playing: event.data === 1,
              ended: event.data === 0,
              durationSec: Number.isFinite(d) && d > 0 ? d : s.durationSec,
            }));
          },
          onError: (event) => {
            if (cancelled) return;
            setState((s) => ({ ...s, errorCode: event.data, playing: false, ended: false }));
          },
        },
      });
    });

    return () => {
      cancelled = true;
      if (timer !== null) window.clearInterval(timer);
      playerRef.current = null;
      try {
        player?.destroy();
      } catch {
        // 플레이어가 아직 생성되지 않았으면 무시한다.
      }
      child.remove();
    };
  }, [videoId, containerRef]);

  const play = useCallback(() => playerRef.current?.playVideo(), []);
  const pause = useCallback(() => playerRef.current?.pauseVideo(), []);
  const toggle = useCallback(() => {
    const p = playerRef.current;
    if (!p) return;
    if (p.getPlayerState() === 1) p.pauseVideo();
    else p.playVideo();
  }, []);
  const seek = useCallback((sec: number) => {
    playerRef.current?.seekTo(sec, true);
  }, []);
  const setRate = useCallback((rate: number) => {
    playerRef.current?.setPlaybackRate(rate);
  }, []);

  return { state, controls: { play, pause, toggle, seek, setRate } };
}

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  SkipForward,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import { createRoom, verifyRoom } from "../api/roomApi";
import { searchSongs } from "../api/songApi";
import {
  connectAndJoinRoom,
  disconnectSocket,
  emitCancelReservation,
  emitHostAction,
  emitReserveSong,
  emitTriggerFx,
  onNowPlaying,
  onPlaySoundFx,
  onQueueUpdated,
  onRoomError,
  onRoomStats,
  onRoomSync,
  onSocketConnect,
  onSocketDisconnect,
} from "../api/socketClient";
import {
  MOCK_SONGS,
  type QueuedSong,
  type Song,
  type SoundEffect,
} from "../data/mockData";

const HOST_ROOM_KEY = "kantahub_host_room";

const FX_LABELS: Record<SoundEffect, { label: string; emoji: string }> = {
  applause: { label: "Applause!", emoji: "👏" },
  cheer: { label: "Crowd Cheer!", emoji: "🙌" },
  airhorn: { label: "AIRHORN!", emoji: "📣" },
};

function playSynthFx(effect: SoundEffect): void {
  const AudioCtx = window.AudioContext;
  if (!AudioCtx) return;

  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  if (effect === "airhorn") {
    [440, 554.37, 659.25].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.55);
    });
  } else if (effect === "cheer") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      gain.gain.setValueAtTime(0.1, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.3);
    });
  } else {
    for (let i = 0; i < 6; i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(220 + i * 45, now + i * 0.07);
      gain.gain.setValueAtTime(0.06, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.06);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.06);
    }
  }
}

export default function HostView() {
  const [roomCode, setRoomCode] = useState<string>("");
  const [hostToken, setHostToken] = useState<string>("");
  const [roomLoading, setRoomLoading] = useState<boolean>(true);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [socketConnected, setSocketConnected] = useState<boolean>(false);

  const [catalogSongs, setCatalogSongs] = useState<Song[]>(MOCK_SONGS);
  const [currentSong, setCurrentSong] = useState<QueuedSong | null>(null);
  const [queue, setQueue] = useState<QueuedSong[]>([]);
  const [isPlaying, setIsPlaying] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [activeFx, setActiveFx] = useState<SoundEffect | null>(null);
  const [activeUsers, setActiveUsers] = useState(1);
  const [skipCount, setSkipCount] = useState(0);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fxTimerRef = useRef<number | null>(null);
  const audioEnabledRef = useRef(audioEnabled);
  audioEnabledRef.current = audioEnabled;

  async function initHostRoom(forceNew = false) {
    setRoomLoading(true);
    setRoomError(null);

    try {
      if (!forceNew) {
        const rawSaved = localStorage.getItem(HOST_ROOM_KEY);
        if (rawSaved) {
          const parsed = JSON.parse(rawSaved) as {
            room_code?: string;
            host_token?: string;
          };
          if (parsed.room_code && parsed.host_token) {
            try {
              const check = await verifyRoom(parsed.room_code);
              if (check.valid) {
                setRoomCode(check.room.room_code);
                setHostToken(parsed.host_token);
                setRoomLoading(false);
                return;
              }
            } catch {
              // Stored room expired or inactive; create a fresh one below
            }
          }
        }
      }

      const created = await createRoom("Host TV");
      localStorage.setItem(
        HOST_ROOM_KEY,
        JSON.stringify({
          room_code: created.room_code,
          host_token: created.host_token,
        })
      );
      setRoomCode(created.room_code);
      setHostToken(created.host_token);
      setCurrentSong(null);
      setQueue([]);
      setSkipCount(0);
    } catch (err) {
      setRoomError(
        (err as Error).message ||
          "Could not connect to backend API (make sure backend is running on port 4000)."
      );
    } finally {
      setRoomLoading(false);
    }
  }

  useEffect(() => {
    void initHostRoom(false);
    searchSongs("", 20)
      .then((songs) => {
        if (songs.length > 0) setCatalogSongs(songs);
      })
      .catch(() => {
        // Keep fallback songs if catalog load fails
      });
  }, []);

  const triggerFxDisplay = useCallback((effect: SoundEffect) => {
    setActiveFx(effect);
    if (audioEnabledRef.current) {
      playSynthFx(effect);
    }
    if (fxTimerRef.current) {
      window.clearTimeout(fxTimerRef.current);
    }
    fxTimerRef.current = window.setTimeout(() => setActiveFx(null), 2200);
  }, []);

  // Connect to Socket.io as Host once roomCode + hostToken exist
  useEffect(() => {
    if (!roomCode || !hostToken) return;

    const joinAsHost = () => {
      setSocketConnected(true);
      connectAndJoinRoom({
        room_code: roomCode,
        user_name: "Host TV",
        role: "host",
        host_token: hostToken,
      });
    };

    const offConnect = onSocketConnect(joinAsHost);
    const offDisconnect = onSocketDisconnect(() => setSocketConnected(false));

    const offSync = onRoomSync((data) => {
      setCurrentSong(data.current_song);
      setIsPlaying(data.is_playing);
      setQueue(data.queue);
      setActiveUsers(data.active_users);
      setSkipCount(data.skip_count);
    });

    const offNowPlaying = onNowPlaying((data) => {
      setCurrentSong(data.current_song);
      setIsPlaying(data.is_playing);
      setSkipCount(0);
    });

    const offQueueUpdated = onQueueUpdated((data) => {
      setQueue(data.queue);
    });

    const offStats = onRoomStats((data) => {
      setActiveUsers(data.active_users);
      setSkipCount(data.skip_count);
    });

    const offFx = onPlaySoundFx((data) => {
      triggerFxDisplay(data.effect);
    });

    const offErr = onRoomError((data) => {
      setRoomError(data.message);
    });

    joinAsHost();

    return () => {
      offConnect();
      offDisconnect();
      offSync();
      offNowPlaying();
      offQueueUpdated();
      offStats();
      offFx();
      offErr();
      disconnectSocket();
      setSocketConnected(false);
    };
  }, [roomCode, hostToken, triggerFxDisplay]);

  // Sync YouTube iframe playback whenever isPlaying changes
  useEffect(() => {
    if (!currentSong) return;
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({
        event: "command",
        func: isPlaying ? "playVideo" : "pauseVideo",
        args: "",
      }),
      "*"
    );
  }, [isPlaying, currentSong]);

  // Listen for YouTube video end (playerState === 0) to auto-advance FIFO queue
  useEffect(() => {
    if (!roomCode || !hostToken || !currentSong) return;

    function handleMessage(event: MessageEvent) {
      if (typeof event.data !== "string") return;
      try {
        const msg = JSON.parse(event.data) as {
          event?: string;
          info?: number;
        };
        if (msg.event === "onStateChange" && msg.info === 0) {
          emitHostAction({
            room_code: roomCode,
            host_token: hostToken,
            action: "next",
          });
        }
      } catch {
        // Ignore non-JSON postMessages
      }
    }

    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, [roomCode, hostToken, currentSong]);

  const joinUrl = roomCode
    ? `${window.location.origin}/join/${roomCode}`
    : window.location.origin;

  function handleTogglePlay() {
    if (!currentSong || !roomCode || !hostToken) return;
    emitHostAction({
      room_code: roomCode,
      host_token: hostToken,
      action: isPlaying ? "pause" : "play",
    });
  }

  function handleNextSong() {
    if (!roomCode || !hostToken) return;
    emitHostAction({
      room_code: roomCode,
      host_token: hostToken,
      action: "next",
    });
  }

  function handleSimulateReserve() {
    if (!roomCode) return;
    const playable = catalogSongs.filter(
      (s) => !s.youtube_video_id.startsWith("TBD_")
    );
    const pool = playable.length > 0 ? playable : catalogSongs;
    const sample = pool[Math.floor(Math.random() * pool.length)];
    if (!sample) return;

    const singers = ["Mark", "Ana", "Lito", "Nino"];
    const singer = singers[Math.floor(Math.random() * singers.length)];

    emitReserveSong({
      room_code: roomCode,
      song_id: sample.id,
      singer,
      guest_id: `host-sim-${singer.toLowerCase()}`,
    });
  }

  function handleHostRemoveQueued(queueId: string) {
    if (!roomCode || !hostToken) return;
    emitCancelReservation({
      room_code: roomCode,
      queue_id: queueId,
      host_token: hostToken,
    });
  }

  function handleTriggerFx(effect: SoundEffect) {
    if (!roomCode) return;
    emitTriggerFx({ room_code: roomCode, effect });
  }

  if (roomLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-3 px-4">
        <Mic2 className="w-10 h-10 text-fuchsia-400 animate-pulse" />
        <p className="text-sm text-zinc-400">
          Creating party room in PostgreSQL + Redis...
        </p>
      </div>
    );
  }

  if (roomError) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-bold text-rose-400">Room Connection Error</h1>
        <p className="text-sm text-zinc-400 max-w-md">{roomError}</p>
        <div className="flex gap-3">
          <Link
            to="/"
            className="px-4 py-2 rounded-xl bg-zinc-900 border border-zinc-800 text-sm font-medium hover:bg-zinc-800"
          >
            ← Back to Home
          </Link>
          <button
            type="button"
            onClick={() => void initHostRoom(true)}
            className="px-4 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-sm font-semibold cursor-pointer"
          >
            Create Fresh Room
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col justify-between p-4 sm:p-6 gap-4">
      {/* Sound FX Floating Toast */}
      {activeFx && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-2xl bg-fuchsia-600 text-white font-extrabold text-lg shadow-2xl shadow-fuchsia-600/40 animate-bounce flex items-center gap-2">
          <span>{FX_LABELS[activeFx].emoji}</span>
          <span>{FX_LABELS[activeFx].label}</span>
        </div>
      )}

      {/* Top Status Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-zinc-800/80">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-zinc-400 hover:text-zinc-100 transition"
            title="Back to Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </Link>
          <div className="flex items-center gap-2 font-extrabold text-xl tracking-tight">
            <Mic2 className="w-6 h-6 text-fuchsia-400" />
            <span>
              Kanta<span className="text-fuchsia-400">Hub</span>
            </span>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-medium ${
              socketConnected
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
            }`}
          >
            {socketConnected ? (
              <>
                <Wifi className="w-3.5 h-3.5" />
                Live Sync
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5" />
                Connecting...
              </>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void initHostRoom(true)}
            className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-zinc-700 text-xs font-medium flex items-center gap-1.5 text-zinc-300 cursor-pointer"
            title="Generate a fresh party room"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            New Room
          </button>

          <button
            type="button"
            onClick={() => setAudioEnabled((prev) => !prev)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              audioEnabled
                ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                : "bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200"
            }`}
          >
            {audioEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5" />
                Sound FX On
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5" />
                Enable Sound FX
              </>
            )}
          </button>

          <div className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium flex items-center gap-1.5 text-zinc-300">
            <Users className="w-3.5 h-3.5 text-cyan-400" />
            <span>{activeUsers} in room</span>
          </div>

          <div className="px-3.5 py-1.5 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/40 text-fuchsia-300 font-mono text-sm font-bold tracking-wider">
            {roomCode}
          </div>
        </div>
      </header>

      {/* Main Stage Grid */}
      <main className="grid grid-cols-1 lg:grid-cols-12 gap-5 flex-1 items-stretch">
        {/* Left: Video Player + Now Singing + Host Controls */}
        <section className="lg:col-span-8 flex flex-col gap-4">
          <div className="relative aspect-video w-full rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 shadow-2xl">
            {currentSong ? (
              <>
                <iframe
                  ref={iframeRef}
                  key={currentSong.queue_id}
                  src={`https://www.youtube.com/embed/${currentSong.youtube_video_id}?autoplay=1&enablejsapi=1&rel=0&origin=${encodeURIComponent(window.location.origin)}`}
                  title={`${currentSong.title} Karaoke`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                  onLoad={() => {
                    iframeRef.current?.contentWindow?.postMessage(
                      JSON.stringify({ event: "listening", id: 1 }),
                      "*"
                    );
                  }}
                  className="w-full h-full border-0"
                />
                {!isPlaying && (
                  <div className="absolute inset-0 bg-zinc-950/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2 pointer-events-none">
                    <Pause className="w-12 h-12 text-fuchsia-400" />
                    <span className="text-lg font-bold tracking-wide">PAUSED</span>
                  </div>
                )}
              </>
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-center p-6 space-y-3">
                <Sparkles className="w-12 h-12 text-fuchsia-400/80" />
                <h2 className="text-2xl font-bold">Room {roomCode} Is Live!</h2>
                <p className="text-sm text-zinc-400 max-w-md">
                  Scan the QR code on your phone to reserve a song—it will start
                  playing right here automatically!
                </p>
              </div>
            )}
          </div>

          {/* Now Singing Banner & Host Playback Controls */}
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-fuchsia-400">
                <span>{currentSong ? "Now Singing" : "Waiting for Singer"}</span>
                {currentSong && skipCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 normal-case">
                    {skipCount} skip vote{skipCount > 1 ? "s" : ""}
                  </span>
                )}
              </div>
              {currentSong ? (
                <>
                  <h1 className="text-xl sm:text-2xl font-bold truncate">
                    {currentSong.title}{" "}
                    <span className="text-zinc-400 font-normal text-base">
                      — {currentSong.artist}
                    </span>
                  </h1>
                  <div className="inline-flex items-center gap-1.5 text-sm text-cyan-300 font-medium">
                    <Mic2 className="w-3.5 h-3.5" />
                    Singer: {currentSong.singer}
                  </div>
                </>
              ) : (
                <div className="text-lg font-semibold text-zinc-400">
                  No active track right now
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!currentSong}
                className="px-4 py-2.5 rounded-xl bg-zinc-800 hover:bg-zinc-700 disabled:opacity-40 text-sm font-semibold flex items-center gap-2 transition cursor-pointer"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Play
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleNextSong}
                disabled={!currentSong && queue.length === 0}
                className="px-4 py-2.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-2 transition cursor-pointer"
              >
                <SkipForward className="w-4 h-4" />
                Next Song
              </button>
            </div>
          </div>
        </section>

        {/* Right: QR Join Card + Soundboard Preview */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-5 flex flex-col items-center text-center space-y-4">
            <div className="space-y-1">
              <h2 className="text-lg font-bold">Scan to Reserve Songs</h2>
              <p className="text-xs text-zinc-400">
                No app download — opens straight in your phone browser
              </p>
            </div>

            <div className="p-3.5 rounded-2xl bg-white shadow-lg">
              <QRCodeSVG value={joinUrl} size={172} level="M" />
            </div>

            <div className="space-y-1 w-full">
              <div className="text-xs text-zinc-400">Room Code</div>
              <div className="text-2xl font-mono font-extrabold tracking-widest text-fuchsia-400">
                {roomCode}
              </div>
              <Link
                to={`/join/${roomCode}`}
                className="inline-block mt-1 text-xs text-cyan-400 hover:underline break-all"
              >
                Open Phone Remote ({`/join/${roomCode}`}) →
              </Link>
            </div>

            <button
              type="button"
              onClick={handleSimulateReserve}
              className="w-full py-2.5 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Test Live Reserve (via Socket.io)
            </button>
          </div>

          {/* Soundboard FX Preview */}
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Soundboard FX Test
              </span>
              <span className="text-xs text-zinc-500">TV Speakers</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(Object.keys(FX_LABELS) as SoundEffect[]).map((fx) => (
                <button
                  key={fx}
                  type="button"
                  onClick={() => handleTriggerFx(fx)}
                  className="py-2.5 px-2 rounded-xl bg-zinc-950 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold flex flex-col items-center gap-1 transition cursor-pointer"
                >
                  <span className="text-base">{FX_LABELS[fx].emoji}</span>
                  <span>{fx.charAt(0).toUpperCase() + fx.slice(1)}</span>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>

      {/* Bottom FIFO Upcoming Queue Ticker */}
      <footer className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-400">
            <ListMusic className="w-4 h-4 text-cyan-400" />
            <span>Up Next — Redis FIFO Queue ({queue.length})</span>
          </div>
          <span className="text-xs text-zinc-500">First-Come, First-Served</span>
        </div>

        {queue.length === 0 ? (
          <div className="text-sm text-zinc-500 italic">
            No songs waiting in line yet.
          </div>
        ) : (
          <div className="flex gap-3 overflow-x-auto pb-1">
            {queue.map((item, idx) => (
              <div
                key={item.queue_id}
                className={`shrink-0 min-w-56 rounded-xl px-4 py-2.5 border ${
                  idx === 0
                    ? "bg-fuchsia-500/10 border-fuchsia-500/40"
                    : "bg-zinc-950 border-zinc-800"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`font-mono font-bold ${
                      idx === 0 ? "text-fuchsia-300" : "text-zinc-400"
                    }`}
                  >
                    #{idx + 1} {idx === 0 ? "• NEXT" : ""}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="text-cyan-300 font-medium">{item.singer}</span>
                    <button
                      type="button"
                      onClick={() => handleHostRemoveQueued(item.queue_id)}
                      className="text-zinc-500 hover:text-rose-400 transition cursor-pointer"
                      title="Remove from queue (Host)"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="font-semibold text-sm truncate mt-0.5">
                  {item.title}
                </div>
                <div className="text-xs text-zinc-400 truncate">{item.artist}</div>
              </div>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
}

import { useRef, useState } from "react";
import {
  ArrowLeft,
  ListMusic,
  Mic2,
  Pause,
  Play,
  Plus,
  SkipForward,
  Sparkles,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { Link } from "react-router-dom";
import {
  INITIAL_CURRENT_SONG,
  INITIAL_MOCK_QUEUE,
  MOCK_ROOM_CODE,
  MOCK_SONGS,
  type QueuedSong,
  type SoundEffect,
} from "../data/mockData";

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
    // Applause: short rhythmic percussive bursts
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
  const [roomCode] = useState(MOCK_ROOM_CODE);
  const [currentSong, setCurrentSong] = useState<QueuedSong | null>(
    INITIAL_CURRENT_SONG
  );
  const [queue, setQueue] = useState<QueuedSong[]>(INITIAL_MOCK_QUEUE);
  const [isPlaying, setIsPlaying] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [activeFx, setActiveFx] = useState<SoundEffect | null>(null);
  const [activeUsers] = useState(4);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const fxTimerRef = useRef<number | null>(null);

  const joinUrl = `${window.location.origin}/join/${roomCode}`;

  function sendYouTubeCommand(func: "playVideo" | "pauseVideo") {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: "command", func, args: "" }),
      "*"
    );
  }

  function handleTogglePlay() {
    if (!currentSong) return;
    const next = !isPlaying;
    setIsPlaying(next);
    sendYouTubeCommand(next ? "playVideo" : "pauseVideo");
  }

  function handleNextSong() {
    if (queue.length === 0) {
      setCurrentSong(null);
      setIsPlaying(false);
      return;
    }
    const [nextUp, ...rest] = queue;
    setCurrentSong(nextUp);
    setQueue(rest);
    setIsPlaying(true);
  }

  function handleSimulateReserve() {
    const sample = MOCK_SONGS[Math.floor(Math.random() * MOCK_SONGS.length)];
    const singers = ["Mark", "Ana", "Lito", "Nino"];
    const singer = singers[Math.floor(Math.random() * singers.length)];

    const newItem: QueuedSong = {
      queue_id: `mock-q-${Date.now()}`,
      song_id: sample.id,
      title: sample.title,
      artist: sample.artist,
      singer,
      guest_id: `guest-${singer.toLowerCase()}`,
      youtube_video_id: sample.youtube_video_id,
      reserved_at: Date.now(),
    };

    if (!currentSong) {
      setCurrentSong(newItem);
      setIsPlaying(true);
      return;
    }
    setQueue((prev) => [...prev, newItem]);
  }

  function handleTriggerFx(effect: SoundEffect) {
    setActiveFx(effect);
    if (audioEnabled) {
      playSynthFx(effect);
    }
    if (fxTimerRef.current) {
      window.clearTimeout(fxTimerRef.current);
    }
    fxTimerRef.current = window.setTimeout(() => setActiveFx(null), 2200);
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
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-medium">
            Mock Mode (Goal 3.2)
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
                  src={`https://www.youtube.com/embed/${currentSong.youtube_video_id}?autoplay=1&enablejsapi=1&rel=0`}
                  title={`${currentSong.title} Karaoke`}
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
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
                <h2 className="text-2xl font-bold">Queue is Empty!</h2>
                <p className="text-sm text-zinc-400 max-w-md">
                  Scan the QR code on the right to reserve the next song, or click{" "}
                  <span className="text-cyan-300 font-medium">Simulate Guest Reserve</span>{" "}
                  to test adding a track.
                </p>
              </div>
            )}
          </div>

          {/* Now Singing Banner & Host Playback Controls */}
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-semibold uppercase tracking-wider text-fuchsia-400">
                {currentSong ? "Now Singing" : "Waiting for Singer"}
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
                Preview Phone Remote ({`/join/${roomCode}`}) →
              </Link>
            </div>

            <button
              type="button"
              onClick={handleSimulateReserve}
              className="w-full py-2.5 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/40 text-cyan-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Simulate Guest Reserve (Mock FIFO)
            </button>
          </div>

          {/* Soundboard FX Preview */}
          <div className="rounded-2xl bg-zinc-900/90 border border-zinc-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Soundboard FX Preview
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
            <span>Up Next — FIFO Reservation Queue ({queue.length})</span>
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
                  <span className="text-cyan-300 font-medium">{item.singer}</span>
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

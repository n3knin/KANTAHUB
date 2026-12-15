import { useState, type FormEvent } from "react";
import { Mic2, Smartphone, Tv, Sparkles, ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";

export default function HomePage() {
  const navigate = useNavigate();
  const [roomCode, setRoomCode] = useState("");

  function handleJoinSubmit(e: FormEvent) {
    e.preventDefault();
    const cleaned = roomCode.trim().toUpperCase();
    if (!cleaned) return;
    navigate(`/join/${cleaned}`);
  }

  return (
    <div className="relative min-h-screen flex flex-col items-center justify-center px-4 py-12 overflow-hidden">
      {/* Ambient KTV neon glow */}
      <div className="pointer-events-none absolute -top-32 left-1/2 -translate-x-1/2 h-80 w-80 rounded-full bg-fuchsia-600/20 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-1/4 h-72 w-72 rounded-full bg-cyan-500/15 blur-3xl" />

      <div className="relative z-10 w-full max-w-3xl space-y-8">
        {/* Brand Header */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-zinc-900 border border-zinc-800 text-xs font-medium text-fuchsia-300">
            <Sparkles className="w-3.5 h-3.5" />
            Smart Videoke &amp; FIFO Song Queue
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight flex items-center justify-center gap-3">
            <Mic2 className="w-10 h-10 text-fuchsia-400" />
            <span>
              Kanta<span className="text-fuchsia-400">Hub</span>
            </span>
          </h1>
          <p className="text-sm sm:text-base text-zinc-400 max-w-md mx-auto">
            No songbooks, no remote fights. Open the TV screen, scan the QR code on your phone, and reserve your turn in line.
          </p>
        </div>

        {/* Two Main Modes: Host TV vs Guest Phone */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Card 1: Host TV */}
          <div className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-6 flex flex-col justify-between space-y-6 hover:border-fuchsia-500/50 transition">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-fuchsia-500/15 border border-fuchsia-500/30 flex items-center justify-center text-fuchsia-400">
                <Tv className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold">Host a Party (TV)</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Launch the big screen with the YouTube karaoke player, QR code for guests, and live upcoming queue ticker.
              </p>
            </div>

            <button
              type="button"
              onClick={() => navigate("/host")}
              className="w-full py-3 px-4 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Open Host TV Screen
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          {/* Card 2: Join on Phone */}
          <form
            onSubmit={handleJoinSubmit}
            className="rounded-2xl bg-zinc-900/80 border border-zinc-800 p-6 flex flex-col justify-between space-y-6 hover:border-cyan-500/50 transition"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400">
                <Smartphone className="w-6 h-6" />
              </div>
              <h2 className="text-xl font-bold">Join Room (Phone)</h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Enter the room code shown on the TV (or scan its QR code) to search songs and reserve your turn.
              </p>

              <input
                type="text"
                value={roomCode}
                onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                placeholder="e.g. KTV-A4ZV"
                maxLength={10}
                className="w-full mt-2 px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none text-sm font-mono uppercase tracking-wider placeholder:normal-case placeholder:tracking-normal placeholder:text-zinc-600"
              />
            </div>

            <button
              type="submit"
              disabled={!roomCode.trim()}
              className="w-full py-3 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 disabled:hover:bg-cyan-500 text-zinc-950 font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
            >
              Open Mobile Remote
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* Footer note */}
        <p className="text-center text-xs text-zinc-500">
          Phase 3 (Mock UI Mode) — Goal 3.1 Landing Page
        </p>
      </div>
    </div>
  );
}

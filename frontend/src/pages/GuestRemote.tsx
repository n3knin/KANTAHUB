import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ListMusic,
  Mic2,
  Plus,
  Search,
  SkipForward,
  Sparkles,
  Trash2,
  User,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { verifyRoom } from "../api/roomApi";
import { searchSongs } from "../api/songApi";
import {
  connectAndJoinRoom,
  disconnectSocket,
  emitCancelReservation,
  emitReserveSong,
  emitTriggerFx,
  emitVoteSkip,
  onNowPlaying,
  onQueueUpdated,
  onRoomError,
  onRoomStats,
  onRoomSync,
  onSocketConnect,
  onSocketDisconnect,
} from "../api/socketClient";
import type { QueuedSong, Song, SoundEffect } from "../data/mockData";

const GUEST_ID_KEY = "kantahub_guest_id";
const USER_NAME_KEY = "kantahub_user_name";

function getOrCreateGuestId(): string {
  const existing = localStorage.getItem(GUEST_ID_KEY);
  if (existing) return existing;

  const generated =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? `guest-${crypto.randomUUID()}`
      : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  localStorage.setItem(GUEST_ID_KEY, generated);
  return generated;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function computeSkipThreshold(activeUsers: number): number {
  const estimatedGuests = Math.max(1, activeUsers - 1);
  return estimatedGuests === 1 ? 1 : Math.max(2, Math.ceil(estimatedGuests / 2));
}

export default function GuestRemote() {
  const { code } = useParams();
  const roomCode = (code || "").trim().toUpperCase();

  const [roomStatus, setRoomStatus] = useState<"checking" | "valid" | "invalid">(
    "checking"
  );
  const [roomError, setRoomError] = useState<string>("");
  const [socketConnected, setSocketConnected] = useState<boolean>(false);

  const [guestId] = useState<string>(() => getOrCreateGuestId());
  const [savedName, setSavedName] = useState<string>(
    () => localStorage.getItem(USER_NAME_KEY) || ""
  );
  const [nameInput, setNameInput] = useState<string>(savedName);
  const [isEditingName, setIsEditingName] = useState<boolean>(!savedName);

  const [activeTab, setActiveTab] = useState<"songs" | "queue">("songs");
  const [searchQuery, setSearchQuery] = useState("");
  const [songs, setSongs] = useState<Song[]>([]);
  const [songsLoading, setSongsLoading] = useState<boolean>(false);
  const [songsError, setSongsError] = useState<string | null>(null);

  const [currentSong, setCurrentSong] = useState<QueuedSong | null>(null);
  const [queue, setQueue] = useState<QueuedSong[]>([]);
  const [hasVotedSkip, setHasVotedSkip] = useState(false);
  const [skipCount, setSkipCount] = useState(0);
  const [skipThreshold, setSkipThreshold] = useState(1);

  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const lastQueueIdRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  function showToast(msg: string) {
    setToast(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }

  // 1. Verify room exists in PostgreSQL via REST API
  useEffect(() => {
    if (!roomCode) {
      setRoomStatus("invalid");
      setRoomError("Room code is missing.");
      return;
    }

    let cancelled = false;
    setRoomStatus("checking");
    setRoomError("");

    verifyRoom(roomCode)
      .then(() => {
        if (!cancelled) setRoomStatus("valid");
      })
      .catch((err) => {
        if (!cancelled) {
          setRoomStatus("invalid");
          setRoomError(
            (err as Error).message || "Room not found or backend unreachable."
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, [roomCode]);

  // 2. Connect to Socket.io once room is valid and nickname is set
  useEffect(() => {
    if (roomStatus !== "valid" || isEditingName || !savedName) return;

    const joinAsGuest = () => {
      setSocketConnected(true);
      connectAndJoinRoom({
        room_code: roomCode,
        user_name: savedName,
        guest_id: guestId,
        role: "guest",
      });
    };

    const offConnect = onSocketConnect(joinAsGuest);
    const offDisconnect = onSocketDisconnect(() => setSocketConnected(false));

    const offSync = onRoomSync((data) => {
      lastQueueIdRef.current = data.current_song?.queue_id ?? null;
      setCurrentSong(data.current_song);
      setQueue(data.queue);
      setSkipCount(data.skip_count);
      setSkipThreshold(computeSkipThreshold(data.active_users));
    });

    const offNowPlaying = onNowPlaying((data) => {
      const nextId = data.current_song?.queue_id ?? null;
      if (nextId !== lastQueueIdRef.current) {
        lastQueueIdRef.current = nextId;
        setHasVotedSkip(false);
      }
      setCurrentSong(data.current_song);
      setSkipCount(0);
    });

    const offQueueUpdated = onQueueUpdated((data) => {
      setQueue(data.queue);
    });

    const offStats = onRoomStats((data) => {
      setSkipCount(data.skip_count);
      setSkipThreshold(
        data.skip_threshold ?? computeSkipThreshold(data.active_users)
      );
    });

    const offErr = onRoomError((data) => {
      showToast(data.message);
    });

    joinAsGuest();

    return () => {
      offConnect();
      offDisconnect();
      offSync();
      offNowPlaying();
      offQueueUpdated();
      offStats();
      offErr();
      disconnectSocket();
      setSocketConnected(false);
    };
  }, [roomStatus, isEditingName, savedName, roomCode, guestId]);

  // 3. Search PostgreSQL song catalog (debounced) once room is verified
  useEffect(() => {
    if (roomStatus !== "valid") return;

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSongsLoading(true);
      setSongsError(null);

      searchSongs(searchQuery, 20, controller.signal)
        .then((rows) => {
          setSongs(rows);
        })
        .catch((err) => {
          if ((err as Error).name !== "AbortError") {
            setSongsError((err as Error).message || "Failed to load songs.");
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setSongsLoading(false);
          }
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [roomStatus, searchQuery]);

  function handleSaveNickname(e: FormEvent) {
    e.preventDefault();
    const cleaned = nameInput.trim().slice(0, 100);
    if (!cleaned) return;
    localStorage.setItem(USER_NAME_KEY, cleaned);
    setSavedName(cleaned);
    setIsEditingName(false);
  }

  function handleReserve(song: Song) {
    emitReserveSong({
      room_code: roomCode,
      song_id: song.id,
      singer: savedName,
      guest_id: guestId,
    });
    showToast(`Reserved "${song.title}"!`);
  }

  function handleCancelReservation(item: QueuedSong) {
    if (item.guest_id !== guestId) return;
    emitCancelReservation({
      room_code: roomCode,
      queue_id: item.queue_id,
      guest_id: guestId,
    });
    showToast(`Cancelled "${item.title}"`);
  }

  function handleVoteSkip() {
    if (!currentSong || hasVotedSkip) return;
    setHasVotedSkip(true);
    emitVoteSkip({
      room_code: roomCode,
      guest_id: guestId,
    });
    showToast("Skip vote sent!");
  }

  function handleTriggerFx(effect: SoundEffect) {
    emitTriggerFx({ room_code: roomCode, effect });
    const label =
      effect === "applause"
        ? "👏 Applause"
        : effect === "cheer"
          ? "🙌 Cheer"
          : "📣 Airhorn";
    showToast(`Sent ${label} to TV speakers!`);
  }

  if (roomStatus === "checking") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-3 px-4">
        <Mic2 className="w-8 h-8 text-cyan-400 animate-pulse" />
        <p className="text-sm text-zinc-400">Verifying room {roomCode}...</p>
      </div>
    );
  }

  if (roomStatus === "invalid") {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-bold text-rose-400">Room Unavailable</h1>
        <p className="text-sm text-zinc-400 max-w-sm">
          {roomError} (Make sure the backend is running on port 4000 and open{" "}
          <span className="text-fuchsia-300 font-mono">/host</span> first to create a
          room.)
        </p>
        <Link
          to="/"
          className="px-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:bg-zinc-800 text-sm font-medium"
        >
          ← Back to Home
        </Link>
      </div>
    );
  }

  if (isEditingName) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center px-4">
        <form
          onSubmit={handleSaveNickname}
          className="w-full max-w-sm rounded-2xl bg-zinc-900 border border-zinc-800 p-6 space-y-5"
        >
          <div className="space-y-2 text-center">
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300 font-mono text-xs font-bold">
              Room: {roomCode}
            </div>
            <h1 className="text-2xl font-bold">Join Party Remote</h1>
            <p className="text-xs text-zinc-400">
              Your nickname appears on the TV screen when your reserved song plays.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Your Nickname
            </label>
            <input
              type="text"
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
              placeholder="e.g. Mark"
              maxLength={40}
              autoFocus
              className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-950 border border-zinc-800 focus:border-cyan-400 focus:outline-none text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={!nameInput.trim()}
            className="w-full py-3 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-zinc-950 font-bold text-sm transition cursor-pointer"
          >
            Enter Room →
          </button>

          <div className="text-center">
            <Link to="/" className="text-xs text-zinc-500 hover:text-zinc-300">
              ← Back to Home
            </Link>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-10">
      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm px-4 py-2.5 rounded-xl bg-zinc-800 border border-cyan-500/40 text-center text-xs font-semibold text-cyan-200 shadow-xl">
          {toast}
        </div>
      )}

      <div className="max-w-md mx-auto px-4 pt-4 space-y-4">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="p-2 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-100"
              title="Back to Home"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-sm font-bold text-fuchsia-400">
                  {roomCode}
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                    socketConnected
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : "bg-amber-500/10 border-amber-500/30 text-amber-300"
                  }`}
                >
                  {socketConnected ? (
                    <>
                      <Wifi className="w-3 h-3" />
                      Live
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3" />
                      ...
                    </>
                  )}
                </span>
              </div>
              <div className="text-[11px] text-zinc-500">Mobile Remote</div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setNameInput(savedName);
              setIsEditingName(true);
            }}
            className="px-3 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 text-xs font-medium flex items-center gap-1.5 text-zinc-300 hover:border-zinc-700 cursor-pointer"
          >
            <User className="w-3.5 h-3.5 text-cyan-400" />
            <span className="max-w-24 truncate">{savedName}</span>
          </button>
        </header>

        {/* Now Playing + Vote Skip */}
        <section className="rounded-2xl bg-zinc-900 border border-zinc-800 p-4 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-fuchsia-400 flex items-center gap-1">
                <Mic2 className="w-3 h-3" />
                {currentSong ? "Now Singing on TV" : "TV Is Idle"}
              </div>
              {currentSong ? (
                <>
                  <div className="font-bold text-base truncate">
                    {currentSong.title}
                  </div>
                  <div className="text-xs text-zinc-400 truncate">
                    {currentSong.artist} •{" "}
                    <span className="text-cyan-300 font-medium">
                      {currentSong.singer}
                    </span>
                  </div>
                </>
              ) : (
                <div className="text-xs text-zinc-400">
                  Reserve a song below to start playing on the TV!
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={handleVoteSkip}
              disabled={!currentSong || hasVotedSkip || !socketConnected}
              className={`shrink-0 px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                hasVotedSkip
                  ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                  : "bg-zinc-950 hover:bg-zinc-800 border-zinc-700 text-zinc-200 disabled:opacity-40"
              }`}
            >
              <SkipForward className="w-3.5 h-3.5" />
              {hasVotedSkip
                ? `Voted (${skipCount}/${skipThreshold})`
                : `Vote Skip (${skipCount}/${skipThreshold})`}
            </button>
          </div>
        </section>

        {/* Soundboard FX Strip */}
        <section className="grid grid-cols-3 gap-2">
          <button
            type="button"
            disabled={!socketConnected}
            onClick={() => handleTriggerFx("applause")}
            className="py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <span>👏</span> Applause
          </button>
          <button
            type="button"
            disabled={!socketConnected}
            onClick={() => handleTriggerFx("cheer")}
            className="py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <span>🙌</span> Cheer
          </button>
          <button
            type="button"
            disabled={!socketConnected}
            onClick={() => handleTriggerFx("airhorn")}
            className="py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 disabled:opacity-40 border border-zinc-800 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <span>📣</span> Airhorn
          </button>
        </section>

        {/* Tabs: Songbook vs FIFO Queue */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800">
          <button
            type="button"
            onClick={() => setActiveTab("songs")}
            className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === "songs"
                ? "bg-fuchsia-600 text-white"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Songbook
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("queue")}
            className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer ${
              activeTab === "queue"
                ? "bg-cyan-500 text-zinc-950"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <ListMusic className="w-3.5 h-3.5" />
            Queue ({queue.length})
          </button>
        </div>

        {/* Tab 1: Search & Reserve (PostgreSQL REST + Socket.io Reserve) */}
        {activeTab === "songs" ? (
          <section className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title or artist in PostgreSQL..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-zinc-900 border border-zinc-800 focus:border-fuchsia-500 focus:outline-none text-sm"
              />
            </div>

            {songsError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300">
                {songsError}
              </div>
            )}

            <div className="space-y-2">
              {songsLoading ? (
                <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-6 text-center text-xs text-zinc-400">
                  Searching PostgreSQL songbook...
                </div>
              ) : songs.length === 0 ? (
                <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-6 text-center text-xs text-zinc-400">
                  No songs matched &ldquo;{searchQuery}&rdquo;.
                </div>
              ) : (
                songs.map((song) => (
                  <div
                    key={song.id}
                    className="rounded-2xl bg-zinc-900 border border-zinc-800 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-sm truncate">
                        {song.title}
                      </div>
                      <div className="text-xs text-zinc-400 truncate">
                        {song.artist} • {song.language} •{" "}
                        {formatDuration(song.duration_seconds)}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!socketConnected}
                      onClick={() => handleReserve(song)}
                      className="shrink-0 px-3.5 py-2 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-40 text-white text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Reserve
                    </button>
                  </div>
                ))
              )}
            </div>
          </section>
        ) : (
          /* Tab 2: Live Redis FIFO Queue */
          <section className="space-y-2">
            {queue.length === 0 ? (
              <div className="rounded-2xl bg-zinc-900 border border-zinc-800 p-6 text-center space-y-2">
                <Sparkles className="w-6 h-6 text-cyan-400 mx-auto" />
                <div className="text-sm font-semibold">Line is empty</div>
                <p className="text-xs text-zinc-400">
                  Switch to Songbook to reserve the next track!
                </p>
              </div>
            ) : (
              queue.map((item, idx) => {
                const isMine = item.guest_id === guestId;
                return (
                  <div
                    key={item.queue_id}
                    className={`rounded-2xl p-3.5 border flex items-center justify-between gap-3 ${
                      isMine
                        ? "bg-cyan-500/10 border-cyan-500/40"
                        : "bg-zinc-900 border-zinc-800"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-center font-mono text-xs font-bold text-zinc-300 shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">
                          {item.title}
                        </div>
                        <div className="text-xs text-zinc-400 truncate">
                          {item.artist} •{" "}
                          <span className="text-cyan-300 font-medium">
                            {item.singer}
                            {isMine ? " (You)" : ""}
                          </span>
                        </div>
                      </div>
                    </div>

                    {isMine && (
                      <button
                        type="button"
                        onClick={() => handleCancelReservation(item)}
                        className="shrink-0 px-2.5 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                        title="Cancel your reservation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </section>
        )}
      </div>
    </div>
  );
}

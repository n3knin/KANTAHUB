import { io, type Socket } from "socket.io-client";
import type { QueuedSong, SoundEffect } from "../data/mockData";

export interface RoomSyncPayload {
  room_code: string;
  current_song: QueuedSong | null;
  is_playing: boolean;
  queue: QueuedSong[];
  active_users: number;
  skip_count: number;
}

export interface NowPlayingPayload {
  current_song: QueuedSong | null;
  is_playing: boolean;
}

export interface QueueUpdatedPayload {
  queue: QueuedSong[];
}

export interface RoomStatsPayload {
  active_users: number;
  skip_count: number;
  skip_threshold?: number;
}

export interface PlaySoundFxPayload {
  effect: SoundEffect;
}

export interface RoomErrorPayload {
  message: string;
}

// Connects to same origin ("/"); Vite dev proxy (or Nginx in prod) routes /socket.io -> :4000
export const socket: Socket = io({
  path: "/socket.io",
  autoConnect: false,
});

export function connectAndJoinRoom(payload: {
  room_code: string;
  user_name: string;
  role: "guest" | "host";
  guest_id?: string;
  host_token?: string;
}): void {
  if (!socket.connected) {
    socket.connect();
  }
  socket.emit("join_room", payload);
}

export function disconnectSocket(): void {
  if (socket.connected) {
    socket.disconnect();
  }
}

export function emitReserveSong(payload: {
  room_code: string;
  song_id: number;
  singer: string;
  guest_id: string;
}): void {
  socket.emit("reserve_song", payload);
}

export function emitCancelReservation(payload: {
  room_code: string;
  queue_id: string;
  guest_id?: string;
  host_token?: string;
}): void {
  socket.emit("cancel_reservation", payload);
}

export function emitHostAction(payload: {
  room_code: string;
  host_token: string;
  action: "play" | "pause" | "next";
}): void {
  socket.emit("host_action", payload);
}

export function emitVoteSkip(payload: {
  room_code: string;
  guest_id: string;
}): void {
  socket.emit("vote_skip", payload);
}

export function emitTriggerFx(payload: {
  room_code: string;
  effect: SoundEffect;
}): void {
  socket.emit("trigger_fx", payload);
}

export function onSocketConnect(cb: () => void): () => void {
  socket.on("connect", cb);
  return () => socket.off("connect", cb);
}

export function onSocketDisconnect(cb: () => void): () => void {
  socket.on("disconnect", cb);
  return () => socket.off("disconnect", cb);
}

export function onRoomSync(cb: (data: RoomSyncPayload) => void): () => void {
  socket.on("room_sync", cb);
  return () => socket.off("room_sync", cb);
}

export function onQueueUpdated(
  cb: (data: QueueUpdatedPayload) => void
): () => void {
  socket.on("queue_updated", cb);
  return () => socket.off("queue_updated", cb);
}

export function onNowPlaying(
  cb: (data: NowPlayingPayload) => void
): () => void {
  socket.on("now_playing", cb);
  return () => socket.off("now_playing", cb);
}

export function onRoomStats(cb: (data: RoomStatsPayload) => void): () => void {
  socket.on("room_stats", cb);
  return () => socket.off("room_stats", cb);
}

export function onPlaySoundFx(
  cb: (data: PlaySoundFxPayload) => void
): () => void {
  socket.on("play_sound_fx", cb);
  return () => socket.off("play_sound_fx", cb);
}

export function onRoomError(cb: (data: RoomErrorPayload) => void): () => void {
  socket.on("room_error", cb);
  return () => socket.off("room_error", cb);
}

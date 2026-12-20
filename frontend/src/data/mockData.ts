export interface Song {
  id: number;
  title: string;
  artist: string;
  genre: string;
  language: string;
  duration_seconds: number;
  youtube_video_id: string;
}

export interface QueuedSong {
  queue_id: string;
  song_id: number;
  title: string;
  artist: string;
  singer: string;
  guest_id: string;
  youtube_video_id: string;
  reserved_at: number;
}

export type SoundEffect = "applause" | "cheer" | "airhorn";

export const MOCK_ROOM_CODE = "KTV-A4ZV";

export const MOCK_SONGS: Song[] = [
  {
    id: 1,
    title: "Ang Huling El Bimbo",
    artist: "Eraserheads",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 449,
    youtube_video_id: "NsoUwzEdpY8",
  },
  {
    id: 11,
    title: "Bohemian Rhapsody",
    artist: "Queen",
    genre: "Classic Rock",
    language: "English",
    duration_seconds: 355,
    youtube_video_id: "9Lxm0iSnKNc",
  },
  {
    id: 12,
    title: "My Way",
    artist: "Frank Sinatra",
    genre: "Classic",
    language: "English",
    duration_seconds: 275,
    youtube_video_id: "tAEek8nO11c",
  },
  {
    id: 13,
    title: "Don't Stop Believin'",
    artist: "Journey",
    genre: "Classic Rock",
    language: "English",
    duration_seconds: 251,
    youtube_video_id: "1to8w28uioQ",
  },
  {
    id: 4,
    title: "Harana",
    artist: "Parokya ni Edgar",
    genre: "OPM Acoustic",
    language: "Tagalog",
    duration_seconds: 255,
    youtube_video_id: "NsoUwzEdpY8",
  },
  {
    id: 8,
    title: "Beer",
    artist: "Itchyworms",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 315,
    youtube_video_id: "9Lxm0iSnKNc",
  },
];

export const INITIAL_CURRENT_SONG: QueuedSong = {
  queue_id: "mock-q-0",
  song_id: 1,
  title: "Ang Huling El Bimbo",
  artist: "Eraserheads",
  singer: "Mark",
  guest_id: "guest-mark",
  youtube_video_id: "NsoUwzEdpY8",
  reserved_at: Date.now() - 120_000,
};

export const INITIAL_MOCK_QUEUE: QueuedSong[] = [
  {
    queue_id: "mock-q-1",
    song_id: 11,
    title: "Bohemian Rhapsody",
    artist: "Queen",
    singer: "Ana",
    guest_id: "guest-ana",
    youtube_video_id: "9Lxm0iSnKNc",
    reserved_at: Date.now() - 90_000,
  },
  {
    queue_id: "mock-q-2",
    song_id: 12,
    title: "My Way",
    artist: "Frank Sinatra",
    singer: "Lito",
    guest_id: "guest-lito",
    youtube_video_id: "tAEek8nO11c",
    reserved_at: Date.now() - 60_000,
  },
  {
    queue_id: "mock-q-3",
    song_id: 13,
    title: "Don't Stop Believin'",
    artist: "Journey",
    singer: "Mark",
    guest_id: "guest-mark",
    youtube_video_id: "1to8w28uioQ",
    reserved_at: Date.now() - 30_000,
  },
];

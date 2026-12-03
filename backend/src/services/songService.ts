import { pgPool } from "../config/clients";

export interface Song {
  id: number;
  title: string;
  artist: string;
  genre: string | null;
  language: string;
  duration_seconds: number;
  youtube_video_id: string;
  lyrics_lrc: string | null;
  play_count: number;
  created_at: string;
}

/**
 * Searches the PostgreSQL song catalog by title or artist using pg_trgm GIN indexes.
 * When search is empty, returns popular/initial tracks up to the limit.
 */
export async function searchSongs(
  search?: string,
  limit = 20
): Promise<Song[]> {
  const safeLimit = Math.min(Math.max(Math.trunc(limit) || 20, 1), 50);
  const queryText = search?.trim();

  if (queryText) {
    const pattern = `%${queryText}%`;
    const result = await pgPool.query<Song>(
      `SELECT id, title, artist, genre, language, duration_seconds, youtube_video_id, lyrics_lrc, play_count, created_at
       FROM songs
       WHERE title ILIKE $1 OR artist ILIKE $1
       ORDER BY play_count DESC, title ASC
       LIMIT $2`,
      [pattern, safeLimit]
    );
    return result.rows;
  }

  const result = await pgPool.query<Song>(
    `SELECT id, title, artist, genre, language, duration_seconds, youtube_video_id, lyrics_lrc, play_count, created_at
     FROM songs
     ORDER BY play_count DESC, id ASC
     LIMIT $1`,
    [safeLimit]
  );
  return result.rows;
}

/**
 * Fetches a single song by its numeric ID.
 */
export async function getSongById(id: number): Promise<Song | null> {
  const result = await pgPool.query<Song>(
    `SELECT id, title, artist, genre, language, duration_seconds, youtube_video_id, lyrics_lrc, play_count, created_at
     FROM songs
     WHERE id = $1`,
    [id]
  );
  return result.rows[0] ?? null;
}

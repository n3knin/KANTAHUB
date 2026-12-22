import type { Song } from "../data/mockData";

export interface SearchSongsResponse {
  count: number;
  songs: Song[];
}

export async function searchSongs(
  search?: string,
  limit = 20,
  signal?: AbortSignal
): Promise<Song[]> {
  const params = new URLSearchParams();
  if (search?.trim()) {
    params.set("search", search.trim());
  }
  params.set("limit", String(limit));

  const response = await fetch(`/api/v1/songs?${params.toString()}`, {
    signal,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Failed to load songs");
  }

  return (data as SearchSongsResponse).songs;
} asdfsdf

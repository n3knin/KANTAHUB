import { Request, Response } from "express";
import { getSongById, searchSongs } from "../services/songService";

export async function searchSongsHandler(
  req: Request,
  res: Response
): Promise<void> {
  try {
    const search =
      typeof req.query.search === "string" ? req.query.search : undefined;
    const rawLimit =
      typeof req.query.limit === "string" ? Number(req.query.limit) : 20;

    const songs = await searchSongs(search, rawLimit);
    res.json({ count: songs.length, songs });
  } catch (err) {
    console.error("[songs] search failed:", (err as Error).message);
    res.status(500).json({ error: "Failed to search songs" });
  }
}

export async function getSongByIdHandler(
  req: Request,
  res: Response
): Promise<void> {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: "Invalid song ID" });
    return;
  }

  try {
    const song = await getSongById(id);
    if (!song) {
      res.status(404).json({ error: "Song not found" });
      return;
    }
    res.json({ song });
  } catch (err) {
    console.error("[songs] getById failed:", (err as Error).message);
    res.status(500).json({ error: "Failed to fetch song" });
  }
}

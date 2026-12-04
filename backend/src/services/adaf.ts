export async function reserveSong(
  roomCode: string,
  songId: number,
  singer: string,
  guestId: string
) {
  // 1. Fetch song title/artist/youtube_video_id from PostgreSQL
  const song = await getSongById(songId);
  if (!song) throw new Error("Song not found");

  const item = {
    queue_id: crypto.randomUUID(),
    song_id: song.id,
    title: song.title,
    artist: song.artist,
    singer,
    guest_id: guestId,
    youtube_video_id: song.youtube_video_id,
    reserved_at: Date.now(),
  };

  const stateKey = roomStateKey(roomCode);
  const queueKey = roomQueueKey(roomCode);

  // 2. Check if the TV is currently idle
  const currentRaw = await redis.hget(stateKey, "current_song");
  const isIdle = !currentRaw || currentRaw === "null";

  if (isIdle) {
    // Nothing playing -> start this song immediately on the TV!
    await redis
      .multi()
      .hset(stateKey, { current_song: JSON.stringify(item), is_playing: "true" })
      .del(roomSkipVotesKey(roomCode))
      .expire(stateKey, 86400)
      .exec();

    return { startedNow: true, current_song: item, queue: await getQueue(roomCode) };
  }

  // 3. Otherwise -> push to the BACK of the Redis FIFO List (RPUSH)
  await redis
    .multi()
    .rpush(queueKey, JSON.stringify(item))
    .expire(queueKey, 86400)
    .exec();

  return { startedNow: false, current_song: JSON.parse(currentRaw), queue: await getQueue(roomCode) };
}
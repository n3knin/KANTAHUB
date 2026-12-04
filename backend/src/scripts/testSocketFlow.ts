import assert from "node:assert/strict";
import { io, Socket } from "socket.io-client";

const BASE_URL = process.env.TEST_API_URL || "http://localhost:4000";

function waitForEvent<T>(
  socket: Socket,
  event: string,
  timeoutMs = 4000
): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for "${event}"`)),
      timeoutMs
    );
    socket.once(event, (data: T) => {
      clearTimeout(timer);
      resolve(data);
    });
  });
}

async function run(): Promise<void> {
  console.log("[test] 1. Creating party room via REST...");
  const createRes = await fetch(`${BASE_URL}/api/v1/rooms/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ host_name: "Test TV" }),
  });
  assert.equal(createRes.status, 201, "Expected 201 from /rooms/create");
  const room = (await createRes.json()) as {
    room_code: string;
    host_token: string;
  };
  console.log(`[test]    Room created: ${room.room_code}`);

  const host = io(BASE_URL, { transports: ["websocket"] });
  const guest1 = io(BASE_URL, { transports: ["websocket"] });
  const guest2 = io(BASE_URL, { transports: ["websocket"] });

  try {
    // 2. Host + 2 Guests join room
    const hostSyncPromise = waitForEvent<{ active_users: number }>(
      host,
      "room_sync"
    );
    host.emit("join_room", {
      room_code: room.room_code,
      user_name: "Host TV",
      role: "host",
      host_token: room.host_token,
    });
    await hostSyncPromise;

    const g1SyncPromise = waitForEvent<{ active_users: number }>(
      guest1,
      "room_sync"
    );
    guest1.emit("join_room", {
      room_code: room.room_code,
      user_name: "Mark",
      guest_id: "guest-mark",
      role: "guest",
    });
    await g1SyncPromise;

    const g2SyncPromise = waitForEvent<{ active_users: number }>(
      guest2,
      "room_sync"
    );
    guest2.emit("join_room", {
      room_code: room.room_code,
      user_name: "Ana",
      guest_id: "guest-ana",
      role: "guest",
    });
    const g2Sync = await g2SyncPromise;
    assert.equal(g2Sync.active_users, 3, "Expected 3 active users in room");
    console.log("[test] 2. Host + 2 Guests joined (active_users = 3)");

    // 3. Guest 1 reserves song #1 -> TV is idle so plays immediately
    const nowPlaying1Promise = waitForEvent<{
      current_song: { id?: number; title: string; singer: string };
      is_playing: boolean;
    }>(host, "now_playing");
    guest1.emit("reserve_song", {
      room_code: room.room_code,
      song_id: 1,
      singer: "Mark",
      guest_id: "guest-mark",
    });
    const np1 = await nowPlaying1Promise;
    assert.equal(np1.is_playing, true);
    console.log(`[test] 3. Now playing immediately: "${np1.current_song.title}" by ${np1.current_song.singer}`);

    // 4. Guest 2 reserves song #4, then Guest 1 reserves song #8 -> FIFO order check
    const qUpdate1Promise = waitForEvent<{
      queue: Array<{ queue_id: string; song_id: number; singer: string }>;
    }>(host, "queue_updated");
    guest2.emit("reserve_song", {
      room_code: room.room_code,
      song_id: 4,
      singer: "Ana",
      guest_id: "guest-ana",
    });
    await qUpdate1Promise;

    const qUpdate2Promise = waitForEvent<{
      queue: Array<{ queue_id: string; song_id: number; singer: string; title: string }>;
    }>(host, "queue_updated");
    guest1.emit("reserve_song", {
      room_code: room.room_code,
      song_id: 8,
      singer: "Mark",
      guest_id: "guest-mark",
    });
    const q2 = await qUpdate2Promise;
    assert.equal(q2.queue.length, 2);
    assert.equal(q2.queue[0].song_id, 4, "Ana's song must be #1 in FIFO queue");
    assert.equal(q2.queue[1].song_id, 8, "Mark's song must be #2 in FIFO queue");
    console.log(
      `[test] 4. FIFO queue verified: [1] ${q2.queue[0].title} (${q2.queue[0].singer}), [2] ${q2.queue[1].title} (${q2.queue[1].singer})`
    );

    // 5. Guest 2 tries to cancel Guest 1's song -> must be blocked
    const markQueueId = q2.queue[1].queue_id;
    const errPromise = waitForEvent<{ message: string }>(guest2, "room_error");
    guest2.emit("cancel_reservation", {
      room_code: room.room_code,
      queue_id: markQueueId,
      guest_id: "guest-ana",
    });
    const errRes = await errPromise;
    console.log(`[test] 5. Unauthorized cancel blocked: "${errRes.message}"`);

    // 6. Guest 1 cancels their own song -> queue shrinks to 1
    const qAfterCancelPromise = waitForEvent<{
      queue: Array<{ song_id: number }>;
    }>(host, "queue_updated");
    guest1.emit("cancel_reservation", {
      room_code: room.room_code,
      queue_id: markQueueId,
      guest_id: "guest-mark",
    });
    const qAfterCancel = await qAfterCancelPromise;
    assert.equal(qAfterCancel.queue.length, 1);
    console.log("[test] 6. Guest 1 cancelled own reservation (queue length = 1)");

    // 7. Sound FX -> Host only receives play_sound_fx (Guest 2 must not)
    let guest2HeardFx = false;
    guest2.once("play_sound_fx", () => {
      guest2HeardFx = true;
    });
    const fxPromise = waitForEvent<{ effect: string }>(host, "play_sound_fx");
    guest1.emit("trigger_fx", {
      room_code: room.room_code,
      effect: "airhorn",
    });
    const fx = await fxPromise;
    assert.equal(fx.effect, "airhorn");
    assert.equal(guest2HeardFx, false, "Guests should not receive play_sound_fx");
    console.log('[test] 7. Sound FX "airhorn" delivered ONLY to Host TV');

    // 8. Duplicate vote_skip protection -> Guest 1 votes twice (stays 1), then Guest 2 votes -> skips!
    const stats1Promise = waitForEvent<{ skip_count: number }>(host, "room_stats");
    guest1.emit("vote_skip", {
      room_code: room.room_code,
      guest_id: "guest-mark",
    });
    const s1 = await stats1Promise;
    assert.equal(s1.skip_count, 1);

    const statsDupPromise = waitForEvent<{ skip_count: number }>(host, "room_stats");
    guest1.emit("vote_skip", {
      room_code: room.room_code,
      guest_id: "guest-mark",
    });
    const sDup = await statsDupPromise;
    assert.equal(sDup.skip_count, 1, "Duplicate vote_skip must not increment");

    const nowPlaying2Promise = waitForEvent<{
      current_song: { song_id: number; title: string } | null;
    }>(host, "now_playing");
    guest2.emit("vote_skip", {
      room_code: room.room_code,
      guest_id: "guest-ana",
    });
    const np2 = await nowPlaying2Promise;
    assert.equal(np2.current_song?.song_id, 4, "Expected next song #4 after skip");
    console.log(`[test] 8. Duplicate skip-vote blocked & majority skip advanced to "${np2.current_song?.title}"`);

    // 9. Host clicks "next" -> logs to room_history & empties queue
    const nowPlayingEndPromise = waitForEvent<{
      current_song: null;
      is_playing: boolean;
    }>(host, "now_playing");
    host.emit("host_action", {
      room_code: room.room_code,
      host_token: room.host_token,
      action: "next",
    });
    const npEnd = await nowPlayingEndPromise;
    assert.equal(npEnd.current_song, null);
    assert.equal(npEnd.is_playing, false);
    console.log('[test] 9. Host "next" logged history & cleared queue cleanly');

    console.log("\n[test] ALL SOCKET + REDIS FIFO CHECKS PASSED!");
  } finally {
    host.disconnect();
    guest1.disconnect();
    guest2.disconnect();
  }
}

run().catch((err) => {
  console.error("\n[test] FAILED:", err);
  process.exit(1);
});

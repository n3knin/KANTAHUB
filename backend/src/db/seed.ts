import fs from "node:fs";
import path from "node:path";
import { closeClients, pgPool } from "../config/clients";

interface SeedSong {
  title: string;
  artist: string;
  genre: string;
  language: string;
  duration_seconds: number;
  youtube_video_id: string;
}

// Note: Verified karaoke YouTube IDs are marked; TBD placeholders can be swapped
// for real embeddable YouTube IDs before Phase 3 player testing.
const STARTER_SONGS: SeedSong[] = [
  {
    title: "Ang Huling El Bimbo",
    artist: "Eraserheads",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 449,
    youtube_video_id: "NsoUwzEdpY8", // verified karaoke ID
  },
  {
    title: "Pare Ko",
    artist: "Eraserheads",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 325,
    youtube_video_id: "TBD_EHEADS_PARE_KO",
  },
  {
    title: "With A Smile",
    artist: "Eraserheads",
    genre: "OPM Alternative",
    language: "English",
    duration_seconds: 280,
    youtube_video_id: "TBD_EHEADS_WITH_A_SMILE",
  },
  {
    title: "Harana",
    artist: "Parokya ni Edgar",
    genre: "OPM Acoustic",
    language: "Tagalog",
    duration_seconds: 255,
    youtube_video_id: "TBD_PAROKYA_HARANA",
  },
  {
    title: "Gitara",
    artist: "Parokya ni Edgar",
    genre: "OPM Acoustic",
    language: "Tagalog",
    duration_seconds: 262,
    youtube_video_id: "TBD_PAROKYA_GITARA",
  },
  {
    title: "Halik",
    artist: "Aegis",
    genre: "OPM Ballad",
    language: "Tagalog",
    duration_seconds: 268,
    youtube_video_id: "TBD_AEGIS_HALIK",
  },
  {
    title: "Luha",
    artist: "Aegis",
    genre: "OPM Ballad",
    language: "Tagalog",
    duration_seconds: 274,
    youtube_video_id: "TBD_AEGIS_LUHA",
  },
  {
    title: "Beer",
    artist: "Itchyworms",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 315,
    youtube_video_id: "TBD_ITCHYWORMS_BEER",
  },
  {
    title: "214",
    artist: "Rivermaya",
    genre: "OPM Ballad",
    language: "English",
    duration_seconds: 276,
    youtube_video_id: "TBD_RIVERMAYA_214",
  },
  {
    title: "Jeepney",
    artist: "Sponge Cola",
    genre: "OPM Rock",
    language: "Tagalog",
    duration_seconds: 289,
    youtube_video_id: "TBD_SPONGECOLA_JEEPNEY",
  },
  {
    title: "Bohemian Rhapsody",
    artist: "Queen",
    genre: "Classic Rock",
    language: "English",
    duration_seconds: 355,
    youtube_video_id: "9Lxm0iSnKNc", // verified Sing King karaoke ID
  },
  {
    title: "My Way",
    artist: "Frank Sinatra",
    genre: "Classic",
    language: "English",
    duration_seconds: 275,
    youtube_video_id: "tAEek8nO11c", // verified Sing King karaoke ID
  },
  {
    title: "Don't Stop Believin'",
    artist: "Journey",
    genre: "Classic Rock",
    language: "English",
    duration_seconds: 251,
    youtube_video_id: "1to8w28uioQ", // verified Sing King karaoke ID
  },
  {
    title: "Livin' on a Prayer",
    artist: "Bon Jovi",
    genre: "Rock",
    language: "English",
    duration_seconds: 249,
    youtube_video_id: "TBD_BONJOVI_PRAYER",
  },
  {
    title: "I Want It That Way",
    artist: "Backstreet Boys",
    genre: "Pop",
    language: "English",
    duration_seconds: 213,
    youtube_video_id: "TBD_BSB_THAT_WAY",
  },
];

async function runSeed(): Promise<void> {
  const schemaPath = path.join(__dirname, "schema.sql");
  const schemaSql = fs.readFileSync(schemaPath, "utf8");

  console.log("[db:seed] Applying PostgreSQL schema...");
  await pgPool.query(schemaSql);

  let insertedCount = 0;
  for (const song of STARTER_SONGS) {
    const result = await pgPool.query(
      `INSERT INTO songs (title, artist, genre, language, duration_seconds, youtube_video_id)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (title, artist) DO NOTHING`,
      [
        song.title,
        song.artist,
        song.genre,
        song.language,
        song.duration_seconds,
        song.youtube_video_id,
      ]
    );
    insertedCount += result.rowCount ?? 0;
  }

  const totalRes = await pgPool.query<{ count: string }>(
    "SELECT COUNT(*)::text AS count FROM songs"
  );

  console.log(
    `[db:seed] Done! Inserted ${insertedCount} new song(s). Total songs in DB: ${totalRes.rows[0]?.count ?? 0}.`
  );
}

runSeed()
  .catch((err) => {
    console.error("[db:seed] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await closeClients();
  });

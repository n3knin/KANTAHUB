-- Enable trigram extension for fast substring search (ILIKE '%query%')
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Songs Catalog Table
CREATE TABLE IF NOT EXISTS songs (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    artist VARCHAR(255) NOT NULL,
    genre VARCHAR(50),
    language VARCHAR(50) DEFAULT 'English',
    duration_seconds INT NOT NULL,
    youtube_video_id VARCHAR(50) NOT NULL,
    lyrics_lrc TEXT,
    play_count INT DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_songs_title_artist UNIQUE (title, artist)
);

CREATE INDEX IF NOT EXISTS idx_songs_title_trgm ON songs USING GIN (title gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_songs_artist_trgm ON songs USING GIN (artist gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_songs_language ON songs (language);

-- 2. Party Rooms Table
CREATE TABLE IF NOT EXISTS rooms (
    id SERIAL PRIMARY KEY,
    room_code VARCHAR(10) UNIQUE NOT NULL,
    host_name VARCHAR(100) DEFAULT 'Host',
    host_token VARCHAR(64) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    ended_at TIMESTAMP WITH TIME ZONE
);

-- 3. Room Session History Table
CREATE TABLE IF NOT EXISTS room_history (
    id SERIAL PRIMARY KEY,
    room_id INT REFERENCES rooms(id) ON DELETE CASCADE,
    song_id INT REFERENCES songs(id),
    singer_name VARCHAR(100) NOT NULL,
    sung_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

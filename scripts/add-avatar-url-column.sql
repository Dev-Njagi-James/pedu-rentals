-- Migration: Add avatar_url column to users_table
-- Run this in your Supabase SQL editor or via migration tool

ALTER TABLE users_table
ADD COLUMN IF NOT EXISTS avatar_url text;

-- Optional: Add index if you plan to query by avatar_url frequently
-- CREATE INDEX IF NOT EXISTS idx_users_table_avatar_url ON users_table(avatar_url);
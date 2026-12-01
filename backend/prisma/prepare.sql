ALTER TABLE public.jogador
    ADD COLUMN IF NOT EXISTS last_daily_claim DATE,
    ADD COLUMN IF NOT EXISTS game_progress JSONB;

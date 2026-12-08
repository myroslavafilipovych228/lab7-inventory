-- Скрипт виконується автоматично лише один раз: коли том pgdata порожній
CREATE TABLE IF NOT EXISTS inventory (
    id          SERIAL       PRIMARY KEY,
    name        VARCHAR(255) NOT NULL CHECK (btrim(name) <> ''),
    description TEXT         NOT NULL DEFAULT '',
    photo       VARCHAR(255) UNIQUE,
    photo_mime  VARCHAR(50),
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),
    CHECK ((photo IS NULL) = (photo_mime IS NULL))
);

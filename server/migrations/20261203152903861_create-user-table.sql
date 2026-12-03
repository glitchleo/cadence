-- Up Migration

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    display_name TEXT NOT NULL,
    max_active_goals SMALLINT NOT NULL DEFAULT 5,
    timezone TEXT NOT NULL DEFAULT 'UTS',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT uq_users_email UNIQUE (email),
    CONSTRAINT chk_users_email_normalized CHECK (
        email = lower(btrim(email))
        AND char_length(email) BETWEEN 3 AND 254
        AND position('@' in email) > 1
        AND position(' ' in email) = 0
    ),
    CONSTRAINT chk_users_password_hash CHECK (
        char_length(password_hash) >= 20
    ),
    CONSTRAINT chk_users_display_name_length CHECK (
        char_length(display_name) BETWEEN 2 AND 100
    ),
    CONSTRAINT chk_users_max_active_goals_range CHECK (
        max_active_goals BETWEEN 1 and 10
    ),
    CONSTRAINT chk_users_timezone_present CHECK (
        char_length(btrim(timezone)) BETWEEN 1 and 64
    )
);

CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION set_updated_at();

-- Down Migration

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
DROP TABLE IF EXISTS users;
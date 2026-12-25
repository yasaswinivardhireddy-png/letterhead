CREATE TABLE merchants (
    id            text PRIMARY KEY,
    country       char(2) NOT NULL,
    -- Every merchant has its own data key. It is stored encrypted with the master key named by key_id.
    data_key      bytea NOT NULL,
    key_id        text NOT NULL,
    confirmed_at  timestamptz NOT NULL
);

CREATE TABLE users (
    id               text PRIMARY KEY,
    merchant_id      text NOT NULL REFERENCES merchants (id),
    name             text NOT NULL,
    role             text NOT NULL CHECK (role IN ('OWNER', 'FINANCE', 'VIEWER')),
    totp_secret      bytea NOT NULL,
    -- The last accepted time step. A code cannot be used twice, even within its 30 seconds.
    totp_step        bigint NOT NULL DEFAULT 0,
    failed_attempts  int NOT NULL DEFAULT 0,
    locked_until     timestamptz
);

CREATE TABLE profiles (
    merchant_id           text PRIMARY KEY REFERENCES merchants (id),
    version               int NOT NULL DEFAULT 1,
    legal_name            text NOT NULL,
    legal_name_in_review  text,
    trading_name          text NOT NULL,
    support_email         text NOT NULL,
    address               jsonb NOT NULL,
    tax_id                bytea NOT NULL,
    tax_id_ending         text NOT NULL
);

CREATE TABLE payouts (
    merchant_id   text PRIMARY KEY REFERENCES merchants (id),
    version       int NOT NULL DEFAULT 1,
    schedule      text NOT NULL CHECK (schedule IN ('DAILY', 'WEEKLY', 'MONTHLY')),
    holder        text NOT NULL,
    bank          bytea NOT NULL,
    ending        text NOT NULL,
    status        text NOT NULL CHECK (status IN ('ACTIVE', 'IN_REVIEW')),
    paused_until  timestamptz
);

-- One row per change, written in the same transaction. The key makes retries safe; the row is the audit trail.
CREATE TABLE changes (
    merchant_id  text NOT NULL REFERENCES merchants (id),
    key          text NOT NULL,
    action       text NOT NULL,
    actor        text NOT NULL REFERENCES users (id),
    fields       text[] NOT NULL,
    in_review    boolean NOT NULL,
    trace_id     text,
    at           timestamptz NOT NULL DEFAULT clock_timestamp(),
    PRIMARY KEY (merchant_id, key)
);
CREATE INDEX changes_newest ON changes (merchant_id, at DESC);

CREATE FUNCTION refuse_change() RETURNS trigger LANGUAGE plpgsql AS
$$ BEGIN RAISE EXCEPTION 'the audit trail cannot be changed'; END $$;
CREATE TRIGGER append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON changes FOR EACH STATEMENT EXECUTE FUNCTION refuse_change();

-- A second line of defence: even a query that forgets its WHERE clause only sees the current merchant.
DO $$ DECLARE name text; BEGIN
    FOREACH name IN ARRAY ARRAY['users', 'profiles', 'payouts', 'changes'] LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', name);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', name);
        EXECUTE format('CREATE POLICY own_rows ON %I USING (merchant_id = current_setting(''app.merchant'', true))', name);
    END LOOP;
    ALTER TABLE merchants ENABLE ROW LEVEL SECURITY;
    ALTER TABLE merchants FORCE ROW LEVEL SECURITY;
    CREATE POLICY own_row ON merchants USING (id = current_setting('app.merchant', true));
END $$;

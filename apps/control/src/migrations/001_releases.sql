CREATE TABLE releases (
    app         text NOT NULL,
    version     text NOT NULL,
    status      text NOT NULL CHECK (status IN ('canary', 'stable', 'retired', 'rolled back')),
    -- Index into the list of traffic shares. Only counts while the status is canary.
    stage       int NOT NULL DEFAULT 0,
    manifest    jsonb NOT NULL,
    -- Evidence collected in this stage, so a restart of this service does not start the test again.
    evidence    jsonb,
    reason      text,
    created_at  timestamptz NOT NULL DEFAULT now(),
    decided_at  timestamptz,
    PRIMARY KEY (app, version)
);
CREATE UNIQUE INDEX one_stable ON releases (app) WHERE status = 'stable';
CREATE UNIQUE INDEX one_canary ON releases (app) WHERE status = 'canary';

-- The first result of every session with a release. Later views of the same browser are not independent evidence.
CREATE TABLE sessions (
    app      text NOT NULL,
    version  text NOT NULL,
    session  text NOT NULL,
    failed   boolean NOT NULL,
    at       timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (app, version, session)
);

-- Units are pseudonyms made by the shell. This service never learns who took part.
CREATE TABLE exposures (
    experiment  text NOT NULL,
    unit        text NOT NULL,
    variant     text NOT NULL,
    at          timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (experiment, unit)
);
CREATE TABLE goals (
    goal  text NOT NULL,
    unit  text NOT NULL,
    at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (goal, unit)
);

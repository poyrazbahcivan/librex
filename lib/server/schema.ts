// Ordered SQL migrations. Each runs once; the applied count lives in PRAGMA user_version.
// Raw SQL on purpose: FTS5 and vector blobs need it anyway (see docs/adr/0001-sqlite.md).
export const migrations: string[] = [
  /* 1: catalog */ `
  CREATE TABLE works (
    rid INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,             -- Open Library work id, e.g. OL893414W
    title TEXT NOT NULL,
    subtitle TEXT,
    description TEXT,
    first_year INTEGER,
    pages INTEGER,
    cover_id INTEGER,
    ol_rating_avg REAL,
    ol_rating_count INTEGER NOT NULL DEFAULT 0,
    ol_readers INTEGER NOT NULL DEFAULT 0, -- Open Library reading-log count (real community signal)
    source TEXT NOT NULL DEFAULT 'seed',  -- seed | import
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE authors (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL
  );
  CREATE TABLE work_authors (
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    author_id TEXT NOT NULL REFERENCES authors(id),
    pos INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (work_id, author_id)
  );
  CREATE INDEX work_authors_author ON work_authors(author_id);
  CREATE TABLE work_subjects (
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    subject TEXT NOT NULL,
    PRIMARY KEY (work_id, subject)
  );
  CREATE INDEX work_subjects_subject ON work_subjects(subject);
  CREATE TABLE work_genres (
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    genre TEXT NOT NULL,                  -- slug from lib/genres.ts
    PRIMARY KEY (work_id, genre)
  );
  CREATE INDEX work_genres_genre ON work_genres(genre);
  CREATE TABLE work_isbns (
    isbn TEXT PRIMARY KEY,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE
  );
  CREATE INDEX work_isbns_work ON work_isbns(work_id);
  CREATE VIRTUAL TABLE works_fts USING fts5(
    title, authors, subjects,
    content='', contentless_delete=1, tokenize='unicode61 remove_diacritics 2', prefix='2 3 4'
  );
  CREATE TABLE embeddings (
    work_id TEXT PRIMARY KEY REFERENCES works(id) ON DELETE CASCADE,
    model TEXT NOT NULL,
    vec BLOB NOT NULL                     -- Float32Array, L2-normalised
  );
  CREATE TABLE similar (
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    other_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    score REAL NOT NULL,
    PRIMARY KEY (work_id, other_id)
  );
  `,
  /* 2: people and reading */ `
  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    display_name TEXT NOT NULL,
    email TEXT UNIQUE COLLATE NOCASE,
    password_hash TEXT,
    bio TEXT NOT NULL DEFAULT '',
    is_private INTEGER NOT NULL DEFAULT 0,
    is_demo INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,                   -- demo accounts are deleted after this
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE sessions (
    id_hash TEXT PRIMARY KEY,             -- sha256 of the cookie token; the token itself is never stored
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX sessions_user ON sessions(user_id);
  CREATE TABLE reading (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('want','reading','read','dnf')),
    rating REAL CHECK (rating IS NULL OR (rating BETWEEN 0.25 AND 5 AND rating * 4 = CAST(rating * 4 AS INTEGER))),
    progress INTEGER NOT NULL DEFAULT 0,  -- current page (or stop page for dnf)
    started_at INTEGER,
    finished_at INTEGER,
    review TEXT,
    review_spoiler INTEGER NOT NULL DEFAULT 0,
    reflection TEXT,
    updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (user_id, work_id)
  );
  CREATE INDEX reading_work ON reading(work_id, status);
  CREATE INDEX reading_user_status ON reading(user_id, status, updated_at);
  CREATE TABLE progress_log (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    page INTEGER NOT NULL,
    note TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX progress_log_user ON progress_log(user_id, created_at);
  CREATE TABLE shelves (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    slug TEXT NOT NULL,
    UNIQUE (user_id, slug)
  );
  CREATE TABLE shelf_items (
    shelf_id INTEGER NOT NULL REFERENCES shelves(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    added_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (shelf_id, work_id)
  );
  CREATE TABLE goals (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    year INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('books','pages')),
    target INTEGER NOT NULL CHECK (target > 0),
    PRIMARY KEY (user_id, year)
  );
  CREATE TABLE follows (
    follower_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    followee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (follower_id, followee_id),
    CHECK (follower_id <> followee_id)
  );
  `,
  /* 3: community signals */ `
  CREATE TABLE highlights (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    page INTEGER,
    body TEXT NOT NULL,
    note TEXT,
    is_public INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX highlights_work ON highlights(work_id, is_public);
  CREATE INDEX highlights_user ON highlights(user_id);
  CREATE TABLE highlight_saves (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    highlight_id INTEGER NOT NULL REFERENCES highlights(id) ON DELETE CASCADE,
    PRIMARY KEY (user_id, highlight_id)
  );
  CREATE TABLE tag_votes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('mood','pace','spice')),
    value TEXT NOT NULL,
    PRIMARY KEY (user_id, work_id, kind, value)
  );
  CREATE INDEX tag_votes_work ON tag_votes(work_id, kind);
  CREATE TABLE content_warnings (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    warning TEXT NOT NULL,
    severity TEXT NOT NULL CHECK (severity IN ('minor','moderate','graphic')),
    PRIMARY KEY (user_id, work_id, warning)
  );
  CREATE INDEX content_warnings_work ON content_warnings(work_id);
  CREATE TABLE lists (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL CHECK (kind IN ('list','prompt')),
    title TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE list_entries (
    list_id INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    added_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    note TEXT,
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (list_id, work_id)
  );
  CREATE TABLE list_votes (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    list_id INTEGER NOT NULL,
    work_id TEXT NOT NULL,
    PRIMARY KEY (user_id, list_id, work_id),
    FOREIGN KEY (list_id, work_id) REFERENCES list_entries(list_id, work_id) ON DELETE CASCADE
  );
  `,
  /* 4: discussion and clubs */ `
  CREATE TABLE clubs (
    id INTEGER PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT REFERENCES works(id),
    is_private INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE club_members (
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    joined_at INTEGER NOT NULL DEFAULT (unixepoch()),
    PRIMARY KEY (club_id, user_id)
  );
  CREATE TABLE club_schedule (
    club_id INTEGER NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
    seq INTEGER NOT NULL,
    until_page INTEGER NOT NULL,
    due_date TEXT NOT NULL,               -- YYYY-MM-DD
    PRIMARY KEY (club_id, seq)
  );
  CREATE TABLE posts (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    club_id INTEGER REFERENCES clubs(id) ON DELETE CASCADE,
    page INTEGER,                          -- the page this post talks about; hidden until reader passes it
    body TEXT NOT NULL,
    is_spoiler INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX posts_work ON posts(work_id, club_id, page);
  `,
  /* 5: platform */ `
  CREATE TABLE api_keys (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    prefix TEXT NOT NULL,
    key_hash TEXT NOT NULL UNIQUE,
    last_used_at INTEGER,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE TABLE imports (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source TEXT NOT NULL,
    report TEXT NOT NULL,                  -- JSON match report
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  `,
  /* 6: swap shelf */ `
  CREATE TABLE swap_offers (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    work_id TEXT NOT NULL REFERENCES works(id) ON DELETE CASCADE,
    condition TEXT NOT NULL CHECK (condition IN ('like new','good','worn')),
    format TEXT NOT NULL DEFAULT 'paperback' CHECK (format IN ('paperback','hardcover','other')),
    region TEXT NOT NULL DEFAULT '',         -- free text the owner chooses to share, e.g. "Pittsburgh" or "ships in US"
    note TEXT NOT NULL DEFAULT '',
    state TEXT NOT NULL DEFAULT 'open' CHECK (state IN ('open','promised','gone')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX swap_offers_state ON swap_offers(state, created_at);
  CREATE INDEX swap_offers_work ON swap_offers(work_id, state);
  CREATE TABLE swap_requests (
    id INTEGER PRIMARY KEY,
    offer_id INTEGER NOT NULL REFERENCES swap_offers(id) ON DELETE CASCADE,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending','accepted','declined','withdrawn')),
    created_at INTEGER NOT NULL DEFAULT (unixepoch()),
    UNIQUE (offer_id, requester_id)
  );
  CREATE TABLE swap_messages (
    id INTEGER PRIMARY KEY,
    request_id INTEGER NOT NULL REFERENCES swap_requests(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL DEFAULT (unixepoch())
  );
  CREATE INDEX swap_messages_request ON swap_messages(request_id, created_at);
  `,
  /* 7: per-book privacy */
  `ALTER TABLE reading ADD COLUMN is_private INTEGER NOT NULL DEFAULT 0 CHECK (is_private IN (0,1));
   CREATE VIEW public_reading AS SELECT * FROM reading WHERE is_private = 0;`,
];

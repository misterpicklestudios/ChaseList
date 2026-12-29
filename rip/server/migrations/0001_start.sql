-- subject: what the Google login tells us, an id made for this game only. crew: the crew this player is in
CREATE TABLE accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, crew TEXT, created INTEGER NOT NULL);
CREATE TABLE logins (subject TEXT PRIMARY KEY, account TEXT NOT NULL);
CREATE INDEX logins_account ON logins (account);
CREATE TABLE sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX sessions_account ON sessions (account);
CREATE TABLE links (hash TEXT PRIMARY KEY, account TEXT NOT NULL, until INTEGER NOT NULL);
CREATE TABLE crews (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL);

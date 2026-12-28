CREATE TABLE accounts (id TEXT PRIMARY KEY, created INTEGER NOT NULL);
CREATE TABLE logins (subject TEXT PRIMARY KEY, account TEXT NOT NULL);
CREATE INDEX logins_account ON logins (account);
CREATE TABLE sessions (hash TEXT PRIMARY KEY, account TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX sessions_account ON sessions (account);
CREATE TABLE links (hash TEXT PRIMARY KEY, account TEXT NOT NULL, until INTEGER NOT NULL);
CREATE TABLE cache (k TEXT PRIMARY KEY, v TEXT NOT NULL, t INTEGER NOT NULL);

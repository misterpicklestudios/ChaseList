-- The list that belongs to a Google login. The code itself is locked with something only that login gives.
CREATE TABLE logins (id TEXT PRIMARY KEY, code TEXT NOT NULL, owner TEXT NOT NULL, at INTEGER NOT NULL) WITHOUT ROWID;
CREATE INDEX logins_owner ON logins (owner);

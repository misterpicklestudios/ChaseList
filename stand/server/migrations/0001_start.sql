-- id: the stand itself (its prices and photos). account: the collection in Binderful. slug: the address of the shop page
CREATE TABLE stands (id TEXT PRIMARY KEY, account TEXT NOT NULL UNIQUE, slug TEXT NOT NULL UNIQUE, created INTEGER NOT NULL);
CREATE TABLE sessions (hash TEXT PRIMARY KEY, stand TEXT NOT NULL, created INTEGER NOT NULL);
CREATE INDEX sessions_stand ON sessions (stand);

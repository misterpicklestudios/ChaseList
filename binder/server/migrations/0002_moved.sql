-- An account that went into another one: Cardstand keeps finding the collection
CREATE TABLE moved (old TEXT PRIMARY KEY, account TEXT NOT NULL);
CREATE INDEX moved_account ON moved (account);

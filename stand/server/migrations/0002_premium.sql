-- Who has Pickle Premium. account: the collection in Binderful, so other apps can ask for it later. kind: owner, gift or gumroad
-- id: what the code looks like when hashed. secret: the Gumroad licence, needed to ask whether it still runs. until: when it ends, or nothing
CREATE TABLE premium (id TEXT PRIMARY KEY, account TEXT NOT NULL, kind TEXT NOT NULL, secret TEXT, until INTEGER, checked INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE INDEX premium_account ON premium (account);
-- Codes the owner gave away. days: how long they work once used, or nothing for always
CREATE TABLE gifts (id TEXT PRIMARY KEY, days INTEGER, created INTEGER NOT NULL);

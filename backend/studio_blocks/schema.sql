PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS resources (
    id INTEGER PRIMARY KEY,
    name TEXT UNIQUE NOT NULL CHECK(length(trim(name)) BETWEEN 1 AND 60)
);
CREATE TABLE IF NOT EXISTS reservations (
    id INTEGER PRIMARY KEY,
    resource_id INTEGER NOT NULL REFERENCES resources(id),
    day TEXT NOT NULL CHECK(length(day) = 10),
    begins TEXT NOT NULL CHECK(length(begins) = 5),
    ends TEXT NOT NULL CHECK(length(ends) = 5 AND begins < ends),
    label TEXT NOT NULL CHECK(length(trim(label)) BETWEEN 1 AND 120)
);
CREATE INDEX IF NOT EXISTS by_day ON reservations(day, resource_id, begins, ends);
CREATE TRIGGER IF NOT EXISTS no_insert_overlap BEFORE INSERT ON reservations
WHEN EXISTS (
    SELECT 1 FROM reservations WHERE resource_id=NEW.resource_id AND day=NEW.day
    AND begins < NEW.ends AND ends > NEW.begins
)
BEGIN
  SELECT RAISE(ABORT, 'overlap');
END;
CREATE TRIGGER IF NOT EXISTS no_update_overlap BEFORE UPDATE ON reservations
WHEN EXISTS (
    SELECT 1 FROM reservations WHERE resource_id=NEW.resource_id AND day=NEW.day AND id<>OLD.id
    AND begins < NEW.ends AND ends > NEW.begins
)
BEGIN
  SELECT RAISE(ABORT, 'overlap');
END;

CREATE TABLE IF NOT EXISTS auth_throttle (
 key text PRIMARY KEY, hits integer NOT NULL, reset_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_throttle_expiry ON auth_throttle(reset_at);
REVOKE ALL ON auth_throttle FROM itsource_app;

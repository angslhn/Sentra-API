-- ============================================================================
-- Sentra — Skema Database PostgreSQL
-- ----------------------------------------------------------------------------
-- Sumber kebenaran struktur data. Semua kolom waktu bertipe `timestamptz`
-- dan disimpan dalam UTC; server tidak menyimpan waktu lokal.
--
-- Catatan umum:
-- - Tidak ada peran admin; semua pengguna adalah pemilik dashboard.
-- - `updated_at` diisi aplikasi (`now()`) saat update, bukan trigger.
-- - Enum memakai CHECK (bukan tipe ENUM) supaya penambahan nilai cukup
--   mengubah constraint, tanpa drama ALTER TYPE.
-- - Retensi telemetri 7 hari dijalankan job berkala, bukan di skema.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. users — akun dashboard
-- ----------------------------------------------------------------------------
CREATE TABLE users (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  id_dashboard       text NOT NULL UNIQUE,
  username           text NOT NULL UNIQUE,
  password_hash      text NOT NULL,
  recovery_code_hash text NOT NULL,
  last_login_at      timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),

  -- Username sudah dinormalisasi aplikasi: huruf kecil, tanpa spasi.
  CONSTRAINT users_username_format
    CHECK (username ~ '^[a-z0-9._-]{3,32}$'),
  -- ID dashboard dibuat server, mis. `dash_1a2b3c4d`.
  CONSTRAINT users_id_dashboard_format
    CHECK (id_dashboard ~ '^dash_[a-z0-9]{8,64}$')
);

COMMENT ON COLUMN users.id_dashboard IS
  'Identitas dashboard publik, dipakai bersama semua perangkat milik akun.';
COMMENT ON COLUMN users.recovery_code_hash IS
  'Hash kode recovery; nilai asli hanya ditampilkan sekali saat dibuat/digenerate ulang.';

-- ----------------------------------------------------------------------------
-- 2. zones — ruangan (Smart Home) atau wilayah (Smart City)
-- ----------------------------------------------------------------------------
CREATE TABLE zones (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  name       text NOT NULL,
  kind       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT zones_kind_check CHECK (kind IN ('room', 'area')),
  CONSTRAINT zones_name_length CHECK (char_length(name) BETWEEN 1 AND 60),
  CONSTRAINT zones_user_name_unique UNIQUE (user_id, name)
);

-- ----------------------------------------------------------------------------
-- 3. devices — registri perangkat
-- ----------------------------------------------------------------------------
CREATE TABLE devices (
  device_id              text PRIMARY KEY,
  user_id                uuid NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  zone_id                uuid REFERENCES zones (id) ON DELETE SET NULL,
  name                   text NOT NULL,
  dashboard_secret_hash  text NOT NULL UNIQUE,
  is_active              boolean NOT NULL DEFAULT true,
  last_seq               bigint NOT NULL DEFAULT 0,
  last_seen_at           timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),

  CONSTRAINT devices_id_format CHECK (device_id ~ '^[A-Za-z0-9_-]{3,64}$'),
  CONSTRAINT devices_name_length CHECK (char_length(name) BETWEEN 1 AND 80),
  CONSTRAINT devices_last_seq_nonnegative CHECK (last_seq >= 0)
);

COMMENT ON COLUMN devices.dashboard_secret_hash IS
  'Hash deterministik (SHA-256) dari DASHBOARD_SECRET_KEY; unik per perangkat.';
COMMENT ON COLUMN devices.last_seq IS
  'Seq telemetri terakhir yang diterima; dipakai mendeteksi data hilang/duplikat.';
COMMENT ON COLUMN devices.last_seen_at IS
  'Waktu telemetri terakhir; status online diturunkan dari kolom ini, bukan disimpan terpisah.';

CREATE INDEX devices_user_idx ON devices (user_id);
CREATE INDEX devices_zone_idx ON devices (zone_id);

-- ----------------------------------------------------------------------------
-- 4. device_channels — metadata channel/Vn per perangkat
-- ----------------------------------------------------------------------------
CREATE TABLE device_channels (
  device_id   text NOT NULL REFERENCES devices (device_id) ON DELETE CASCADE,
  channel     text NOT NULL,
  key         text NOT NULL,
  kind        text NOT NULL,
  data_type   text NOT NULL,
  widget      text NOT NULL,
  unit        text,
  min_value   numeric(12, 4),
  max_value   numeric(12, 4),
  enum_values text[],
  true_label  text,
  false_label text,
  direction   text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (device_id, channel),
  CONSTRAINT device_channels_key_unique UNIQUE (device_id, key),

  CONSTRAINT device_channels_channel_format CHECK (channel ~ '^V[0-9]{1,3}$'),
  CONSTRAINT device_channels_key_format CHECK (key ~ '^[a-z][a-z0-9_]{1,63}$'),
  CONSTRAINT device_channels_kind_check
    CHECK (kind IN ('sensor', 'actuator', 'event', 'status')),
  CONSTRAINT device_channels_data_type_check
    CHECK (data_type IN ('number', 'boolean', 'string')),
  CONSTRAINT device_channels_widget_check
    CHECK (widget IN ('line_chart', 'gauge', 'switch', 'button', 'status')),
  CONSTRAINT device_channels_direction_check
    CHECK (direction IS NULL OR direction IN ('in', 'out', 'both')),

  -- Pemetaan kind/data_type/widget yang sah (PRD 9.6).
  CONSTRAINT device_channels_widget_mapping CHECK (
    (kind = 'sensor' AND data_type = 'number' AND widget IN ('line_chart', 'gauge'))
    OR (kind = 'actuator' AND data_type = 'boolean' AND widget = 'switch')
    OR (kind = 'event' AND data_type IN ('string', 'boolean') AND widget IN ('button', 'status'))
    OR (kind = 'status' AND data_type = 'string' AND widget = 'status')
  ),

  -- `status` wajib punya enum; channel lain tidak boleh punya.
  CONSTRAINT device_channels_status_enum CHECK (
    (kind = 'status') = (enum_values IS NOT NULL)
  ),
  CONSTRAINT device_channels_enum_size CHECK (
    enum_values IS NULL OR array_length(enum_values, 1) BETWEEN 2 AND 20
  ),

  -- `direction` hanya untuk channel event/tombol.
  CONSTRAINT device_channels_direction_scope CHECK (
    (kind = 'event') = (direction IS NOT NULL)
  ),

  CONSTRAINT device_channels_min_max CHECK (
    min_value IS NULL OR max_value IS NULL OR min_value < max_value
  )
);

COMMENT ON COLUMN device_channels.enum_values IS
  'Nilai sah untuk channel status (2–20 nilai, case-sensitive, tanpa duplikat — duplikat dicek aplikasi).';
COMMENT ON COLUMN device_channels.direction IS
  'Arah tombol: in (perangkat melapor), out (dasbor memicu), both.';

-- ----------------------------------------------------------------------------
-- 5. device_states — desired/reported state channel stateful
-- ----------------------------------------------------------------------------
CREATE TABLE device_states (
  device_id      text NOT NULL,
  channel        text NOT NULL,
  desired_value  jsonb,
  reported_value jsonb,
  desired_at     timestamptz,
  reported_at    timestamptz,
  updated_at     timestamptz NOT NULL DEFAULT now(),

  PRIMARY KEY (device_id, channel),
  CONSTRAINT device_states_channel_fk
    FOREIGN KEY (device_id, channel)
    REFERENCES device_channels (device_id, channel)
    ON DELETE CASCADE
);

COMMENT ON TABLE device_states IS
  'Hanya untuk channel stateful (switch/status). Tombol momentary tidak disimpan di sini.';

-- ----------------------------------------------------------------------------
-- 6. telemetry — satu baris per paket telemetri (jendela 10 detik)
-- ----------------------------------------------------------------------------
CREATE TABLE telemetry (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  device_id   text NOT NULL REFERENCES devices (device_id) ON DELETE CASCADE,
  seq         bigint NOT NULL,
  recorded_at timestamptz NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  window_ms   integer NOT NULL,
  channels    jsonb NOT NULL,

  CONSTRAINT telemetry_seq_nonnegative CHECK (seq >= 0),
  CONSTRAINT telemetry_window_positive CHECK (window_ms > 0),
  CONSTRAINT telemetry_channels_object CHECK (jsonb_typeof(channels) = 'object'),

  -- Idempotensi: paket terkirim ulang dengan seq sama tidak menambah baris.
  CONSTRAINT telemetry_device_seq_unique UNIQUE (device_id, seq)
);

COMMENT ON COLUMN telemetry.recorded_at IS
  'Waktu jendela dari perangkat (acuan grafik).';
COMMENT ON COLUMN telemetry.received_at IS
  'Waktu terima server (acuan keandalan).';
COMMENT ON COLUMN telemetry.channels IS
  'Nilai channel apa adanya dari payload, mis. {"V0":{"v":29.4,"avg":29.4,"min":29.1,"max":29.8,"n":5}}';

-- Query grafik: satu perangkat dalam rentang waktu.
CREATE INDEX telemetry_device_recorded_idx ON telemetry (device_id, recorded_at DESC);
-- Job retensi 7 hari.
CREATE INDEX telemetry_recorded_idx ON telemetry (recorded_at);

-- ----------------------------------------------------------------------------
-- 7. commands — antrean perintah aktuator
-- ----------------------------------------------------------------------------
CREATE TABLE commands (
  id             text PRIMARY KEY,
  device_id      text NOT NULL REFERENCES devices (device_id) ON DELETE CASCADE,
  type           text NOT NULL,
  params         jsonb NOT NULL DEFAULT '{}'::jsonb,
  status         text NOT NULL DEFAULT 'pending',
  expires_at     timestamptz NOT NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  sent_at        timestamptz,
  ack_at         timestamptz,
  failure_reason text,

  CONSTRAINT commands_id_format CHECK (id ~ '^cmd_[a-z0-9]{3,64}$'),
  CONSTRAINT commands_status_check
    CHECK (status IN ('pending', 'sent', 'done', 'failed', 'expired')),
  CONSTRAINT commands_params_object CHECK (jsonb_typeof(params) = 'object')
);

COMMENT ON COLUMN commands.type IS
  'Allowlist tipe perintah ditegakkan aplikasi: relay.set, door.set, button.press, alarm.reset, schedule.set.';
COMMENT ON COLUMN commands.status IS
  'pending → sent → done/failed; kedaluwarsa menjadi expired.';

-- Pengambilan perintah pending per perangkat.
CREATE INDEX commands_device_status_idx ON commands (device_id, status, created_at);
-- Job penandaan perintah kedaluwarsa.
CREATE INDEX commands_expiry_idx ON commands (status, expires_at);

COMMIT;

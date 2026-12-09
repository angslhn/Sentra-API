/**
 * Identitas pengguna hasil decode JWT. Hanya identitas inti; konteks yang bisa
 * berubah diresolusi ulang dari database tiap request (SOUL.md poin 8).
 */
export interface AuthUser {
  id: string;
}

declare global {
  // Express hanya mengekspos `Request` lewat namespace global; augmentasi
  // tidak bisa ditulis dengan sintaks modul biasa.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Diisi middleware `authorization.ts`. Kosong pada route publik. */
      user?: AuthUser;
      /** Diisi middleware `device-authorization.ts`. Kosong pada route dashboard. */
      device?: AuthenticatedDevice;
    }
  }
}

/**
 * Baris tabel `users` tanpa kolom rahasia. Aman dipakai untuk membentuk
 * response karena tidak memuat hash kata sandi maupun kode recovery.
 */
export type UserData = {
  id: string;
  id_dashboard: string;
  username: string;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

/**
 * Baris `users` lengkap termasuk kolom hash. Hanya untuk alur autentikasi;
 * jangan pernah dikirim apa adanya ke response atau log.
 */
export type UserAuthData = UserData & {
  password_hash: string;
  recovery_code_hash: string;
};

/** Input registrasi yang sudah divalidasi dan dinormalisasi. */
export type RegisterInput = {
  username: string;
  password: string;
};

/** Input login yang sudah divalidasi dan dinormalisasi. */
export type SignInInput = {
  username: string;
  password: string;
};

/** Input ubah kata sandi yang sudah divalidasi. */
export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

/** Input regenerasi kode recovery yang sudah divalidasi. */
export type RegenerateRecoveryCodeInput = {
  currentPassword: string;
};

/* -------------------------------------------------------------------------- */
/* Zona                                                                        */
/* -------------------------------------------------------------------------- */

/** Jenis zona: ruangan (Smart Home) atau wilayah (Smart City). */
export type ZoneKind = 'room' | 'area';

/** Baris tabel `zones`. */
export type ZoneData = {
  id: string;
  user_id: string;
  name: string;
  kind: ZoneKind;
  created_at: Date;
  updated_at: Date;
};

/** Input pembuatan zona yang sudah divalidasi. */
export type CreateZoneInput = {
  name: string;
  kind: ZoneKind;
};

/** Input perubahan zona; field yang tidak dikirim tidak diubah. */
export type UpdateZoneInput = {
  name?: string;
  kind?: ZoneKind;
};

/* -------------------------------------------------------------------------- */
/* Perangkat                                                                   */
/* -------------------------------------------------------------------------- */

/** Baris tabel `devices` tanpa kolom hash secret. */
export type DeviceData = {
  device_id: string;
  user_id: string;
  zone_id: string | null;
  name: string;
  is_active: boolean;
  last_seq: number;
  last_seen_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

/** Baris perangkat beserta nama zona (hasil LEFT JOIN), untuk response daftar. */
export type DeviceListData = DeviceData & {
  zone_name: string | null;
};

/** Baris perangkat yang dibutuhkan autentikasi request perangkat. */
export type DeviceAuthData = {
  device_id: string;
  user_id: string;
  dashboard_secret_hash: string;
  is_active: boolean;
  id_dashboard: string;
};

/**
 * Konteks perangkat yang sudah terautentikasi lewat header. Identitas perangkat
 * berasal dari secret, bukan dari `device_id` di body.
 */
export interface AuthenticatedDevice {
  device_id: string;
  user_id: string;
  id_dashboard: string;
}

/** Input pembuatan perangkat yang sudah divalidasi. */
export type CreateDeviceInput = {
  name: string;
  zone_id: string | null;
};

/** Input perubahan perangkat; field yang tidak dikirim tidak diubah. */
export type UpdateDeviceInput = {
  name?: string;
  zone_id?: string | null;
  is_active?: boolean;
};

/* -------------------------------------------------------------------------- */
/* Channel perangkat                                                           */
/* -------------------------------------------------------------------------- */

/** Perilaku channel. */
export type ChannelKind = 'sensor' | 'actuator' | 'event' | 'status';

/** Tipe nilai channel. */
export type ChannelDataType = 'number' | 'boolean' | 'string';

/** Widget dashboard yang sah. */
export type ChannelWidget = 'line_chart' | 'gauge' | 'switch' | 'button' | 'status';

/** Arah interaksi channel event/tombol. */
export type ChannelDirection = 'in' | 'out' | 'both';

/** Baris tabel `device_channels` dengan kolom numerik yang sudah dikonversi. */
export type DeviceChannelData = {
  device_id: string;
  channel: string;
  key: string;
  kind: ChannelKind;
  data_type: ChannelDataType;
  widget: ChannelWidget;
  unit: string | null;
  min_value: number | null;
  max_value: number | null;
  enum_values: string[] | null;
  true_label: string | null;
  false_label: string | null;
  direction: ChannelDirection | null;
  created_at: Date;
  updated_at: Date;
};

/** Input pembuatan channel yang sudah divalidasi. */
export type CreateChannelInput = {
  channel: string;
  key: string;
  kind: ChannelKind;
  data_type: ChannelDataType;
  widget: ChannelWidget;
  unit: string | null;
  min_value: number | null;
  max_value: number | null;
  enum_values: string[] | null;
  true_label: string | null;
  false_label: string | null;
  direction: ChannelDirection | null;
};

/** Input perubahan channel; channel itu sendiri tidak dapat diubah. */
export type UpdateChannelInput = Partial<Omit<CreateChannelInput, 'channel'>>;

/* -------------------------------------------------------------------------- */
/* State dan telemetri                                                         */
/* -------------------------------------------------------------------------- */

/** Baris tabel `device_states`. Nilai JSONB dibiarkan `unknown`. */
export type DeviceStateData = {
  device_id: string;
  channel: string;
  desired_value: unknown;
  reported_value: unknown;
  desired_at: Date | null;
  reported_at: Date | null;
  updated_at: Date;
};

/** Amplop payload telemetri yang sudah lolos validasi bentuk. */
export type TelemetryEnvelope = {
  device_id: string;
  seq: number;
  window_ms: number;
  channels: Record<string, unknown>;
  acks: string[];
};

/** Hasil satu paket telemetri yang diproses. */
export type TelemetryIngestResult = {
  server_time: string;
  commands: CommandDelivery[];
  unknown_channels?: string[];
  invalid_channels?: string[];
};

/** Command ringkas yang dikirim ke perangkat pada response telemetri. */
export type CommandDelivery = {
  id: string;
  type: CommandType;
  params: Record<string, unknown>;
  expires_at: string;
};

/* -------------------------------------------------------------------------- */
/* Command                                                                     */
/* -------------------------------------------------------------------------- */

/** Status command sesuai `schema.sql`. */
export type CommandStatus = 'pending' | 'sent' | 'done' | 'failed' | 'expired';

/** Tipe command yang diizinkan (ditegakkan aplikasi). */
export type CommandType =
  'relay.set' | 'door.set' | 'button.press' | 'alarm.reset' | 'schedule.set';

/** Baris tabel `commands`. */
export type CommandData = {
  id: string;
  device_id: string;
  type: CommandType;
  params: Record<string, unknown>;
  status: CommandStatus;
  expires_at: Date;
  created_at: Date;
  sent_at: Date | null;
  ack_at: Date | null;
  failure_reason: string | null;
};

/** Input pembuatan command yang sudah divalidasi. */
export type CreateCommandInput = {
  type: CommandType;
  params: Record<string, unknown>;
};

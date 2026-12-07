import dotenvFlow from 'dotenv-flow';

// Dimuat sekali di sini supaya seluruh proses memakai sumber env yang sama.
dotenvFlow.config({ silent: true });

/**
 * Membaca env wajib dan memastikan nilainya tidak kosong.
 *
 * @param name - nama variabel environment.
 * @returns nilai variabel yang sudah di-trim.
 */
const readRequired = (name: string): string => {
  const value = process.env[name]?.trim();

  if (!value) throw new Error(`Environment variable ${name} wajib diisi.`);

  return value;
};

/**
 * Membaca env rahasia dan memastikan panjang minimumnya.
 *
 * @param name - nama variabel environment.
 * @param minLength - panjang minimum yang diterima.
 * @returns nilai variabel.
 */
const readSecret = (name: string, minLength: number): string => {
  const value = readRequired(name);

  if (value.length < minLength) {
    throw new Error(`Environment variable ${name} minimal ${minLength} karakter.`);
  }

  return value;
};

/**
 * Membaca URL koneksi PostgreSQL dan memastikan protokolnya benar.
 *
 * @returns connection string PostgreSQL.
 */
const readDatabaseUrl = (): string => {
  const value = readRequired('DATABASE_URL');

  let parsed: URL;

  try {
    parsed = new URL(value);
  } catch {
    throw new Error('Environment variable DATABASE_URL bukan URL yang valid.');
  }

  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error(
      'Environment variable DATABASE_URL harus memakai protokol postgres:// atau postgresql://.',
    );
  }

  return value;
};

/**
 * Membaca env bilangan bulat dengan batas dan nilai default.
 *
 * @param name - nama variabel environment.
 * @param fallback - nilai yang dipakai bila env tidak diisi.
 * @param min - nilai minimum yang diterima.
 * @param max - nilai maksimum yang diterima.
 * @returns bilangan bulat yang sudah divalidasi.
 */
const readInteger = (name: string, fallback: number, min: number, max: number): number => {
  const raw = process.env[name]?.trim();

  if (!raw) return fallback;

  if (!/^[0-9]+$/.test(raw)) {
    throw new Error(`Environment variable ${name} harus berupa bilangan bulat.`);
  }

  const value = Number(raw);

  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new Error(`Environment variable ${name} harus di antara ${min} dan ${max}.`);
  }

  return value;
};

/**
 * Membaca daftar nilai yang dipisahkan koma.
 *
 * @param name - nama variabel environment.
 * @returns daftar nilai tanpa spasi di tepi; array kosong bila env tidak diisi.
 */
const readList = (name: string): string[] => {
  const raw = process.env[name]?.trim();

  if (!raw) return [];

  return raw
    .split(',')
    .map((item: string): string => item.trim())
    .filter((item: string): boolean => item.length > 0);
};

const nodeEnv = process.env['NODE_ENV']?.trim() || 'development';

/**
 * Konfigurasi runtime yang dibaca sekali saat startup. Nilai yang wajib
 * tetapi tidak ada langsung menggagalkan proses (fail fast).
 */
export const env = {
  nodeEnv,
  port: readInteger('PORT', 3000, 1, 65_535),
  databaseUrl: readDatabaseUrl(),
  jwtSecret: readSecret('JWT_SECRET', 32),

  /** Origin dashboard yang diizinkan CORS; kosong berarti tidak ada origin lintas. */
  corsOrigins: readList('CORS_ORIGIN'),

  /** Retensi telemetri; job pembersihan memakai nilai ini (PRD 7.1). */
  telemetryRetentionDays: readInteger('TELEMETRY_RETENTION_DAYS', 7, 1, 3650),

  /** Ambang offline; telemetri tiap 10 detik, default 6 jendela terlewat. */
  deviceOfflineAfterSeconds: readInteger('DEVICE_OFFLINE_AFTER_SECONDS', 60, 10, 86_400),

  /** Umur command sejak dibuat sebelum ditandai `expired`. */
  commandTtlSeconds: readInteger('COMMAND_TTL_SECONDS', 30, 5, 3600),

  // Boolean turunan: dipakai di tempat lain, bukan perbandingan string berulang.
  isProduction: nodeEnv === 'production',
  isDevelopment: nodeEnv === 'development',
  isTest: nodeEnv === 'test',
} as const;

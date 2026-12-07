import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';

/** Parameter scrypt: N=2^14, r=8, p=1 (biaya memori ~16 MiB per hash). */
const SCRYPT_N = 16_384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;

/** Batas memori scrypt; 64 MiB memberi ruang untuk parameter di atas. */
const SCRYPT_MAX_MEM = 64 * 1024 * 1024;

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** Penanda format hash; membantu verifikasi menolak format asing. */
const HASH_PREFIX = 'scrypt';

interface ScryptParams {
  N: number;
  r: number;
  p: number;
}

/**
 * Menurunkan kunci scrypt secara asinkron (memakai threadpool Node, bukan
 * memblokir event loop).
 *
 * @param password - kata sandi mentah.
 * @param salt - salt hex.
 * @param keyLength - panjang kunci yang dihasilkan (byte).
 * @param params - parameter biaya scrypt.
 * @returns kunci turunan.
 */
const deriveKey = (
  password: string,
  salt: string,
  keyLength: number,
  params: ScryptParams,
): Promise<Buffer> =>
  new Promise<Buffer>((resolve, reject): void => {
    scryptCallback(
      password,
      salt,
      keyLength,
      { N: params.N, r: params.r, p: params.p, maxmem: SCRYPT_MAX_MEM },
      (err: Error | null, derivedKey: Buffer): void => {
        if (err) {
          reject(err);
          return;
        }

        resolve(derivedKey);
      },
    );
  });

/**
 * Meng-hash kata sandi dengan scrypt dan salt acak. Format yang disimpan:
 * `scrypt$N$r$p$saltHex$hashHex`, sehingga parameter bisa dibaca saat verifikasi.
 *
 * @param password - kata sandi mentah.
 * @returns hash siap disimpan di kolom `password_hash`.
 */
export const hashPassword = async (password: string): Promise<string> => {
  const salt = randomBytes(SALT_LENGTH).toString('hex');
  const key = await deriveKey(password, salt, KEY_LENGTH, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return [HASH_PREFIX, SCRYPT_N, SCRYPT_R, SCRYPT_P, salt, key.toString('hex')].join('$');
};

/**
 * Memverifikasi kata sandi terhadap hash tersimpan. Perbandingan memakai
 * `timingSafeEqual` supaya waktu tidak membocorkan isi hash. Hash dengan format
 * atau parameter yang tidak dikenal dianggap tidak cocok.
 *
 * @param password - kata sandi mentah dari client.
 * @param stored - hash tersimpan (format `scrypt$...`).
 * @returns `true` bila cocok, `false` bila tidak.
 */
export const verifyPassword = async (password: string, stored: string): Promise<boolean> => {
  const parts = stored.split('$');

  if (parts.length !== 6) return false;

  const [prefix, nRaw, rRaw, pRaw, salt, hashHex] = parts;

  if (prefix !== HASH_PREFIX || !nRaw || !rRaw || !pRaw || !salt || !hashHex) return false;

  if (Number(nRaw) !== SCRYPT_N || Number(rRaw) !== SCRYPT_R || Number(pRaw) !== SCRYPT_P) {
    return false;
  }

  const expected = Buffer.from(hashHex, 'hex');

  if (expected.length !== KEY_LENGTH) return false;

  const actual = await deriveKey(password, salt, expected.length, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

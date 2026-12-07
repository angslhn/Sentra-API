/**
 * Mengubah waktu menjadi ISO string UTC (berakhiran `Z`). Server tidak pernah
 * mengirim waktu lokal; konsumen yang mengonversi ke zona perangkat.
 *
 * @param date - waktu yang akan diformat.
 * @returns ISO string UTC.
 */
export const toIsoUtc = (date: Date): string => date.toISOString();

/**
 * Seperti `toIsoUtc`, tetapi mempertahankan `null` untuk kolom waktu opsional
 * (mis. `last_login_at`, `last_seen_at`) supaya response mengirim `null`, bukan
 * string kosong atau tanggal epoch.
 *
 * @param date - waktu yang akan diformat, atau `null`.
 * @returns ISO string UTC, atau `null` bila tidak ada nilai.
 */
export const toIsoUtcOrNull = (date: Date | null): string | null =>
  date === null ? null : date.toISOString();

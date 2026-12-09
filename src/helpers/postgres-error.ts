/** Bentuk error PostgreSQL yang membawa kode SQLSTATE dan nama constraint. */
interface PostgresError {
  code?: unknown;
  constraint?: unknown;
}

/**
 * Memeriksa apakah error berasal dari pelanggaran constraint unik. Bila
 * `constraint` diberikan, hanya pelanggaran pada constraint itu yang dianggap
 * cocok; pelanggaran unik lain tetap menjadi error 500.
 *
 * @param err - error dari query.
 * @param constraint - nama constraint yang diharapkan (opsional).
 * @returns `true` bila error adalah pelanggaran unik yang dimaksud.
 */
export const isUniqueViolation = (err: unknown, constraint?: string): boolean => {
  if (typeof err !== 'object' || err === null) return false;

  const candidate = err as PostgresError;

  if (candidate.code !== '23505') return false;

  return constraint === undefined || candidate.constraint === constraint;
};

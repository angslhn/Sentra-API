/** Tingkat log yang dipakai logger proyek. */
type LogLevel = 'info' | 'warn' | 'error';

/** Konteks tambahan yang ikut dicatat sebagai field JSON. */
export type LogContext = Record<string, unknown>;

/**
 * Mengubah error menjadi objek yang aman diserialisasi. Properti tambahan
 * (mis. `code`/`detail` dari error PostgreSQL) ikut dicatat untuk debugging.
 *
 * @param error - nilai error yang diterima dari `catch`.
 * @returns objek berisi nama, pesan, stack, dan properti tambahan bila ada.
 */
const describeError = (error: unknown): LogContext => {
  if (error instanceof Error) {
    const details: LogContext = {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };

    for (const [key, value] of Object.entries(error)) {
      if (key !== 'name' && key !== 'message' && key !== 'stack') details[key] = value;
    }

    return details;
  }

  if (typeof error === 'string') return { message: error };

  return { value: error };
};

/**
 * Menyerialisasi entri log satu baris. Bila konteks mengandung nilai yang
 * tidak bisa diserialisasi (mis. referensi melingkar), hanya field inti yang
 * ditulis supaya logging tidak ikut melempar error.
 *
 * @param entry - entri log.
 * @returns string JSON satu baris.
 */
const toJson = (entry: LogContext): string => {
  try {
    return JSON.stringify(entry) ?? '{}';
  } catch {
    return (
      JSON.stringify({
        level: entry['level'],
        time: entry['time'],
        message: entry['message'],
        context: 'tidak dapat diserialisasi',
      }) ?? '{}'
    );
  }
};

/**
 * Menulis satu baris log JSON ke stdout/stderr sesuai tingkatnya.
 *
 * @param level - tingkat log.
 * @param message - pesan ringkas.
 * @param context - konteks tambahan.
 * @returns tidak ada.
 */
const write = (level: LogLevel, message: string, context?: LogContext): void => {
  const entry: LogContext = {
    level,
    time: new Date().toISOString(),
    message,
    ...(context ?? {}),
  };

  const line = toJson(entry);

  if (level === 'error') {
    console.error(line);
    return;
  }

  if (level === 'warn') {
    console.warn(line);
    return;
  }

  console.info(line);
};

/**
 * Logger proyek. Jangan mencatat password, token, header otorisasi, secret
 * perangkat, atau data pribadi ke dalam konteks.
 */
export const logger = {
  /**
   * Mencatat informasi operasional.
   *
   * @param message - pesan ringkas.
   * @param context - konteks tambahan.
   * @returns tidak ada.
   */
  info: (message: string, context?: LogContext): void => {
    write('info', message, context);
  },

  /**
   * Mencatat kondisi yang perlu diperhatikan tetapi bukan kegagalan.
   *
   * @param message - pesan ringkas.
   * @param context - konteks tambahan.
   * @returns tidak ada.
   */
  warn: (message: string, context?: LogContext): void => {
    write('warn', message, context);
  },

  /**
   * Mencatat kegagalan beserta detail internalnya.
   *
   * @param message - pesan ringkas.
   * @param error - error asli; boleh kosong bila hanya pesan.
   * @param context - konteks tambahan.
   * @returns tidak ada.
   */
  error: (message: string, error?: unknown, context?: LogContext): void => {
    write('error', message, {
      ...(context ?? {}),
      ...(error === undefined ? {} : { error: describeError(error) }),
    });
  },
} as const;

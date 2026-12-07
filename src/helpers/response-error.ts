/**
 * Error yang membawa status HTTP dan pesan siap kirim ke client. Dilempar
 * dari service/controller dan diterjemahkan oleh `global-error.ts`; jangan
 * membentuk response error sendiri di lapisan lain.
 */
export class ResponseError extends Error {
  /** Status HTTP yang dipakai error handler global. */
  readonly statusCode: number;

  /** Judul singkat pada body response. */
  readonly title: string;

  /**
   * @param statusCode - status HTTP 4xx/5xx.
   * @param title - judul singkat pada body response.
   * @param message - pesan yang aman ditampilkan ke client.
   */
  constructor(statusCode: number, title: string, message: string) {
    super(message);

    this.name = 'ResponseError';
    this.statusCode = statusCode;
    this.title = title;

    Error.captureStackTrace(this, ResponseError);
  }
}

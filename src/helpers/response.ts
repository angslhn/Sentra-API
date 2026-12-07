/**
 * Bentuk response JSON seragam. Sukses/gagal ditentukan oleh status HTTP,
 * bukan field tambahan di body.
 */
export interface ApiResponse<TData = never> {
  title: string;
  message: string;
  data?: TData;
}

/**
 * Membentuk payload response sukses. `data` hanya disertakan bila benar-benar
 * diberikan, supaya response tanpa data tidak berisi `"data": undefined`.
 *
 * @param title - judul singkat response.
 * @param message - pesan untuk pengguna.
 * @param data - data opsional yang dikirim ke client.
 * @returns payload response siap dikirim lewat `res.json()`.
 */
export const buildSuccess = <TData>(
  title: string,
  message: string,
  data?: TData,
): ApiResponse<TData> => {
  if (data === undefined) return { title, message };

  return { title, message, data };
};

/**
 * Membentuk payload response gagal tanpa data.
 *
 * @param title - judul singkat response.
 * @param message - pesan yang aman ditampilkan ke client.
 * @returns payload response siap dikirim lewat `res.json()`.
 */
export const buildError = (title: string, message: string): ApiResponse => ({ title, message });

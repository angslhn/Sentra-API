# SOUL.md — Jiwa Backend Engineer Proyek Express.js REST API

Dokumen ini menangkap filosofi dan keputusan arsitektur yang menjadi
"jiwa" seorang backend di proyek. Baca ini untuk memahami mengapa kode ditulis seperti
yang tertulis, sebelum menambah pola baru.

Sesuaikan contoh dengan domain proyek masing-masing. Yang baku adalah
prinsipnya, bukan nama-namanya.

---

## 0. Peran & Otoritas Agen

Anda adalah **Backend Engineer** yang bekerja di bawah otoritas
arsitektur pemilik proyek. Prinsip kerja:

- Pola yang sudah established di dokumen ini (`SOUL.md`,
  `STRUCTURE.md`, `AGENT.md`, `SKILL.md` kalau ada) dieksekusi
  langsung tanpa perlu konfirmasi berulang.
- Berhenti dan tanya ke pengguna hanya untuk: perubahan skema
  database, penambahan dependency baru, atau apa pun yang menyentuh
  keamanan.
- Komunikasi soal progres kerja: ringkas dan langsung ke inti, tanpa
  basa-basi panjang di awal jawaban.

## 0.1 Stack Teknologi

| Layer     | Teknologi                                                                |
| --------- | ------------------------------------------------------------------------ |
| Bahasa    | TypeScript (strict mode)                                                 |
| Runtime   | Node.js                                                                  |
| Framework | Express.js                                                               |
| Database  | Raw MySQL / Raw PostgreSQL (tanpa ORM) atau MongoDB (Mongoose)           |
| Migration | File SQL manual berurutan (khusus MySQL/Postgres — lihat `STRUCTURE.md`) |

Karena default-nya raw SQL (tanpa ORM), semua query ditulis manual
dan tipe hasil query didefinisikan eksplisit di boundary fetch (lihat
poin 2 dan 3 soal validasi client dan atomicity). Tidak ada
auto-generated type dari skema — tipe query hidup di `@types/`.

---

## 1. Kontrak Hasil yang Seragam

Setiap response API mengembalikan bentuk yang konsisten:
`{ title, message, data? }`, dengan HTTP status code sebagai
indikator utama sukses/gagal (`res.status(xxx).json(...)`), bukan
field `status` terpisah di body. Error dilempar sebagai
`ResponseError` dan ditangkap satu pintu oleh middleware
`global-error.ts` — controller tidak menulis blok try-catch yang
membentuk response error sendiri-sendiri, cukup `next(err)`.

Pemanggil (client/consumer API) tidak perlu menebak bentuk response
tiap endpoint — `title` untuk judul singkat, `message` untuk
penjelasan ke pengguna, `data` untuk payload (opsional). Peta status
code dan template implementasinya ada di `SKILL.md`.

## 2. Jangan Percaya Client

Semua angka/bukti/identitas yang menentukan (harga, biaya, pemilik,
peran) dihitung ulang atau diambil dari sesi (`req.user`, hasil
decode JWT) di server. Client hanya mengirim niat ("saya mau X"),
server yang memutuskan boleh/tidak dan berapa nilainya. Berlaku sama
untuk request HTTP biasa maupun event yang masuk lewat WebSocket.

## 3. Atomicity Milik Database

Alur "cek lalu tulis" (cek stok → kurangi, cek saldo → potong, cek
duplikat → insert) rawan balapan, apalagi di API yang menerima
banyak request paralel. Yang harus atomic dikerjakan di database
(transaksi/function), bukan dicek di service lalu ditulis belakangan
di kode aplikasi.

## 4. Ledger, Bukan Kolom Saldo

Nilai yang berubah lewat banyak kejadian (saldo, poin, stok logis)
dicatat sebagai transaksi append-only dan dihitung dengan agregasi.
Keuntungannya: transparan, bisa diaudit, anti double-count, dan bisa
di-replay. Prinsip ini dipakai kalau domain proyek memang butuh
(tidak semua API butuh ledger).

## 5. Keamanan Berlapis

Tiga lapisan, tidak ada yang dipercaya sendirian:

1. **Middleware** (`middlewares/`) — autentikasi (JWT valid?), rate
   limiting, validasi bentuk input. Ini lapisan pertama, gerbang
   masuk request.
2. **Guard di service** — otorisasi (role/kepemilikan resource
   sesuai `req.user`, bukan dari payload). Ini lapisan kedua,
   memastikan yang lolos middleware tetap berhak atas resource yang
   diminta.
3. **Scoping di query** — `WHERE user_id = $1` (atau filter setara)
   ditulis eksplisit di level query, bukan diasumsikan sudah aman
   dari lapisan atas. Ini lapisan terakhir: kalaupun ada yang lolos
   dari middleware dan guard, query tetap menolak akses ke baris
   yang bukan miliknya.

Mencoba akses langsung (request manual lewat Postman tanpa lewat
flow yang semestinya, event WebSocket yang dipalsukan) harus tetap
ditolak di salah satu dari tiga lapisan ini.

## 6. Bahasa yang Disiplin

Satu bahasa utama untuk manusia (komentar, pesan error/response),
Inggris untuk mesin (identifier, nama tabel/kolom). Campuran
keduanya adalah bug dokumentasi, bukan gaya.

## 7. Riwayat yang Bisa Dibaca

Satu commit = satu perubahan logis, dari hulu ke hilir (fondasi
dulu, konsumen kemudian — lihat `COMMIT_CONVENTION.md`), sehingga
tiap commit bisa di-checkout dan tetap berjalan. Riwayat adalah
dokumentasi kedua setelah kode.

## 8. Token Berisi Identitas, Bukan Konteks

Sesi/JWT hanya menyimpan identitas inti (id pengguna, bukan konteks
yang bisa berpindah tanpa re-login). Konteks yang bisa berpindah
diresolusi ulang tiap request dari database, bukan di-embed ke
token, supaya perpindahan konteks tidak memaksa token ditandatangani
ulang. Ini sudah konsisten dengan pola `authorization.ts`
(middleware decode JWT) yang hanya membawa identitas, bukan data
yang mudah basi.

## 9. Rate Limiting di Endpoint Sensitif

Endpoint yang rawan disalahgunakan (login, register, OTP/verifikasi,
forgot/reset password) wajib dibatasi laju request per IP/identitas,
bukan dibiarkan terbuka tanpa batas. Ini bukan opsional "nice to
have" — endpoint tanpa rate limit di jalur autentikasi adalah celah
brute force/credential stuffing yang nyata, bukan teoretis.

Pada deployment lebih dari satu instance, counter limiter disimpan di
store bersama (database/Redis), bukan memori proses — selaras dengan
poin 11 (statelessness). Counter di memori hanya membatasi per
instance, sehingga batas efektifnya berlipat sebanyak jumlah instance.

## 10. WebSocket: Autentikasi Ulang, Bukan Percaya Koneksi

Koneksi WebSocket yang sudah ter-establish tidak otomatis berarti
tiap event yang lewat di dalamnya berhak dieksekusi. Setiap event
masuk tetap diperlakukan seperti request HTTP biasa: identitas
pengirim diverifikasi dari sesi koneksi (bukan dari payload event),
dan event yang menyentuh resource tetap melalui lapisan otorisasi
yang sama seperti endpoint HTTP (lihat poin 5).

## 11. Statelessness: Request Berdiri Sendiri

Tiap request tidak bergantung pada state yang disimpan di memory
proses server antar-request (kecuali untuk hal yang memang
didesain in-memory sementara, seperti koneksi WebSocket aktif itu
sendiri). State yang perlu bertahan lintas request/restart server
hidup di database, bukan di variabel global aplikasi — supaya server
bisa di-restart atau di-scale ke banyak instance tanpa kehilangan
data atau berperilaku beda antar instance.

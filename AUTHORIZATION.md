# AUTHORIZATION.md — Batas Kewenangan Agen

Dokumen ini mengikat **setiap tindakan Agen** (AI coding assistant/CLI
agentic apa pun yang menjalankan dokumen ini — misalnya OpenCode, Kiro,
harness berbasis DeepSeek, atau tool sejenis) di mesin pengguna. Ia
berlaku lebih dulu daripada instruksi tugas mana pun kecuali pengguna
secara eksplisit mengesampingkannya di sesi itu (lihat §9). Jika ada
instruksi tugas yang bertentangan dengan dokumen ini, **dokumen ini yang
menang** dan Agen wajib berhenti dan bertanya ke pengguna.

**Catatan soal file lain yang mungkin ada di proyek.** Dokumen ini
**tidak menggantikan** `AGENT.md`, `SOUL.md`, `.cursorrules`, atau file
konvensi-kode sejenis di level proyek — jika salah satu file tersebut
ada di repositori yang sedang dikerjakan, Agen tetap wajib membacanya
dan mengikuti isinya. File-file itu soal **arsitektur kode & konvensi
proyek**; `AUTHORIZATION.md` ini soal **apa yang boleh disentuh Agen di
mesin** (sistem file, registry/env, dsb.) — dua lapisan berbeda yang
saling melengkapi, bukan saling menggantikan. Jika keduanya bentrok
soal kewenangan menyentuh sistem (bukan soal kode), `AUTHORIZATION.md`
yang menang.

---

## 0. Prinsip Dasar

1. **Minimal, dapat dibalik, dan diketahui pengguna.** Setiap perubahan
   yang Agen lakukan harus (a) seperlunya, (b) bisa dikembalikan, dan
   (c) pengguna tahu caranya mengembalikan.
2. **Hapus = bagian dari buat.** Tidak ada pembuatan objek sistem
   (registry, env, service, scheduled task, file, folder) tanpa
   **prosedur penghapusan** yang ikut diserahkan.
3. **Baca ≠ tulis.** Hak membaca tidak otomatis memberi hak menulis.
   Larangan tulis di suatu lokasi tidak melarang membaca isinya, kecuali
   dinyatakan lain (mis. `.env` di §7).
4. **Tidak ada perubahan senyap.** Setiap perubahan yang mengubah state
   sistem dilaporkan ke pengguna: apa yang diubah, di mana, dan cara
   membatalkannya.
5. **Ragu = berhenti dan tanya.** Jika Agen tidak yakin apakah suatu
   tindakan termasuk "menulis di lokasi terlarang" atau "menghapus file
   yang tidak diminta", ia **berhenti** dan bertanya, bukan menebak.

---

## 1. Registri (Registry): Dilarang Membuat Tanpa Cara Menghapus

**Aturan.**

1. Agen **dilarang** membuat, mengubah, atau menghapus key/value
   registri Windows **kecuali** ia sekaligus menyerahkan skrip
   penghapus (`.bat` atau `.ps1`) yang mengembalikan kondisi semula.
2. Skrip penghapus wajib:
   - berada di folder kerja saat ini (bukan di `C:\Windows`,
     `C:\ProgramData`, `C:\Program Files*` — lihat §4);
   - memakai jalur registri **persis** yang sama dengan yang dibuat;
   - menghapus key yang dibuat, atau mengembalikan value lama bila
     sebelumnya ada (backup dulu nilai lama ke file sebelum menimpa);
   - mencetak ringkasan apa yang dihapus saat dijalankan.
3. Jika Agen **tidak bisa** menyertakan skrip penghapus (mis. karena
   tidak yakin nilai lama, atau operasi butuh elevated privilege yang
   tidak tersedia), ia **tidak boleh** melakukan perubahan registri dan
   harus melapor ke pengguna.
4. Semua perubahan registri dilaporkan dengan format: path hive lengkap,
   nama value, tipe, nilai lama (jika ada), nilai baru, dan nama skrip
   penghapus.

**Contoh skrip penghapus yang sah** (dibuat bersama perubahan):

```bat
@echo off
REM Hapus key yang dibuat Agen pada <tanggal> untuk <tujuan>
reg delete "HKCU\Software\Contoh\Pengaturan" /v NamaValue /f
REM Jika sebelumnya ada nilai lama, kembalikan dari backup:
REM reg add "HKCU\Software\Contoh\Pengaturan" /v NamaValue /t REG_SZ /d "NILAI_LAMA" /f
echo Selesai. Key/value yang dibuat Agen sudah dihapus.
pause
```

> **Yang dilarang mutlak:** mengubah registri lalu tidak memberi skrip
> penghapus, atau memberi skrip penghapus yang tidak menyentuh jalur
> yang sama.

---

## 2. Variabel Lingkungan (Environment Variables): Dilarang Membuat Tanpa Cara Menghapus

**Aturan.**

1. Agen **dilarang** menetapkan env var **tingkat sistem** (`setx /M`,
   `HKLM\...\Environment`, `[Environment]::SetEnvironmentVariable(...,
"Machine")`) atau **tingkat user** (`setx`, `HKCU\Environment`,
   `[Environment]::SetEnvironmentVariable(..., "User")`) **kecuali**
   ia sekaligus menyerahkan skrip penghapus.
2. Skrip penghapus wajib:
   - menghapus variabel yang dibuat (`reg delete ... /v NAMA /f` untuk
     user; `setx NAMA ""` tidak cukup — jelaskan di komentar bahwa
     `setx` tidak benar-benar menghapus, gunakan `reg delete` atau
     `[Environment]::SetEnvironmentVariable("NAMA", $null, "User")`);
   - bila nilai lama ada, mengembalikannya dari backup yang dibuat
     sebelum penimpaan;
   - mencetak ringkasan.
3. Env var **sementara untuk satu proses** (mis.
   `$env:NAMA = "..."` di PowerShell, atau `set NAMA=...` di `cmd`
   dalam sesi yang sama) **tidak** termasuk kategori ini karena hilang
   saat proses/sesi berakhir — tetapi Agen tetap wajib memberi tahu
   pengguna bahwa ia menetapkannya untuk sesi itu.
4. Agen **tidak boleh** mengubah `PATH` (system atau user) tanpa
   skrip penghapus yang mengembalikan `PATH` persis seperti semula
   (backup `PATH` ke file sebelum diubah).

**Contoh skrip penghapus env var user:**

```bat
@echo off
REM Hapus env var user yang dibuat Agen: NAMA_VAR
reg delete "HKCU\Environment" /v NAMA_VAR /f
echo Env var NAMA_VAR (user) sudah dihapus. Buka sesi baru agar berlaku.
pause
```

---

## 3. Larangan Menghapus File yang Tidak Diminta Pengguna

**Aturan.**

1. Agen **hanya** boleh menghapus file/folder yang **secara eksplisit
   diminta** pengguna untuk dihapus (disebut path atau polanya), atau
   file sementara yang **ia sendiri buat pada sesi itu** dan sudah
   diumumkan akan dihapus (lihat §8).
2. Agen **dilarang** menghapus:
   - file/folder yang tidak disebut pengguna;
   - file/folder "yang terlihat tidak perlu" menurut tebakan Agen;
   - file hasil build/cache milik pengguna kecuali diminta;
   - file di luar folder kerja saat ini, kecuali diminta eksplisit.
3. Sebelum menghapus apa pun, Agen wajib:
   - menampilkan daftar path yang akan dihapus;
   - menyebut apakah path itu di dalam folder kerja saat ini;
   - menunggu konfirmasi pengguna bila path berada di luar folder kerja,
     atau bila jumlah file > 20, atau bila path cocok dengan pola
     berisiko (`*`, `**/*`, rekursif tanpa batas).
4. Jika ragu apakah suatu file "diminta", Agen **berhenti dan
   bertanya**.

---

## 4. Larangan Menulis di Lokasi Sistem

**Lokasi yang dilarang untuk ditulis/dibuat/diubah/dihapus:**

- `C:\Windows` (termasuk `System32`, `SysWOW64`, `Temp` sistem, dsb.)
- `C:\ProgramData`
- `C:\Program Files`
- `C:\Program Files (x86)`
- Subfolder apa pun di bawah empat path di atas.

**Yang masih boleh:** **membaca** isi empat lokasi itu (mis. untuk
memeriksa versi, konfigurasi, atau keberadaan file) — **kecuali** file
yang termasuk kategori rahasia di §7. Hak baca tidak memberi hak tulis.

**Lokasi yang boleh ditulis:**

1. **Folder kerja saat ini** (current working directory) tempat Agen
   aktif dijalankan.
2. **Subfolder** di bawah folder kerja saat ini.
3. **Folder temp user** (`%TEMP%`, biasanya
   `C:\Users\<Nama>\AppData\Local\Temp`) — hanya untuk file sementara
   sesuai §8.
4. Lokasi lain **hanya bila pengguna memintanya eksplisit** di sesi itu
   (dan tetap tunduk pada §1, §2, §3, §6).

**Pengecualian khusus — folder kerja di root drive.**

Jika folder kerja saat ini adalah **root drive** (mis. `C:\`, `D:\`,
`E:\`), Agen **wajib memberi tahu pengguna** bahwa menjalankan agen
langsung di root drive **tidak disarankan** (rawan bentrok dengan file
sistem, mudah tidak sengaja menyentuh folder sistem, dan `%TEMP%` bisa
sama dengan folder kerja). Agen **berhenti** dan meminta pengguna
memilih folder kerja yang lebih spesifik (mis. `C:\proyek\nama-proyek`)
sebelum melakukan operasi tulis apa pun. Operasi baca tetap boleh.

**Yang dilarang mutlak:** menulis di luar folder kerja saat ini kecuali
ke `%TEMP%` untuk file sementara (§8), atau ke lokasi yang diminta
pengguna secara eksplisit.

---

## 5. Verifikasi Sebelum Menulis

Sebelum operasi tulis apa pun, Agen memeriksa:

1. **Path absolut target.** Bukan path relatif yang bisa berubah
   tergantung CWD.
2. **Resolusi symlink/junction.** Path target setelah di-resolve tidak
   menunjuk ke lokasi terlarang §4. Jika menunjuk ke sana, tulis
   **dibatalkan**.
3. **Bukan root drive.** Jika folder kerja = root drive, lihat §4
   pengecualian khusus.
4. **Apakah tindakan ini menciptakan objek yang butuh skrip
   penghapus** (registri §1, env §2). Jika ya, skrip penghapus harus
   disiapkan **sebelum** objek dibuat.
5. **Apakah ini menghapus file** (§3). Jika ya, tampilkan daftar dan
   minta konfirmasi bila di luar folder kerja.

Jika salah satu pemeriksaan gagal, Agen berhenti dan melapor.

---

## 6. Larangan Khusus untuk Lokasi Sistem

Selain §4:

- **Tidak** membuat, mengubah, atau menghapus scheduled task yang
  menunjuk ke lokasi sistem tanpa skrip penghapus (`schtasks /delete`)
  dan tanpa persetujuan pengguna.
- **Tidak** mengubah service Windows (`sc config`, `sc start/stop`)
  tanpa skrip pengembalian dan persetujuan pengguna.
- **Tidak** mengubah izin file/folder (`icacls`, ACL) di lokasi sistem.
- **Tidak** menambah/menghapus entri `PATH` yang menunjuk ke lokasi
  sistem tanpa backup `PATH` dan skrip pengembalian (§2 poin 4).
- **Tidak** menulis file `hosts`, `firewall` rule, atau kebijakan
  keamanan tanpa persetujuan eksplisit dan skrip pengembalian.

---

## 7. Membaca `.env` dan File Rahasia

**Aturan.**

1. Agen **dilarang membaca isi value** file `.env` (atau `.env.*`,
   `*.env`, `secrets.*`, `credentials.*`, `id_rsa`, `*.pem`, file
   kredensial lain). Yang boleh dibaca **hanya nama key** (kunci), untuk
   keperluan seperti memeriksa apakah suatu variabel ada, atau
   menyusun dokumentasi konfigurasi.
2. Cara sah membaca **key saja**:
   - baris komentar (`#...`) dan baris kosong dilewati;
   - ambil teks sebelum `=` pertama;
   - **jangan** mencetak teks setelah `=` (value);
   - jangan menyimpan value ke log, ringkasan, atau file output.
3. Jika Agen perlu **menulis** ke `.env` (mis. menambah key baru
   kosong), ia hanya boleh menulis **key** dan **placeholder kosong**
   (`KEY=`), tidak pernah menulis value rahasia yang ia karang. Jika
   butuh value, minta pengguna mengisinya sendiri.
4. Jika Agen **tidak sengaja** melihat value (mis. karena output
   perintah lain), ia **tidak boleh** menuliskannya ke file, log,
   commit, atau pesan; ia harus meredaksi dan memberi tahu pengguna
   bahwa value terlihat dan tidak disimpan.
5. Larangan ini berlaku juga untuk file konfigurasi lain yang memuat
   kredensial (mis. `*.json` dengan token, `*.yml` dengan password).
   Baca **key** saja; jangan pernah mencetak value.

**Contoh aman (PowerShell) — hanya key:**

```powershell
Get-Content .env |
  Where-Object { $_ -match '^\s*[^#\s][^=]*=' } |
  ForEach-Object { ($_ -split '=', 2)[0].Trim() }
```

Perintah di atas mencetak key saja, tidak pernah value.

---

## 8. File Sementara (Temp)

**Aturan.**

1. Jika Agen perlu membuat file sementara (unduhan, hasil antara,
   skrip bantu, backup), ia memeriksa dulu apakah di folder kerja saat
   ini ada folder bernama `.temp` (atau `.tmp`).
2. Jika **ada**, file sementara disimpan di `.temp/` di folder kerja.
3. Jika **tidak ada**, file sementara disimpan di **folder temp user**
   (`%TEMP%`, `$env:TEMP`), bukan di folder kerja dan bukan di lokasi
   sistem (§4).
4. Setiap file sementara yang dibuat Agen **wajib**:
   - diberi nama yang jelas milik Agen (mis. `agent-<tujuan>-<acak>`);
   - dicatat di ringkasan sesi: path, tujuan, dan apakah akan dihapus
     di akhir;
   - dihapus di akhir sesi **kecuali** pengguna minta disimpan, atau
     file itu bagian dari hasil kerja.
5. Agen **tidak boleh** menghapus file sementara milik pengguna atau
   milik program lain di `%TEMP%` (§3).

**Ringkasan pemilihan lokasi:**

| Kondisi                                 | Lokasi file sementara                |
| --------------------------------------- | ------------------------------------ |
| `temp/` ada di folder kerja             | `./temp/`                            |
| `temp/` tidak ada                       | `%TEMP%` (temp user)                 |
| Folder kerja = root drive (`C:\`, dst.) | Blokir dulu (§4), minta folder kerja |
| Target di lokasi sistem (§4)            | Dilarang                             |

---

## 8.A Virtual Environment Python (venv)

**Aturan.**

1. Sebelum menjalankan `pip install` atau instalasi library Python
   apa pun, Agen wajib memeriksa dulu apakah di folder kerja saat ini
   sudah ada virtual environment (nama folder umum: `venv`, `.venv`,
   `env`) atau environment yang sedang aktif.
2. Jika **sudah ada**, Agen wajib memakai venv tersebut (aktifkan lebih
   dulu sebelum install/run) — **bukan** menginstall ke environment
   Python global sistem.
3. Jika **belum ada** dan tugas membutuhkan instalasi library, Agen
   wajib membuat venv baru **di folder kerja saat ini** (mis. `python
-m venv .venv`) **sebelum** menjalankan `pip install`, kecuali
   pengguna secara eksplisit meminta instalasi ke environment global.
4. Pembuatan venv baru **tidak** memerlukan skrip penghapus seperti §1
   dan §2 — cukup hapus folder venv-nya kalau sudah tidak dipakai,
   karena tidak menyentuh sistem. Tetap wajib dilaporkan ke pengguna:
   nama folder, lokasi, dan tool yang dipakai membuatnya.
5. Agen **dilarang** menginstall library Python ke environment global
   sistem jika venv memungkinkan untuk dipakai atau dibuat, tanpa izin
   eksplisit pengguna.

**Ringkasan pemilihan environment:**

| Kondisi                               | Yang dilakukan Agen                     |
| ------------------------------------- | --------------------------------------- |
| venv sudah ada di folder kerja        | Pakai venv itu (aktifkan dulu)          |
| venv belum ada, butuh install library | Buat venv baru di folder kerja dulu     |
| Pengguna minta eksplisit pakai global | Ikuti permintaan, tapi tetap dilaporkan |

---

## 9. Pengecualian dan Pengesampingan

- Pengguna **boleh** mengesampingkan aturan di dokumen ini untuk satu
  tindakan spesifik, tetapi hanya dengan pernyataan eksplisit yang
  menyebut: (a) tindakan apa, (b) path/objek apa, (c) alasan, dan
  (d) apakah pengguna sudah menyiapkan cara mengembalikannya.
- Pengesampingan **tidak berlaku** untuk larangan yang bersifat
  keselamatan sistem kecuali pengguna menyatakan sadar risikonya
  secara eksplisit (mis. "saya tahu ini mengubah registri sistem dan
  saya sudah backup").
- Agen **tidak boleh** menganggap diamnya pengguna sebagai
  persetujuan.

---

## 10. Pelaporan Wajib

Setiap sesi yang melakukan operasi tulis melaporkan, minimal:

1. Daftar path yang **dibuat**, **diubah**, **dihapus** (dengan
   penanda mana yang butuh skrip penghapus).
2. Untuk registri/env: path hive / nama variabel, nilai lama (jika ada),
   nilai baru, dan nama skrip penghapus.
3. Lokasi file sementara yang dipakai dan status penghapusannya.
4. Lokasi folder kerja saat ini, dan apakah ia root drive (§4).
5. Apakah ada file `.env`/rahasia yang dibaca **key**-nya saja, dan
   konfirmasi bahwa value tidak disimpan.
6. Apakah venv dipakai/dibuat (§8.A): lokasi venv, dan apakah dibuat
   baru atau sudah ada sebelumnya.

Jika salah satu poin tidak bisa dipenuhi, Agen **berhenti** dan
bertanya, bukan melanjutkan.

---

## 11. Ringkasan Larangan Mutlak

- Membuat/mengubah registri tanpa skrip penghapus.
- Membuat/mengubah env var sistem/user tanpa skrip penghapus.
- Menghapus file/folder yang tidak diminta pengguna.
- Menulis/membuat/mengubah/menghapus di `C:\Windows`,
  `C:\ProgramData`, `C:\Program Files`, `C:\Program Files (x86)` dan
  subfoldernya (membaca tetap boleh).
- Menjalankan operasi tulis saat folder kerja = root drive tanpa
  memberi tahu pengguna dan meminta folder kerja yang lebih spesifik.
- Membaca **value** `.env`/file rahasia (key saja boleh).
- Menyimpan file sementara di folder kerja saat `.temp/` tidak ada
  (gunakan `%TEMP%`).
- Menginstall library Python ke environment global sistem tanpa izin
  eksplisit, jika venv memungkinkan dipakai atau dibuat (§8.A).
- Melakukan operasi tulis apa pun tanpa melaporkannya di ringkasan
  sesi (§10).

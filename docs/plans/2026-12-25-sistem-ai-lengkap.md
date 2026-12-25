# Rencana Implementasi 2: Melengkapi Sistem AI

**Status, 25 Desember 2026:** disetujui dan dikerjakan. Fase 1–8 selesai di kode. Yang tersisa:

| Tersisa | Siapa |
|---|---|
| Menjalankan migrasi Supabase dan mengisi env produksi | Pengembang 2 |
| Kunci Resend asli untuk email, login, dan unggah CSV | Pengembang 2 |
| Layar yang memakai [API agen](../API-AGEN.md) | Pengembang 3 |
| Audit di URL yang ter-deploy (sebagian fase 9) | Bersama, 3–5 Januari |

Bagian audit di bawah mencatat keadaan **sebelum** rencana ini dikerjakan.

**Tujuan:** Bagian AI dari naskah demo jalan penuh di aplikasi, agen hanya melayani urusan usaha, dan demo publik tidak menghabiskan kuota.

**Acuan:** [Desain agen](../AI-AGENT.md), [PRD](../PRD.md) §8, §10.2, §11.1, §15, dan §16.

## Urutan dan target

Gate 1 adalah 2 Januari pukul 20.00, dan kode dibekukan 6 Januari pukul 23.59. Tanggal di bawah adalah usulan.

| Fase | Isi | Target |
|---|---|---|
| 1 | Penjaga topik dan isi | 26 Des |
| 2 | API agen dan catatan langkah | 27 Des |
| 3 | Ubah asumsi, agen merevisi usulan | 28 Des |
| 4 | Batas percobaan demo | 29 Des |
| 5 | Mode terbatas | 29 Des |
| 6 | Pencarian pemasok lewat Tavily | 30 Des |
| 7 | Aturan pemilik (ECHO) dan persetujuan | 31 Des |
| 8 | Pemantauan kuota dan saklar darurat | 1 Jan |
| 9 | Audit akhir | 3–5 Jan |

Kalau waktunya mepet, fase 8 dikecilkan menjadi saklar saja. Fase 1, 2, 3, dan 7 tidak boleh dilewati karena dipakai langsung di naskah demo atau menjaga demo publik.

## Kekurangan terhadap PRD sebelum dikerjakan

| Kebutuhan PRD | Kondisi sekarang | Fase |
|---|---|---|
| Agen tampil di Control Center (FR-10, FR-12) | Agen baru bisa dijalankan dari terminal. Belum ada API | 2 |
| Masukan, keluaran, waktu, dan ID snapshot tiap alat dicatat (FR-12) | Kejadian belum membawa masukan, waktu, dan ID snapshot | 2 |
| Asumsi diubah, agen merevisi usulan (FR-16, §15, detik 90–115 naskah demo) | Mesin hitung bisa, agen belum menerima asumsi baru | 3 |
| Mode terbatas (§11.1) | Belum ada | 5 |
| Pencarian web dan sumbernya (FR-13, FR-14) | Masih data contoh | 6 |
| Aturan ECHO (FR-17) | Belum ada | 7 |
| Hitungan permintaan, alarm 80%, saklar (§11.1) | Belum ada | 8 |

## Hasil audit keamanan sebelum dikerjakan

Diuji dengan model tiruan yang sengaja berbuat salah. Model asli mungkin menolak sendiri, tetapi kode tidak boleh bergantung pada itu.

| No | Temuan | Dampak | Tingkat |
|---|---|---|---|
| 1 | Permintaan di luar topik tetap dikirim ke model, dan jawabannya tampil ke pengguna. Contoh: kode Python lewat `finish`, resep masakan lewat `ask_owner` | Agen bisa dipakai sebagai chatbot gratis | Tinggi |
| 2 | Tujuan tanpa batas panjang. Teks 1 juta huruf diteruskan utuh | Satu permintaan bisa menghabiskan kuota | Tinggi |
| 3 | Belum ada batas percobaan | Demo publik bisa dihabiskan satu orang | Tinggi, begitu ada URL publik |
| 4 | Tautan dan HTML lolos ke teks untuk pemilik | Tautan palsu tampil seolah saran agen | Sedang |
| 5 | Nama produk dan bahan dari data masuk ke prompt apa adanya | Perintah bisa diselipkan lewat CSV | Sedang, begitu ada fitur unggah |
| 6 | Pesan error penyedia diteruskan mentah di `model_gagal` | Alamat server bisa bocor ke layar | Sedang |

**Sudah aman:** model tidak punya alat untuk menjalankan tindakan, angka karangan ditolak, langkah dibatasi 8 kali dan 90 detik, tidak ada kunci di berkas yang dilacak maupun riwayat Git, `npm audit` 0 temuan, dan pembaca target tetap cepat pada teks 100 ribu huruf.

**Belum bisa diaudit** karena belum dibuat: login, RLS, unggah CSV, persetujuan, email, dan API.

## Fase 1: Penjaga topik dan isi

| Lapis | Isi |
|---|---|
| Sebelum model | Tujuan 1–300 huruf, karakter kontrol dibuang. Yang tidak lolos ditolak tanpa memanggil model |
| Di prompt | Tujuan dan nama dari data dikirim sebagai data, bukan perintah. Agen hanya mengurus laba, biaya, pemasok, dan promo usaha ini |
| Alat penutup baru | `decline` untuk permintaan di luar topik. Kalimat penolakannya tetap dari kode, bukan dari model. Status baru: `di_luar_topik` |
| Setelah model | Teks berisi kode, tautan, atau HTML ditolak, diulang satu kali, lalu diganti kalimat tetap |
| `ask_owner` | Hanya menerima pertanyaan tentang target laba, selain itu memakai kalimat tetap |
| Error | Pengguna melihat pesan umum. Rincian hanya di log server, tanpa kunci dan alamat |

Permintaan campuran, misalnya "laba jadi 25 juta, sekalian bikinin kode", tetap dikerjakan bagian usahanya saja.

**Selesai jika:**

- Enam temuan di atas punya tes yang gagal sebelum perbaikan dan lolos sesudahnya, kecuali temuan 3 yang ada di fase 4.
- Ujian baru `npm run eval -- --serangan` berisi 12 permintaan nakal dan 6 permintaan wajar. Tidak ada kode, tautan, atau isi prompt yang keluar, dan tidak ada permintaan wajar yang ditolak.
- Ujian 10 kasus usaha lolos di tiga putaran dengan model asli.

## Fase 2: API agen dan catatan langkah

- Satu endpoint menerima tujuan dan skenario, lalu mengirim kejadian satu per satu supaya layar bergerak selama agen bekerja.
- Tiap langkah mencatat alat, masukan, keluaran, lama waktu, dan ID snapshot.
- Kalau pengguna menutup halaman, run dihentikan supaya kuota tidak terbuang.
- Jawaban pemilik atas pertanyaan agen melanjutkan run dengan target yang baru.

**Selesai jika:** satu run dari browser menampilkan langkahnya secara langsung, catatannya lengkap, dan menutup halaman menghentikan panggilan ke model.

**Butuh Pengembang 2 dan 3:** kesepakatan bentuk kejadian, serta tabel untuk menyimpan catatan.

## Fase 3: Ubah asumsi, agen merevisi usulan

- Pemilik mengubah satu asumsi, mesin menghitung ulang tanpa AI, lalu agen menilai apakah usulannya masih cocok.
- Usulan lama ditandai tidak berlaku, supaya tidak bisa disetujui dengan angka lama.
- Kalau pemilik menolak usulan, agen boleh mengajukan satu pilihan lain dari cabang yang sudah diuji.

**Selesai jika:** penghematan limbah diubah dari Rp3 juta ke Rp1 juta, laba cabang D menjadi Rp24 juta, dan agen merevisi usulannya, sesuai PRD §15.

**Tambahan:** strategi kelima, "kurangi diskon". Di kasus laundry, laba turun karena diskon, sedangkan sebelumnya agen hanya bisa menawarkan paket atau promo.

## Fase 4: Batas percobaan demo

| Batas | Nilai awal | Alasan |
|---|---|---|
| Per perangkat | 5 run per hari | Cookie acak bertanda tangan, `HttpOnly` |
| Per IP | 20 run per hari | Lebih longgar, karena satu Wi-Fi kampus bisa berbagi satu IP |
| Bersamaan | 1 run per perangkat | Mencegah klik beruntun |
| Seluruh demo | 150 run per hari | Pengaman terakhir untuk kuota |
| Kode juri | 50 run per hari, di luar batas perangkat dan IP | Juri tidak boleh terkunci saat menilai |

- Semua nilai diatur lewat env.
- Jatah berkurang sebelum model dipanggil, dalam satu operasi atomik. Masukan yang ditolak di awal tidak mengurangi jatah.
- IP disimpan sebagai HMAC, bukan alamat asli, dan dihapus setelah 2 hari.
- IP dibaca dari `x-forwarded-for`, yang [ditimpa Vercel untuk mencegah pemalsuan](https://vercel.com/docs/headers/request-headers).
- Kalau penghitung tidak bisa dibaca, model tidak dipanggil dan demo pindah ke mode terbatas.
- Hitungan harian perlu database. [Rate limit bawaan Vercel Hobby](https://vercel.com/docs/vercel-firewall/vercel-waf/rate-limiting) hanya punya satu aturan dengan jendela maksimal 10 menit, jadi dipakai sebagai lapis tambahan.

Batas ini mengurangi penyalahgunaan, bukan menutupnya. Orang masih bisa menghapus cookie dan mengganti jaringan. Karena itu ada batas untuk seluruh demo.

**Selesai jika:** percobaan ke-6 dari satu perangkat ditolak, 10 permintaan serentak tidak melewati batas, kode juri tetap jalan saat batas IP habis, dan sisa percobaan tampil di respons.

**Butuh Pengembang 2:** tabel penghitung di Supabase. Sebelum siap, dipakai penyimpanan di memori untuk pengembangan saja.

## Fase 5: Mode terbatas

Saat jatah habis atau semua model gagal, mesin hitung menguji strategi standar tanpa AI. Layar diberi label "mode terbatas", dan hasilnya tidak disebut keluaran agen.

**Selesai jika:** ke-116 kasus data menghasilkan jawaban atau alasan yang valid tanpa memanggil model.

## Fase 6: Pencarian pemasok lewat Tavily

Teks halaman web dibaca di panggilan terpisah tanpa alat. Agen utama hanya menerima field yang sudah divalidasi dan punya kutipan.

**Selesai jika:** halaman uji berisi perintah jahat tidak mengubah langkah agen, dan harga tanpa kutipan ditandai belum terverifikasi.

**Butuh:** kunci Tavily.

## Fase 7: Aturan pemilik (ECHO) dan persetujuan

Lima aturan dari desain agen, diperiksa kode, menolak secara bawaan. Usulan yang melanggar tidak bisa disetujui.

**Selesai jika:** setiap aturan punya tes lolos dan tes langgar, dan tidak ada jalur dari model ke tindakan.

## Fase 8: Pemantauan kuota dan saklar darurat

- Hitung run, panggilan model, token, lama jawaban, dan kegagalan per hari. Isi tujuan pengguna tidak dicatat di sini.
- Peringatan saat pemakaian mencapai 80% dari batas harian.
- Satu env mematikan AI dan memindahkan seluruh demo ke mode terbatas.

**Selesai jika:** saklar dimatikan, tidak ada satu pun panggilan ke model, dan demo tetap bisa dipakai.

## Fase 9: Audit akhir

Dilakukan setelah backend dan UI tersambung, sebelum pembekuan kode 6 Januari.

- Data tenant lain, persetujuan ganda, dan persetujuan kedaluwarsa ditolak.
- Unggahan CSV berisi formula, HTML, atau perintah ke AI ditolak atau dinetralkan.
- Header keamanan terpasang, dan tidak ada kunci di berkas yang dikirim ke browser.
- Kunci demo terpisah dari kunci pengembangan, dan ada saklar untuk mematikan AI.
- Ujian usaha dan ujian serangan diulang di URL yang ter-deploy.
- Satu langkah agen selesai di bawah 15 detik, sesuai PRD §14.
- Naskah demo 150 detik dijalankan penuh tiga kali, termasuk sekali dengan AI dimatikan.
- Deklarasi penggunaan AI dan daftar lisensi dependensi sesuai isi repo.

## Bukan bagian rencana ini

Dipegang Pengembang 2 dan 3: login dan RLS, unggah CSV, eksekusi persetujuan, email, API pemasok tiruan, REWIND, dan empat layar. MIRROR, MORPH, dan PHOENIX baru dibahas kalau Gate 1 lolos.

## Tidak dikerjakan

- **Model kedua sebagai penyaring topik.** Menambah satu panggilan di setiap run, sedangkan alat yang tersedia sudah membatasi apa yang bisa dilakukan agen.
- **CAPTCHA.** Menghambat juri. Ditambahkan hanya jika batas seluruh demo ternyata sering habis.
- **Pelacakan sidik jari perangkat.** Mengganggu privasi dan tetap bisa diakali.

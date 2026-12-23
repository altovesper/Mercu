# Mercu: tanda merek

Mercu mengubah prakiraan gelombang dan angin menjadi jendela aman melaut untuk perahu nelayan kecil di enam pelabuhan, "mercusuar di ponsel". Identitasnya harus terasa seperti lambang lembaga keselamatan pelayaran atau klub nelayan: tenang, tegas, dan bisa dipasang di lambung perahu, topi, bendera, atau papan pelabuhan.

## Gagasan: M suar

Huruf M yang tersusun dari tiga hal yang ada di setiap pelabuhan:

- **Dua kaki M adalah dua sisi dermaga.** Batang tegak, tebal sama, sudut tajam.
- **Kaki tengah M adalah menara.** Menara meruncing dengan selasar dan ruang lampu, berdiri di garis dasar yang sama dengan kedua kaki.
- **Dua garis miring M adalah sorot lampu.** Keduanya kuning, keluar dari ruang lampu dan mendarat tepat di puncak kedua kaki. Tanpa sorot, M tidak terbentuk: cahaya yang membuat huruf itu terbaca.

Satu sudut mengikat semuanya: tepi atas sorot ditarik dari pusat lampu ke sudut dalam puncak kaki (50,6°), dan atap ruang lampu memakai kemiringan yang sama. Semua bentuk lurus; tidak ada lengkung kecuali di wadah.

Tanda ini dipakai dalam tiga bentuk:

| Bentuk | Kapan |
|---|---|
| **Tanda** (`mercu-mark*.svg`) | Header web, aplikasi, dokumen, lockup |
| **Lencana** (`mercu-emblem*.svg`) | Stiker lambung perahu, topi, bendera, papan pelabuhan, sampul laporan, bagian penutup landing |
| **Ikon** (`mercu-app-icon*`, `favicon.svg`) | Ikon aplikasi, PWA, tab browser |

## Konstruksi

Lihat `explore/construction.png`. Kanvas 240 × 240 satuan; satu modul **s = 33** (tebal kaki).

| Bagian | Ukuran |
|---|---|
| Kotak tanda | x 46 sampai 194, y 58 sampai 182 (148 × 124, sekitar 4,5s × 3,75s) |
| Kaki | lebar 1s, tinggi penuh; celah dalam antara kaki 82 (2,5s) |
| Ruang lampu | 22 × 18, puncaknya di 33% tinggi tanda (y 98,9); pusat lampu (120; 107,9) |
| Atap | segitiga selebar lampu + 1,5 di tiap sisi, kemiringan 50,6° (sama dengan tepi atas sorot) |
| Selasar | tebal 4,5, menjorok 4,5 dari badan menara |
| Badan menara | lebar 26 di atas, 41 di dasar, sisi lurus |
| Sorot | dua sinar dari pusat lampu: ke sudut dalam puncak kaki (50,6°) dan ke titik 1,2s di bawahnya (14,1°). Ujungnya rata menempel di sisi dalam kaki; pangkalnya mulai 3,5 di luar ruang lampu |

Koreksi optis yang sengaja dibuat:

- Sorot dibuat 1,2s di ujungnya, sedikit lebih tebal dari kaki, karena kuning lebih terang dari navy dan akan terlihat lebih tipis bila ukurannya sama.
- Selasar (garis mendatar) 4,5, jauh lebih tipis dari kaki, supaya tidak memotong menara secara visual.
- Celah 3,5 antara lampu dan sorot menjaga lampu tetap terbaca sebagai benda, bukan sambungan.
- Dasar menara (41) sedikit lebih lebar dari kaki (33) supaya kaki tengah tidak terlihat lebih ringan dari kedua kaki luar.

**Lencana.** Cakram navy r 118, cincin kertas r 85 sampai 87,5. Pita teks berpusat di r 103: "MERCU" di atas (Instrument Sans SemiBold, tinggi kapital 13,5, spasi huruf 340/1000), "AMAN MELAUT" di bawah (IBM Plex Mono Medium, spasi 200/1000), dua belah ketupat kuning di jam 3 dan jam 9. Di dalam cincin: tanda pada skala 66% dan satu garis cakrawala setebal 3,4 yang berhenti 4,5 sebelum cincin. Semua huruf sudah diubah jadi kurva.

**Lockup.** Tanda, lalu jarak 1s, lalu kata "Mercu" (Instrument Sans SemiBold, kurva). Tinggi kapital 2,2s, titik tengah kapital sejajar titik tengah tanda, spasi huruf −10/1000.

**Favicon.** Digambar ulang di grid 16 × 16, bukan diperkecil: kaki 3 px di piksel utuh, sorot dan lampu digabung jadi satu chevron kuning bersudut 45° supaya tepinya jatuh di diagonal piksel, menara 2 sampai 3 px, atap dan selasar dibuang. Pakai `favicon.svg` untuk 24 px ke bawah.

**Satu warna.** `mercu-mark-mono.svg` memakai `currentColor`; ruang lampu dibiarkan kosong, sehingga atap, celah, dan selasar membingkai cahaya.

## Warna

| Nama | Hex | Peran |
|---|---|---|
| Navy malam | `#0B2545` | Kaki, menara, cakram lencana, latar versi balik |
| Kuning sorot | `#F4B400` | Sorot, ruang lampu, belah ketupat lencana. Tidak untuk bidang besar |
| Kertas | `#F7F5EF` | Latar terang; kaki dan menara di versi balik |

Warna risiko aplikasi (hijau `#2E7D32`, kuning `#E0A100`, merah `#C62828`) tidak dipakai di logo, supaya logo tidak pernah terbaca sebagai status "aman" atau "bahaya".

## Empat arah yang dijajaki

Semua putaran ada di `explore/contact-sheet-v3.png` (berkasnya `explore/v3-*.svg`): tiap arah tampil sebagai lencana 512 dan 128, simbol 64, 32, 16 di latar terang dan navy, ikon di layar beranda ponsel, dan lockup di header web. Arah lama (puncak segitiga dan mercusuar gaya klip) tetap di `explore/contact-sheet.png` untuk pembanding.

| Arah | Penilaian jujur |
|---|---|
| **1 · Lencana bundar** (1a, 1b, 1c) | Paling "klub" dan paling cepat dipahami: mercusuar berbadan cekung, dua sorot, garis laut, teks melingkar. Rapi setelah tiga putaran, tetapi isinya tetap gambar mercusuar di dalam lingkaran, yang dimiliki ribuan lembaga pesisir. Sulit diakui sebagai milik Mercu, dan di 16 px tinggal siluet bidak. |
| **2 · Monogram M** (2a, 2b, 2c, 2d, 2e, 2f) | Putaran pertama gagal (ruang negatif di bawah V tidak terbaca sebagai menara). Putaran kedua menemukan kuncinya: menara menjadi kaki tengah, sorot menjadi garis miring. Huruf dan mercusuar terbaca bersamaan, bisa diakui sebagai milik sendiri, dan tetap jadi M di 16 px. **Dipilih.** |
| **3 · Panji (burgee)** (3a, 3b) | Bentuk panji paling dekat dengan bahasa klub perahu. Tapi versi cakram + sorot terbaca sebagai kepala ikan, dan versi dengan menara di dalam panji jadi adegan kecil yang hilang di bawah 32 px: di ukuran favicon hanya tersisa bendera. |
| **4 · Dial sorot** (4a, 4b, 4c) | Konsep paling cerdas (sorot = jendela aman di jam 24 jam), tapi dalam gambar selalu tergelincir: lampu bulat di atas menara terbaca sebagai orang, sektor kuning terbaca sebagai pengeras suara atau diagram pai. Dial bagus untuk ilustrasi di landing, bukan untuk logo. |

Kenapa M suar menang: satu-satunya arah yang (1) punya gagasan yang tidak bisa dipindah ke merek lain, (2) bertahan dari 1024 px sampai 16 px tanpa kehilangan makna, dan (3) bisa dipasang di wadah lencana untuk kebutuhan "klub" tanpa mengubah tandanya. Arah 1 dipakai sebagai bentuk wadah lencananya.

Putaran penyempurnaan M: 2b (menara bulat, sorot tipis) → 2d (atap bersudut sama dengan sorot, semua garis lurus) → 2e (bobot optis kaki tengah disamakan dengan kaki luar, sorot dipertebal) → 2f (lencana: tanda diperkecil ke 66% supaya bernapas di dalam cincin, ditambah garis cakrawala).

## Pemakaian

**Ruang kosong.** Minimal 1s di semua sisi (sekitar 27% tinggi tanda). Untuk lencana, minimal 10% diameter.

**Ukuran minimum.**

| Bentuk | Layar | Cetak |
|---|---|---|
| Tanda | tinggi 20 px (di bawahnya pakai `favicon.svg`) | tinggi 6 mm |
| Lockup | tinggi 20 px | tinggi 6 mm |
| Lencana | diameter 96 px (teks cincin masih terbaca) | diameter 25 mm |

**Jangan:**

- Memisahkan sorot dari kaki atau mengubah sudutnya; atap selalu mengikuti sudut sorot.
- Mewarnai kaki atau menara kuning, atau sorot navy di versi warna.
- Memakai warna risiko, gradien, bayangan, kilau, atau garis tepi.
- Menambah gelombang, bintang, atau ornamen di tanda; garis cakrawala hanya ada di lencana.
- Meregangkan, memiringkan, memutar, atau mengubah jarak tanda dan kata di lockup.
- Mengganti teks cincin lencana dengan kalimat promosi; hanya "MERCU" dan "AMAN MELAUT".
- Menaruh versi terang di atas foto ramai atau latar gelap; pakai versi balik.

## Berkas

| Berkas | Isi |
|---|---|
| `mercu-mark.svg` | Tanda, latar terang (transparan): kaki dan menara navy, sorot kuning |
| `mercu-mark-reverse.svg` | Tanda untuk latar navy (transparan): kaki dan menara kertas |
| `mercu-mark-mono.svg` | Satu warna, `currentColor` |
| `mercu-emblem.svg` | Lencana bundar navy |
| `mercu-emblem-reverse.svg` | Lencana kertas untuk latar navy |
| `mercu-lockup.svg` | Tanda + "Mercu", latar terang |
| `mercu-lockup-reverse.svg` | Lockup untuk latar navy |
| `mercu-app-icon.svg` | Ikon aplikasi 1024 × 1024, navy penuh; tanda pada 90% sehingga sudutnya masuk lingkaran aman 80% ikon adaptif |
| `mercu-app-icon.png`, `icon-512.png`, `icon-192.png` | Render ikon 1024, 512, 192 px |
| `favicon.svg` | Favicon 16 × 16, digambar ulang di grid piksel |
| `explore/contact-sheet-v3.png` | Semua arah dan putaran penyempurnaan (berkas `explore/v3-*.svg`) |
| `explore/construction.png` | Gambar konstruksi tanda |
| `explore/contact-sheet.png` | Arah lama yang ditolak, untuk pembanding |

## Huruf dan lisensi

- **Instrument Sans** SemiBold (wordmark, "MERCU" di lencana). SIL Open Font License 1.1.
- **IBM Plex Mono** Medium ("AMAN MELAUT" di lencana). SIL Open Font License 1.1.

Keduanya diubah menjadi kurva di dalam SVG; OFL mengizinkan ini untuk logo tanpa menyertakan berkas huruf. Huruf isi produk tetap Hanken Grotesk (OFL).

## Motif peta laut

Tampilan web memakai bahasa peta laut: putih untuk perairan dalam, pita biru pucat untuk perairan dangkal, garis kedalaman yang dibangkitkan per pelabuhan, bingkai sisipan peta berskala dengan koordinat di pojok, dan sifat cahaya suar bertinta magenta yang juga mengatur kedipan lampu di adegan. Palet, peran huruf, tata letak per halaman, dan aturan pakainya ada di [`MOTIF.md`](MOTIF.md).

# Fondasi Mercu

## 1. Posisi

Untuk nelayan perahu kecil yang harus memutuskan berangkat atau tidak sebelum subuh, Mercu adalah **mercusuar di ponsel**: satu jawaban per perahu, dengan jam aman dan alasan yang jelas. Berbeda dari aplikasi cuaca laut yang memberi angka mentah, Mercu memberi keputusan yang bisa diuji kebenarannya.

## 2. Persona

| Persona | Konteks | Yang ditakutkan | Permukaan |
|---|---|---|---|
| **Pak Darto**, 46, nelayan jukung 3 GT di Pelabuhanratu | Cek ponsel Android murah pukul 03.00 dengan sinyal 3G di dermaga | Gelombang naik saat sudah di tengah laut; kehilangan pendapatan bila tidak berangkat | Web ponsel (PWA) |
| **Bu Sumi**, istri Pak Darto | Menunggu di rumah | Tidak tahu kapan harus khawatir | Kabar pulang |
| **Mas Fajar**, ketua Kelompok Usaha Bersama nelayan | Mengabari 30 anggota di grup tiap sore | Menyebar info yang salah | Web desktop + teks ringkas untuk disalin ke grup |

## 3. Alur utama

### 3.1 Cek sebelum berangkat (Pak Darto)
1. Buka Mercu; pelabuhan dan perahu terakhir sudah terpilih.
2. Kartu besar: **"Aman berangkat 04.00 sampai 10.00. Pulang sebelum 13.00."**
3. Garis waktu 72 jam berwarna per jam, ketuk satu jam untuk melihat peluang, gelombang, angin, dan alasannya.
4. Tombol **"Saya berangkat"** mencatat keberangkatan dan perkiraan pulang.

### 3.2 Kabar pulang (Bu Sumi)
1. Membuka tautan keluarga, melihat "Pak Darto berangkat 04.12, rencana pulang 12.00".
2. Bila 60 menit lewat batas tanpa tanda pulang dan risiko naik, status berubah menjadi peringatan dengan saran langkah (hubungi ketua kelompok).

### 3.3 Ringkasan kelompok (Mas Fajar)
1. Dasbor enam pelabuhan dan semua kelas perahu untuk besok.
2. Tombol **"Salin untuk grup"** menghasilkan teks pendek berbahasa sehari-hari.

## 4. Metode

1. **Target:** tinggi gelombang signifikan (Hs) dan kecepatan angin per jam di titik pelabuhan, untuk jangka 1 sampai 72 jam.
2. **"Kebenaran":** reanalisis/hindcast di titik itu (sumber dipastikan di tahap 0).
3. **Fitur:** prakiraan global (Hs, periode, arah, angin), jangka waktu, jam, bulan, musim angin (barat/timur), tren 6 jam, arah relatif terhadap garis pantai.
4. **Model:** LightGBM kuantil (10, 50, 90) untuk koreksi lokal → distribusi → P(Hs > ambang) dan P(angin > ambang), lalu kalibrasi isotonik per jangka.
5. **Gabungan risiko:** P(bahaya) = 1 − (1 − P_gelombang)(1 − P_angin) sebagai pendekatan awal, korelasi diuji di backtest.
6. **Evaluasi:** backtest bergulir (latih di masa lalu, uji di musim berikutnya); CRPS, Brier, diagram reliabilitas, dibandingkan dengan model global mentah.
7. **Alasan:** pendorong yang melewati 20% (angin, gelombang, periode yang memendek) diterjemahkan ke kalimat templat, yang terkuat lebih dulu.

## 5. Bahasa

- Bahasa Indonesia sehari-hari, sapaan **Bapak/Ibu** di kartu utama karena pemakainya nelayan dewasa; di dokumen dan antarmuka admin memakai bentuk netral.
- Istilah: **aman**, **waspada**, **bahaya**, **jendela aman**, **gelombang**, **angin (knot)**, **perahu**. Jam format `04.00`, zona waktu selalu ditulis (WIB, WITA).
- Kalimat utama selalu berupa keputusan: "Aman berangkat ...", bukan "Gelombang 0,8 sampai 1,1 m".

## 6. Base design (register formal-teduh, terbaca di luar ruangan)

- Latar terang kontras tinggi, garis 1 px, tanpa doodle dan tanpa bayangan keras, karena layar dibaca di dermaga yang gelap atau terik.
- Warna: **biru laut malam** `#0B2545` untuk teks dan kepala, **cahaya mercusuar** `#F4B400` untuk sorotan; tingkat risiko hijau `#2E7D32`, kuning `#E0A100`, merah `#C62828`, selalu dengan kata, tidak hanya warna.
- Font tampilan **Instrument Sans**, isi Hanken Grotesk, angka IBM Plex Mono tabular.
- Ukuran sentuh minimal 48 px, kartu utama bisa dibaca dari jarak lengan.
- Ikon Lucide; logo berupa mercusuar sederhana dengan sorot cahaya.

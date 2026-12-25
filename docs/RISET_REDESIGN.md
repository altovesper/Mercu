# Riset redesign Mercu

Disusun 25 Des 2026 sebagai bahan redesign berikutnya: tampilan yang lebih megah dan khas, GIS untuk visualisasi, dan halaman metode yang menjelaskan pendataan sampai detail. Belum ada kode yang diubah. Semua sumber dicek pada tanggal di atas; periksa ulang lisensi sebelum data di-commit.

## 1. Kenapa hero sekarang terasa generik

| Ciri | Kenapa terbaca seperti templat |
|---|---|
| Mercusuar vektor datar di tebing, langit gradasi biru ke jingga | Ilustrasi "clip art" yang bisa dipakai produk apa pun; tidak ada data di dalamnya |
| Judul besar rata kiri, paragraf, dua tombol, baris status di bawah | Pola hero SaaS paling umum |
| Gelombang SVG berlapis sebagai pemisah | Dipakai di ribuan landing |
| Angka nyata (bias 0,95 m, 87% galat turun, 21 kecelakaan) baru muncul jauh di bawah | Kekuatan proyek ini justru data, tapi hero tidak menunjukkannya |

Arah baru: **hero adalah peta laut yang hidup**, bukan ilustrasi. Pantai selatan Jawa di malam 5 Agustus 2025, medan gelombang ERA5 bergerak per jam, kontur kedalaman GEBCO, sorot mercusuar menyapu dari titik Pelabuhanratu, dan kalimat keputusan tertulis di atas laut. Ilustrasi mercusuar lama turun pangkat menjadi ikon kecil di aplikasi, bukan pusat halaman.

## 2. GIS: lapisan, sumber, lisensi

Pustaka: **MapLibre GL JS** (BSD-3), peta vektor dari berkas **PMTiles** yang di-host sendiri di server, jadi tanpa kunci API dan tanpa layanan pihak ketiga saat runtime.

| Lapisan | Sumber | Lisensi dan kewajiban | Catatan |
|---|---|---|---|
| Garis pantai, daratan | Natural Earth 10m | Domain publik, tanpa izin | Cukup untuk skala provinsi; OSM (ODbL, wajib atribusi) bila perlu lebih detail di teluk |
| Kontur kedalaman (batimetri) | GEBCO_2025 Grid | Domain publik, wajib atribusi dengan DOI, tidak boleh menyiratkan dukungan GEBCO | GEBCO sendiri menulis "jangan dipakai untuk navigasi": tampilkan, sejalan dengan aturan rendah hati Mercu |
| Medan gelombang dan angin per jam | Open-Meteo Marine dan Archive (ERA5), banyak koordinat per permintaan | CC BY 4.0, atribusi "Weather data by Open-Meteo.com" | Grid 0,25° di atas Jawa sampai Selat Makassar, dihitung sekali lalu disimpan sebagai berkas statis per jam; batas gratis 10.000 panggilan per hari |
| Wilayah perairan dan peringatan resmi | API publik BMKG `bmkg.go.id/publik/maritim/{kode}` | Wajib mencantumkan BMKG sebagai sumber; 60 permintaan per menit per IP | Geometri poligon wilayah perairan belum ditemukan sebagai data terbuka: perlu dicek, atau tampilkan sebagai label per pelabuhan |
| Wilayah Pengelolaan Perikanan (WPPNRI 571 sampai 718) | Katalog Satu Data KKP, dasar hukum Permen KP 18/2014 | Lisensi dataset belum jelas | Opsional; jangan di-commit sebelum lisensinya pasti |
| Titik kecelakaan | `data/summary/incidents.csv` (21 berita) | Tautan ke berita, bukan salinan isi | Setiap titik membuka sumber beritanya |
| Usaha tangkap kapal (AIS) | Global Fishing Watch | **CC BY-NC 4.0** | Tidak dipakai: non-komersial, bertentangan dengan aturan repo publik. Cukup ditulis sebagai rujukan |

Lapisan yang dipamerkan (urut dari yang paling bernilai):
1. **Medan gelombang animasi** (warna per tinggi, panah arah alun) dengan pemutar waktu 72 jam yang sama dengan pita di aplikasi.
2. **Peluang bahaya per sel** untuk perahu terpilih: peta yang menjawab "di mana laut melewati batas perahu saya pukul berapa".
3. **Koreksi lokal**: lingkaran per pelabuhan sebesar bias prakiraan terhadap ERA5 (Pelabuhanratu −0,95 m, Sadeng −0,02 m), menunjukkan kenapa model global meleset di teluk.
4. **Kontur kedalaman dan titik tangkap**: titik lepas pantai yang dipakai model, dengan garis "dipindah ke sel laut terdekat" (Batang 17 km ke luar) agar metode terlihat.
5. **Kejadian**: titik kecelakaan dengan tingkat yang diberikan model hari itu, termasuk yang meleset.

## 3. Halaman metode: pendataan yang didetailkan

Pembaca sasaran: dosen, peneliti, perekrut teknis. Susunan yang diusulkan:

1. **Pertanyaan riset** satu kalimat, lalu kenapa prakiraan wilayah tidak menjawabnya.
2. **Alur data** sebagai diagram: tarik (Open-Meteo, 3 tahun, 6 pelabuhan, 26.304 jam per pelabuhan) → pindah ke sel laut → fitur → LightGBM kuantil 10/50/90 → kalibrasi isotonik pada jam yang disisihkan → peluang → tingkat → jendela berangkat dan pulang.
3. **Kualitas data**: tabel cakupan (99,9 sampai 100%), prakiraan angin baru tersedia sejak 19 Jan 2024 (65% rentang), dan alasan memakai ERA5 sebagai kebenaran (tidak ada data pelampung terbuka).
4. **Grafik baru**, masing-masing dengan satu kalimat cara membacanya:
   - diagram reliabilitas (peluang yang diramal terhadap yang terjadi) per pesisir;
   - skor per kuartal 2025 terhadap mentah dan klimatologi (pinball, Brier);
   - peta panas bulan × jam: berapa persen jam melewati batas jukung, per pelabuhan;
   - mawar gelombang per pelabuhan (arah dan tinggi alun);
   - sebaran galat sebelum dan sesudah koreksi.
5. **Uji kejadian**: 21 kecelakaan, berapa yang ditandai waspada atau bahaya, dan yang meleset dengan dugaan sebabnya (badai lokal yang dihaluskan ERA5).
6. **Batasan** ditulis terang: tidak ada arsip prakiraan gelombang berjangka, ERA5 menghaluskan puncak, peringatan BMKG selalu menang.
7. **Reproduksi**: perintah `uv run mercu ingest`, `backtest`, versi data, dan sitasi sumber.

## 4. Fitur yang perlu diperjelas di landing

Urutan bagian mengikuti `../AGENTS.md` bagian 3. Tiga fitur unggulan dengan tangkapan nyata: kartu keputusan per perahu, peta peluang (GIS baru), putar ulang kejadian. Ditambah pembagian permukaan: ponsel nelayan, tautan keluarga, ringkasan kelompok di web.

## 5. Bahasa penutup yang jujur

Mercu **tidak** boleh ditulis sebagai sistem yang sudah dipakai nelayan atau lembaga tertentu, karena belum ada (`../AGENTS.md` bagian 10). Yang benar dan tetap kuat:

> Mercu dibangun di atas tiga tahun data laut per jam untuk enam pelabuhan, diuji terhadap 21 kecelakaan yang diberitakan, dan dirancang untuk nelayan perahu kecil. Ingin sistem serupa untuk pesisir, koperasi, atau dinas Anda? SCRIPTA Team merancang dan membangunnya dari data sampai aplikasi.

## 6. Sumber

- GEBCO, ketentuan pakai: https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use
- GEBCO_2025 Grid: https://www.gebco.net/data-products-gridded-bathymetry-data/gebco2025-grid
- Natural Earth: https://www.naturalearthdata.com
- Open-Meteo Marine API: https://open-meteo.com/en/docs/marine-weather-api
- Open-Meteo, banyak lokasi sekaligus: https://openmeteo.substack.com/p/weather-data-for-multiple-locations
- BMKG data cuaca maritim: https://www.bmkg.go.id/data/maritim
- Satu Data, WPPNRI 250K: https://katalog.satudata.go.id/ca/dataset/igt-wilayah-pengelolaan-perikanan-negara-republik-indonesia-250k-ar
- Permen KP 18/2014: https://peraturan.bpk.go.id/Download/150792/Permen%20KKP%20Nomor%2018%20Tahun%202014.pdf
- Global Fishing Watch, data dan lisensi: https://globalfishingwatch.org/?p=6131

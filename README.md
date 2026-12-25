<div align="center">

<img src="docs/brand/mercu-app-icon.png" alt="Logo Mercu" width="88" />

# Mercu

**Jam aman melaut, per perahu.**

Prakiraan gelombang dan angin yang dikoreksi untuk titik pelabuhan, diubah jadi peluang terkalibrasi, lalu jadi satu kalimat: aman berangkat jam berapa, pulang sebelum jam berapa.<br />
Proyek [SCRIPTA Team](https://scripta.web.id).

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![LightGBM](https://img.shields.io/badge/LightGBM-4.7-0B2545)
![Polars](https://img.shields.io/badge/Polars-2.2-CD792C)
![FastAPI](https://img.shields.io/badge/FastAPI-0.168-009688?logo=fastapi&logoColor=white)
![htmx](https://img.shields.io/badge/htmx-2.0-3d72d7)
![Lisensi](https://img.shields.io/badge/lisensi-MIT-0B2545)

</div>

![Mercu di web dan di ponsel, memutar ulang 4 Agustus 2025 di Pelabuhanratu](docs/readme/hero.jpg)

| | |
|---|---|
| **Masalah** | Prakiraan laut berupa rentang per wilayah perairan ("1,25 sampai 2,5 m"), padahal keputusan nelayan bersifat per perahu, per pelabuhan, per jam. Salah membacanya bisa berarti kehilangan nyawa. |
| **Untuk siapa** | Nelayan perahu kecil yang memutuskan berangkat sebelum subuh, keluarga yang menunggu di rumah, dan ketua kelompok nelayan yang mengabari anggotanya. |
| **Yang kami bawakan** | Koreksi lokal dengan machine learning, peluang yang diuji kalibrasinya, jendela berangkat dan pulang per jenis perahu, dan uji jujur terhadap kecelakaan yang diberitakan. |
| **Teknologi** | Python 3.13, Polars, LightGBM kuantil, kalibrasi isotonik scikit-learn, FastAPI, Jinja, htmx, PWA dengan service worker. |

## Masalah yang dihadapi

1. **Angka wilayah, bukan jawaban.** Aplikasi cuaca laut memberi tinggi gelombang untuk perairan seluas ratusan kilometer. Nelayan harus menerjemahkannya sendiri untuk perahunya.
2. **Model global meleset di dekat pantai.** Di Pelabuhanratu, prakiraan yang dilihat nelayan rata-rata hampir 1 m lebih rendah daripada reanalisis ERA5, karena grid model menganggap teluk itu terlindung.
3. **Satu ambang tidak cocok untuk semua pesisir.** Di pantai selatan Jawa, gelombang berada di atas garis 1,25 m BMKG pada 93% jam, dan perahu tetap melaut karena itu alun panjang yang teratur.
4. **Angka tunggal menyembunyikan ketidakpastian.** "1,1 m" tidak mengatakan seberapa mungkin gelombang melewati batas perahu.
5. **Keluarga tidak tahu kapan harus khawatir.** Tidak ada satu tempat yang menunjukkan kapan perahu berangkat, kapan rencana pulang, dan apakah laut sedang memburuk.

## Untuk siapa

| Persona | Konteks | Memakai |
|---|---|---|
| **Pak Darto, nelayan jukung di Pelabuhanratu** | Ponsel Android murah, pukul 03.00 di dermaga, sinyal 3G | Aplikasi di ponsel (PWA) |
| **Bu Sumi, istri Pak Darto** | Menunggu di rumah | Tautan kabar pulang |
| **Mas Fajar, ketua kelompok nelayan** | Laptop, mengabari 30 anggota di grup tiap sore | Ringkasan kelompok di web |

## Yang kami bawakan

| Masalah | Jawaban di Mercu |
|---|---|
| Angka wilayah | **Satu kalimat keputusan** per perahu: "Aman berangkat 02.00 sampai 10.00. Pulang sebelum 17.00." |
| Model meleset di pantai | **Koreksi lokal** dengan LightGBM kuantil (10, 50, 90) yang belajar selisih prakiraan terhadap ERA5 di titik tiap pelabuhan |
| Satu ambang untuk semua | **Ambang per perahu dan per pesisir**: imbauan BMKG di Laut Jawa dan Selat Makassar, naik satu kategori di pesisir samudra |
| Angka tunggal | **Peluang terkalibrasi**: kuantil jadi distribusi, lalu P(melewati batas), lalu dikalibrasi isotonik pada jam yang disisihkan |
| Tidak jelas kenapa | **Alasan dalam bahasa sehari-hari**, faktor terkuat lebih dulu: "Gelombang bisa mencapai 2,8 m, batas perahu jukung 2,50 m." |
| Keluarga menunggu | **Kabar pulang**: catat berangkat, tautan keluarga, peringatan bila lewat 60 menit dari rencana pulang saat laut memburuk (simulasi, tanpa SMS) |
| Klaim tanpa bukti | **Putar ulang kejadian**: hari kecelakaan sungguhan diputar ulang dengan model yang hanya melihat data sebelumnya, berdampingan dengan yang terjadi menurut ERA5 |

## Tiga permukaan, satu prakiraan

### Ponsel: nelayan

Kartu keputusan besar, adegan mercusuar yang sorot dan lautnya mengikuti jam yang dipilih, dan pita 72 jam: rentang gelombang p50 sampai p90 terhadap batas perahu, berwarna per tingkat dan selalu bertuliskan aman, waspada, atau bahaya. Ketuk satu jam untuk melihat peluang, gelombang, angin, periode, dan alasannya. Data terakhir tetap bisa dibuka tanpa sinyal.

| Keputusan | Rincian jam | Kabar pulang |
|---|---|---|
| ![Kartu keputusan di ponsel](docs/showcase/mobile-app.png) | ![Rincian jam dengan kenyataan ERA5](docs/showcase/mobile-app-sheet.png) | ![Tautan keluarga](docs/showcase/mobile-pulang.png) |

### Web: ketua kelompok

Enam pelabuhan dan tiga jenis perahu untuk besok dalam satu tabel, peta lokasi, dan tombol **Salin untuk grup** yang menghasilkan teks pendek siap tempel.

![Ringkasan kelompok](docs/showcase/web-kelompok.png)

### Landing

Mercusuar dan pelabuhan di hero memakai prakiraan terbaru: langit bergeser dari siang ke malam, lampu menyala saat laut tidak aman, dan angka di sampingnya berasal dari prakiraan yang sama dengan aplikasi.

![Landing dengan adegan mercusuar](docs/showcase/landing-hero-live.png)

### Metode dan peta

Halaman `/metode` menjelaskan cara kerja Mercu dan hasil backtest 2025. Peta Laut Jawa menandai keenam pelabuhan beserta penurunan galat dan kejadian yang tercatat di tiap pelabuhan. Di `/app`, pita 72 jam memakai grafik yang sama dengan pemutaran ulang kejadian.

## Angka

Semua angka berasal dari data contoh proyek ini (6 pelabuhan, 2023 sampai 2025, per jam) dan bisa diulang dengan perintah di bawah.

| | |
|---|---|
| Data | 26.304 jam per pelabuhan, kelengkapan 99,9 sampai 100%; prakiraan angin berjangka tersedia mulai 19 Jan 2024 |
| Galat kuantil gelombang (backtest 2025) | **0,031 m** terhadap 0,140 m prakiraan mentah, turun 78%; di Pelabuhanratu turun 87% |
| Brier gelombang, perahu jukung | **0,0149** terhadap 0,0292 mentah dan 0,0320 klimatologi |
| Uji kecelakaan | 21 kejadian: 4 hari gelombang besar ditandai bahaya, 16 terjadi di bawah batas regional, ditulis apa adanya di [research/INCIDENTS.md](research/INCIDENTS.md) |
| Latih ulang | 6 pelabuhan × 2 target × 3 kuantil dalam 52 detik (laptop, CPU) |
| Halaman | `/app` dirender server dalam sekitar 8 ms, 61 KB HTML; aset statis total 447 KB termasuk huruf |
| Uji | 70 uji pytest (termasuk uji properti hypothesis), ruff, mypy strict |

## Yang belum ada di demo

- Peringatan dini resmi BMKG belum ditarik otomatis. Aturannya sudah ada (peringatan selalu menimpa model), sumber datanya belum.
- Tidak ada SMS atau WhatsApp sungguhan. Kabar pulang adalah simulasi.
- Kebenaran berasal dari reanalisis ERA5, bukan pelampung (buoy). ERA5 meratakan puncak lokal dan tidak melihat badai singkat.
- Kemampuan prakiraan gelombang per jangka waktu belum bisa diukur, karena arsip prakiraan gelombang tidak tersedia. Mercu mulai menyimpan arsipnya sendiri di setiap pengambilan.
- Sinyal relatif ("lebih ganas dari 80% hari di bulan ini") baru berupa temuan di laporan kejadian, belum tampil di aplikasi.

## Teknologi

| Lapisan | Pilihan | Alasan |
|---|---|---|
| Bahasa | Python 3.13, uv 0.11 | Ekosistem data dan ML; lingkungan terkunci dan bisa diulang |
| Data | Polars 2.2 | Kolom per jam per pelabuhan, join dan agregasi cepat tanpa pandas |
| Sumber | Open-Meteo Marine, Archive (ERA5), Previous Runs | Gratis tanpa kunci, CC BY 4.0, arsip prakiraan angin berjangka |
| Model | LightGBM 4.7 kuantil | Galat per kuantil langsung, cepat di CPU, deterministik |
| Kalibrasi | scikit-learn 1.10, regresi isotonik | Peluang yang bisa dipercaya: dari jam yang diberi 70%, sekitar 70% terjadi |
| Evaluasi | Backtest bergulir per kuartal, pinball loss, Brier, diagram reliabilitas | Model hanya melihat masa lalu; dibandingkan dengan prakiraan mentah dan klimatologi |
| Web | FastAPI 0.168, Jinja, htmx 2.0 | Server tetap sumber kebenaran, tanpa langkah build JavaScript |
| Visual | Canvas dan SVG tulis tangan | Adegan mercusuar dan pita pasang digerakkan data, ringan di ponsel murah |
| PWA | Service worker tulis tangan | Prakiraan terakhir tetap terbuka tanpa sinyal |
| Uji | pytest 9, hypothesis, ruff, mypy strict, Playwright | Uji properti untuk peluang dan pembagian rentang waktu, konsol bersih di profil baru |

## Menjalankan

Butuh [uv](https://docs.astral.sh/uv/).

```bash
uv sync
uv run mercu ingest        # bangun ulang dataset 2023-2025 (sekitar 6 menit per pelabuhan)
uv run mercu backtest      # data/summary/backtest.csv dan reliability.csv
uv run mercu train         # latih model untuk prakiraan langsung (data/models)
uv run mercu forecast      # ambil 72 jam ke depan (data/live), simpan arsip
uv run mercu incidents     # uji terhadap kecelakaan yang diberitakan
uv run mercu web           # http://127.0.0.1:8780

uv run pytest
```

Data mentah, model, arsip, dan prakiraan langsung tidak di-commit; semuanya dibangun ulang dengan perintah di atas. Putar ulang kejadian di `data/demo/` sudah disertakan, jadi web langsung punya contoh tanpa ingest.

## Struktur

```
src/mercu/ingest     tarik data Open-Meteo, dataset per pelabuhan per jam
src/mercu/features   fitur gelombang dan angin
src/mercu/models     model kuantil, kalibrasi, backtest
src/mercu/risk       peluang → tingkat → jendela aman, alasan
src/mercu/live       prakiraan 72 jam, simpan dan muat model, arsip
src/mercu/replay     putar ulang hari lampau, uji kejadian
src/mercu/web        FastAPI, templat, CSS, JS adegan dan pita waktu, service worker
data/summary         ringkasan cakupan, backtest, reliabilitas, kejadian
data/demo            putar ulang kejadian untuk demo
research             laporan backtest dan kejadian
tests                pytest + hypothesis
```

| Dokumen | Isi |
|---|---|
| [docs/RISET_PASAR.md](docs/RISET_PASAR.md) | Masalah, data publik, pembanding |
| [docs/FONDASI.md](docs/FONDASI.md) | Persona, alur, metode, bahasa, base design |
| [docs/ERD.md](docs/ERD.md) | Model data |
| [docs/DATA.md](docs/DATA.md) | Sumber, titik, cakupan, keterbatasan |
| [research/BACKTEST.md](research/BACKTEST.md) | Backtest 2025 |
| [research/INCIDENTS.md](research/INCIDENTS.md) | Uji terhadap kecelakaan yang diberitakan |
| [docs/brand/](docs/brand/README.md) | Logo M suar, emblem, ikon aplikasi |
| [docs/showcase/](docs/showcase/README.md) | Tangkapan layar asli web dan ponsel |

## Dibuat oleh

<a href="https://scripta.web.id"><img src="src/mercu/web/static/brand/scripta-logo-192.png" alt="SCRIPTA Team" width="44" align="left" /></a>

Mercu adalah proyek contoh **SCRIPTA Team**: riset, data, machine learning, desain, sampai aplikasi web dan PWA. Semua orang, perahu, dan perjalanan di demo adalah data contoh.<br />
[scripta.web.id](https://scripta.web.id)

## Lisensi

[MIT](LICENSE). Data cuaca dari [Open-Meteo.com](https://open-meteo.com) (CC BY 4.0), termasuk reanalisis ERA5. Huruf Instrument Sans, Hanken Grotesk, dan IBM Plex Mono berlisensi SIL Open Font License; ikon dari [Lucide](https://lucide.dev) (ISC).

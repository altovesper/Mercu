# Mercu: Safe-to-Sail Windows

Prakiraan **jendela aman melaut** untuk nelayan kecil. Mercu mengubah prakiraan gelombang dan angin menjadi jawaban yang ditanyakan nelayan: *"Perahu saya, dari pelabuhan ini, besok jam berapa aman berangkat dan harus pulang sebelum jam berapa?"* Risiko dihitung per jenis perahu, dikoreksi untuk titik pelabuhan, dan dinyatakan sebagai peluang yang terkalibrasi.

Deskripsi GitHub: *Mercu: Safe-to-Sail Windows. Calibrated wave-risk forecasts per boat class for small-scale fishers, 72 hours ahead. Python, ML, FastAPI.*

Proyek SCRIPTA Team. Bahasa utama repo: **Python**. Standar bersama ada di `../AGENTS.md`.

| Berkas | Isi |
|---|---|
| `docs/RISET_PASAR.md` | Masalah, data publik, pembanding, celah |
| `docs/FONDASI.md` | Persona, alur, metode ML, bahasa, base design |
| `docs/ERD.md` | Model data |

---

## 1. Masalahnya dalam satu kalimat

Prakiraan resmi berbentuk rentang per wilayah perairan ("1,25 sampai 2,5 m"), sedangkan keputusan nelayan bersifat per perahu, per pelabuhan, per jam, dan salah membacanya bisa berarti kehilangan nyawa.

## 2. Fitur unggulan

1. **Garis waktu 72 jam per perahu.** Pilih pelabuhan dan jenis perahu, lihat blok jam `aman / waspada / bahaya` dengan jendela berangkat-pulang yang disarankan.
2. **Peluang, bukan angka tunggal.** "Peluang gelombang melewati 1,25 m pukul 14.00: 68%". Peluang dikalibrasi: dari semua jam yang diberi 70%, sekitar 70% memang terjadi.
3. **Koreksi lokal.** Model global dikoreksi dengan machine learning terhadap data historis di titik dekat pelabuhan; galat sebelum dan sesudah koreksi ditampilkan.
4. **Alasan yang bisa dibaca.** "Bahaya karena angin naik ke 18 knot dari barat daya mulai 13.00 dan periode gelombang memendek."
5. **Uji dengan kejadian nyata.** Kecelakaan laut yang diberitakan dicocokkan dengan keluaran model untuk hari itu, dan hasilnya ditulis apa adanya.
6. **Kabar pulang.** Nelayan menandai berangkat; bila belum menandai pulang sampai batas waktu, keluarga dan ketua kelompok melihat peringatan (simulasi, tanpa SMS sungguhan).

Tahap berikutnya (ditulis jujur di README): SMS dan WhatsApp sungguhan, data pelampung (buoy) lokal, peta zona tangkapan ikan.

## 3. Aturan produk

| Aturan | Keterangan |
|---|---|
| Ambang per jenis perahu | Mengacu pada imbauan BMKG: perahu nelayan berisiko bila angin > 15 knot atau gelombang > 1,25 m. Kelas lain (perahu motor 5 sampai 10 GT) memakai ambang lebih tinggi dan dicatat sumbernya |
| Tingkat | `aman` bila P(melewati ambang) < 20%, `waspada` 20 sampai 50%, `bahaya` > 50%. Ambang bisa diatur, nilainya tersimpan per versi |
| Rendah hati | Selalu tampil "Prakiraan bisa salah. Ikuti juga peringatan BMKG dan syahbandar." Peringatan dini resmi BMKG menimpa hasil model |
| Data terbuka | Sumber data dan lisensinya dicantumkan (Open-Meteo CC BY 4.0, BMKG) |
| Tanpa data pribadi berlebih | Nelayan cukup nama panggilan dan nomor perahu; lokasi tidak dilacak |

## 4. Tumpukan

| Lapisan | Pilihan |
|---|---|
| Bahasa | Python 3.13, dikelola dengan `uv` |
| Data | Polars, DuckDB untuk analisis; Postgres untuk aplikasi |
| Sumber | Open-Meteo Marine (gelombang, periode, arah) dan Forecast (angin), BMKG maritim untuk peringatan resmi |
| ML | LightGBM *quantile* + kalibrasi isotonik (scikit-learn); baseline: model global mentah dan persistensi |
| Evaluasi | Backtest bergulir per musim, CRPS, Brier score, diagram reliabilitas |
| API dan web | FastAPI + Jinja + htmx, peta MapLibre; PWA supaya terbuka di ponsel dengan sinyal lemah |
| Penjadwal | Tugas berkala (APScheduler) menarik prakiraan baru tiap 6 jam |
| Uji | pytest, hypothesis, ruff, mypy strict |
| Notebook | `research/` berisi notebook yang bersih dan bisa diulang, diekspor ke HTML untuk README |

## 5. Struktur repo

```
Mercu/
  src/mercu/
    ingest/        tarik data Open-Meteo, BMKG
    features/      fitur per pelabuhan per jam
    models/        latih, kalibrasi, simpan versi
    risk/          peluang → tingkat → jendela aman, alasan
    api/           FastAPI + templat
  research/        notebook backtest dan kalibrasi
  data/            cache kecil yang boleh di-commit (ringkasan, bukan mentah)
  tests/
  docs/
```

## 6. Urutan kerja

| Tahap | Isi | Selesai bila |
|---|---|---|
| 0 | **Spike data:** pastikan Open-Meteo menyediakan gelombang historis dan arsip prakiraan untuk 6 pelabuhan contoh | Ada tabel 2+ tahun per jam, atau keputusan sumber pengganti |
| 1 | Kerangka repo, CI (ruff, mypy, pytest), skema Postgres sesuai ERD | CI hijau |
| 2 | Ingest + fitur, data tersimpan versi | Satu perintah membangun dataset ulang |
| 3 | Baseline + model kuantil + kalibrasi, backtest | Model mengalahkan baseline di CRPS dan Brier, diagram reliabilitas rapi |
| 4 | Risiko per perahu, jendela aman, alasan | Uji unit untuk semua batas tingkat |
| 5 | Uji kejadian nyata: daftar kecelakaan dari berita (tanggal, perairan, sumber) | Laporan jujur di `research/` |
| 6 | Web: pelabuhan, garis waktu 72 jam, alasan, kabar pulang | Rapi di 390 dan 1440 px, konsol bersih |
| 7 | Deploy ke `mercu.scripta.web.id`, tugas berkala jalan | Data diperbarui sendiri |
| 8 | Brand, README studi kasus, showcase | Setara Jajanin |

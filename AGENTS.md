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

## 4. Teknologi

Versi dicek di PyPI dan npm lewat `uv.lock` pada 23 Des 2026.

| Bagian | Teknologi | Versi | Kenapa |
|---|---|---|---|
| Bahasa | Python, uv | 3.13, 0.11 | Ekosistem data dan ML; lingkungan terkunci |
| Data | Polars | 2.2 | Join dan agregasi per jam per pelabuhan tanpa pandas |
| Sumber | Open-Meteo Marine, Archive (ERA5), Previous Runs | API | Gratis, CC BY 4.0, ada arsip prakiraan angin berjangka |
| Model | LightGBM kuantil | 4.7 | Kuantil 10/50/90 langsung, cepat di CPU, deterministik |
| Kalibrasi | scikit-learn, regresi isotonik | 1.10 | Peluang terkalibrasi per jenis perahu |
| Web | FastAPI, Jinja2, htmx, uvicorn | 0.168, 3.1, 2.0, 0.58 | Server sumber kebenaran, tanpa build JavaScript |
| Penyimpanan aplikasi | SQLite (kabar pulang) | bawaan | Cukup untuk simulasi; Postgres sesuai ERD bila multi-organisasi |
| Uji | pytest, hypothesis, ruff, mypy strict, Playwright | 9.2, 6.177, 0.17, 2.5 | Uji properti, konsol bersih, tangkapan layar |

### Fitur kompleks yang dipamerkan

1. Koreksi lokal dengan LightGBM kuantil terhadap reanalisis ERA5, plus kalibrasi isotonik pada jam yang disisihkan.
2. Backtest bergulir per kuartal 2025 terhadap prakiraan mentah dan klimatologi (pinball loss, Brier, reliabilitas).
3. Putar ulang hari lampau tanpa melihat masa depan, dan uji terhadap 21 kecelakaan yang diberitakan.
4. Ambang per perahu dan per pesisir, jendela berangkat-pulang harian, alasan dalam bahasa sehari-hari.
5. Adegan mercusuar dan pita pasang 72 jam yang digerakkan data, PWA yang tetap terbuka tanpa sinyal.

Belum dibuat (ditulis jujur di README): tarikan otomatis peringatan BMKG, SMS/WhatsApp sungguhan, data pelampung, sinyal relatif per bulan, penjadwal berkala di server.

## 5. Struktur repo

```
Mercu/
  src/mercu/
    ingest/        tarik data Open-Meteo, dataset per jam
    features.py    fitur gelombang dan angin
    models/        model kuantil, kalibrasi, backtest
    risk.py        peluang → tingkat → jendela aman, alasan
    live.py        prakiraan 72 jam, simpan dan muat model, arsip
    replay.py      putar ulang, uji kejadian
    web/           FastAPI + templat + aset
  research/        laporan backtest dan kejadian
  data/            ringkasan dan putar ulang demo (mentah tidak di-commit)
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

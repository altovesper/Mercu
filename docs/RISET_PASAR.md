# Riset pasar Mercu

Dicari 22 Des 2026 lewat pencarian web. Angka kecelakaan berasal dari berita dan rilis lembaga; dicek ulang ke Basarnas, KKP, atau KNTI sebelum dikutip di landing.

## 1. Masalah

| Temuan | Sumber |
|---|---|
| Basarnas mencatat 4.275 kecelakaan laut pada 2021 sampai 2025, dan 601 kejadian pada Jan sampai Agu 2026 (semua jenis kapal) | [Mongabay](https://mongabay.co.id/2026/09/18/ketika-krisis-iklim-tingkatkan-kerentanan-laut-dan-pesisir/) |
| 15 Des 2025: kapal nelayan Indramayu karam diterjang gelombang tinggi di Laut Jawa, 10 awak dicari | [Republika](https://news.republika.co.id/berita/t7cnto377/kapal-tenggelam-dihempas-gelombang-tinggi-laut-jawa-10-nelayan-indramayu-hilang) |
| Nov 2025: kapal nelayan Batang hilang kontak di Laut Jawa dengan 14 awak | [detikJateng](https://www.detik.com/jateng/berita/d-8231368/kapal-nelayan-batang-hilang-kontak-di-laut-jawa-ini-daftar-14-awaknya) |
| KNTI: 95% nelayan di 350+ desa pesisir terdampak cuaca buruk, 63% terpaksa berhenti melaut | [Republika](https://ekonomi.republika.co.id/berita/t9d54q522/knti-95-persen-nelayan-di-350-desa-pesisir-terdampak-cuaca-buruk) |
| Imbauan BMKG: perahu nelayan berisiko bila angin > 15 knot dan gelombang > 1,25 m; tongkang 16 knot/1,5 m; feri 21 knot/2,5 m | [Antara Jogja](https://jogja.antaranews.com/berita/852708/bmkg-nelayan-dan-kapal-penyeberangan-waspadai-risiko-pelayaran) |

**Inti masalah:** dua kerugian sekaligus. Berangkat saat berbahaya bisa berakhir kecelakaan; tidak berangkat saat sebenarnya aman berarti kehilangan penghasilan harian. Prakiraan yang terlalu kasar membuat nelayan memilih antara dua kesalahan itu.

## 2. Pembanding

| Pembanding | Yang dilakukan | Celah |
|---|---|---|
| Info BMKG dan prakiraan maritim per pelabuhan | Rentang gelombang dan angin per wilayah perairan, peringatan dini | Tidak per jenis perahu, tidak menyebut jam aman |
| Laut Nusantara (KKP, XL Axiata) | Cuaca laut di koordinat, peta ikan, BBM, SOS lewat chat ([Selular](https://selular.id/2018/12/ini-ragam-fitur-aplikasi-nelayan-laut-nusantara/)) | Data mentah; KIARA menilai tidak banyak mengubah kemampuan nelayan ([Mongabay](https://mongabay.co.id/2019/05/10/tanpa-aplikasi-khusus-nelayan-nusantara-sudah-pintar-dari-dulu/)) |
| BMKG INA-WIS | Informasi sebaran ikan | Fokus tangkapan, bukan keselamatan |
| Windy, aplikasi selancar global | Peta gelombang yang indah | Bahasa Inggris, tidak ada ambang perahu nelayan, tidak dikoreksi lokal |

## 3. Matriks fitur

| Fitur | Mercu | BMKG | Laut Nusantara | Windy |
|---|---|---|---|---|
| Prakiraan gelombang dan angin | Ya | Ya | Ya | Ya |
| Per jenis perahu | **Ya** | Tidak | Tidak | Tidak |
| Peluang terkalibrasi | **Ya** | Tidak | Tidak | Tidak |
| Jendela berangkat-pulang | **Ya** | Tidak | Tidak | Tidak |
| Koreksi lokal per pelabuhan | **Ya** | Tidak diketahui | Tidak diketahui | Tidak |
| Alasan dalam bahasa sehari-hari | **Ya** | Sebagian | Tidak | Tidak |
| Kabar pulang untuk keluarga | Ya (simulasi) | Tidak | SOS lewat chat | Tidak |
| Peringatan resmi | Ditampilkan dari BMKG | Sumber | Tidak diketahui | Tidak |

## 4. Keputusan

- **Ditiru:** ambang resmi BMKG sebagai titik awal, peringatan dini BMKG selalu menang.
- **Tidak ditiru:** peta penuh lapisan seperti Windy sebagai tampilan utama. Nelayan butuh jawaban, bukan peta.
- **Pembeda:** peluang per perahu, jendela aman, dan pengujian terbuka terhadap kejadian nyata.
- **Jujur soal batas:** tanpa pelampung lokal, "kebenaran" untuk melatih koreksi berasal dari reanalisis, bukan pengukuran langsung. Ini ditulis di README.

## 5. Pelabuhan contoh

Enam pelabuhan perikanan dengan riwayat gelombang tinggi dan kejadian di berita: Pelabuhanratu (Sukabumi), Karangsong (Indramayu), Batang, Prigi (Trenggalek), Sadeng (Gunungkidul), Pasangkayu (Sulawesi Barat). Koordinat titik prakiraan ditetapkan di tahap 0 dan diletakkan 2 sampai 5 km dari mulut pelabuhan.

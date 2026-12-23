# Motif peta laut

Mercu dipakai untuk satu keputusan: berangkat atau tidak, dan pulang jam berapa. Benda yang paling dekat dengan keputusan itu di dunia nyata adalah **peta laut**: kertas putih untuk perairan dalam, biru pucat untuk perairan dangkal, garis kedalaman yang mengikuti pantai, angka kedalaman miring, dan tetes magenta di samping lampu suar dengan sifat cahayanya. Seluruh tampilan web meminjam bahasa itu, sehingga Mercu tidak bisa ditukar dengan aplikasi cuaca atau dasbor lain.

Dokumen ini adalah rencana desainnya dan sekaligus aturan pakainya.

## 1. Yang dibuang

| Dulu | Kenapa dibuang | Sekarang |
|---|---|---|
| Label mono huruf besar yang disambung titik tengah di hampir setiap blok ("PERAHU JUKUNG · PPN PELABUHANRATU") | Pola templat, dan mono dipakai untuk hal yang bukan angka | Nama tempat di pojok bingkai peta, label kecil berhuruf biasa, atau dihapus |
| Latar krem pucat | Krem tidak punya arti di laut | Putih, seperti perairan dalam di peta. Krem kecokelatan hanya untuk daratan di dalam peta |
| Kartu bergaris yang sama di semua bagian | Semua terlihat sama penting | Dua wadah saja: sisipan peta untuk yang penting, blok terbuka bergaris kepala untuk yang lain |
| Hero dua kolom (judul kiri, paragraf dan tombol kanan) | Templat landing paling umum | Hero adalah satu lembar peta teluk; judul diletakkan di laut terbuka seperti judul peta, adegan menjadi "pemandangan dari laut" di bawahnya |
| Label batas perahu yang menimpa batang di pita 72 jam | Tidak terbaca | Pita menjadi tabel pasang (marigram) dengan talang kanan untuk skala dan batas |
| Bayangan offset di kotak bacaan adegan | Bayangan keras milik register informal (Jajanin) | Garis 1 px saja |

## 2. Warna

| Nama | Hex | Peran |
|---|---|---|
| Tinta malam | `#0B2545` | Teks, garis bingkai, garis pantai, tombol |
| Tinta 2 / Tinta 3 | `#33445E` / `#56657A` | Teks pendukung (9,6:1) dan keterangan (5,9:1) di atas putih |
| Laut dalam | `#FFFFFF` | Latar halaman |
| Dangkal 10 m / 5 m / 2 m | `#EEF5F8` / `#E0ECF1` / `#CCE0E9` | Pita perairan dangkal; makin ke darat makin pekat. `#EEF5F8` juga dipakai sebagai latar contoh keluaran |
| Garis kedalaman | `#6E97AA` | Isobat, angka di garis kedalaman |
| Angka kedalaman | `#4F7385` | Angka miring (5,0:1 di atas putih) |
| Daratan | `#EFE7D2` | Hanya daratan di dalam peta |
| Magenta suar | `#A3195B` | Hanya sifat cahaya dan tetes suar (7,3:1), seperti di peta laut sungguhan |
| Kuning sorot | `#F4B400` | Hanya cahaya: lampu, sorot, chevron penanda bagian, garis navigasi aktif |
| Aman / Waspada / Bahaya | `#2E7D32` / `#E0A100` / `#C62828` | Selalu bersama kata; teks waspada memakai `#7A5600` |

Tinjauan: palet ini tidak bisa dipindah ke produk lain tanpa kehilangan artinya. Biru pucat bukan "aksen", tetapi kedalaman; magenta bukan "warna merek", tetapi warna lampu di peta; krem hanya ada di daratan.

## 3. Huruf

| Peran | Huruf | Ukuran |
|---|---|---|
| Judul hero | Instrument Sans 600, spasi −0,028 em | `clamp(2.5rem, 5.4vw, 4.25rem)`, baris 1,02 |
| Kalimat keputusan | Instrument Sans 600 | `clamp(1.75rem, 2.2vw + 1rem, 2.375rem)` |
| Judul bagian | Instrument Sans 600 | `clamp(1.875rem, 3.4vw, 2.75rem)` |
| Isi, label, tombol | Hanken Grotesk 400/600 | 1rem; label 0,8125 sampai 0,875rem |
| Nama tempat di peta, kicker halaman | Hanken Grotesk miring 600 | 0,9375rem (peta menulis nama perairan dengan huruf miring) |
| Angka, jam, koordinat, sifat cahaya | IBM Plex Mono, digit tabular | Mengikuti teks sekitarnya |
| Angka kedalaman | IBM Plex Mono miring | 11 px |

Mono tidak lagi dipakai untuk label. Label bagian adalah Hanken biasa dengan huruf kecil.

## 4. Tanda khas

**Isobat yang dibangkitkan per pelabuhan** (`src/mercu/web/chart.py`). Setiap pelabuhan punya perairan contoh sendiri:

- Pantai digambar di sisi yang berlawanan dengan arah hadap pelabuhan (`coast_bearing_deg`): Pelabuhanratu menghadap barat daya, jadi daratnya di kanan atas; Karangsong dan Batang menghadap utara, daratnya di bawah; Pasangkayu menghadap barat, daratnya di kanan.
- Garis pantai diberi tanjung (tempat lampu suar) dan teluk, dengan derau halus berbenih kode pelabuhan.
- Garis kedalaman 2, 5, 10, 20, 50, dan 100 m mengikuti pantai dengan jarak yang makin lebar ke laut dan makin halus makin dalam, seperti isobat sungguhan. Garis tidak pernah saling potong.
- Satu gosong bergaris titik-titik di dekat tanjung, angka kedalaman miring yang sedikit dan menghindari area teks, satu angka di setiap garis kedalaman.
- Hasilnya SVG biasa, sekitar 8 sampai 12 KB, tanpa skrip, sama persis setiap kali (diuji).

**Sisipan peta.** Wadah untuk hal yang paling penting: garis bingkai luar, pita skala selang-seling tinta dan putih (seperti skala lintang di tepi peta laut), garis bingkai dalam, nama tempat di pojok kiri atas, koordinat di pojok kanan atas. Versi halus (hanya garis tik) untuk gambar kecil.

**Sifat cahaya.** Setiap pelabuhan diberi notasi seperti `Fl(2) W 10s 18m 12M`, dicetak magenta di samping tetes suar dan di pojok adegan. Lampu di adegan berkedip mengikuti notasi itu. Semua sifat cahaya bersifat ilustrasi dan ditulis begitu di Panduan.

| Pelabuhan | Sifat cahaya |
|---|---|
| Pelabuhanratu | `Fl(2) W 10s 18m 12M` |
| Karangsong | `Fl W 5s 14m 9M` |
| Batang | `Fl(3) W 12s 12m 8M` |
| Sadeng | `LFl W 8s 30m 14M` |
| Prigi | `Fl(2+1) W 15s 24m 12M` |
| Pasangkayu | `Oc W 6s 11m 8M` |

**Chevron sorot.** Dua sorot kuning dari tanda M suar, dipakai sebagai penanda bagian di landing saja.

Tinjauan: kalau isobat diganti gelombang dekoratif atau pola titik, hasilnya akan seperti latar generik. Yang membuatnya milik Mercu adalah bahwa garisnya berarti (kedalaman), mengikuti arah hadap pelabuhan yang benar, dan berbeda untuk tiap pelabuhan.

## 5. Di mana motif muncul

Motif dipakai di beberapa tempat saja, supaya teks tetap terbaca dan peta tetap terasa istimewa.

| Tempat | Pemakaian |
|---|---|
| Landing, hero | Lembar peta Teluk Pelabuhanratu penuh: daratan, tanjung, suar, busur jarak tampak, isobat sampai 20 m |
| Aplikasi, kartu keputusan | Sisipan peta dengan pita peta pelabuhan terpilih (berganti saat pelabuhan diganti, lewat `/peta/<kode>.svg`) |
| Aplikasi, adegan | Sisipan peta berbingkai pita, sifat cahaya di pojok |
| Ringkasan kelompok | Peta kecil dengan graticule 2°, pita dangkal di sepanjang pantai, nama perairan miring |
| Kabar pulang | Kartu keadaan sebagai sisipan peta dengan pita peta pelabuhan |
| Panduan | Contoh peta dan tabel tanda serta sifat cahaya |
| 404 | Sisipan peta "belum dipetakan" |
| Kaki halaman, penutup landing | Isobat tipis di atas navy, seperti peta malam |

Bagian lain (fitur, bukti, cara kerja, tabel) memakai blok terbuka: judul di atas garis 2 px, isi dipisah garis tipis.

## 6. Tata letak per halaman

**Landing**

```
06°59′ S                                              106°33′ E
┌▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄┐
│ Teluk Pelabuhanratu              ~~ isobat ~~   ░ darat ░ │
│ Jam aman melaut,                    3            ░░░░░░░░ │
│ untuk perahu Bapak/Ibu.                 Fl(2) W 10s ◆░░░ │
│ paragraf, [Buka aplikasi] [Cara kerja]   ╭─ busur ─╮      │
│ ┌ Pemandangan dari laut ──────────────── Fl(2) W 10s ─┐   │
│ │ adegan mercusuar, jukung, pemecah ombak   [bacaan]  │   │
│ │ tabel pasang 72 jam                     │ Batas     │   │
│ └─────────────────────────────────────────────────────┘   │
└▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀┘
Proyek contoh, bukan untuk navigasi.          Kedalaman dalam meter.
```

Kenapa: peta laut lama mencetak judul di laut terbuka dan "pemandangan pantai dari laut" di tepi bawah lembar. Hero meniru susunan itu, sehingga judul dan adegan menjadi satu benda, bukan dua kolom. Di ponsel, pita darat dan suar ada di atas, judul di bawahnya, lalu adegan.

**Aplikasi**

```
[Prakiraan terkini | Putar ulang]      Pemandangan dari laut      Fl(2) W 10s
[Pelabuhan ▾] [Perahu ▾]               ┌▀▄▀▄ adegan ▀▄▀▄▀▄▀▄▀▄▀▄┐
PPN Pelabuhanratu   06°59′ S 106°33′ E │                        │
┌▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄┐               └▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀┘
│ pita peta pelabuhan  │               72 jam ke depan ─────────
│ Bapak/Ibu, ...       │               tabel pasang        │Batas
│ Aman berangkat 04.00 │               jam terpilih  [Rincian]
│ [Saya berangkat]     │
└▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀▄▀┘
Hari-hari berikutnya ─────
```

Di ponsel urutannya: pilihan, kartu keputusan, adegan, tabel pasang, hari berikutnya. Kalimat keputusan selalu yang pertama terlihat setelah pilihan.

**Ringkasan kelompok**: tabel jendela aman sebagai blok terbuka (5 baris per halaman), peta kecil dalam sisipan halus, teks untuk grup di bawahnya.

**Kabar pulang**: judul nama nelayan, kartu keadaan sebagai sisipan peta dengan garis warna tingkat di atas, langkah, lalu fakta berangkat dan pulang.

**Panduan**: daftar isi bergaris di kiri, isi di kanan, bagian baru "Membaca peta di layar".

**404**: sisipan peta perairan kosong dengan kotak pesan; pojok kanan atas berkata "belum dipetakan".

## 7. Adegan dan tabel pasang

- **Adegan** (`static/js/scene.js`): tanjung dengan mercusuar, perbukitan teluk di kejauhan, pemecah ombak dengan lampu pelabuhan kecil, pantai pasir di kaki tanjung. Jukung bercadik (lambung ramping berujung naik, dua lengan bambu melengkung, pelampung) berada di laut saat jam kerja yang aman, tertambat di balik pemecah ombak di luar itu atau saat waspada, dan ditarik ke pantai saat bahaya. Laut dan langit tetap digerakkan data dan jam setempat. Lampu berkedip menurut sifat cahaya pelabuhan; sorot hanya tampak saat kilat dan menyapu sedikit. Mode tanpa gerak: gambar diam yang tetap berubah saat jam dipilih. Satu loop `requestAnimationFrame`, berhenti saat tidak terlihat.
- **Tabel pasang** (`static/js/strip.js`): pita hari selang-seling biru pucat, tik jam seperti alat ukur pasang (tiap jam, lebih panjang tiap 3 dan 6 jam), talang kanan untuk skala dan "Batas 2,50 m", garis ERA5 dan penanda kejadian tetap ada, penunjuk jam berbentuk segitiga.

## 8. Jangan

- Memakai isobat sebagai latar di semua blok. Maksimal satu peta per layar, ditambah kaki halaman.
- Memakai magenta untuk hal lain selain cahaya suar, atau kuning untuk hal lain selain cahaya.
- Memberi warna daratan di luar peta.
- Menaruh teks panjang di atas garis kedalaman tanpa ruang kosong; peta menyediakan area bebas teks lewat `exclude`.
- Mengklaim sifat cahaya atau kedalaman sebagai data resmi.

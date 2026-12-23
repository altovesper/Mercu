# Motif: pelabuhan di antara dua laut

Mercu dipakai untuk satu keputusan: berangkat atau tidak, dan pulang jam berapa. Keputusan itu diambil di dermaga sebelum subuh, saat laut masih gelap dan lampu suar masih berkedip. Tampilan web meminjam suasana itu: setiap halaman dibuka dengan **laut malam**, ditutup lagi dengan laut malam di kaki halaman, dan di antaranya ada **daratan pelabuhan** yang tenang tempat kartu-kartu diletakkan.

Dokumen ini adalah rencana desainnya dan sekaligus aturan pakainya. Versi sebelumnya memakai bingkai sisipan peta (garis skala hitam-putih putus-putus) di hampir setiap wadah dan latar putih. Pemilik proyek menilai bingkai itu terlalu penuh dan putihnya terasa kosong, jadi sistemnya diganti.

## 1. Yang dibuang

| Dulu | Kenapa dibuang | Sekarang |
|---|---|---|
| Bingkai sisipan peta dengan pita skala hitam-putih di kartu keputusan, adegan, hero, kabar pulang, dan 404 | Terlalu ramai; bingkai menarik mata lebih dulu daripada isinya | Tanpa bingkai. Adegan mercusuar menjadi latar pita laut, keputusan ditulis langsung di atasnya |
| Judul kecil "Pemandangan dari laut" di atas adegan | Menjadikan adegan sebuah gambar terpisah, bukan suasana | Adegan tidak berjudul; satu baris "Di gambar: ..." menyebut jam dan tingkat yang sedang tampil |
| Latar halaman putih | Terasa dingin dan kosong | Buih: hijau-biru laut yang sangat pucat |
| Kepala bagian bergaris tinta 2 px | Kaku | Kartu lembut dengan sudut 8 px dan garis tipis berwarna senada |
| Header putih | Memutus suasana | Header ikut biru malam, menyatu dengan pita |

## 2. Warna

| Nama | Hex | Peran |
|---|---|---|
| Malam | `#0B2545` | Pita laut, header, kaki halaman, teks utama, tombol di atas daratan |
| Palung | `#071A33` | Bagian laut paling dalam: bilah luring, bingkai ponsel di gambar README |
| Garis malam | `#9FB8CC`, tembus 10 sampai 30% | Garis kedalaman pelabuhan yang samar di pita laut dan kaki halaman |
| Buih | `#E4EEEC` | Latar halaman. Warna busa di atas air dangkal; menyambung busa di tepi pantai |
| Lambung | `#F9FBFA` | Kartu |
| Garis kartu | `#D2E1DE` | Tepi kartu dan pemisah baris |
| Beting | `#DCEAE7` | Isi yang lebih dalam di kartu: tombol segmen, kotak teks grup, catatan, penutup landing |
| Suar | `#F4B400` | Cahaya: lampu, sorot, garis navigasi aktif, dan satu tombol utama di pita ("Saya berangkat", "Buka aplikasi") |
| Suar pucat | `#F6D88A` | Salam di pita ("Selamat subuh, Bapak/Ibu.") dan kicker halaman |
| Teks di pita | `#FFFFFF` / `#C9D6E6` / `#A9BCD1` | Judul (15:1), isi (10:1), keterangan (7,6:1) di atas `#0B2545` |
| Aman / Waspada / Bahaya | `#2E7D32` / `#E0A100` / `#C62828` | Garis waktu, peta, dan teks di daratan; selalu bersama kata. Teks waspada di daratan `#7A5600` |
| Aman / Waspada / Bahaya di pita | `#8FD694` / `#F6C744` / `#FF9C94` | Kata tingkat dan garis tingkat di atas laut malam (semua di atas 7:1) |
| Daratan peta | `#EFE7D2` | Hanya daratan di dalam peta (peta pelabuhan kelompok, contoh peta di Panduan) |
| Magenta suar | `#A3195B` | Hanya notasi sifat cahaya di daratan |

Kenapa buih, bukan krem atau putih: krem tidak punya arti di laut dan terlalu sering dipakai, putih terasa seperti formulir. Buih adalah warna yang benar-benar terlihat nelayan di garis pantai, dan menjadi lanjutan dari garis busa di tepi pita laut, sehingga peralihan dari laut ke daratan terasa satu benda.

## 3. Huruf

| Peran | Huruf | Ukuran |
|---|---|---|
| Judul hero | Instrument Sans 600, spasi −0,028 em | `clamp(2.5rem, 4.6vw, 4rem)` |
| Kalimat keputusan | Instrument Sans 600 | `clamp(2rem, 1.6vw + 1.3rem, 2.875rem)` |
| Salam | Instrument Sans 500, suar pucat | 1,25rem |
| Judul bagian | Instrument Sans 600 | `clamp(1.875rem, 3.4vw, 2.75rem)` |
| Judul kartu | Instrument Sans 600 | 1,125rem |
| Isi, label, tombol | Hanken Grotesk 400/600 | 1rem; label 0,8125 sampai 0,875rem |
| Angka, jam, koordinat, sifat cahaya | IBM Plex Mono, digit tabular | Mengikuti teks sekitarnya |

Mono hanya untuk angka. Tidak ada label mono huruf besar.

## 4. Sistem: pita, tepi, daratan

**Pita laut** (`.band`). Bagian atas setiap halaman. Latar biru malam dengan garis kedalaman perairan pelabuhan yang sedang dibuka, digambar samar (`chart(..., night=True)` dari `src/mercu/web/chart.py`; berganti saat pelabuhan diganti lewat `/peta/<kode>.svg?malam=1`). Di aplikasi dan landing, adegan mercusuar hidup masuk dari kanan dan memudar ke kiri, sehingga kata-kata berdiri di air gelap dan sorot lampu menyapu ke arah kata-kata itu. Di layar sempit adegan turun ke bawah teks dan memudar ke atas.

**Tepi pantai** (`static/edge/shore.svg`). Gelombang alun yang tidak simetris (naik landai, turun lebih curam) dengan dua garis busa dan beberapa titik buih, diulang tiap 560 px. Ini padanan Mercu untuk deretan lengkung serambi di SantriLink: tanda peralihan yang punya arti, yaitu tempat laut bertemu pantai.

**Daratan** (latar buih). Kartu lambung bersudut 8 px, garis tepi senada, tanpa bayangan. Isi yang lebih dalam memakai beting. Tag dan tombol bersudut 4 px. Di bagian Bukti di landing, garis kedalaman yang sangat samar muncul di daratan, seperti air dangkal yang terlihat dari atas.

**Kaki halaman** (`static/edge/swell.svg`). Alun naik dari daratan kembali ke laut malam, dengan garis busa di puncaknya, lambang Mercu, dan garis kedalaman samar. Halaman 404 tidak punya daratan: pita langsung menjadi kaki halaman, karena perairannya "belum dipetakan".

Tinjauan: yang membuat sistem ini milik Mercu adalah bahwa setiap lapisan berarti sesuatu. Garis di pita adalah kedalaman pelabuhan yang dipilih, langit adegan mengikuti jam setempat, warna sorot mengikuti tingkat, dan tepi pita adalah garis pantai. Kalau garis kedalaman diganti pola hias atau adegan diganti foto stok, hasilnya akan seperti templat.

## 5. Per halaman

**Aplikasi** (`/app`)

```
Ponsel (390)                         Desktop (1440)
┌──────────────────────┐             ┌──────────────────────────────────────────────┐
│ Mercu          Menu  │             │ Mercu            Aplikasi  Kelompok  ...      │
│ Selamat subuh,       │             │ Selamat subuh, Bapak/Ibu.   ░░ adegan ░░  ▲   │
│ Bapak/Ibu.           │             │ PPN Pelabuhanratu 06°59′ S  ░ sorot ←── █   │
│ PPN Pelabuhanratu    │             │ ┃ Untuk perahu jukung besok:  ░░░░░░░   █▙   │
│ ┃ Untuk ... besok:   │             │ ┃ Aman berangkat 02.00       ~~~ jukung ~~~   │
│ ┃ Aman berangkat     │             │ ┃ sampai 10.00. Pulang ...   ~~~~~~~~~~~~~   │
│ ┃ 02.00 sampai 10.00 │             │ ┃ [Saya berangkat]                           │
│ ┃ [Saya berangkat]   │             │ ┃ Peringatan BMKG ...                          │
│ ┃ Peringatan BMKG    │             │ Di gambar: Rab 23 Des, 11.00 WIB, laut Aman. │
│ Di gambar: ...       │             └~~~~~~~~~~~~~~ tepi pantai ~~~~~~~~~~~~~~~~~~~~┘
│ ░░ adegan ░░░ ▲      │              [Pelabuhan dan perahu]  [72 jam ke depan     ]
└~~~ tepi pantai ~~~~~~┘              [Yang terjadi (putar)]  [Hari-hari berikutnya]
 [72 jam ke depan]
 [Hari-hari berikutnya]
 [Pelabuhan dan perahu]
```

Kalimat keputusan selalu yang pertama terbaca setelah salam. Garis tegak di kiri keputusan berwarna tingkat. Pelabuhan dan perahu terakhir sudah diingat, jadi pilihannya turun ke kartu di bawah.

**Landing**: pita laut dengan judul, ringkasan, dua tombol, dan baris "Di gambar" dengan tombol putar; adegan memutar ulang 4 sampai 6 Agustus 2025. Tepi pantai, lalu kartu garis waktu putar ulang. Bagian lain di daratan; contoh keluaran di kartu; penutup SCRIPTA di beting.

**Ringkasan kelompok**: pita pendek dengan judul dan pilihan hari (putih untuk yang aktif). Di daratan: kartu tabel jendela aman (5 baris per halaman, setinggi dua kartu di kanannya), kartu peta pelabuhan sebagai peta laut lembut tanpa bingkai, kartu teks untuk grup.

**Kabar pulang** (untuk keluarga): pita malam yang tenang dan rata tengah. Lambang Mercu, "Kabar pulang dari Pelabuhanratu", nama nelayan, garis pendek berwarna tingkat, lalu keadaan dalam kalimat ("Pak Darto sedang melaut, laut aman."). Langkah dan jam berangkat-pulang ada di kartu di bawah tepi pantai. Seluruh bagian ini diperbarui tiap 60 detik.

**Formulir berangkat, Panduan**: pita pendek dengan judul; isi di kartu.

**404**: pita penuh "perairan ini belum dipetakan", langsung menyatu dengan kaki halaman.

## 6. Adegan dan tabel pasang

- **Adegan** (`static/js/scene.js`): tanjung dengan mercusuar, perbukitan teluk, pemecah ombak dengan lampu pelabuhan, pantai pasir. Di pita adegan dicerminkan (`mirror: true`) sehingga mercusuar berdiri di kanan dan sorotnya mengarah ke kata-kata; arah angin tetap benar. Jukung di laut saat jam kerja yang aman, tertambat saat di luar itu atau waspada, ditarik ke pantai saat bahaya. Lampu berkedip menurut sifat cahaya pelabuhan. Langit mengikuti jam setempat (malam, subuh, siang, senja). Mode tanpa gerak: gambar diam yang tetap berubah saat jam dipilih. Satu loop `requestAnimationFrame`, berhenti saat tidak terlihat.
- **Tabel pasang** (`static/js/strip.js`): tetap seperti sebelumnya, di dalam kartu.

Sifat cahaya tiap pelabuhan (ilustrasi, bukan data resmi):

| Pelabuhan | Sifat cahaya |
|---|---|
| Pelabuhanratu | `Fl(2) W 10s 18m 12M` |
| Karangsong | `Fl W 5s 14m 9M` |
| Batang | `Fl(3) W 12s 12m 8M` |
| Sadeng | `LFl W 8s 30m 14M` |
| Prigi | `Fl(2+1) W 15s 24m 12M` |
| Pasangkayu | `Oc W 6s 11m 8M` |

## 7. Salam

Salam mengikuti jam pelabuhan, bukan jam ponsel: subuh (03.00 sampai 05.00), pagi (05.00 sampai 11.00), siang (11.00 sampai 15.00), sore (15.00 sampai 18.00), malam. Server menulisnya lebih dulu (`greeting()` di `app.py`), lalu peramban menyesuaikan saat pelabuhan diganti, misalnya ke Pasangkayu yang memakai WITA.

## 8. Jangan

- Memasang bingkai, garis skala, atau kotak bergaris tebal di sekitar adegan atau keputusan.
- Menaruh teks di atas bagian adegan yang terang. Teks di pita hanya di atas air gelap; adegan memudar sebelum mencapai teks.
- Memakai kuning suar untuk hal selain cahaya dan satu tombol utama di pita.
- Memakai warna tingkat versi daratan di atas pita (kontrasnya kurang); pakai versi pita.
- Menambah bayangan lembut besar pada kartu, sudut lebih dari 8 px, atau kapsul.
- Mengklaim garis pantai, kedalaman, atau sifat cahaya sebagai data resmi.

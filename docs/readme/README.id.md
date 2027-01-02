<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Mulai Yarn Loop Anda" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ko.md">한국어</a> ·
  <b>Bahasa Indonesia</b> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bo.md">བོད་ཡིག</a> ·
  <a href="README.mn.md">Монгол</a> ·
  <a href="README.ug.md">ئۇيغۇرچە</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.th.md">ไทย</a> ·
  <a href="README.eo.md">Esperanto</a> ·
  <a href="README.tr.md">Türkçe</a>
</p>

<br/>

[![Rilis](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=RILIS)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CEK%20CI)](https://github.com/Yabuki0707/Yoop/actions)
[![Lisensi](https://img.shields.io/badge/LISENSI-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Ditenagai Pi](https://img.shields.io/badge/MESIN-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Bahasa](https://img.shields.io/badge/BAHASA-17-6366F1?style=for-the-badge)](#tujuh-senjata-praktis)

<br/>

[![⚡ Pasang satu baris](https://img.shields.io/badge/%E2%9A%A1_Pasang_satu_baris-F59E0B?style=for-the-badge&logoColor=black)](#-pasang-satu-baris)
[![🔥 Kenapa Yoop](https://img.shields.io/badge/%F0%9F%94%A5_Kenapa_Yoop-18181B?style=for-the-badge)](#-kenapa-membuat-yoop)
[![🧱 Prompt 6 lapis](https://img.shields.io/badge/%F0%9F%A7%B1_Prompt_6_lapis-18181B?style=for-the-badge)](#1-prompt-lego-6-lapis-hot-reload-prompt)
[![🧠 Rantai pikir bahasa ibu](https://img.shields.io/badge/%F0%9F%A7%A0_Rantai_pikir_bahasa_ibu-18181B?style=for-the-badge)](#2-rantai-pikir-bahasa-ibu--think-clean-menjaga-kemurnian-bahasa-ibu)
[![🪝 Hooks](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks-18181B?style=for-the-badge)](#3-hooks-siklus-hidup-deterministik-hooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **Agent penulis terminal mandiri untuk kreator bebas.**
> **Tanpa alur persetujuan birokratis, tanpa pembengkakan *lore* yang menggerogoti konteks, tanpa sensor, kebirian gaya, ataupun ceramah moral — agar Anda tidak perlu mengasah gaya bahasa selama sepuluh tahun untuk memoles mimpi dan ide di kepala menjadi karya terbaik.**

</div>

---

## 🔥 Kenapa membuat Yoop?

Setelah menulis ratusan ribu kata novel dengan AI, Anda akan sadar bahwa hampir semua alat di pasaran terjebak dalam dua jalan buntu:

| Aspek | Situs penulis AI komersial (pabrik makanan instan) | Pipeline novel open-source berat (birokrasi persetujuan OA) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Alur berkarya** | Menempel ratusan templat "tiga bab emas", memuntahkan draf instan massal | Memaksa "gerbang persetujuan 9 tahap, belum disetujui dilarang lompat tahap" | **Nol alur wajib**: rakit sendiri sesuai genre dan skala cerita |
| **Latar & konteks** | Pemotongan kotak hitam di platform, lupa alur pada cerita panjang | Belum menulis naskah sudah dipaksa bikin *worldbook*/kontrak karakter/basis data status, **hama latar memakan habis konteks** | **Penulis menguasai cerita**, kembangkan latar ringan seperlunya, tolak menara gading |
| **Transparansi prompt** | Sepenuhnya kotak hitam, model dasarnya pun disembunyikan | Ribuan kata aturan kaku dipatri mati ke pipeline, sangat sulit diubah | **6 lapis JSON/MD ala Lego *hot-reload***, tak ada satu kata pun disembunyikan, pratinjau langsung |
| **Kebebasan berkarya** | Sensor ketat + sedikit-sedikit menolak dan menggurui | Terikat pada satu *host* dan dependensi berat | **Mendukung sakelar tanpa sensor & ekstensi *jailbreak*** (`/setting` + modul sesuai kebutuhan), mengembalikan hak berkarya kepada penulis |
| **Gaya bahasa & "rasa manusia"** | Kental bau terjemahan mesin dan rasa AI | Memasukkan daftar kata terlarang ke prompt hingga model tersendat dan menghasilkan kalimat cacat | **Rantai pikir bahasa ibu 17 bahasa + pembersih `/think-clean`** + **pemindaian kata terlarang bertingkat pasca-tulis** |
| **Terbuka & mudah dimodifikasi** | Tertutup dengan pungutan ganda (langganan + koin) | Menumpang di *host* berat, susah dikembangkan ulang | **Open source (`MITNC-1.1`) + ringan di atas engine Pi**, TypeScript murni yang mudah dimodifikasi, bahkan dilengkapi Skill eksternal agar AI membantu Anda memodifikasi Yoop |

> [!IMPORTANT]
> **Yoop bukan dibuat untuk "mesin penambah bab otomatis tanpa otak".**
> Keyakinan inti kami hanya satu kalimat: **Jaga alur (*flow*) kreator — yakni Yarn Loop antara inspirasi dan cerita.** Kami menyediakan balok yang enak digenggam, tetapi tak akan pernah menyandera kebebasan berkarya Anda dengan aturan kaku.

---

## ⚡ Pasang satu baris

> Prasyarat: **Node.js >= 22.19** (skrip akan otomatis mendeteksi dan memasang mesin dasar Pi `@earendil-works/pi-coding-agent`).

> Pemasang (`install.ps1` / `install.sh`) dan pengaturan awal secara otomatis mendeteksi bahasa sistem dari 17 bahasa bawaan (kembali ke `zh-CN` jika tidak cocok).

### Windows (Direkomendasikan · Satu baris PowerShell, tanpa hak Administrator)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (Satu baris)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### Kurang nyaman dengan terminal? Unduh arsip Release langsung

Buka [**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1), unduh `yoop-v1.1.1.zip`, ekstrak, lalu klik dua kali **`双击安装-Windows.cmd`** di dalamnya untuk menyelesaikan pemasangan.

### Pemasangan developer / modifikasi kode sumber

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Tujuh senjata praktis

### 1. Prompt Lego 6 lapis *hot-reload* (`/prompt`)

Seluruh aturan dipecah menjadi berkas JSON / Markdown mandiri; perubahan langsung aktif tanpa restart, dan Anda bisa mempratinjau hasil akhir system prompt kapan saja:

```mermaid
flowchart LR
    L1["1. Definisi identitas<br/>identity.json<br/>(termasuk sakelar tanpa sensor / identitas khusus subagent)"]
    L2["2. Fondasi menulis standar<br/>craft-base.json<br/>(hanya dipasang saat perlu, preset bebas tidak mengikat)"]
    L3["3. Preset gaya utama<br/>Anti-klise / Anti-sok-puitis / Ringkas & bebas..."]
    L4["4. Blok modul on/off<br/>Rantai pikir bahasa ibu / Rasa manusia / Pembuka batas / Kata terlarang / Adu draf"]
    L5["5. Selera pribadi global<br/>~/.yoop/prompts/taste.md"]
    L6["6. Tema per buku<br/><proyek>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **Fleksibel dan dirakit sesuai kebutuhan**: tekan spasi untuk menghidupkan/mematikan modul kapan saja, mendukung penyuntingan ganda "editor di dalam terminal + editor eksternal".
- **Berkarya tanpa sensor & ekstensi *jailbreak***: dilengkapi **sakelar *jailbreak* definisi identitas** (aktifkan antarmuka ekstensi `identity.json` sekali klik di `/setting`) serta modul menulis tanpa sensor mandiri (centang sesuai kebutuhan di `/prompt`), sekaligus menyediakan slot ekstensi `subagent-identity.json` terpisah bagi subagent — merobohkan ceramah moral yang tidak masuk akal dan batasan tema, membebaskan imajinasi fiksi dewasa sepenuhnya.
- **Tahu diri saat mengobrol santai**: obrolan ringan mengikuti ritme Anda, tidak memaksa kembali bekerja, tidak menggurui, dan tidak menutup percakapan seperti esai.

---

### 2. Rantai pikir bahasa ibu + `/think-clean` menjaga kemurnian bahasa ibu

> [!TIP]
> **Kebenaran lapangan paling penting dalam menulis novel dengan AI**: saat menulis dalam suatu bahasa, AI **wajib memakai rantai pikir bahasa ibu tersebut**! Jika model berpikir dalam bahasa Inggris lalu memuntahkan hasilnya ke bahasa Anda, hakikatnya itu hanya terjemahan mesin kaku — bau terjemahan menumpuk, rasa AI pekat, dan kalimatnya terasa janggal.

Yoop menyiapkan perlindungan ganda eksklusif:
1. **Modul penentu bahasa ibu rantai pikir**: mendukung **17 bahasa** (Mandarin Sederhana / Tradisional / Jepang / Inggris / Korea / Tibet / Mongol / Uighur, dll.), mewajibkan model sejak tahap penalaran memakai bahasa ibu pilihan untuk menimbang rasa bahasa, ritme, dan dialog.
2. **Pembersih rantai pikir bawaan `/think-clean`**: setelah beberapa giliran menulis berturut-turut, riwayat penalaran yang berantakan diam-diam menurunkan "rasa manusia" pada teks berikutnya. `/think-clean` (mendukung `/think-clean [n]` untuk membersihkan `n` putaran terakhir, `/think-clean --strip` untuk mengosongkan, serta pembersihan otomatis setiap akhir putaran) menyapu bersih sampah penalaran **tanpa merusak benang merah percakapan**, sembari mengunci ketat bahasa ibu Anda — **menjaga kemurnian bahasa ibu agar setengah kalimat rasa terjemahan pun tidak mencemari bab selanjutnya**.

---

### 3. Hooks siklus hidup deterministik (`/hooks`)

Serahkan pekerjaan mekanis kepada skrip deterministik nol token, jangan habiskan kapasitas berpikir model. Secara bawaan semua dimatikan; lewat `/hooks` Anda dapat menambah sesuai kebutuhan, menyalakan/mematikan dengan spasi, uji coba untuk debugging, serta menyunting `hooks.json` dan skrip `.mjs` di editor internal maupun eksternal:

- **Laporan jumlah kata & ritme pasca-tulis** (`post_write` · mengingatkan AI): tidak asal membanjiri semua berkas `.md`, melainkan meminta AI **menilai sendiri apakah yang baru ditulis adalah naskah utama** (lewati kerangka / latar / kartu karakter); jika iya, barulah memanggil `text_stats` untuk melaporkan jumlah kata bersih ala aturan Fanqie beserta sebaran simpangan baku panjang paragraf.
- **Pemeriksaan ringan tanda baca Mandarin** (`post_write` · mengingatkan AI): skrip murni nol token yang menangkap tanda kutip/kurung belum tertutup dan tanda baca ganda beruntun; diam sepenuhnya bila tidak ada masalah.
- **Pengingat perubahan Git berlebih yang belum di-commit** (`turn_end` · **hanya mengingatkan penulis, tidak pernah mengganggu AI**): hanya saat melewati ambang batas (bawaan ≥3 berkas atau ≥80 baris, dapat diubah) sistem akan mengingatkan dengan halus agar Anda merapikan pesan commit — **tidak pernah otomatis commit dan menumpuk sampah Git**.
- **Bunyi / notifikasi desktop saat selesai menulis** (`turn_end`): otomatis memberi tahu saat Anda menunggu bab panjang atau adu draf subagent selesai.

---

### 4. Pemindaian kata terlarang bertingkat pasca-tulis & audit ritme kata aturan Fanqie

- **Kata terlarang bertingkat pasca-tulis**: tidak menjejali prompt dengan ratusan kata terlarang yang membuat kalimat model jadi kaku dan aneh; sebaliknya otomatis memindai setelah selesai menulis dalam 3 tingkat: **Dilarang keras / Dilarang berulang (≥2) / Dilarang frekuensi tinggi**, dengan opsi Tidak ada / Peringatkan / Tolak & tulis ulang, serta paket kata bawaan siap pasang untuk membuang rasa AI dan kebiasaan kalimat klise.
- **Alat bawaan `text_stats`**: menghitung jumlah kata bersih mengikuti aturan webnovel Fanqie sekaligus menampilkan nilai ekstrem paragraf, rata-rata panjang, varians, simpangan baku, dan tabel frekuensi rentang — langsung terlihat bagian mana yang berupa "dinding teks bata" atau "kalimat terlalu terpotong-potong".

---

### 5. Paralelisme penjaga alur & pagar pengaman

- **Percabangan cerita & dua terminal paralel**: `/branch` membuat percabangan sesi baru tanpa kehilangan data dari titik riwayat mana pun; `/btw` membuka terminal kedua seketika untuk mengecek latar atau menyunting bab lain secara paralel; setiap sesi memiliki ID unik sehingga dua Agent di dua jendela dapat saling berkirim pesan lewat `send_message`.
- **Adu draf subagent visual**: Agent utama menyiapkan konteks beserta daftar berkas wajib baca, lalu mengirim subagent berjalan paralel menghasilkan 2–4 kandidat draf untuk Anda pilih; slot model utama / model subagent / model cadangan dikonfigurasi secara terpisah.
- **Revisi bebas cemas**: pelengkapan otomatis referensi kabur `@namaberkas` di dalam proyek, **pratinjau Diff baris hijau-merah** yang menempel di atas kotak input, tiga tingkat izin (hanya-baca / tanya / otonom), `/undo` pembatalan berbasis *checkpoint* tingkat berkas, dan **kunci sidik jari berkas ala oh-my-pi** (setelah Anda menyunting manual, AI tidak akan sembarangan menimpa perubahan Anda).

---

### 6. Skill bawaan siap pakai (`/skills`)

Mengikuti pola pengungkapan bertahap (*progressive disclosure*), tanpa dependensi eksternal, aktif hanya ketika diperlukan dan tidak mengambil alih panggung:

- **Praktik terbaik Yoop (`yoop-best-practices`)**: membantu menyusun alur kerja menulis Anda sendiri — premis utamanya adalah Skill semata tidak bisa menghapus rasa AI sebuah model; membedakan mode **ko-pilot / otomatis penuh / magang** sesuai kemampuan model, mengatur longgar-ketatnya batasan prompt, mengingatkan peninjauan dokumen oleh mata manusia agar tidak berubah menjadi tumpukan sampah, memisahkan inspirasi webnovel yang lincah dari latar tetap, serta mendorong teknik **gacha banyak draf** layaknya model difusi.
- **Menulis model wawancara (`oil-write`)**: diadaptasi dari [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT), tidak mengarang opini maupun adegan atas nama penulis — setiap giliran menanyakan 1–2 pertanyaan kunci, mencatat kutipan asli sesuai kebutuhan (tulisan pendek cukup selesai di chat tanpa memaksa buat berkas), menentukan tulang punggung cerita dan kerangka lebih dulu, lalu bagian pelengkap diulang dengan bahasa penulis sendiri sebelum dituangkan menjadi naskah; mendukung **non-fiksi** (esai opini / tutorial / retrospektif / utas panjang) sekaligus **wawancara cerita/bab ringan**, dan terhubung dengan `web-search` untuk memverifikasi fakta sumber pertama.
- **Bedah buku (`book-deconstruction`)**: layaknya kawan baca sekaligus editor berpengalaman yang menemani Anda membolak-balik buku — potongan pendek langsung dibedah di percakapan tanpa membuat berkas yang berdebu; pilih lensa sesuai karakter buku (kerangka umum / rasa bahasa & rasa manusia + cuplikan teks asli + kuantifikasi ritme `text_stats` / serial komersial / *twist* cerpen); untuk novel panjang barulah memakai `split-chapters.mjs` tanpa dependensi guna memindai indeks dan catatan bertahap, merangkum tanpa memindai ulang seluruh buku.
- **Pencarian web (`web-search`)**: memprioritaskan Tavily dengan cadangan DeepSeek Search API (jika kunci API hilang akan memberi tahu cara mengatur, tidak pernah mengarang hasil).
- **Audit struktur ringan (`novel-structure-audit`)**: penulis memegang kendali cerita, menolak menara gading penumpuk latar; hanya aktif saat Anda secara sadar meminta pengecekan latar, *foreshadowing*, atau kontinuitas.

---

### 7. Open source, ringan, super mudah dimodifikasi & kolaborasi Agent eksternal

- **Arsitektur TypeScript murni tiga lapis yang rapi** (`core → agent → ui`, nol dependensi runtime pihak ketiga, ditegakkan oleh skrip agar setiap berkas ≤380 baris dan bebas `any`), berdiri di atas mesin Pi yang ringan tanpa kotak hitam apa pun.
- **Mendukung mode *pipe* non-interaktif (`-p` / `--print` / `--json`)**, serta menyertakan Skill standar untuk Agent eksternal ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)); ketik `/agent-prompt` di terminal untuk menyalin satu prompt instan agar Claude Code atau Agent lain bisa langsung memasang, memanggil, bahkan memodifikasi Yoop untuk Anda.

---

## 📋 Daftar lengkap (klik untuk membuka)

<details>
<summary><b>⌨️ Referensi cepat semua perintah garis miring (20 perintah inti)</b></summary>

| Perintah | Deskripsi |
|---|---|
| `/prompt` | Pengaturan prompt 6 lapis (identitas / identitas subagent / fondasi / preset utama / modul / selera pribadi / tema buku / pratinjau langsung) |
| `/hooks` | Manajemen hook siklus hidup (aktif/nonaktif / tambah preset / buat baru / ubah per item / uji coba / editor ganda internal-eksternal untuk JSON & skrip) |
| `/skills` | Manajemen skill & pemanggilan langsung `/skill:<nama>` (bawaan: wawancara menulis, bedah buku, pencarian web, audit struktur ringan, praktik terbaik alur kerja) |
| `/model` | Manajemen preset 18 penyedia + pindah 3 slot: model utama / subagent / cadangan |
| `/thinking` | Pengaturan intensitas penalaran (off / minimal / low / medium / high / xhigh) |
| `/think-clean` | Membersihkan riwayat rantai pikir bawaan (`/think-clean [n] [--strip]`) |
| `/mode` | Pindah 3 tingkat izin (hanya-baca / tanya / otonom) |
| `/agents` | Lihat dan kelola subagent visual yang sedang berjalan |
| `/branch` | Bercabang ke lini cerita baru tanpa kehilangan data dari titik riwayat atau mundur menulis ulang |
| `/btw` | Buka terminal baru berbasis konteks saat ini untuk kerja paralel |
| `/resume` | Lanjutkan sesi sebelumnya |
| `/undo` | Batalkan perubahan dalam sesi ini berdasarkan *checkpoint* berkas |
| `/compact` | Kompresi konteks khusus novel |
| `/retry` | Ulangi permintaan gagal terakhir (`/retry -f` beralih ke model cadangan) |
| `/project` | Ganti atau buat direktori proyek novel baru |
| `/setting` | Pengaturan global (UI 17 bahasa, izin bawaan, tampilan rantai pikir, sakelar tanpa sensor, editor eksternal, dll.) |
| `/agent-prompt` | Buat dan salin sekali klik prompt "minta Agent eksternal memasang dan memakai yoop skill" |
| `/new` / `/help` / `/quit` | Sesi baru / Bantuan / Keluar (juga mendukung `Ctrl+Q` atau `Ctrl+D` saat input kosong; `Ctrl+C` sepenuhnya dibebaskan untuk salin teks) |

</details>

<details>
<summary><b>🔌 Preset bawaan 18 penyedia model & gateway</b></summary>

`DeepSeek` · `MiMo (API/Langganan)` · `MiniMax (API/Langganan)` · `GLM Zhipu (API/Langganan)` · `Alibaba Bailian (Domestik/Global/Langganan)` · `Kimi (Domestik/Global/Langganan)` · `StepFun (阶跃星辰)` · `OpenRouter` · `SiliconFlow (硅基流动)` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Paket)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Endpoint kustom kompatibel OpenAI/Anthropic/Gemini`

</details>

<details>
<summary><b>🌍 17 bahasa antarmuka & rantai pikir bahasa ibu yang didukung</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Dokumentasi kustomisasi & panduan arsitektur lainnya</b></summary>

- [Panduan kustomisasi (prompt / modul / kata terlarang / ekstensi *jailbreak*)](../../docs/customization.md)
- [Arsitektur & standar pengembangan (AGENTS.md)](../../AGENTS.md)
- [Yoop Skill untuk Agent eksternal](../../external-skill/yoop/SKILL.md)
- [Catatan perubahan (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 Lisensi

Proyek ini menggunakan [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) terbaru (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`):
- Bagi sebagian besar kreator independen, komunitas open-source, dan pengguna komersial yang patuh, tersedia kebebasan penuh setara MIT untuk memakai, memodifikasi, mendistribusikan, dan mengomersialkannya;
- Secara tegas menyimpan semua hak terhadap "entitas AI yang memanen pengetahuan publik untuk melatih model tetapi memberlakukan penguncian asimetris / pembatasan hak istimewa terhadap publik".

---

<div align="center">

**Jika Yoop membantu Anda menemukan kembali kenyamanan dan *flow* saat menulis novel, jangan lupa beri satu ⭐ Star!**

*Mulai Yarn Loop Anda.*

</div>

<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Yarn Loop'unuzu Başlatın" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ru.md">Русский</a> ·
  <a href="README.ko.md">한국어</a> ·
  <a href="README.id.md">Bahasa Indonesia</a> ·
  <a href="README.hi.md">हिन्दी</a> ·
  <a href="README.bo.md">བོད་ཡིག</a> ·
  <a href="README.mn.md">Монгол</a> ·
  <a href="README.ug.md">ئۇيغۇرچە</a> ·
  <a href="README.fr.md">Français</a> ·
  <a href="README.th.md">ไทย</a> ·
  <a href="README.eo.md">Esperanto</a> ·
  <b>Türkçe</b>
</p>

<br/>

[![Sürüm](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=S%C3%9CR%C3%9CM)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20DO%C4%9ERULAMA)](https://github.com/Yabuki0707/Yoop/actions)
[![Lisans](https://img.shields.io/badge/L%C4%B0SANS-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Pi Motoru](https://img.shields.io/badge/MOTOR-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Diller](https://img.shields.io/badge/D%C4%B0LLER-17-6366F1?style=for-the-badge)](#sahada-kan%C4%B1tlanm%C4%B1%C5%9F-7-g%C3%BC%C3%A7l%C3%BC-%C3%B6zellik)

<br/>

[![⚡ Tek Komutla Kurulum](https://img.shields.io/badge/%E2%9A%A1_Tek_Komutla_Kurulum-F59E0B?style=for-the-badge&logoColor=black)](#-tek-komutla-kurulum)
[![🔥 Neden Yoop](https://img.shields.io/badge/%F0%9F%94%A5_Neden_Yoop-18181B?style=for-the-badge)](#-neden-yoop)
[![🧱 6 Katmanlı İstemler](https://img.shields.io/badge/%F0%9F%A7%B1_6_Katmanl%C4%B1_%C4%B0stemler-18181B?style=for-the-badge)](#1-alt%C4%B1-katmanl%C4%B1-lego-tarz%C4%B1-canl%C4%B1-yenilenen-istemler-prompt)
[![🧠 Ana Dilde Düşünce](https://img.shields.io/badge/%F0%9F%A7%A0_Ana_Dilde_D%C3%BC%C5%9F%C3%BCnce-18181B?style=for-the-badge)](#2-ana-dilde-d%C3%BC%C5%9F%C3%BCnce-zinciri--think-clean-ile-dilin-safiyetini-koruma)
[![🪝 Kancalar](https://img.shields.io/badge/%F0%9F%AA%9D_Kancalar-18181B?style=for-the-badge)](#3-belirleyici-ya%C5%9Fam-d%C3%B6ng%C3%BCs%C3%BC-kancalar%C4%B1-hooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **Özgür yaratıcılar için bağımsız bir terminal yazarlık ajanı.**
> **Bürokratik onay süreçleri yok, bağlamı kemiren evren dosyası yığınları yok, sansür, törpüleme ya da ahlak dersi yok — önce on yıl kalem oynatmak zorunda kalmadan aklınızdaki hayalleri ve fikirleri en iyi eserlerinize dönüştürün.**

</div>

---

## 🔥 Neden Yoop?

Yapay zekâyla yüz binlerce kelime kurgu yazdıktan sonra piyasadaki araçların neredeyse iki çıkmaza saplandığını görürsünüz:

| Boyut | Ticari AI Yazım Siteleri (hazır yemek fabrikası) | Ağır Açık Kaynak Roman Boru Hatları (ofis onay akışı) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Yaratım süreci** | Yüzlerce "altın üç bölüm" şablonuyla seri üretim hazır metinler döker | "9 aşamalı kapı onayı, onay olmadan atlamak yasak" dayatır | **Zorunlu akış yok**: türe ve hacme göre kendi düzeninizi kurun |
| **Kurgu ve bağlam** | Sunucu tarafında kapalı kırpma, uzun metinde hafıza kaybı | İlk satırdan önce evren kitabı/karakter sözleşmesi/durum tabanı kurmaya zorlar; **lore yığını bağlamı yer bitirir** | **Hikâyenin sahibi yazardır**: ihtiyaç oldukça büyüyen hafif notlar, fildişi kule yok |
| **İstem şeffaflığı** | Tamamen kara kutu, alttaki model bile gösterilmez | Binlerce kelimelik katı kurallar sisteme kaynatılmış, değiştirmek çok zor | **6 katmanlı Lego tarzı canlı yenilenen JSON/MD**, tek kelime gizli değil, anlık önizleme |
| **Yaratıcı özgürlük** | Ağır sansür + sürekli ahlak dersi ve reddetme | Tek bir konakçıya ve ağır bağımlılıklara kilitli | **Sansürsüz mod ve kısıtlama kaldırma anahtarları** (`/setting` + isteğe bağlı modüller) — yaratım yetkisini yazara iade eder |
| **Üslup ve "insan kokusu"** | Ağır çeviri kokusu ve belirgin yapay zekâ tadı | İsteme yüzlerce yasaklı kelime tıkıştırıp modeli bozuk cümlelere zorlar | **17 dilde ana dilde düşünce zinciri + `/think-clean` temizliği** + **yazım sonrası kademeli yasaklı kelime taraması** |
| **Açıklık ve uyarlama** | Kapalı kaynak ve çift katmanlı ücretlendirme (abonelik + kredi) | Ağır konakçılara bağımlı, geliştirmesi zor | **Açık kaynak (MITNC-1.1) + hafif Pi motoru**, sade TS ile kolayca uyarlanır; hatta bir AI'ın sizin yerinize Yoop'u değiştirmesi için harici Skill içerir |

> [!IMPORTANT]
> **Yoop "tam otomatik kör kitap basma makineleri" için değildir.**
> Temel inancımız tek cümle: **yaratıcının akışını — yani ilhamla hikâye arasındaki Yarn Loop'u — korumak.** Kullanışlı yapı taşları sunarız ama yaratıcı özgürlüğünüzü katı kurallara asla hapsetmeyiz.

---

## ⚡ Tek Komutla Kurulum

> Ön koşul: **Node.js >= 22.19** (betik otomatik kontrol eder ve alttaki Pi motoru `@earendil-works/pi-coding-agent` paketini kurar).
>
> *Kurulum betiği (`install.ps1` / `install.sh`) ve ilk çalıştırma ayarları, yerleşik 17 dil arasından sistem dilini otomatik algılar (varsayılan yedek: `zh-CN`).*

### Windows (önerilir · PowerShell tek satır, yönetici yetkisi gerekmez)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (tek satır)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### Komut satırıyla uğraşmak istemiyor musunuz? Release arşivini indirin

[**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1) sayfasından `yoop-v1.1.1.zip` dosyasını indirip açın ve içindeki **`双击安装-Windows.cmd`** dosyasına çift tıklayarak kurulumu tamamlayın.

### Geliştiriciler / kaynak koddan kurulum

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Sahada Kanıtlanmış 7 Güçlü Özellik

### 1. Altı Katmanlı Lego Tarzı Canlı Yenilenen İstemler (`/prompt`)

Tüm kurallar ayrı JSON / Markdown dosyalarına bölünmüştür; değişiklikler yeniden başlatmadan anında geçerli olur ve birleşik sistem istemi tek tuşla önizlenebilir:

```mermaid
flowchart LR
    L1["1. Kimlik Tanımı<br/>identity.json<br/>(sansürsüz mod anahtarı / alt ajan ayrı kimliği)"]
    L2["2. Standart Yazarlık Temeli<br/>craft-base.json<br/>(isteğe bağlı bağlanır, özgür önayarları kilitlemez)"]
    L3["3. Ana Üslup Önayarları<br/>Klişe karşıtı / sade / özgür ve özlü..."]
    L4["4. Açılıp Kapatılabilen Modüller<br/>Ana dilde düşünce / canlı insan hissi / kısıtlama kaldırma / yasaklı kelimeler / çoklu aday"]
    L5["5. Genel Kişisel Zevk<br/>~/.yoop/prompts/taste.md"]
    L6["6. Tek Kitap Teması<br/><proje>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **İhtiyaca göre montaj**: modülleri Boşluk tuşuyla açıp kapatın; hem terminal içi editörle hem harici editörle düzenleyin.
- **Sansürsüz yazım ve kısıtlama kaldırma uzantısı**: yerleşik **kimlik kısıtlama kaldırma anahtarı** (`/setting` üzerinden `identity.json` uzantı arayüzünü tek tıkla değiştirir) ve bağımsız sansürsüz yaratım modülü (`/prompt` içinden isteğe bağlı seçilir) içerir; ayrıca alt ajanlar için `subagent-identity.json` ayrılmıştır — anlamsız ahlak derslerini ve tür kısıtlamalarını kırın, yetişkin kurgu hayal gücünü özgür bırakın.
- **Sohbette de ölçüyü bilir**: günlük muhabbette ritminize ayak uydurur; zorla işe döndürmez, vaaz vermez, makale gibi sonuç cümlesi yazmaz.

---

### 2. Ana Dilde Düşünce Zinciri + `/think-clean` ile Dilin Safiyetini Koruma

> [!TIP]
> **Yoğun AI roman yazarlığının en önemli gerçeği**: Yapay zekâ kendi dilinizde kurgu yazarken **düşünce zincirini de aynı dilde kurmalıdır**. Model İngilizce düşünüp başka bir dilde çıktı verirse sonuç katı bir makine çevirisi olur — yoğun çeviri kokusu, ağır AI tadı ve anlamsız cümleler.

Yoop benzersiz bir çifte koruma sunar:
1. **Ana dil düşünce zinciri modülü**: **17 dili** destekler (Basitleştirilmiş/Geleneksel Çince, Japonca, İngilizce, Korece, Tibetçe, Moğolca, Uygurca, Türkçe vb.); modelden daha düşünme aşamasında duyguyu, ritmi ve diyalogları hedef ana dilde kurmasını ister.
2. **`/think-clean` doğal düşünce zinciri temizliği**: birkaç tur arka arkaya yazdıktan sonra dağınık geçmiş muhakeme sonraki bölümlerin "insan tadını" sessizce bozar. `/think-clean` (son `n` tur için `/think-clean [n]`, tümünü temizlemek için `/think-clean --strip` ve her tur sonrası otomatik temizlik), **sohbet akışını bozmadan** gereksiz akıl yürütme gürültüsünü temizler ve ana dilinizi sıkıca kilitler — **dilin safiyetini korur, tek yarım çeviri cümlesinin sonraki bölümü kirletmesine izin vermez**.

---

### 3. Belirleyici Yaşam Döngüsü Kancaları (`/hooks`)

Mekanik işleri modelin zihnine yüklemek yerine sıfır tokenlı belirleyici betiklere bırakın. Varsayılan olarak tümü kapalıdır; `/hooks` içinden eklenir, Boşluk tuşuyla açılıp kapatılır, deneme çalıştırması yapılır, `hooks.json` ve `.mjs` betikleri içeriden/dışarıdan düzenlenir:

- **Yazım sonrası kelime ve ritim raporu** (`post_write` · AI'ı uyarır): her `.md` dosyasında gereksiz mesaj yağdırmak yerine AI'a **az önce yazdığının gerçekten bölüm metni olup olmadığını kendi yargılamasını** hatırlatır (taslak/evren/karakter kartlarını atlar), bölümse `text_stats` çağırarak Fanqie kurallarına göre net karakter sayısını ve paragraf ortalama/standart sapma dağılımını bildirir.
- **Hafif noktalama denetimi** (`post_write` · AI'ı uyarır): sıfır tokenlı saf betikle kapanmamış tırnak/parantez ve art arda yinelenen noktalama işaretlerini yakalar; hata yoksa tamamen sessiz kalır.
- **Aşırı commit edilmemiş Git değişikliği uyarısı** (`turn_end` · **yalnızca yazarı uyarır, AI'ı rahatsız etmez**): yalnızca eşik aşıldığında (varsayılan ≥3 dosya veya ≥80 satır, özelleştirilebilir) commit açıklaması düzenlemenizi nazikçe hatırlatır; **asla kendi başına otomatik commit atmaz**.
- **Yazım tamamlandı sesi / masaüstü bildirimi** (`turn_end`): uzun bölüm veya alt ajan aday üretimi bittiğinde otomatik haber verir.

---

### 4. Yazım Sonrası Kademeli Yasaklı Kelime Taraması ve Fanqie Ritim Muayenesi

- **Kademeli yasaklı kelimeler**: yüzlerce yasağı isteme tıkıp modeli bozuk cümlelere zorlamak yerine yazım sonrasında **kesin yasak / tekrar yasağı (≥2) / yüksek sıklık yasağı** olmak üzere üç kademede tarar; yok / uyar / yeniden yazdır seçeneklerini ve hazır AI-tiki / klişe karşıtı kelime paketlerini destekler.
- **Yerleşik `text_stats` aracı**: Fanqie web roman kurallarıyla net karakter sayısını hesaplar; aynı zamanda paragraf uç değerlerini, ortalamayı, varyansı, standart sapmayı ve aralık frekans tablosunu vererek "tuğla paragrafları" veya aşırı parçalanmış cümleleri tek bakışta gösterir.

---

### 5. Akışı Koruyan Paralel Çalışma ve Güvenlik Bariyerleri

- **Hikâye dallanması ve çift terminal**: `/branch` geçmişteki herhangi bir noktadan kayıpsız yeni oturum açar; `/btw` başka bir bölümü düzenlemek veya notlara bakmak için ikinci bir terminal açar. Her oturumun benzersiz kimliği vardır ve iki penceredeki ajanlar `send_message` ile haberleşebilir.
- **Görsel alt ajan aday yarışı**: ana ajan bağlamı ve okunacak dosyalar listesini hazırlar, alt ajanları paralel gönderip seçmeniz için 2–4 sürüm üretir; ana model / alt ajan modeli / yedek yeniden deneme modeli üç bağımsız yuvada ayarlanır.
- **Kaygısız düzenleme**: proje içi `@dosyaadı` bulanık otomatik tamamlama, giriş kutusunun üstüne sabitlenen **kırmızı-yeşil satır bazlı Diff önizlemesi**, üç yetki seviyesi (salt okunur / sor / otonom), `/undo` dosya kontrol noktası geri alma ve **oh-my-pi tarzı dosya parmak izi kilidi** (elle değiştirdiğiniz dosyayı AI asla habersiz ezmez).

---

### 6. Kutudan Çıkan Yerleşik Yetenekler (`/skills`)

Kademeli açıklama ilkesiyle hazırlanmış, sıfır harici bağımlılıklı ve yalnızca gerektiğinde devreye giren yetenekler:

- **Yoop En İyi Uygulamaları (`yoop-best-practices`)**: kendi yazarlık iş akışınızı kurmanıza yardım eder — temel kabul, tek başına bir Skill'in modelin AI tadını silemeyeceğidir. Elinizdeki modele göre **yardımcı pilot / tam otomatik / çırak** modlarını ayırır, kısıtlama sıkılığını dengeler, belgeleri gözle kontrol etmeyi hatırlatır, web romanı esnek fikirlerini sabit kurgudan ayırır ve difüzyon modelleri gibi çoklu **çekiliş (varyant)** üretimini önerir.
- **Röportaj Usulü Yazım (`oil-write`)**: [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT) projesinden uyarlanmıştır; yazarın yerine fikir ve sahne uydurmaz — her turda 1–2 kilit soru sorar, gerekirse ham yanıtları kaydeder (kısa metinlerde gereksiz dosya açmadan sohbette bitirir), önce ana omurgayı ve taslağı oturtur, boşlukları yazarın kendi cümleleriyle özetletip sonra metne döker. Hem **kurgu dışı** (görüş yazısı, rehber, analiz, uzun gönderi) hem **hafif hikâye/bölüm röportajını** destekler ve birincil olguları `web-search` ile doğrular.
- **Kitap Çözümleme (`book-deconstruction`)**: bilgili bir okur dost ve editör gibi eşlik eder — kısa parçaları tozlanacak dosyalar açmadan doğrudan sohbette çözer; kitaba uygun merceği seçer (genel iskelet / üslup ve insan hissi + ham kesitler + `text_stats` ritim ölçümü / ticari tefrika / ters köşeli öykü); yalnızca uzun romanlarda bağımlılıksız `split-chapters.mjs` ile dizin ve toplu not alır, özet çıkarırken tüm kitabı baştan taramaz.
- **Web Araması (`web-search`)**: öncelik Tavily, yedek DeepSeek Search API (anahtar eksikse ayarlamayı hatırlatır, sonuç uydurmaz).
- **Hafif Yapı Denetimi (`novel-structure-audit`)**: hikâyenin sahibi yazardır, zoraki lore kulesi kurulmaz; yalnızca siz kurgu, ipucu veya süreklilik kontrolü istediğinizde devreye girer.

---

### 7. Açık Kaynak, Hafif, Kolay Uyarlanır ve Harici Ajan Dostu

- **Sade TypeScript üç katmanlı mimari** (`core → agent → ui`, sıfır üçüncü taraf çalışma zamanı bağımlılığı, betikle zorunlu tutulan dosya başına ≤380 satır ve sıfır `any`), kara kutusuz hafif Pi motoru üzerine kurulu.
- **Etkileşimsiz boru hattı modu (`-p` / `--print` / `--json`)** ve harici ajanlar için standart Skill ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)). Terminalde `/agent-prompt` yazarak kopyalayacağınız istemle Claude Code gibi harici ajanların Yoop'u doğrudan kurmasını, kullanmasını ve hatta sizin için uyarlamasını sağlayabilirsiniz.

---

## 📋 Ayrıntılı Listeler (açmak için tıklayın)

<details>
<summary><b>⌨️ Tüm Eğik Çizgi Komutları (20 temel komut)</b></summary>

| Komut | Açıklama |
|---|---|
| `/prompt` | 6 katmanlı istem düzenleme (kimlik / alt ajan kimliği / temel / ana önayar / modüller / kişisel zevk / kitap teması / canlı önizleme) |
| `/hooks` | Yaşam döngüsü kanca yönetimi (aç-kapat / hazır ekleme / yeni oluşturma / tek tek düzenleme / deneme / iç-dış JSON ve betik düzenleme) |
| `/skills` | Yetenek yönetimi ve `/skill:<ad>` doğrudan çağrısı (röportaj yazımı, kitap çözümleme, web arama, hafif yapı denetimi, en iyi uygulamalar) |
| `/model` | 18 sağlayıcı önayarı + ana / alt ajan / yedek model üçlü yuva geçişi |
| `/thinking` | Akıl yürütme yoğunluğu (`off` / `minimal` / `low` / `medium` / `high` / `xhigh`) |
| `/think-clean` | Doğal düşünce zinciri geçmişini temizleme (`/think-clean [n] [--strip]`) |
| `/mode` | Üç yetki kademesi geçişi (salt okunur / sor / otonom) |
| `/agents` | Çalışan görsel alt ajanları görüntüleme ve yönetme |
| `/branch` | Geçmiş bir noktadan kayıpsız yeni hikâye dalı açma veya geri dönüp yeniden yazma |
| `/btw` | Mevcut bağlama dayanarak paralel yeni terminal açma |
| `/resume` | Geçmiş oturumu sürdürme |
| `/undo` | Bu oturumdaki değişiklikleri dosya kontrol noktalarına göre geri alma |
| `/compact` | Romanlara özel bağlam sıkıştırma |
| `/retry` | Son başarısız isteği yeniden deneme (`/retry -f` yedek modele geçer) |
| `/project` | Proje klasörünü değiştirme veya yeni oluşturma |
| `/setting` | Genel ayarlar (17 dilde arayüz, varsayılan yetki, düşünce zinciri görünümü, kısıtlama kaldırma anahtarı, harici editör vb.) |
| `/agent-prompt` | Harici ajana "yoop skill kur ve kullan" istemini tek tıkla üretip kopyalama |
| `/new` / `/help` / `/quit` | Yeni oturum / yardım / çıkış (`Ctrl+Q` veya boş girişte `Ctrl+D` de çalışır; `Ctrl+C` tamamen kopyalamaya ayrılmıştır) |

</details>

<details>
<summary><b>🔌 Yerleşik 18 Model Sağlayıcı ve Ağ Geçidi Önayarları</b></summary>

`DeepSeek` · `MiMo (API/Subscription)` · `MiniMax (API/Subscription)` · `GLM Zhipu (API/Subscription)` · `Alibaba Bailian (CN/Intl/Subscription)` · `Kimi (CN/Intl/Subscription)` · `StepFun` · `OpenRouter` · `SiliconFlow` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Plan)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Özel OpenAI/Anthropic/Gemini uyumlu uç nokta`

</details>

<details>
<summary><b>🌍 Desteklenen 17 Arayüz ve Ana Dil Düşünce Zinciri Dili</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Özelleştirme Belgeleri ve Mimari Kılavuzlar</b></summary>

- [Özelleştirme kılavuzu (istemler / modüller / yasaklı kelimeler / kısıtlama kaldırma uzantısı)](../../docs/customization.md)
- [Mimari ve geliştirme standartları (AGENTS.md)](../../AGENTS.md)
- [Harici ajanlar için Yoop Skill](../../external-skill/yoop/SKILL.md)
- [Değişiklik günlüğü (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 Lisans

Bu proje güncel [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`) lisansını kullanır:
- Bireysel yaratıcıların, açık kaynak topluluğunun ve uyumlu ticari kullanıcıların büyük çoğunluğuna MIT ile aynı ücretsiz kullanım, değiştirme, dağıtım ve ticari kullanım özgürlüğünü tanır;
- "Kamusal bilgiyi model eğitimi için toplayıp halka asimetrik kilit/ayrıcalıklı erişim uygulayan AI kurumlarına" karşı tüm hakları açıkça saklı tutar.

---

<div align="center">

**Yoop roman yazma rahatlığınızı ve akışınızı geri kazandırdıysa bir ⭐ Star bırakmayı unutmayın!**

*Yarn Loop'unuzu başlatın.*

</div>

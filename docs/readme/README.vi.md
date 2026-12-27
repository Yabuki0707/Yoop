<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — Bắt đầu Yarn Loop của bạn" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <b>Tiếng Việt</b> ·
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
  <a href="README.tr.md">Türkçe</a>
</p>

<br/>

[![Bản phát hành](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=PHI%C3%8AN%20B%E1%BA%A2N)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=KI%E1%BB%82M%20TRA%20CI)](https://github.com/Yabuki0707/Yoop/actions)
[![Giấy phép](https://img.shields.io/badge/GI%E1%BA%A4Y%20PH%C3%89P-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Nền tảng Pi](https://img.shields.io/badge/%C4%90%E1%BB%98NG%20C%C6%A0-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Ngôn ngữ](https://img.shields.io/badge/NG%C3%94N%20NG%E1%BB%AE-17-6366F1?style=for-the-badge)](#b%E1%BA%A3y-v%C5%A9-kh%C3%AD-th%E1%BB%B1c-chi%E1%BA%BFn)

<br/>

[![⚡ Cài đặt một dòng](https://img.shields.io/badge/%E2%9A%A1_C%C3%A0i_%C4%91%E1%BA%B7t_m%E1%BB%99t_d%C3%B2ng-F59E0B?style=for-the-badge&logoColor=black)](#-cài-đặt-một-dòng)
[![🔥 Vì sao làm Yoop](https://img.shields.io/badge/%F0%9F%94%A5_V%C3%AC_sao_l%C3%A0m_Yoop-18181B?style=for-the-badge)](#-vì-sao-làm-yoop)
[![🧱 Prompt 6 lớp](https://img.shields.io/badge/%F0%9F%A7%B1_Prompt_6_l%E1%BB%9Bp-18181B?style=for-the-badge)](#1-prompt-kiểu-lego-6-lớp-nạp-nóng-prompt)
[![🧠 Chuỗi tư duy bản ngữ](https://img.shields.io/badge/%F0%9F%A7%A0_Chu%E1%BB%97i_t%C6%B0_duy_b%E1%BA%A3n_ng%E1%BB%AF-18181B?style=for-the-badge)](#2-chuỗi-tư-duy-bản-ngữ--think-clean-bảo-vệ-sự-trong-sáng-của-ngôn-ngữ-mẹ-đẻ)
[![🪝 Hooks](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks-18181B?style=for-the-badge)](#3-hooks-vòng-đời-tất-định-hooks)
[![📦 Release v1.0.4](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.0.4-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4)

<br/>

> **Agent viết lách độc lập trên terminal dành cho người sáng tác tự do.**
> **Không quy trình phê duyệt quan liêu, không nhồi thiết lập ăn mòn ngữ cảnh, không kiểm duyệt cắt xén hay rao giảng đạo đức — giúp bạn không cần mài giũa bút lực mười năm vẫn có thể biến ý tưởng và giấc mơ trong đầu thành tác phẩm xuất sắc nhất.**

</div>

---

## 🔥 Vì sao làm Yoop?

Sau khi viết hàng trăm nghìn chữ tiểu thuyết bằng AI, bạn sẽ nhận ra gần như mọi công cụ trên thị trường đều rơi vào hai ngõ cụt:

| Khía cạnh | Trang viết AI thương mại (nhà máy đồ ăn nhanh) | Pipeline tiểu thuyết mã nguồn mở nặng nề (quy trình phê duyệt OA) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **Quy trình sáng tác** | Áp hàng trăm khuôn "ba chương vàng", nhả hàng loạt văn bản công nghiệp | Ép buộc "duyệt 9 giai đoạn qua cửa, chưa duyệt không được nhảy bước" | **Không ép quy trình**: tự lắp ghép linh hoạt theo thể loại và dung lượng |
| **Thiết lập & ngữ cảnh** | Hộp đen cắt xén nội bộ, viết dài là mất trí nhớ | Chưa viết chữ nào đã bắt dựng worldbook/hồ sơ nhân vật/CSDL trạng thái, **mọt thiết lập ăn sạch ngữ cảnh** | **Tác giả làm chủ câu chuyện**, chỉ phát triển thiết lập gọn nhẹ khi cần, nói không với tháp ngà |
| **Độ minh bạch của prompt** | Hoàn toàn hộp đen, không cho xem cả mô hình nền | Hàng nghìn chữ luật cứng hàn chết vào pipeline, cực khó sửa | **6 lớp JSON/MD kiểu Lego nạp nóng**, không giấu một chữ, xem trước thời gian thực |
| **Tự do sáng tác** | Kiểm duyệt gắt gao + động tí là từ chối và lên lớp | Trói chặt vào một host duy nhất cùng phụ thuộc nặng nề | **Hỗ trợ bật/tắt không kiểm duyệt & mở rộng phá giáp** (`/setting` + bật mô-đun theo nhu cầu), trả lại quyền sáng tác cho tác giả |
| **Văn phong & "chất người"** | Nặng mùi dịch máy và mùi AI | Nhồi từ cấm thẳng vào prompt khiến mô hình bí câu, sinh câu lỗi | **Chuỗi tư duy bản ngữ 17 ngôn ngữ + làm sạch `/think-clean`** + **quét từ cấm phân tầng sau khi viết** |
| **Mở & tùy biến (mod)** | Mã nguồn đóng, thu phí hai tầng (gói hội viên + xu) | Ký sinh vào host nặng nề, khó phát triển tiếp | **Mã nguồn mở (`MITNC-1.1`) + nhẹ nhàng trên engine Pi**, thuần TS dễ mod, có sẵn Skill ngoài để AI giúp bạn sửa luôn Yoop |

> [!IMPORTANT]
> **Yoop không dành cho "cỗ máy đẩy truyện tự động vô tri".**
> Niềm tin cốt lõi của chúng tôi chỉ có một câu: **Bảo vệ dòng chảy sáng tạo (flow) của tác giả — tức Yarn Loop giữa cảm hứng và câu chuyện.** Chúng tôi cung cấp những viên gạch vừa tay, nhưng tuyệt đối không dùng bất kỳ luật lệ cứng nhắc nào để trói buộc tự do sáng tác của bạn.

---

## ⚡ Cài đặt một dòng

> Yêu cầu trước: **Node.js >= 22.19** (kịch bản sẽ tự kiểm tra và tự cài engine Pi nền tảng `@earendil-works/pi-coding-agent`).

> Trình cài đặt (`install.ps1` / `install.sh`) và cài đặt lần chạy đầu sẽ tự động nhận diện ngôn ngữ hệ thống trong 17 ngôn ngữ tích hợp sẵn (mặc định quay về `zh-CN` nếu không khớp).

### Windows (Khuyên dùng · Một dòng PowerShell, không cần quyền quản trị)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (Một dòng lệnh)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### Không quen dòng lệnh? Tải thẳng gói nén Release

Truy cập [**Releases v1.0.4**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.0.4) tải `yoop-v1.0.4.zip`, giải nén rồi nhấp đúp vào **`双击安装-Windows.cmd`** bên trong để hoàn tất cài đặt.

### Dành cho lập trình viên / Mod mã nguồn

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## Bảy vũ khí thực chiến

### 1. Prompt kiểu Lego 6 lớp nạp nóng (`/prompt`)

Mọi quy tắc đều được tách thành các tệp JSON / Markdown độc lập, sửa xong có hiệu lực ngay mà không cần khởi động lại, và xem trước toàn bộ system prompt đã ghép bất cứ lúc nào:

```mermaid
flowchart LR
    L1["1. Định nghĩa danh tính<br/>identity.json<br/>(gồm công tắc phá giáp không kiểm duyệt / danh tính riêng cho subagent)"]
    L2["2. Nền tảng viết chuẩn<br/>craft-base.json<br/>(chỉ gắn khi cần, preset tự do không gò bó)"]
    L3["3. Preset phong cách chính<br/>Chống văn mẫu / Giảm sến văn nghệ / Gọn gàng tự do..."]
    L4["4. Khối mô-đun bật tắt<br/>Chuỗi tư duy bản ngữ / Chất người / Phá giáp / Từ cấm / Đa bản thảo"]
    L5["5. Gu cá nhân toàn cục<br/>~/.yoop/prompts/taste.md"]
    L6["6. Thiết lập chủ đề từng truyện<br/><dự-án>/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **Tùy cơ ứng biến, lắp ráp theo nhu cầu**: bấm phím cách (Space) để bật/tắt mô-đun bất cứ lúc nào, hỗ trợ sửa kép bằng "trình soạn thảo trong terminal + trình soạn thảo ngoài".
- **Sáng tác không kiểm duyệt & mở rộng phá giáp**: tích hợp sẵn **công tắc phá giáp định nghĩa danh tính** (bật/tắt cổng mở rộng `identity.json` bằng một chạm trong `/setting`) cùng mô-đun sáng tác không kiểm duyệt độc lập (chọn trong `/prompt` khi cần), và chừa sẵn cổng mở rộng `subagent-identity.json` riêng cho subagent — phá bỏ những lời rao giảng đạo đức vô cớ và rào cản đề tài, giải phóng hoàn toàn trí tưởng tượng hư cấu của người trưởng thành.
- **Trò chuyện cũng biết chừng mực**: khi tán gẫu hằng ngày, nó đi theo nhịp của bạn — không ép quay lại công việc, không lên lớp, không kết bài như văn nghị luận.

---

### 2. Chuỗi tư duy bản ngữ + `/think-clean` bảo vệ sự trong sáng của ngôn ngữ mẹ đẻ

> [!TIP]
> **Sự thật thực chiến quan trọng nhất khi viết tiểu thuyết bằng AI**: AI viết ngôn ngữ nào thì **phải dùng chuỗi tư duy của ngôn ngữ đó**! Nếu mô hình suy nghĩ bằng tiếng Anh rồi mới nhả ra tiếng bản địa, bản chất chỉ là dịch máy thô cứng — đầy mùi dịch, đặc sệt mùi AI và câu cú lủng củng.

Yoop có lớp bảo hiểm kép độc quyền:
1. **Mô-đun chỉ định ngôn ngữ mẹ đẻ cho chuỗi tư duy**: hỗ trợ **17 ngôn ngữ** (Trung giản thể / Trung phồn thể / Nhật / Anh / Hàn / Tây Tạng / Mông Cổ / Duy Ngô Nhĩ...), yêu cầu mô hình dùng đúng ngôn ngữ mẹ đẻ ngay từ giai đoạn suy luận để cân chỉnh cảm thức ngôn từ, nhịp điệu và lời thoại.
2. **Làm sạch chuỗi tư duy gốc `/think-clean`**: sau vài lượt viết liên tiếp, phần suy luận cũ lộn xộn sẽ âm thầm kéo tụt "chất người" ở các đoạn sau. `/think-clean` (hỗ trợ `/think-clean [n]` làm sạch `n` lượt gần nhất, `/think-clean --strip` xóa trắng, và tự động làm sạch sau mỗi lượt viết) sẽ quét sạch rác suy luận mà **không làm đứt mạch hội thoại**, đồng thời khóa chặt ngôn ngữ mẹ đẻ của bạn — **giữ cho ngôn ngữ mẹ đẻ thuần khiết, không để nửa câu mùi dịch lộn xộn làm bẩn chương kế tiếp**.

---

### 3. Hooks vòng đời tất định (`/hooks`)

Mọi việc máy móc hãy giao cho kịch bản tất định 0 token, đừng chiếm bộ não của mô hình. Mặc định tất cả đều tắt; trong `/hooks` bạn có thể thêm theo nhu cầu, bật/tắt bằng phím cách, chạy thử gỡ lỗi, hỗ trợ sửa kép `hooks.json` và tệp `.mjs` trong terminal hoặc trình soạn thảo ngoài:

- **Báo cáo số chữ & nhịp điệu sau khi viết** (`post_write` · nhắc AI): không xả rác với mọi tệp `.md`, mà nhắc AI **tự đánh giá xem thứ vừa viết có phải chính văn không** (bỏ qua dàn ý / thiết lập / hồ sơ nhân vật); chỉ khi là chính văn mới gọi `text_stats` để báo số chữ ròng theo quy tắc Fanqie cùng phân bố độ dài/phương sai/độ lệch chuẩn đoạn văn.
- **Kiểm tra nhanh lỗi dấu câu tiếng Trung** (`post_write` · nhắc AI): kịch bản thuần 0 token bắt dấu ngoặc kép/ngoặc đơn chưa đóng và dấu câu lặp liên tiếp; nếu không có lỗi thì im lặng hoàn toàn.
- **Nhắc nhở thay đổi Git chưa commit quá nhiều** (`turn_end` · **chỉ nhắc tác giả, tuyệt đối không làm phiền AI**): chỉ khi vượt ngưỡng (mặc định ≥3 tệp hoặc ≥80 dòng, tùy chỉnh được) mới nhẹ nhàng nhắc bạn gom commit rõ ràng, **tuyệt đối không tự ý auto-commit tạo bãi rác Git**.
- **Âm báo / thông báo desktop khi viết xong** (`turn_end`): tự báo khi bạn treo máy chờ chương dài hoặc chờ subagent viết cạnh tranh.

---

### 4. Quét từ cấm phân tầng sau khi viết & kiểm tra số chữ/nhịp theo quy tắc Fanqie

- **Từ cấm phân tầng sau khi viết**: không nhồi hàng trăm từ cấm thẳng vào prompt khiến mô hình bí từ sinh câu ngô nghê, mà quét tự động sau khi viết theo 3 mức **Cấm tuyệt đối / Cấm lặp (≥2) / Cấm tần suất cao**, hỗ trợ 3 chế độ Không / Nhắc / Trả về viết lại, và cho phép gắn nhanh bộ từ cấm mẫu chống mùi AI / thói quen lặp từ.
- **Công cụ `text_stats` tích hợp sẵn**: đếm số chữ ròng theo quy tắc webnovel Fanqie, đồng thời xuất cực trị độ dài đoạn, độ dài trung bình, phương sai, độ lệch chuẩn và bảng tần suất theo khoảng — nhìn phát biết ngay chỗ nào là "đoạn văn gạch đặc" hay "câu vụn quá đà".

---

### 5. Song song bảo vệ dòng chảy & hàng rào an toàn

- **Rẽ nhánh câu chuyện & song song hai terminal**: `/branch` rẽ nhánh không mất dữ liệu từ bất kỳ mốc lịch sử nào sang phiên mới; `/btw` mở ngay terminal thứ hai để tra thiết lập hoặc sửa chương khác song song; mỗi phiên có một ID duy nhất, hai Agent ở hai cửa sổ có thể nhắn tin cho nhau qua `send_message`.
- **Subagent cạnh tranh bản thảo trực quan**: Agent chính chuẩn bị sẵn ngữ cảnh và danh sách tệp bắt buộc đọc, rồi phái subagent chạy song song xuất 2–4 phiên bản ứng viên để bạn chọn; ba khe mô hình (chính / subagent / dự phòng thử lại) cấu hình độc lập.
- **Sửa bản thảo không lo âu**: `@tên-tệp` gợi ý tham chiếu mờ trong dự án, **xem trước Diff xanh-đỏ theo từng dòng** ngay phía trên ô nhập liệu, ba mức quyền (chỉ đọc / hỏi trước / tự chủ), `/undo` hoàn tác theo điểm kiểm tra cấp tệp, và **khóa dấu vân tay tệp kiểu oh-my-pi** (sau khi bạn sửa tay, AI tuyệt đối không ghi đè vô ý).

---

### 6. Các kỹ năng tích hợp dùng ngay (`/skills`)

Tuân thủ nguyên tắc tiết lộ tiệm tiến (progressive disclosure), không phụ thuộc bên ngoài, chỉ kích hoạt khi cần và không giành vai:

- **Thực hành tốt nhất với Yoop (`yoop-best-practices`)**: giúp bạn tự dựng quy trình viết riêng — tiền đề cốt lõi là chỉ dựa vào Skill sẽ không thể xóa sạch mùi AI của mô hình; phân biệt ba chế độ **đồng lái / tự động hoàn toàn / học việc** tùy sức mô hình đang dùng, độ chặt lỏng của ràng buộc prompt, nhắc rà lại tài liệu bằng mắt người để tránh bãi rác, tách biệt cảm hứng linh động của webnovel với thiết lập cố định, và khuyến khích **quay gacha nhiều bản thảo** giống mô hình khuếch tán (diffusion).
- **Viết kiểu phỏng vấn (`oil-write`)**: chuyển thể từ [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write) (MIT), không tự bịa quan điểm hay tình tiết thay tác giả — mỗi lượt hỏi xoáy 1–2 câu then chốt, ghi nhận nguyên văn khi cần (bài ngắn làm gọn trong hội thoại không ép tạo tệp), chốt trục chính và dàn ý trước, những chỗ bổ sung khoảng trống để tác giả diễn đạt lại rồi mới thành văn; hỗ trợ cả **phi hư cấu** (bài quan điểm / hướng dẫn / tổng kết / bài dài) lẫn **phỏng vấn câu chuyện/chương gọn nhẹ**, đồng thời phối hợp `web-search` để đối chiếu dữ kiện gốc.
- **Phân tích / bóc tách sách (`book-deconstruction`)**: như một bạn đọc sành sỏi kiêm biên tập viên cùng bạn lật sách — đoạn ngắn bóc tách thẳng trong hội thoại, không ép tạo tệp phủ bụi; chọn ống kính theo loại sách (khung sườn chung / cảm thức ngôn từ & chất người + trích lát nguyên văn + đo nhịp thở bằng `text_stats` / truyện dài kỳ thương mại / cú lật truyện ngắn); chỉ với truyện dài mới bật `split-chapters.mjs` không phụ thuộc để quét mục lục và ghi chú theo đợt, tổng hợp không cần quét lại cả cuốn.
- **Tìm kiếm web (`web-search`)**: ưu tiên Tavily, dự phòng bằng DeepSeek Search API (thiếu Key sẽ tự nhắc cấu hình, không bịa kết quả).
- **Kiểm tra cấu trúc gọn nhẹ (`novel-structure-audit`)**: tác giả làm chủ câu chuyện, từ chối tháp ngà nhồi thiết lập vô tội vạ; chỉ kích hoạt khi bạn chủ động yêu cầu rà soát thiết lập / phục bút / tính nhất quán.

---

### 7. Mã nguồn mở, gọn nhẹ, cực dễ mod & phối hợp Agent ngoài

- **Kiến trúc TypeScript thuần 3 tầng rõ ràng** (`core → agent → ui`, 0 thư viện phụ thuộc runtime bên thứ ba, kiểm tra cưỡng bức bằng script: mỗi tệp ≤380 dòng và không có `any`), chạy trên engine Pi gọn nhẹ, hoàn toàn không hộp đen.
- **Hỗ trợ chế độ đường ống không tương tác (`-p` / `--print` / `--json`)**, đi kèm Skill chuẩn cho Agent bên ngoài ([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)); gõ `/agent-prompt` trong terminal để sao chép ngay đoạn prompt giúp Claude Code và các Agent ngoài tự cài, gọi dùng, hoặc thậm chí mod luôn Yoop cho bạn.

---

## 📋 Danh mục chi tiết (nhấn để mở rộng)

<details>
<summary><b>⌨️ Tra cứu nhanh toàn bộ lệnh gạch chéo (19 lệnh cốt lõi)</b></summary>

| Lệnh | Mô tả |
|---|---|
| `/prompt` | Điều phối prompt 6 lớp (danh tính / danh tính subagent / nền tảng / preset chính / mô-đun / gu cá nhân / chủ đề từng truyện / xem trước thời gian thực) |
| `/hooks` | Quản lý hook vòng đời (bật tắt / thêm mẫu sẵn / tạo mới / sửa từng mục / chạy thử / sửa kép JSON & script trong-ngoài) |
| `/skills` | Quản lý kỹ năng & gọi trực tiếp bằng `/skill:<tên>` (tích hợp viết kiểu phỏng vấn, bóc tách sách, tìm kiếm web, kiểm tra cấu trúc nhẹ, thực hành tốt nhất) |
| `/model` | Quản lý preset 18 nhà cung cấp + chuyển đổi 3 khe: mô hình chính / subagent / dự phòng |
| `/thinking` | Điều chỉnh cường độ suy luận (off / minimal / low / medium / high / xhigh) |
| `/think-clean` | Làm sạch chuỗi tư duy gốc trong lịch sử (`/think-clean [n] [--strip]`) |
| `/mode` | Chuyển đổi 3 mức quyền (chỉ đọc / hỏi trước / tự chủ) |
| `/agents` | Xem và quản lý các subagent đang chạy trực quan |
| `/branch` | Rẽ nhánh không mất dữ liệu sang mạch truyện mới từ mốc lịch sử hoặc quay lui viết lại |
| `/btw` | Mở terminal mới dựa trên ngữ cảnh hiện tại để làm việc song song |
| `/resume` | Khôi phục phiên làm việc cũ |
| `/undo` | Hoàn tác thay đổi trong phiên này theo điểm kiểm tra cấp tệp |
| `/compact` | Nén ngữ cảnh chuyên biệt cho tiểu thuyết |
| `/retry` | Thử lại yêu cầu lỗi gần nhất (`/retry -f` chuyển sang mô hình dự phòng) |
| `/project` | Chuyển đổi hoặc tạo mới thư mục dự án tiểu thuyết |
| `/setting` | Cài đặt toàn cục (giao diện 17 ngôn ngữ, quyền mặc định, cách mở rộng chuỗi tư duy, công tắc phá giáp, trình soạn thảo ngoài...) |
| `/agent-prompt` | Tạo và sao chép một chạm prompt "bảo Agent ngoài cài và dùng yoop skill" |
| `/new` / `/help` / `/quit` | Phiên mới / Trợ giúp / Thoát (cũng hỗ trợ `Ctrl+Q` hoặc `Ctrl+D` khi ô nhập trống; `Ctrl+C` được giải phóng hoàn toàn cho sao chép) |

</details>

<details>
<summary><b>🔌 Preset tích hợp sẵn cho 18 nhà cung cấp mô hình & gateway</b></summary>

`DeepSeek` · `MiMo (API/Đăng ký)` · `MiniMax (API/Đăng ký)` · `GLM Zhipu (API/Đăng ký)` · `Alibaba Bailian (Nội địa/Quốc tế/Đăng ký)` · `Kimi (Nội địa/Quốc tế/Đăng ký)` · `StepFun (阶跃星辰)` · `OpenRouter` · `SiliconFlow (硅基流动)` · `OpenCode Go / Zen` · `Tencent Hunyuan` · `Gemini API` · `Volcengine Ark (API/Gói)` · `Ollama` · `LM Studio` · `Magpie AI Gateway` · `CCSwitch AI Gateway` · `Endpoint tùy chỉnh tương thích OpenAI/Anthropic/Gemini`

</details>

<details>
<summary><b>🌍 17 ngôn ngữ giao diện & chuỗi tư duy bản ngữ được hỗ trợ</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་སྐད (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 Tài liệu tùy biến & hướng dẫn kiến trúc bổ sung</b></summary>

- [Hướng dẫn tùy biến (prompt / mô-đun / từ cấm / mở rộng phá giáp)](../../docs/customization.md)
- [Kiến trúc & quy chuẩn phát triển (AGENTS.md)](../../AGENTS.md)
- [Yoop Skill dành cho Agent bên ngoài](../../external-skill/yoop/SKILL.md)
- [Nhật ký thay đổi (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 Giấy phép

Dự án này sử dụng phiên bản mới nhất [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE) (`SPDX-License-Identifier: LicenseRef-MITNC-1.1`):
- Với đại đa số tác giả cá nhân, cộng đồng mã nguồn mở và người dùng thương mại hợp pháp, bạn có đầy đủ quyền tự do sử dụng, chỉnh sửa, phân phối và thương mại hóa tương đương giấy phép MIT;
- Bảo lưu rõ ràng mọi quyền đối với "các thực thể AI thu thập tri thức công cộng để huấn luyện mô hình nhưng lại áp đặt phong tỏa bất đối xứng / khóa đặc quyền đối với công chúng".

---

<div align="center">

**Nếu Yoop giúp bạn tìm lại sự mượt tay và dòng chảy khi viết tiểu thuyết, hãy tặng một ⭐ Star nhé!**

*Bắt đầu Yarn Loop của bạn.*

</div>

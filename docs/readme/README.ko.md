<div align="center">

<img src="../../docs/assets/banner.svg" alt="Yoop — 당신의 Yarn Loop를 시작하세요" width="100%" />

<p align="center">
  <a href="../../README.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.en.md">English</a> ·
  <a href="README.vi.md">Tiếng Việt</a> ·
  <a href="README.es.md">Español</a> ·
  <a href="README.ru.md">Русский</a> ·
  <b>한국어</b> ·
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

[![Release](https://img.shields.io/github/v/release/Yabuki0707/Yoop?style=for-the-badge&color=F59E0B&label=RELEASE)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)
[![CI](https://img.shields.io/github/actions/workflow/status/Yabuki0707/Yoop/ci.yml?style=for-the-badge&label=CI%20VERIFY)](https://github.com/Yabuki0707/Yoop/actions)
[![License](https://img.shields.io/badge/LICENSE-MITNC--1.1-111827?style=for-the-badge&labelColor=1F2937)](../../LICENSE)
[![Node](https://img.shields.io/badge/NODE-%3E%3D22.19-22C55E?style=for-the-badge&logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-STRICT-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](../../tsconfig.json)
[![Powered by Pi](https://img.shields.io/badge/ENGINE-Pi%20SDK-F97316?style=for-the-badge)](https://github.com/Yabuki0707/Yoop)
[![Languages](https://img.shields.io/badge/LANGUAGES-17-6366F1?style=for-the-badge)](#%EC%8B%A4%EC%A0%84%EC%97%90%EC%84%9C-%ED%86%B5%ED%95%98%EB%8A%94-7%EA%B0%80%EC%A7%80-%ED%95%B5%EC%8B%AC-%EC%97%AD%EB%9F%89)

<br/>

[![⚡ 원클릭 설치](https://img.shields.io/badge/%E2%9A%A1_%EC%9B%90%ED%81%B4%EB%A6%AD_%EC%84%A4%EC%B9%98-F59E0B?style=for-the-badge&logoColor=black)](#-%EC%9B%90%ED%81%B4%EB%A6%AD-%EC%84%A4%EC%B9%98)
[![🔥 왜 Yoop인가](https://img.shields.io/badge/%F0%9F%94%A5_%EC%99%9C_Yoop%EC%9D%B8%EA%B0%80-18181B?style=for-the-badge)](#-%EC%99%9C-yoop%EC%9D%B8%EA%B0%80)
[![🧱 6계층 프롬프트](https://img.shields.io/badge/%F0%9F%A7%B1_6%EA%B3%84%EC%B8%B5_%ED%94%84%EB%A1%AC%ED%94%84%ED%8A%B8-18181B?style=for-the-badge)](#1-6%EA%B3%84%EC%B8%B5-%EB%A0%88%EA%B3%A0%EC%8B%9D-%ED%95%AB%EB%A6%AC%EB%A1%9C%EB%93%9C-%ED%94%84%EB%A1%AC%ED%94%84%ED%8A%B8-prompt)
[![🧠 모국어 사고 사슬](https://img.shields.io/badge/%F0%9F%A7%A0_%EB%AA%A8%EA%B5%AD%EC%96%B4_%EC%82%AC%EA%B3%A0_%EC%82%AC%EC%8A%AC-18181B?style=for-the-badge)](#2-%EB%AA%A8%EA%B5%AD%EC%96%B4-%EC%82%AC%EA%B3%A0-%EC%82%AC%EC%8A%AC--think-clean--%EB%AA%A8%EA%B5%AD%EC%96%B4%EC%9D%98-%EC%88%9C%EA%B2%B0-%EC%88%98%ED%98%B8)
[![🪝 Hooks 훅](https://img.shields.io/badge/%F0%9F%AA%9D_Hooks_%ED%9B%85-18181B?style=for-the-badge)](#3-%EA%B2%B0%EC%A0%95%EB%A1%A0%EC%A0%81-%EC%83%9D%EB%AA%85%EC%A3%BC%EA%B8%B0-%ED%9B%85-hooks)
[![📦 Release v1.1.1](https://img.shields.io/badge/%F0%9F%93%A6_Release_v1.1.1-DC2626?style=for-the-badge)](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)

<br/>

> **자유로운 창작자를 위한 독립형 터미널 글쓰기 에이전트.**
> **관료적인 결재 절차도, 컨텍스트를 갉아먹는 설정 좀벌레도, 무검열을 거세한 도덕적 설교도 없습니다 — 10년 동안 문장력을 갈아 넣지 않아도 머릿속의 꿈과 아이디어를 최고의 작품으로 다듬을 수 있습니다.**

</div>

---

## 🔥 왜 Yoop인가?

AI로 소설을 수십만 자 써 보면, 시중 도구 대부분이 두 가지 막다른 길에 빠져 있다는 걸 깨닫게 됩니다:

| 항목 | 상용 AI 글쓰기 사이트 (레토르트 템플릿 공장) | 무거운 오픈소스 소설 파이프라인 (OA 결재 절차) | **Yoop (YarnLoop)** |
|---|---|---|---|
| **창작 흐름** | 수백 가지 "황금 3화" 템플릿을 씌워 기성품 문장을 대량 생산 | "9단계 게이트 승인, 미승인 시 다음 단계 이동 금지"를 강제 | **강제 절차 제로**: 장르와 분량에 맞게 자유롭게 조립 |
| **설정과 컨텍스트** | 서버 내부 블랙박스 절단, 장편에서는 기억 상실 | 본문을 쓰기도 전에 세계관 바이블/캐릭터 계약/상태 DB부터 강요, **설정 좀벌레가 컨텍스트를 다 먹음** | **이야기의 주인은 작가**: 필요할 때 가벼운 설정만 키우고 상아탑을 거부 |
| **프롬프트 투명성** | 완전한 블랙박스, 기반 모델조차 숨김 | 수천 자의 경직된 규칙을 파이프라인에 용접해 수정이 극도로 어려움 | **6계층 레고식 JSON/MD 핫리로딩**, 한 글자도 숨기지 않고 실시간 미리보기 |
| **창작 자유도** | 엄격한 검열 + 툭하면 설교하며 작성 거부 | 단일 호스트와 무거운 의존성에 묶임 | **무검열·리미터 해제 확장 스위치 지원** (`/setting` + 모듈 선택 활성화), 창작권을 작가에게 반환 |
| **문체와 ‘사람 냄새’** | 짙은 번역투와 기계적인 AI 티 | 금지어를 프롬프트에 억지로 밀어 넣어 비문을 양산 | **17개 언어 모국어 사고 사슬 + `/think-clean` 정화** + **작성 후 계층형 금지어 스캔** |
| **개방성과 커스텀** | 클로즈드 소스 이중 과금(구독료 + 코인) | 무거운 호스트에 기생해 2차 개발이 어려움 | **오픈소스(MITNC-1.1) + 경량 Pi 엔진 기반**, 순수 TS로 수정이 쉽고 외부 Skill로 AI가 직접 Yoop을 개조 가능 |

> [!IMPORTANT]
> **Yoop은 "아무 생각 없이 돌리는 전자동 소설 공장"을 위한 도구가 아닙니다.**
> 우리의 핵심 신념은 단 한 문장입니다. **창작자의 몰입(Flow) — 즉 영감과 이야기의 Yarn Loop를 지키는 것.** 손에 잘 익는 블록은 제공하지만, 경직된 규칙으로 당신의 창작 자유를 묶지는 않습니다.

---

## ⚡ 원클릭 설치

> 사전 요구 사항: **Node.js >= 22.19** (스크립트가 자동 감지하며 기반 Pi 엔진 `@earendil-works/pi-coding-agent`도 자동 설치합니다).
>
> 설치 스크립트(`install.ps1` / `install.sh`)와 첫 실행 설정은 시스템 언어를 자동 감지해 내장 17개 언어에 맞춰 적용합니다(미지원 시 `zh-CN` 폴백).

### Windows (권장 · PowerShell 한 줄로 끝, 관리자 권한 불필요)

```powershell
irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
```

### macOS / Linux (한 줄로 끝)

```bash
curl -fsSL https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.sh | bash
```

### 명령줄이 낯설다면? Release 압축 파일을 직접 받으세요

[**Releases v1.1.1**](https://github.com/Yabuki0707/Yoop/releases/tag/v1.1.1)에서 `yoop-v1.1.1.zip`을 받아 압축을 푼 뒤, 안에 있는 **`双击安装-Windows.cmd`**(Windows 원클릭 설치 스크립트)를 더블클릭하면 설치가 끝납니다.

### 개발자 / 소스 코드 직접 설치

```bash
git clone https://github.com/Yabuki0707/Yoop.git
cd Yoop
npm install -g @earendil-works/pi-coding-agent
npm install && npm run build && npm link
yoop
```

---

## 실전에서 통하는 7가지 핵심 역량

### 1. 6계층 레고식 핫리로드 프롬프트 (`/prompt`)

모든 규칙을 독립적인 JSON / Markdown 파일로 분리했습니다. 수정하는 즉시 재시작 없이 반영되며, 최종 조합된 시스템 프롬프트를 언제든 한 번에 미리 볼 수 있습니다:

```mermaid
flowchart LR
    L1["1. 정체성 정의<br/>identity.json<br/>(무검열 해제 스위치 / 서브에이전트 독립 정체성 포함)"]
    L2["2. 표준 집필 베이스<br/>craft-base.json<br/>(필요 시에만 마운트, 자유 프리셋 미간섭)"]
    L3["3. 메인 스타일 프리셋<br/>상투어 방지 / 과잉 문학체 제거 / 심플 자유..."]
    L4["4. 토글식 모듈 블록<br/>모국어 사고 사슬 / 사람 냄새 / 해제 / 금지어 / 멀티 경쟁 초고"]
    L5["5. 전역 개인 취향<br/>~/.yoop/prompts/taste.md"]
    L6["6. 작품별 테마 설정<br/>&lt;프로젝트&gt;/.yoop/theme.md"]

    L1 --> L2 --> L3 --> L4 --> L5 --> L6
```

- **상황에 맞춘 유연한 조립**: 스페이스바로 모듈을 언제든 켜고 끄며, ‘터미널 내장 편집기 + 외부 편집기’ 이중 편집 모드를 지원합니다.
- **무검열 창작과 리미터 해제 확장**: 내장 **정체성 정의 리미터 해제 스위치**(`/setting`에서 `identity.json` 확장 인터페이스 원클릭 전환)와 독립된 무검열 창작 모듈(`/prompt`에서 선택 활성화)을 제공하며, 서브에이전트 전용 `subagent-identity.json` 확장 슬롯도 따로 마련해 엉뚱한 도덕 설교와 장르 족쇄를 걷어내고 성인의 픽션 상상력을 완전히 해방합니다.
- **가벼운 잡담의 선도 지킬 줄 아는 센스**: 일상 대화에서는 당신의 호흡을 따라가며, 억지로 작업으로 끌어오거나 설교하거나 논설문식 결말을 붙이지 않습니다.

---

### 2. 모국어 사고 사슬 + `/think-clean` — ‘모국어의 순결’ 수호

> [!TIP]
> **헤비 AI 소설 집필의 가장 중요한 실전 진실**: AI가 모국어 소설을 쓰려면 **반드시 모국어로 사고 사슬을 돌려야 합니다!** 영어로 생각한 뒤 결과만 번역해 내뱉으면 본질적으로 뻣뻣한 기계번역이 되어 번역투와 AI 티가 폭발하고 문장이 엉망이 됩니다.

Yoop은 독자적인 이중 안전장치를 갖췄습니다:
1. **사고 사슬 모국어 지정 모듈**: **17개 언어**(간체/번체/일본어/영어/한국어/티베트어/몽골어/위구르어 등)를 지원해, 생각 단계부터 해당 모국어로 어감·리듬·대사를 다듬도록 지시합니다.
2. **`/think-clean` 네이티브 사고 사슬 정화**: 여러 턴을 연달아 쓰다 보면 지저분해진 과거 추론 기록이 뒤 장의 ‘사람 냄새’를 은근히 깎아먹습니다. `/think-clean`(최근 n턴을 정리하는 `/think-clean [n]`, 전체 비우기 `--strip`, 매 턴 작성 후 자동 블로킹 정화 지원)은 **대화 맥락을 깨뜨리지 않고** 불필요한 추론 컨텍스트만 씻어 내며 모국어를 엄격히 고정해 **모국어의 순결을 지켜 다음 화에 번역투 반 줄도 스며들지 않게 합니다**.

---

### 3. 결정론적 생명주기 훅 (`/hooks`)

기계적인 일은 토큰 0개짜리 결정론적 스크립트에 맡기고, 모델의 머리를 아끼세요. 기본값은 모두 꺼져 있으며 `/hooks`에서 필요에 따라 추가, 스페이스바 켜기/끄기, 테스트 실행·디버깅, `hooks.json` 및 `.mjs` 스크립트의 터미널/외부 편집을 할 수 있습니다:

- **작성 후 본문 글자 수 및 리듬 보고** (`post_write` · AI에 알림): 모든 `.md` 파일에 무작정 알림을 도배하지 않고, AI가 **방금 쓴 파일이 본문인지 스스로 판단**(개요/설정/인물 카드는 건너뜀)한 뒤 본문일 때만 `text_stats`를 호출해 판체(Fanqie) 규칙 기준으로 순 글자 수와 문단 길이 표준편차 분포를 보고합니다.
- **중국어 문장부호 오류 경량 점검** (`post_write` · AI에 알림): 순수 스크립트·제로 토큰으로 닫히지 않은 따옴표/괄호와 연속 중복 부호를 잡아내며, 이상이 없으면 완전히 조용합니다.
- **Git 과다 미커밋 변경 알림** (`turn_end` · **작가에게만 알림, AI 방해 금지**): 변경량이 임계치(기본 ≥3 파일 또는 ≥80 줄, 사용자 지정 가능)를 넘었을 때만 부드럽게 커밋 메시지 정리를 권유하며, **절대 임의로 자동 commit해 Git 히스토리를 엉망으로 만들지 않습니다**.
- **집필 완료 알림음 / 데스크톱 알림** (`turn_end`): 긴 회차나 서브에이전트 경쟁 초고를 기다리며 자리를 비웠을 때 자동으로 알려 줍니다.

---

### 4. 작성 후 계층형 금지어 스캔 & 판체 규칙 글자 수·리듬 진단

- **작성 후 계층형 금지어**: 수백 개 금지어를 프롬프트에 억지로 밀어 넣어 모델이 어색한 문장을 토하게 만들지 않고, 작성 직후 **엄격 금지 / 반복 금지(≥2) / 고빈도 금지** 3단계로 자동 스캔합니다. 동작은 없음 / 경고 / 반려 후 재작성 중 선택 가능하며, 범용 AI 티·상투어 프리셋 팩을 원클릭으로 장착할 수 있습니다.
- **내장 `text_stats` 도구**: 판체(Fanqie) 웹소설 규칙으로 순 글자 수를 집계하고, 동시에 문단 최댓값·최솟값·평균·분산·표준편차와 구간별 빈도표를 출력해 ‘벽돌 같은 긴 문단’인지 ‘지나치게 잘게 쪼개진 문장’인지 한눈에 보여 줍니다.

---

### 5. 몰입을 지키는 병렬 작업과 안전 가드

- **스토리 분기와 듀얼 터미널 병렬**: `/branch`로 과거 어느 시점에서나 손실 없이 새 세션으로 분기하고, `/btw`로 두 번째 터미널을 바로 띄워 설정을 확인하거나 다른 화를 병렬 수정할 수 있습니다. 세션마다 고유 ID가 부여되어 두 창의 에이전트가 `send_message`로 서로 대화할 수 있습니다.
- **시각화 서브에이전트 경쟁 초고**: 메인 에이전트가 컨텍스트와 필독 파일 목록을 정리한 뒤 서브에이전트를 병렬 파견해 2~4개의 후보 초고를 뽑아 비교 선택할 수 있으며, 메인 / 서브에이전트 / 폴백 재시도 모델 슬롯을 각각 독립 설정할 수 있습니다.
- **퇴고 스트레스 제로**: `@파일명` 프로젝트 내 퍼지 참조 자동 완성, 입력창 바로 위에 고정되는 **빨강/초록 줄 단위 Diff 미리보기**, 3단계 권한(읽기 전용 / 확인 / 자율), `/undo` 파일 단위 체크포인트 되돌리기, **oh-my-pi 스타일 파일 지문 잠금**(직접 손댄 원고를 AI가 무시하고 덮어쓰지 않음).

---

### 6. 바로 쓰는 내장 스킬 (`/skills`)

점진적 공개·외부 의존성 제로 원칙을 따르며, 필요할 때만 조용히 작동합니다:

- **Yoop 모범 사례 (`yoop-best-practices`)**: 나만의 집필 워크플로우를 설계해 줍니다. Skill 하나만으로는 모델의 AI 티를 지울 수 없다는 전제 아래, 보유 모델에 따른 **부조종사 / 전자동 / 견습** 3가지 모드, 제약 강도 조절, 문서를 직접 눈으로 확인해 오염을 막는 습관, 웹소설의 유연한 영감과 고정 설정의 구분, 확산 모델 같은 멀티 버전 **가챠(뽑기)** 전략을 제안합니다.
- **인터뷰식 글쓰기 (`oil-write`)**: [`oil-oil/oil-write`](https://github.com/oil-oil/oil-write)(MIT)를 기반으로 각색했습니다. 작가 대신 의견이나 전개를 지어내지 않고 매 턴 1~2개의 핵심 질문으로 파고들며, 필요시 원문 답변을 기록(단편은 대화 안에서 끝내고 불필요한 파일을 만들지 않음)하고 뼈대와 개요를 먼저 세운 뒤 빈칸은 작가가 직접 말로 채워 완성합니다. **논픽션**(칼럼/튜토리얼/회고/장문 포스트)과 **가벼운 이야기·회차 인터뷰**를 모두 지원하며 `web-search`와 연동해 1차 자료를 검증합니다.
- **작품 해부·분석 (`book-deconstruction`)**: 눈 밝은 독자 친구 겸 편집자처럼 나란히 책을 넘겨 보는 경험. 짧은 발췌는 대화에서 곧바로 파헤치고 먼지 쌓일 파일을 억지로 만들지 않습니다. 책 성격에 맞는 렌즈(범용 뼈대 / 어감과 사람 냄새 + 원문 발췌 + `text_stats` 호흡 정량화 / 상업 연재 / 단편 반전)를 고르며, 장편일 때만 무의존 `split-chapters.mjs`로 인덱스와 분할 노트를 활용해 요약 시 전권을 다시 읽지 않습니다.
- **웹 검색 (`web-search`)**: Tavily 우선, DeepSeek Search API 폴백(키가 없으면 설정을 안내하고 결과를 지어내지 않습니다).
- **경량 구조 점검 (`novel-structure-audit`)**: 이야기의 주인은 작가이며 무의미한 설정 상아탑 쌓기를 거부합니다. 설정·복선·연속성 점검을 직접 요청할 때만 작동합니다.

---

### 7. 오픈소스 · 경량 · 쉬운 커스텀 & 외부 에이전트 협업

- **순수 TypeScript 기반의 깔끔한 3계층 구조**(`core → agent → ui`, 런타임 서드파티 의존성 제로, 스크립트로 파일당 ≤380줄 및 `any` 제로 강제 검증). 가벼운 Pi 엔진 위에 올라가 블랙박스가 전혀 없습니다.
- **비대화형 파이프 모드(`-p` / `--print` / `--json`) 지원** 및 외부 에이전트용 표준 Skill([`external-skill/yoop`](../../external-skill/yoop/SKILL.md)) 동봉. 터미널에서 `/agent-prompt`를 입력해 프롬프트를 복사하면 Claude Code 등 외부 에이전트가 Yoop을 직접 설치·호출하거나 커스텀까지 도와줄 수 있습니다.

---

## 📋 상세 목록 (클릭하여 펼치기)

<details>
<summary><b>⌨️ 전체 슬래시 명령어 빠른 참고 (핵심 20개)</b></summary>

| 명령어 | 설명 |
|---|---|
| `/prompt` | 6계층 프롬프트 구성 (정체성 / 서브에이전트 정체성 / 베이스 / 메인 프리셋 / 모듈 / 개인 취향 / 작품 테마 / 실시간 미리보기) |
| `/hooks` | 생명주기 훅 관리 (켜기·끄기 / 프리셋 추가 / 새로 만들기 / 항목별 수정 / 테스트 실행 / JSON 및 스크립트 내·외부 편집) |
| `/skills` | 스킬 관리 및 `/skill:<이름>` 직접 호출 (인터뷰 글쓰기, 작품 분석, 웹 검색, 경량 구조 점검, 모범 사례 내장) |
| `/model` | 18개 모델 제공사 프리셋 관리 + 메인 / 서브에이전트 / 폴백 3슬롯 전환 |
| `/thinking` | 추론 사고 강도 조절 (`off` / `minimal` / `low` / `medium` / `high` / `xhigh`) |
| `/think-clean` | 과거 네이티브 사고 사슬 정화 (`/think-clean [n] [--strip]`) |
| `/mode` | 3단계 권한 전환 (읽기 전용 / 확인 / 자율) |
| `/agents` | 실행 중인 시각화 서브에이전트 조회 및 관리 |
| `/branch` | 기록 노드에서 손실 없이 새 스토리라인으로 분기하거나 되돌아가 재작성 |
| `/btw` | 현재 컨텍스트를 바탕으로 새 터미널을 띄워 병렬 작업 |
| `/resume` | 이전 세션 복원 |
| `/undo` | 파일 체크포인트 기준으로 이 세션의 변경 사항 되돌리기 |
| `/compact` | 소설 전용 컨텍스트 압축 |
| `/retry` | 마지막 실패 요청 재시도 (`/retry -f`로 폴백 모델 전환 재시도) |
| `/project` | 소설 프로젝트 디렉터리 전환 또는 새로 만들기 |
| `/setting` | 전역 설정 (17개 언어 UI, 기본 권한, 사고 사슬 펼침 방식, 리미터 해제 스위치, 외부 편집기 등) |
| `/agent-prompt` | ‘외부 에이전트가 yoop skill을 설치하고 사용하도록 하는’ 프롬프트 원클릭 생성 및 복사 |
| `/new` / `/help` / `/quit` | 새 세션 / 도움말 / 종료 (`Ctrl+Q` 또는 빈 입력에서 `Ctrl+D` 지원, `Ctrl+C`는 복사 전용으로 완전 해방) |

</details>

<details>
<summary><b>🔌 내장 18개 모델 제공사 및 게이트웨이 프리셋</b></summary>

`DeepSeek` · `MiMo (API/구독)` · `MiniMax (API/구독)` · `GLM 즈푸 (API/구독)` · `알리바바 바이롄 (중국/글로벌/구독)` · `Kimi (중국/글로벌/구독)` · `StepFun` · `OpenRouter` · `SiliconFlow (실리콘플로우)` · `OpenCode Go / Zen` · `텐센트 훈위안` · `Gemini API` · `Volcengine Ark (API/플랜)` · `Ollama` · `LM Studio` · `Magpie AI 게이트웨이` · `CCSwitch AI 게이트웨이` · `사용자 지정 OpenAI/Anthropic/Gemini 호환 엔드포인트`

</details>

<details>
<summary><b>🌍 지원하는 17개 UI 및 사고 사슬 모국어</b></summary>

简体中文 (`zh-CN`) · 繁體中文 (`zh-TW`) · 日本語 (`ja`) · English (`en`) · Tiếng Việt (`vi`) · Español (`es`) · Русский (`ru`) · 한국어 (`ko`) · Bahasa Indonesia (`id`) · हिन्दी (`hi`) · བོད་ཡིག (`bo`) · Монгол (`mn`) · ئۇيغۇرچە (`ug`) · Français (`fr`) · ไทย (`th`) · Esperanto (`eo`) · Türkçe (`tr`)

</details>

<details>
<summary><b>📚 커스터마이징 문서 및 아키텍처 가이드</b></summary>

- [커스터마이징 가이드 (프롬프트 / 모듈 / 금지어 / 해제 확장)](../../docs/customization.md)
- [아키텍처 및 개발 규약 (AGENTS.md)](../../AGENTS.md)
- [외부 에이전트용 Yoop Skill](../../external-skill/yoop/SKILL.md)
- [변경 로그 (CHANGELOG.md)](../../CHANGELOG.md)

</details>

---

## 📄 라이선스

이 프로젝트는 최신 [**MIT + No Capture License (`MITNC-1.1`)**](../../LICENSE)(`SPDX-License-Identifier: LicenseRef-MITNC-1.1`)를 따릅니다:
- 대부분의 개인 창작자, 오픈소스 커뮤니티, 규정 준수 상업 이용자는 MIT와 동일하게 무료 사용·수정·배포·상업적 이용이 가능합니다.
- 다만 공공 지식을 수집해 모델을 학습시키면서도 대중에게는 비대칭적 폐쇄와 특권적 장벽을 적용하는 AI 주체에 대해서는 모든 권리를 명시적으로 유보합니다.

---

<div align="center">

**Yoop으로 소설 집필의 손맛과 몰입을 되찾으셨다면 ⭐ Star를 눌러 응원해 주세요!**

*당신의 Yarn Loop를 시작하세요.*

</div>

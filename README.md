# learn-language

노래 제목을 입력하면 YouTube 영상과 가사를 불러와 **스페인어·영어·일본어**를 학습할 수 있는 개인용 로컬 웹사이트입니다.

## 주요 기능

- **노래 검색**: 제목(+아티스트)으로 YouTube 후보를 검색하거나, YouTube URL을 직접 붙여넣어 곡을 엽니다.
- **가사 자동 조회**: [LRCLIB](https://lrclib.net) 공개 API에서 싱크 가사(LRC)를 찾아 최적 후보를 고릅니다. 후보를 바꾸거나 가사를 직접 붙여넣을 수도 있습니다.
- **싱크 재생**: 재생 중인 가사 줄 하이라이트·자동 스크롤, 줄 클릭으로 해당 시점 이동.
- **라인별 번역**: 각 가사 줄 아래에 한국어 번역 표시(숨기기 가능).
- **단어 클릭 사전**: 가사의 단어를 클릭하면 원형·읽기·품사·뜻·문맥 설명·예문을 보여주고 단어장에 저장합니다.
- **구간 반복·속도**: 현재 줄 반복, 이전/다음 줄 이동, 재생 속도(0.5x~1.25x) 조절.
- **블라인드 테스트**: 가사와 번역을 가리고 듣고 이해하는 셀프 테스트.
- **단어장·복습**: 저장한 단어를 언어별로 보고, 간격 반복(1→3→7→14일) 플립카드로 복습합니다.
- **UI 언어(i18n)**: 한국어·English·Español·日本語를 헤더의 선택기에서 바로 전환할 수 있습니다(브라우저 언어 자동 감지, 선택값 저장). 번역·단어 설명 콘텐츠는 현재 한국어로 생성됩니다.

## 요구 사항

- Node.js `>= 24` (개발 당시 Node 26 사용), pnpm
- [`yt-dlp`](https://github.com/yt-dlp/yt-dlp) — 제목 검색에 사용 (macOS: `brew install yt-dlp`). 없으면 YouTube URL 직접 입력만 가능합니다.
- LLM API 키 1개 — OpenAI, Google Gemini, Anthropic 중 하나

## 설치 및 실행

```bash
pnpm install
cp .env.example .env   # 사용할 LLM 제공자와 API 키 입력
pnpm dev               # 서버(8787) + Vite(5173) 동시 실행
```

브라우저에서 <http://localhost:5173> 을 엽니다.

### 프로덕션 빌드로 실행

```bash
pnpm build
pnpm start             # http://localhost:8787 (API + 빌드된 프론트를 함께 서빙)
```

## 환경 변수

| 변수 | 필수 | 설명 |
|---|---|---|
| `LLM_PROVIDER` | 예 | `openai` \| `gemini` \| `anthropic` |
| `LLM_MODEL` | 아니오 | 비우면 제공자별 기본 모델 사용 (`gpt-4o-mini`, `gemini-2.5-flash`, `claude-haiku-4-5`) |
| `LLM_BASE_URL` | 아니오 | OpenAI 호환 게이트웨이를 쓸 때의 base URL (예: `https://gateway.example/v1`). `LLM_PROVIDER=openai`일 때만 적용되며, `OPENAI_API_KEY`에 게이트웨이 키를 넣고 `LLM_MODEL`에 게이트웨이가 요구하는 모델 ID를 지정 |
| `OPENAI_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=openai`일 때 필요 |
| `GEMINI_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=gemini`일 때 필요 |
| `ANTHROPIC_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=anthropic`일 때 필요 |
| `YTDLP_BIN` | 아니오 | yt-dlp 실행 파일 경로 (기본 `yt-dlp`) |
| `PORT` | 아니오 | 서버 포트 (기본 `8787`) |
| `DATABASE_PATH` | 아니오 | SQLite 파일 경로 (기본 `data/app.db`) |

LLM 키가 없어도 검색·가사 조회·재생·단어장 목록은 동작하며, 번역과 단어 설명만 비활성화됩니다.

> 실제 LLM 연동은 OpenAI 호환 게이트웨이(Chat Completions 형식)로 검증했습니다. Gemini·Anthropic 어댑터는 단위 테스트로만 검증되어 있으니, 해당 제공자를 쓸 때는 먼저 테스트해 보세요.
>
> 서버는 `127.0.0.1`에만 바인딩되며 인증이 없습니다. 로컬 전용이므로 인터넷 등 외부에 노출하지 마세요. (macOS에서 개발·검증했습니다.)

## 가사 출처와 저작권

- 가사는 **LRCLIB 공개 API**로 조회하거나 사용자가 **직접 붙여넣은 텍스트**만 사용합니다.
- 가사를 스크래핑하거나 YouTube에서 자막·가사를 추출하지 않습니다.
- YouTube는 검색(`yt-dlp`)과 재생(YouTube IFrame Player API)에만 사용합니다.
- 가사 저작권은 원저작권자에게 있습니다. 개인 학습 용도로만 사용하세요.

## 테스트

```bash
pnpm test        # vitest 단위·API 테스트
pnpm typecheck   # TypeScript 타입 검사
pnpm build       # 프로덕션 빌드
```

## 프로젝트 구조

```
shared/     공용 타입과 순수 로직 (LRC 파서, 해시, 활성 줄, 반복 계산, 복습 스케줄)
server/     Hono 로컬 서버 (yt-dlp, LRCLIB, LLM 어댑터, SQLite 저장소, API 라우트)
web/        React + Vite 프론트엔드 (검색, 학습, 단어장 화면)
tests/      vitest 테스트
data/       SQLite 데이터 파일 (자동 생성, gitignore)
```

## 라이선스

[MIT License](LICENSE)

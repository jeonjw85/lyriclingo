# lyriclingo

노래 제목을 입력하면 YouTube 영상과 가사를 불러와 스페인어, 영어, 일본어를 학습할 수 있는 로컬 웹 앱이다.

## 주요 기능

- **노래 검색**: 제목과 아티스트로 YouTube 후보를 검색하거나 YouTube URL을 직접 붙여넣어 곡을 연다.
- **가사 자동 조회**: [LRCLIB](https://lrclib.net) 공개 API에서 싱크 가사(LRC)를 찾아 가장 잘 맞는 후보를 고른다. 다른 후보를 고르거나 가사를 직접 붙여넣을 수도 있다.
- **싱크 재생**: 재생 중인 가사 줄을 강조하고 자동으로 스크롤한다. 줄을 클릭하면 해당 시점으로 이동한다.
- **라인별 번역**: 각 가사 줄 아래에 한국어 번역을 보여주고, 필요하면 숨길 수 있다.
- **단어 클릭 사전**: 단어를 클릭하면 원형, 읽기, 품사, 뜻, 문맥 설명, 예문을 보여주고 단어장에 저장한다.
- **구간 반복과 속도**: 현재 줄 반복, 이전/다음 줄 이동, 재생 속도(0.5x~1.25x) 조절.
- **블라인드 테스트**: 가사와 번역을 가리고 듣고 이해하는 셀프 테스트.
- **단어장과 복습**: 저장한 단어를 언어별로 보고, 간격 반복(1일, 3일, 7일, 14일) 플립카드로 복습한다.
- **UI 언어**: 한국어, English, Español, 日本語를 헤더의 선택기에서 전환한다. 브라우저 언어를 자동으로 감지하고 선택값을 저장한다. 번역과 단어 설명 콘텐츠는 현재 한국어로 생성된다.

## 요구 사항

- Node.js 24 이상, pnpm
- [yt-dlp](https://github.com/yt-dlp/yt-dlp): 제목 검색에 사용한다. macOS에서는 `brew install yt-dlp`로 설치한다. 없으면 YouTube URL 직접 입력만 가능하다.
- LLM API 키 1개: OpenAI, Google Gemini, Anthropic 중 하나

## 설치 및 실행

```bash
pnpm install
cp .env.example .env   # 사용할 LLM 제공자와 API 키 입력
pnpm dev               # 서버(8787)와 Vite(5173) 동시 실행
```

브라우저에서 http://localhost:5173 을 연다.

### 프로덕션 빌드로 실행

```bash
pnpm build
pnpm start             # http://127.0.0.1:8787 (API와 빌드된 프론트를 함께 서빙)
```

## 환경 변수

| 변수 | 필수 | 설명 |
|---|---|---|
| `LLM_PROVIDER` | 예 | `openai`, `gemini`, `anthropic` 중 하나 |
| `LLM_MODEL` | 아니오 | 비우면 제공자별 기본 모델을 쓴다 (`gpt-4o-mini`, `gemini-2.5-flash`, `claude-haiku-4-5`) |
| `LLM_BASE_URL` | 아니오 | OpenAI 호환 게이트웨이를 쓸 때의 base URL (예: `https://gateway.example/v1`). `LLM_PROVIDER=openai`일 때만 적용된다. `OPENAI_API_KEY`에 게이트웨이 키를 넣고 `LLM_MODEL`에 게이트웨이가 요구하는 모델 ID를 지정한다. |
| `OPENAI_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=openai`일 때 필요 |
| `GEMINI_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=gemini`일 때 필요 |
| `ANTHROPIC_API_KEY` | 제공자에 따라 | `LLM_PROVIDER=anthropic`일 때 필요 |
| `YTDLP_BIN` | 아니오 | yt-dlp 실행 파일 경로 (기본 `yt-dlp`) |
| `PORT` | 아니오 | 서버 포트 (기본 `8787`) |
| `DATABASE_PATH` | 아니오 | SQLite 파일 경로 (기본 `data/app.db`) |

LLM 키가 없어도 검색, 가사 조회, 재생, 단어장 목록은 동작하고 번역과 단어 설명만 꺼진다.

## 주의 사항

- 실제 LLM 연동은 OpenAI 호환 게이트웨이(Chat Completions 형식)로 검증했다. Gemini와 Anthropic 어댑터는 단위 테스트로만 검증했으니 해당 제공자를 쓸 때는 먼저 확인한다.
- 서버는 `127.0.0.1`에만 바인딩되고 인증이 없다. 로컬 전용이므로 인터넷 같은 외부에 노출하지 않는다.
- macOS에서 개발하고 검증했다. Windows와 Linux에서는 확인하지 않았다.

## 가사 출처와 저작권

- 가사는 LRCLIB 공개 API로 조회하거나 사용자가 직접 붙여넣은 텍스트만 사용한다.
- 가사를 스크래핑하거나 YouTube에서 자막과 가사를 추출하지 않는다.
- YouTube는 검색(yt-dlp)과 재생(YouTube IFrame Player API)에만 사용한다.
- 가사 저작권은 원저작권자에게 있다. 개인 학습 용도로만 사용한다.

## 테스트

```bash
pnpm test        # vitest 단위 테스트와 API 테스트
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

## 만든 사람

- GitHub: [@jeonjw85](https://github.com/jeonjw85)
- 저장소: [jeonjw85/lyriclingo](https://github.com/jeonjw85/lyriclingo)
- 후원: [GitHub Sponsors](https://github.com/sponsors/jeonjw85)

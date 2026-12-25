# lyriclingo

[English](README.en.md)

노래 제목을 넣으면 유튜브 영상과 가사를 불러와 스페인어, 영어, 일본어를 공부하는 웹

## 주요 기능

- **노래 검색**: 제목과 아티스트로 유튜브 후보를 찾거나 유튜브 URL을 직접 붙여넣기
- **가사 자동 조회**: [LRCLIB](https://lrclib.net) 공개 API에서 싱크 가사(LRC)를 찾아 가장 잘 맞는 후보를 고르고, 다른 후보로 바꾸거나 가사를 직접 붙여넣을 수도 있음
- **싱크 재생**: 재생 중인 가사 줄 강조와 자동 스크롤, 줄을 클릭하면 해당 시점으로 이동
- **라인별 번역**: 가사 줄 아래에 UI 언어에 맞는 번역 표시, 필요하면 숨기기
- **단어 클릭 사전**: 단어를 클릭하면 원형, 읽기, 품사, 뜻, 문맥 설명, 예문을 보여주고 단어장에 저장
- **구간 반복과 속도**: 현재 줄 반복, 이전/다음 줄 이동, 재생 속도 0.5x~1.25x 조절
- **블라인드 테스트**: 가사와 번역을 가리고 듣고 이해하는 셀프 테스트
- **단어장과 복습**: 저장한 단어를 언어별로 보고, 간격 반복(1일, 3일, 7일, 14일) 플립카드로 복습
- **UI 언어**: 한국어, English, Español, 日本語를 헤더에서 전환하고 브라우저 언어를 자동 감지해 선택값을 저장하며, 번역과 단어 설명도 선택한 언어로 생성됨

## 요구 사항

- Node.js 24 이상, pnpm
- [yt-dlp](https://github.com/yt-dlp/yt-dlp): 제목 검색에 쓰고 macOS에서는 `brew install yt-dlp`로 설치하며, 없으면 유튜브 URL 직접 입력만 가능
- LLM API 키 1개: OpenAI, Google Gemini, Anthropic 중 하나

## 설치 및 실행

```bash
pnpm install
cp .env.example .env   # 사용할 LLM 제공자와 API 키 입력
pnpm dev               # 서버(8787)와 Vite(5173) 동시 실행
```

브라우저에서 http://localhost:5173 열기

### 프로덕션 빌드로 실행

```bash
pnpm build
pnpm start             # http://127.0.0.1:8787 (API와 빌드된 프론트를 함께 서빙)
```

## 환경 변수

<table>
  <thead>
    <tr>
      <th align="left">변수</th>
      <th align="left" width="110">필수</th>
      <th align="left">설명</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>LLM_PROVIDER</code></td>
      <td width="110">예</td>
      <td><code>openai</code>, <code>gemini</code>, <code>anthropic</code> 중 하나</td>
    </tr>
    <tr>
      <td><code>LLM_MODEL</code></td>
      <td width="110">아니오</td>
      <td>비우면 제공자별 기본 모델 사용 (<code>gpt-4o-mini</code>, <code>gemini-2.5-flash</code>, <code>claude-haiku-4-5</code>)</td>
    </tr>
    <tr>
      <td><code>LLM_BASE_URL</code></td>
      <td width="110">아니오</td>
      <td>OpenAI 호환 게이트웨이의 base URL (예: <code>https://gateway.example/v1</code>). <code>LLM_PROVIDER=openai</code>일 때만 적용. <code>OPENAI_API_KEY</code>에 게이트웨이 키, <code>LLM_MODEL</code>에 게이트웨이가 요구하는 모델 ID를 넣으면 됨</td>
    </tr>
    <tr>
      <td><code>OPENAI_API_KEY</code></td>
      <td width="110">제공자에 따라</td>
      <td><code>LLM_PROVIDER=openai</code>일 때 필요</td>
    </tr>
    <tr>
      <td><code>GEMINI_API_KEY</code></td>
      <td width="110">제공자에 따라</td>
      <td><code>LLM_PROVIDER=gemini</code>일 때 필요</td>
    </tr>
    <tr>
      <td><code>ANTHROPIC_API_KEY</code></td>
      <td width="110">제공자에 따라</td>
      <td><code>LLM_PROVIDER=anthropic</code>일 때 필요</td>
    </tr>
    <tr>
      <td><code>YTDLP_BIN</code></td>
      <td width="110">아니오</td>
      <td>yt-dlp 실행 파일 경로 (기본 <code>yt-dlp</code>)</td>
    </tr>
    <tr>
      <td><code>PORT</code></td>
      <td width="110">아니오</td>
      <td>서버 포트 (기본 <code>8787</code>)</td>
    </tr>
    <tr>
      <td><code>DATABASE_PATH</code></td>
      <td width="110">아니오</td>
      <td>SQLite 파일 경로 (기본 <code>data/app.db</code>)</td>
    </tr>
  </tbody>
</table>

LLM 키가 없어도 검색, 가사 조회, 재생, 단어장 목록은 동작하고 번역과 단어 설명만 꺼짐

## 주의 사항

- 실제 LLM 연동은 OpenAI 호환 게이트웨이(Chat Completions 형식)로만 검증했고 Gemini와 Anthropic 어댑터는 단위 테스트로만 확인했으니, 해당 제공자를 쓸 때는 먼저 테스트해 보길 권함
- 서버는 `127.0.0.1`에만 바인딩되고 인증이 없으니 인터넷 같은 외부에 노출하면 안 됨
- macOS에서 개발하고 검증했으며 Windows와 Linux에서는 확인하지 않음

## 가사 출처와 저작권

- 가사는 LRCLIB 공개 API로 조회하거나 사용자가 직접 붙여넣은 텍스트만 사용
- 가사 스크래핑이나 유튜브 자막, 가사 추출은 하지 않음
- 유튜브는 검색(yt-dlp)과 재생(YouTube IFrame Player API)에만 사용
- 가사 저작권은 원저작권자에게 있으니 개인 학습 용도로만 사용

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

MIT License ([LICENSE](LICENSE))

## 링크

- GitHub: [@jeonjw85](https://github.com/jeonjw85)
- 저장소: [jeonjw85/lyriclingo](https://github.com/jeonjw85/lyriclingo)
- 후원: [GitHub Sponsors](https://github.com/sponsors/jeonjw85)

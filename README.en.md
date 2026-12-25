# lyriclingo

[한국어](README.md)

A web app that loads a YouTube video and its lyrics from a song title, for studying Spanish, English and Japanese

## Features

- **Song search**: find YouTube candidates by title and artist, or paste a YouTube URL directly
- **Automatic lyrics**: look up synced lyrics (LRC) from the public [LRCLIB](https://lrclib.net) API and pick the best matching candidate. You can also switch to another candidate or paste lyrics yourself
- **Synced playback**: highlight and auto-scroll the current lyric line, click a line to jump to that point
- **Line-by-line translation**: show a translation in the selected UI language under each lyric line, hide it when needed
- **Clickable word dictionary**: click a word to see its base form, reading, part of speech, meaning, context explanation and example sentence, and save it to your vocabulary
- **Line repeat and speed**: repeat the current line, move to the previous or next line, playback speed from 0.5x to 1.25x
- **Blind test**: hide lyrics and translations to test listening comprehension
- **Vocabulary and review**: browse saved words by language and review them with spaced-repetition flashcards (1, 3, 7 and 14 days)
- **UI language**: switch between 한국어, English, Español and 日本語 from the header. Detects the browser language and remembers your choice. Translations and word explanations are generated in the selected language

## Requirements

- Node.js 24 or newer, pnpm
- [yt-dlp](https://github.com/yt-dlp/yt-dlp): used for title search. Install with `brew install yt-dlp` on macOS. Without it, only direct YouTube URLs work
- One LLM API key: OpenAI, Google Gemini or Anthropic

## Install and run

```bash
pnpm install
cp .env.example .env   # set your LLM provider and API key
pnpm dev               # runs the server (8787) and Vite (5173) together
```

Open http://localhost:5173 in a browser

### Run the production build

```bash
pnpm build
pnpm start             # http://127.0.0.1:8787 (serves the API and the built frontend)
```

## Environment variables

<table>
  <thead>
    <tr>
      <th align="left">Variable</th>
      <th align="left" width="110">Required</th>
      <th align="left">Description</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>LLM_PROVIDER</code></td>
      <td width="110">Yes</td>
      <td><code>openai</code>, <code>gemini</code> or <code>anthropic</code></td>
    </tr>
    <tr>
      <td><code>LLM_MODEL</code></td>
      <td width="110">No</td>
      <td>Uses the provider default when empty (<code>gpt-4o-mini</code>, <code>gemini-2.5-flash</code>, <code>claude-haiku-4-5</code>)</td>
    </tr>
    <tr>
      <td><code>LLM_BASE_URL</code></td>
      <td width="110">No</td>
      <td>Base URL of an OpenAI-compatible gateway (for example <code>https://gateway.example/v1</code>). Only used when <code>LLM_PROVIDER=openai</code>. Put the gateway key in <code>OPENAI_API_KEY</code> and the model ID the gateway expects in <code>LLM_MODEL</code></td>
    </tr>
    <tr>
      <td><code>OPENAI_API_KEY</code></td>
      <td width="110">Depends</td>
      <td>Needed when <code>LLM_PROVIDER=openai</code></td>
    </tr>
    <tr>
      <td><code>GEMINI_API_KEY</code></td>
      <td width="110">Depends</td>
      <td>Needed when <code>LLM_PROVIDER=gemini</code></td>
    </tr>
    <tr>
      <td><code>ANTHROPIC_API_KEY</code></td>
      <td width="110">Depends</td>
      <td>Needed when <code>LLM_PROVIDER=anthropic</code></td>
    </tr>
    <tr>
      <td><code>YTDLP_BIN</code></td>
      <td width="110">No</td>
      <td>Path to the yt-dlp executable (default <code>yt-dlp</code>)</td>
    </tr>
    <tr>
      <td><code>PORT</code></td>
      <td width="110">No</td>
      <td>Server port (default <code>8787</code>)</td>
    </tr>
    <tr>
      <td><code>DATABASE_PATH</code></td>
      <td width="110">No</td>
      <td>SQLite file path (default <code>data/app.db</code>)</td>
    </tr>
  </tbody>
</table>

Without an LLM key, search, lyrics lookup, playback and the vocabulary list still work; only translations and word explanations are turned off

## Notes

- Live LLM integration has been verified only with an OpenAI-compatible gateway (Chat Completions format). The Gemini and Anthropic adapters are covered by unit tests only, so test them first if you use those providers
- The server binds to `127.0.0.1` only and has no authentication. It is local-only, so do not expose it to the internet or other networks
- Developed and verified on macOS. Not tested on Windows or Linux

## Lyrics source and copyright

- Lyrics come only from the public LRCLIB API or text you paste yourself
- No lyrics scraping and no subtitle or lyric extraction from YouTube
- YouTube is used only for search (yt-dlp) and playback (YouTube IFrame Player API)
- Lyrics remain the property of their copyright holders. Use them for personal study only

## Tests

```bash
pnpm test        # vitest unit and API tests
pnpm typecheck   # TypeScript type check
pnpm build       # production build
```

## Project structure

```
shared/     shared types and pure logic (LRC parser, hashing, active line, repeat math, review schedule)
server/     Hono local server (yt-dlp, LRCLIB, LLM adapters, SQLite store, API routes)
web/        React + Vite frontend (search, study, vocabulary screens)
tests/      vitest tests
data/       SQLite data files (created automatically, gitignored)
```

## License

MIT License ([LICENSE](LICENSE))

## Links

- GitHub: [@jeonjw85](https://github.com/jeonjw85)
- Repository: [jeonjw85/lyriclingo](https://github.com/jeonjw85/lyriclingo)
- Sponsor: [GitHub Sponsors](https://github.com/sponsors/jeonjw85)

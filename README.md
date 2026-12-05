# Explica Fácil

**Paste a hard document — or snap a photo of it — and get it explained in plain language.**

🌐 **Live demo:** https://explica-facil.onrender.com

Millions of people receive contracts, utility bills, government letters, court notices and medical leaflets they can't fully understand. Explica Fácil uses [Grok](https://x.ai/api) to turn them into four simple sections:

1. **In short** — what the document is and why you got it
2. **Important values and dates** — amounts and deadlines
3. **What you need to do** — concrete next steps
4. **Watch out** — penalties, fine print and scam warning signs

It answers in Portuguese, English or Spanish, works with text or photos (Grok vision), and runs with **zero dependencies** — just Node.js.

<!-- Add a demo GIF here: ![demo](docs/demo.gif) -->

## Quick start

Requires Node.js 18+ and an xAI API key from [console.x.ai](https://console.x.ai).

```bash
git clone https://github.com/flavioau96/explica-facil.git
cd explica-facil
cp .env.example .env        # then put your XAI_API_KEY in .env
npm start
```

Open http://localhost:3000.

## Deploy (free)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/flavioau96/explica-facil)

On [Render](https://render.com): **New → Blueprint**, pick this repo (it reads `render.yaml`), then set `XAI_API_KEY` in the service environment.



## Configuration

| Variable       | Default               | Description                                   |
|----------------|-----------------------|-----------------------------------------------|
| `XAI_API_KEY`  | —                     | Your xAI API key (required)                   |
| `GROK_MODEL`   | `grok-4`              | Any model listed in your xAI console          |
| `XAI_BASE_URL` | `https://api.x.ai/v1` | API base URL                                  |
| `PORT`         | `3000`                | HTTP port                                     |
| `RATE_LIMIT_PER_HOUR` | `20`           | Max explanations per IP per hour              |

## How it works

- `server.js` — a tiny Node HTTP server. `POST /api/explain` sends the text and/or image to the Grok **Responses API** with a system prompt tuned for plain language and safety (no invented facts, recommends free legal/medical help when needed).
- `public/` — a single accessible page (large type, dark mode). Photos are resized in the browser before upload.

The API key stays on the server and is never sent to the browser.

## Privacy

Documents are sent to the xAI API to be explained and are not stored by this app. Don't upload passwords or card numbers.

## Roadmap

- [ ] PDF upload
- [ ] Read the explanation aloud (text-to-speech) for people who can't read well
- [ ] WhatsApp bot version
- [ ] More languages

Contributions are welcome — open an issue or a pull request.

## Disclaimer

Explica Fácil is not a lawyer or a doctor. For serious legal or medical matters, look for free professional help (in Brazil: Defensoria Pública, Procon, SUS).

## License

[MIT](LICENSE)

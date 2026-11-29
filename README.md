<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# SmartStudy AI

SmartStudy AI generates study notes, flashcards, quizzes, topic explanations, and visual learning diagrams with Gemini. Gemini requests are made by the server; the API key is not sent to the browser.

## Run Locally

**Prerequisites:** Node.js and npm

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env` in the project root.
3. Set `GEMINI_API_KEY` in `.env` to your own Gemini API key.
4. Start the server and Vite development app with `npm run dev`.

Open the local URL printed by the server, normally `http://localhost:3000`. Keep `.env` local; it is excluded by `.gitignore`. `.env.example` is safe to commit and intentionally contains no API key.

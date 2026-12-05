# AI Kitchen Designer & Material Planner

Customer wizard (details → layout → style → materials → labour → budget → AI design → review → submit/WhatsApp) plus an admin dashboard.
Stack: Node.js 18+, Express, SQLite (better-sqlite3), vanilla JS front end, Google Gemini image generation.

## Run
```
npm install
cp .env.example .env      # then edit .env (API key + admin password)
npm start                 # http://localhost:3000   admin: /admin.html
npm run test-ai           # checks your Gemini key/model from the command line
npm test                  # backend end-to-end test using a mock Gemini server
npm run test:ui           # customer wizard test (step 1 -> submit) in jsdom, mock Gemini
```

## API key safety
* The key lives only in `.env` on the server. The browser never sees it; all AI calls go through `POST /api/generate`.
* If a key was ever pasted into a chat, email or screenshot, treat it as leaked: delete it in Google Cloud / AI Studio and create a new one.
* Restrict the key to the Generative Language / Vertex AI API and set a spending/quota cap in Google Cloud.
* Built-in protection: per-visitor limit (GEN_PER_IP_HOUR) and a daily global cap (GEN_DAILY_CAP).

## Gemini models
Default order: `gemini-3.1-flash-image` → `gemini-3-pro-image` → `gemini-2.5-flash-image` (names from Google's current docs). Override with `GEMINI_MODELS`.
Keys starting `AQ.` are Vertex AI express-mode keys and are called through `aiplatform.googleapis.com`; `AIza…` keys use `generativelanguage.googleapis.com`. Use Admin → AI → "Test AI connection" to confirm.

## Admin (/admin.html)
Edit materials, brands, colours, sizes, prices, units, availability, product images, categories, labour rates, layouts, styles, GST/transport/other-charge %, WhatsApp/phone. View enquiries (selections, images, notes), set status, download requirements (.txt), export all leads as CSV (opens in Excel). Prices apply instantly; no code changes.

## Pricing
All seeded prices are SAMPLE values, not market rates. Quantities are auto-estimated from room size and layout (customers/admin can override). The total is recomputed on the server at submission from the admin's prices, using the same `public/calc.js` as the browser.

## Deploy
Needs a Node host with a persistent disk for `DATA_DIR` (Render, Railway, a VPS…). Put it behind HTTPS (required for secure admin cookies), set `TRUST_PROXY=true` and `PUBLIC_URL`.
Back up `DATA_DIR` (kitchen.db, uploads/, generated/).

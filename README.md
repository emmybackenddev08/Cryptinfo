# CryptInfo Backend

CryptInfo is a JavaScript ESM API for Solana ecosystem market data and its provenance. It retrieves market information from CoinGecko, stores timestamped snapshots in MongoDB, fingerprints data and original research with SHA-256, and can register those fingerprints on Solana Devnet.

The backend is built with Node.js, Express, MongoDB/Mongoose, and CoinGecko. The project uses `.js` ES modules and keeps its source directories at the project root.

## What the backend provides

- **Market data:** general market listings, Solana ecosystem listings, and token details from CoinGecko.
- **Market analytics:** totals and top movers computed from stored snapshots, plus comparisons with a previous comparable snapshot.
- **Snapshot history:** create, list, and retrieve saved market snapshots with the original source and retrieval time.
- **Data verification:** recompute a submitted snapshot’s SHA-256 fingerprint and compare it with the saved one. The verification endpoint also queries Devnet for the saved Memo transaction.
- **Media feed:** combine market context, linked crypto news, CoinGecko guides, CoinGecko Insights, and original CryptInfo commentary.
- **Research attribution:** publish original commentary with its author, source links, copyright notice, and licence. Its fingerprint covers the content and attribution fields; the editor can register that fingerprint on Devnet.
- **API foundations:** centralized error responses, input validation, Helmet security headers, CORS configuration, request limits, and a short-lived CoinGecko cache.

## Problems CryptInfo addresses and solutions

The timestamped snapshot problem below is one part of CryptInfo's purpose. The product also aims to make Solana market information easier to explore, clarify source and timing context, and provide attribution and integrity evidence for published research.

### Market information is spread across pages and services

**Problem:** Someone researching a Solana ecosystem asset may need to move between price pages, token details, analytics, news, and commentary to understand the market context.

**Solution:** CryptInfo brings CoinGecko market listings, token information, snapshot-based analytics, and related media into one Solana-focused dashboard and API. Summaries describe the results returned for the requested page; they are not a complete measure of every asset in the ecosystem.

### Sources and timing can be unclear

**Problem:** A price or headline is harder to assess when readers cannot tell where it came from or when it was retrieved or published.

**Solution:** Market snapshots record CoinGecko as the source and include the retrieval time. The media feed links to original publishers and displays author, publisher, and publication-time details where supplied. CoinGecko Insights are labeled as provider insights rather than attributed to a named analyst.

### Research needs clear creator attribution

**Problem:** Readers may not know who wrote analysis, what sources it used, or what copyright and licence terms apply.

**Solution:** CryptInfo commentary supports author details, source links, copyright notices, and licence information. CryptInfo fingerprints submitted commentary and can register that fingerprint on Devnet, allowing readers to check whether the recorded version matches the registered fingerprint. This does not prevent copying or prove that the analysis is correct.

### Historical snapshots can change after capture

Cryptocurrency prices move constantly. If someone later asks, “What market data did CryptInfo show at that time, and has that saved record changed since?”, a current price page cannot answer the question. A database record can be useful evidence, but by itself it is controlled by the same service that stores it; an edit or an accidental change may not be obvious to someone reviewing it later.

### Solution: timestamped snapshots with a public integrity check

CryptInfo lets a user create a snapshot of CoinGecko's Solana ecosystem market response. It records the source and retrieval time, saves the full market data in MongoDB, and calculates a SHA-256 fingerprint from the snapshot. When registered, CryptInfo writes the snapshot ID and fingerprint to a Solana Devnet transaction. It does not put the full market data on the blockchain.

Later, CryptInfo can load the saved snapshot, calculate its fingerprint again, and compare it with the original fingerprint and the blockchain registration. If the saved content changed after registration, its fingerprint should no longer match. Because the fingerprint is also registered on a public ledger, a reviewer can compare the record with an anchor outside CryptInfo's database.

For example, if a snapshot recorded SOL at a particular price and someone later edits that saved price, verification should report a mismatch. This helps check the integrity and provenance of a historical record; it does not continuously track or prevent market price fluctuations.

### Verification limits

**What this proves:** that the data being checked matches the fingerprint registered for that snapshot, and that the fingerprint had been included in a Solana transaction by the transaction's block time.

**What this does not prove:** that CoinGecko's original response was accurate, that the data was not manipulated before CryptInfo fingerprinted it, or who made a later change or why. A mismatch is a reason to investigate, not proof of a database intrusion or motive. CryptInfo currently uses Devnet for this workflow; Mainnet registration is not enabled.

## Requirements and setup

Use Node.js 20 or newer. In PowerShell:

```powershell
npm.cmd install
```

If you do not already have a `.env`, create one from the example:

```powershell
Copy-Item .env.example .env
```

Fill in the required values in `.env`. Keep this file private and out of version control. Do not send API keys or wallet secret keys in Postman requests to CoinGecko or in messages.

| Variable | Purpose |
|---|---|
| `PORT` | API port. Defaults to `3000`. |
| `ATLAS_URI` | MongoDB Atlas connection string. |
| `COINGECKO_API_URL` | CoinGecko API base URL. The regular API host serves the existing market endpoints; News and Insights require the Pro host and an Analyst plan or higher. |
| `COINGECKO_API_KEY` | CoinGecko API key. The API service chooses the Demo or Pro key header from the configured host. |
| `CORS_ORIGIN` | Comma-separated browser origins allowed to call the API. Defaults to `http://localhost:5173`. |
| `SOLANA_SECRET_KEY` | Private Devnet keypair (JSON array or Base58 64-byte secret) used by the backend to sign Memo transactions. Never commit or expose it. |
| `SOLANA_AUTHORITY_ADDRESS` | Public address derived from `SOLANA_SECRET_KEY`; the backend verifies they match before signing and during public verification. |
| `SOLANA_RPC_URL` | Solana Devnet RPC URL. Defaults to `https://api.devnet.solana.com`. |
| `MEDIA_EDITOR_API_KEY` | Private key required to publish original CryptInfo commentary. It must contain at least 32 bytes. |

Before registering records, create a Devnet keypair (for example with `node generateWallet.js`, which writes `~/.config/solana/cryptinfo-devnet-keypair.json` outside the project folder), fund its public address with Devnet SOL, and configure `SOLANA_SECRET_KEY` and `SOLANA_AUTHORITY_ADDRESS` in `.env`. Keep `SOLANA_SECRET_KEY` private on the server; client-side Phantom wallet signing is planned as a future enhancement.

Start the API with:

```powershell
npm.cmd run dev
```

The server connects to MongoDB before it accepts requests. To start it without file watching, use `npm.cmd start`.

## Why CryptInfo needs CoinGecko Analyst API access

### Product case

CryptInfo's goal is to help people understand both the market data and the information surrounding it, then inspect where that information came from. A price-only dashboard can show that a Solana ecosystem asset moved; it cannot give the user an attributed article or provider insight that may explain the event. The media feature brings those pieces together in one feed and keeps the origin and publication time visible.

Analyst API access is needed to complete and demonstrate that product flow with CoinGecko's own media data:

1. CryptInfo retrieves Solana market figures from `/coins/markets` and places the market context beside the related media.
2. It calls `/news` to find Solana-related reporting and educational guides, with the publisher, author, publication time, and original article link where supplied.
3. It calls `/insights` to include CoinGecko's own related insight summaries. These are labeled as provider insights; they are not presented as a named human analyst's work.
4. CryptInfo editors can publish separate original commentary with author attribution, citations, copyright, and licence fields. CryptInfo fingerprints that content and can register the fingerprint on Solana Devnet so later users can check whether the recorded text changed.

This integration lets a reviewer see why a price metric, a linked media item, and a piece of attributed commentary belong together in a cryptocurrency intelligence product. It also demonstrates actual use of CoinGecko's structured News and Insights endpoints while preserving publisher attribution and linking readers to the original articles. Access to those endpoints is therefore a direct product dependency for the complete media experience, not a request for more price calls or a code-library feature.

### Frontend design reference

The [RWA Analytics recipe you shared](https://faint-thicket-5vqq.here.now/recipes/rwa-analytics/index.html) is a visual and presentation reference for CryptInfo's frontend. Its information-dense dashboard approach informs how CryptInfo groups market context, media, research, and data provenance so a visitor can scan the product and find sources easily.

CryptInfo's dashboard applies that presentation approach to the features that are part of this project: Solana ecosystem market data, sourced news and articles, attributed commentary, and verifiable market snapshots. The recipe is not a request to add real-world asset analytics. CryptInfo does not currently implement RWA token comparisons or call an RWA API endpoint.

### What the API access unlocks

The existing CoinGecko market endpoints and the media endpoints are separate API capabilities. CryptInfo gets prices, market capitalization, volume, and token details through the existing market endpoints. The media feed also calls CoinGecko's `/news` and `/insights` endpoints:

- `/news` supplies crypto news and guides. Records include metadata such as the headline, original publisher URL, image, author, publication time, content type, source name, and related CoinGecko coin IDs. It provides links and metadata rather than the full article text. [CoinGecko News API reference](https://docs.coingecko.com/reference/news)
- `/insights` supplies CoinGecko-published insight titles, descriptions, related coin IDs, and timestamps. Its response does not include a named analyst byline. CryptInfo keeps these provider insights separate from its own authored commentary. [CoinGecko Insights API reference](https://docs.coingecko.com/reference/insights)

CoinGecko makes News and Insights available on the Analyst plan and higher. A key that successfully retrieves regular market data may still be rejected for media because the base market endpoints and the media endpoints have different access requirements. This access rule comes from CoinGecko, not from an Express or JavaScript dependency. The current media service calls these provider paths:

| Provider request used by CryptInfo | What CryptInfo uses it for | Access |
|---|---|---|
| `/coins/markets` | Market context and top Solana ecosystem assets | Existing market API access |
| `/news?coin_id=solana&type=news` | Solana-related headlines and publisher links | Analyst plan or higher |
| `/news?coin_id=solana&type=guides` | Solana-related educational guides/articles | Analyst plan or higher |
| `/insights?coin_id=solana` | Provider-published insight summaries | Analyst plan or higher |

The request sends `coin_id=solana` so the provider can filter by CoinGecko’s asset ID. The service makes separate News calls for news and guides because CoinGecko exposes them as different `type` values. A Demo key can still retrieve the market endpoint, while the News and Insights requests can be rejected because they are separate plan-gated API capabilities. For those media endpoints, configure the Pro API base URL and a matching Pro key:

```env
COINGECKO_API_URL=https://pro-api.coingecko.com/api/v3
COINGECKO_API_KEY=your_matching_pro_key
```

The plan requirement comes from CoinGecko’s [News product details](https://www.coingecko.com/en/api/news). The plan name is CoinGecko’s API access tier; it does not mean that the API has verified a human analyst.

If the configured key or plan cannot access a provider media endpoint, `/api/media/solana` still returns market context and CryptInfo-authored commentary. The affected `news`, `articles`, or `providerInsights` section has `status: "unavailable"`, an explanatory error, and an empty `items` array. This lets the rest of the feed remain usable.

## API endpoints

All routes below are prefixed with `/api`.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Check that the API is responding. |
| `GET` | `/markets?currency=usd&page=1&perPage=25` | Get a general CoinGecko market page. |
| `GET` | `/markets/solana?currency=usd&page=1&perPage=25` | Get a Solana ecosystem market page. |
| `GET` | `/tokens/:coinGeckoId?currency=usd` | Get CoinGecko token information and market fields. The path uses CoinGecko’s coin ID, such as `solana`. |
| `GET` | `/analytics/solana?currency=usd&page=1&perPage=25` | Summarize saved snapshots with matching currency and page settings. |
| `GET` | `/media/solana?currency=usd&page=1&perPage=10` | Return Solana market context, crypto news, guides, original commentary, and provider insights. Media pagination is 1–20. |
| `GET` | `/media/commentary?limit=10&coinId=solana` | List original CryptInfo commentary. `limit` is 1–50; `coinId` is optional. |
| `POST` | `/media/commentary` | Publish original commentary. Requires `x-media-editor-key`. |
| `GET` | `/media/commentary/:id` | Retrieve a commentary item and its fingerprint/registration metadata. |
| `POST` | `/media/commentary/:id/register` | Sign and submit the commentary fingerprint Memo transaction on Solana Devnet using the server's configured Devnet keypair. |
| `POST` | `/media/commentary/:id/verify` | Recompute the submitted commentary fingerprint and check its Devnet Memo transaction. |
| `POST` | `/snapshots/solana` | Fetch fresh Solana ecosystem market data, save a snapshot, and return its SHA-256 fingerprint. |
| `GET` | `/snapshots/solana?limit=10` | List recent snapshot metadata. Limit is 1–50. |
| `GET` | `/snapshots/:id` | Retrieve a complete snapshot, including market data, for inspection or verification. |
| `POST` | `/snapshots/:id/verify` | Recompute the submitted snapshot fingerprint and check the Devnet Memo transaction. |
| `POST` | `/snapshots/:id/register` | Sign and submit the snapshot fingerprint Memo transaction on Solana Devnet using the server's configured Devnet keypair. |
| `POST` | `/verification/transaction` | Publicly verify a snapshot or commentary record by its Devnet transaction signature. Checks the transaction, configured Devnet authority, memo fingerprint, and matching MongoDB record. |

### Dashboard coverage

The browser dashboard uses the API features directly: the Markets selector switches between global and Solana listings, selecting an asset loads `/tokens/:coinGeckoId`, and Snapshot trends reads analytics from saved MongoDB records. The research desk loads original commentary, offers publication with the editor key entered for that request, and lets a visitor recompute a commentary fingerprint or register it on Devnet. The Verification page checks a saved snapshot or verifies a public transaction signature. A commentary fingerprint only establishes that the checked text and attribution match the recorded fingerprint; it does not establish that the analysis is correct.

Market endpoints accept `currency`, `page`, and `perPage`; `perPage` is limited to 250. Snapshot creation accepts optional `attribution` fields: `creator`, `copyrightNotice`, and `license`. When provided, those fields are included in the fingerprint.

**Example: Solana ecosystem markets.** `GET /api/markets/solana?currency=usd&page=1&perPage=25` returns `200 OK` with CoinGecko as the source, the retrieval timestamp, and 25 market records.

![Postman: GET /api/markets/solana returning 200 OK with 25 CoinGecko records](images/solana-markets-response.jpg)

### Public verification by transaction signature

Send `POST /api/verification/transaction` with `{ "signature": "<Devnet transaction signature>" }`. This endpoint does not require an account. It fetches the finalized Devnet transaction, checks that it succeeded and was signed by CryptInfo's configured Devnet authority, parses the `cryptinfo:v1:<id>:<fingerprint>` (or `cryptinfo:v1:commentary-<id>:<fingerprint>`) memo, finds the corresponding MongoDB snapshot or commentary record, and recomputes its fingerprint.

Responses use `status: "verified"` when the transaction is authentic and the saved record's recomputed fingerprint matches the on-chain fingerprint; `status: "not_verified"` when the transaction, signer, memo, or fingerprint does not match; and `status: "unable_to_verify"` when the transaction or saved record is not currently available. The chain stores the record ID and fingerprint, not the full market data or commentary body, so the full integrity comparison requires the matching record to remain available in MongoDB.

## Media feed contents and attribution

`GET /api/media/solana` groups its response into:

- `marketContext`: totals and top assets for the first 25 Solana ecosystem market records. It includes the CoinGecko retrieval timestamp.
- `news`: linked news articles with author, publisher, publication time, and related coin IDs when CoinGecko supplies them.
- `articles`: CoinGecko guides, linked to their source.
- `analystCommentary.authoredByCryptInfo`: commentary published through CryptInfo’s protected editorial endpoint.
- `analystCommentary.providerInsights`: CoinGecko Insights, explicitly marked as provider content without a named analyst byline.

CryptInfo stores links and article metadata rather than copying third-party article bodies. The user interface should link to the original publisher and display the source and date. CoinGecko data and insights remain attributed to CoinGecko and the named publisher where supplied.

### Publishing original commentary

Generate a strong editor key locally:

```powershell
node --input-type=module -e "import { randomBytes } from 'node:crypto'; console.log(randomBytes(32).toString('hex'))"
```

Put the generated value in `.env` as `MEDIA_EDITOR_API_KEY`, restart the server, and configure a **local Postman environment variable** named `mediaEditorKey` with the same value. The key is sent only in the `x-media-editor-key` header. Do not save it into or export it with the collection.

The publish request body uses original text and its attribution:

```json
{
  "title": "Solana ecosystem research note",
  "content": "Original analysis written by the attributed author.",
  "authorName": "Author name",
  "authorRole": "Research editor",
  "sourceLinks": [
    { "title": "Source title", "url": "https://example.com/research" }
  ],
  "relatedCoinIds": ["solana"],
  "copyrightNotice": "© 2026 CryptInfo",
  "license": "All rights reserved"
}
```

The endpoint requires the title, original content, author name, copyright notice, and licence. Source links must use HTTPS. It accepts up to 10 source links and 20 CoinGecko coin IDs. The `authorName` and `authorRole` are entered by the editor; CryptInfo records that attribution but does not independently check someone’s credentials.

The response includes an SHA-256 fingerprint over the commentary text, author attribution, source links, related assets, copyright, licence, and publication timestamp. Registration is triggered via `POST /api/media/commentary/:id/register`: the API signs and submits a Memo transaction with the server's Devnet keypair, waits for finalized confirmation, and saves the transaction signature. Devnet is a development network; registration is configured for Devnet only.

## Snapshots and verification

Snapshot creation fetches fresh CoinGecko data (it bypasses the short-lived cache), records the source and retrieval timestamp, stores the full market records in MongoDB, and computes a SHA-256 fingerprint. The fingerprint uses a stable key order so the same data produces the same hash.

To register a snapshot, call `POST /api/snapshots/:id/register`. CryptInfo builds a Memo transaction containing the snapshot ID and fingerprint, signs it with the configured Devnet authority keypair (`SOLANA_SECRET_KEY`), submits it to Solana Devnet, verifies the finalized transaction, and saves the transaction signature in MongoDB. To verify a snapshot, send `GET /api/snapshots/:id` to retrieve the saved payload, then send that payload as `snapshotData` to `POST /api/snapshots/:id/verify`. The endpoint recomputes SHA-256, compares the result with the saved fingerprint, and checks the finalized Devnet Memo transaction.

### Example run

**1. Create a snapshot.** `POST /api/snapshots/solana` fetches fresh market data, saves it, and returns `201 Created` with the snapshot ID, source, retrieval time, record count, and SHA-256 fingerprint.

![Postman: POST /api/snapshots/solana returning 201 Created with the snapshot ID and SHA-256 fingerprint](images/snapshot-created.jpg)

**2. Register the fingerprint on Solana Devnet.** `POST /api/snapshots/:id/register` submits the snapshot ID and fingerprint in a Memo transaction. The response returns `201 Created` for the same snapshot ID and fingerprint, with the cluster set to `devnet`.

![Postman: POST /api/snapshots/:id/register returning 201 Created on the devnet cluster](images/snapshot-registered-devnet.jpg)

For commentary, the Postman collection includes **Get Commentary Details**, which prepares the payload for **Verify Analyst Commentary**. The registration request is manual because it submits a blockchain transaction.

A matching fingerprint shows that the submitted content matches the content recorded by CryptInfo. Blockchain registration gives evidence that a particular fingerprint was submitted by the configured Devnet authority and when the transaction was finalized. Neither the fingerprint nor the transaction proves that the original market data or written analysis is accurate, verifies an author’s qualifications, or prevents copying.

## Postman and local tests

Import `CryptInfo.postman_collection.json` into Postman. Set `baseUrl` to your running API URL (default `http://localhost:3000`). Set `mediaEditorKey` only as a local environment variable if you want to publish commentary.

Suggested media flow:

1. Run **Get Solana Media Feed**. Check each section’s `status`. With the Analyst plan and Pro API URL, News, Guides, and Insights should be available. Without access, those sections explain why they are unavailable while returning other feed content.
2. To test first-party commentary, edit the demonstration body in **Publish Analyst Commentary (manual)** and send it with the editor key set.
3. Run **Get Commentary Details** to prepare the integrity-verification payload.
4. Run **Register Commentary on Solana Devnet** to submit its fingerprint Memo transaction and capture `transactionSignature`, then run **Verify Analyst Commentary** or **Verify by Transaction Signature (Public)**.

Run local automated checks with:

```powershell
npm.cmd test
```

The test suite covers HTTP health/security headers, route validation, cache behavior, fingerprint stability, and mocked Solana RPC registration/verification. It does not call CoinGecko, MongoDB Atlas, or live Solana RPC. Use Postman with your configured services for those live integration checks.

## Security, caching, and limits

- `.env` is private. Keep CoinGecko keys, `SOLANA_SECRET_KEY`, `MEDIA_EDITOR_API_KEY`, and `ATLAS_URI` out of GitHub and Postman collection exports. `SOLANA_AUTHORITY_ADDRESS` is a public address; its private key stays in `.env` on the server and is never sent to browsers.
- CoinGecko market/token responses are cached in memory for up to 60 seconds. Fresh snapshot creation bypasses this cache so the retrieval timestamp matches that snapshot’s upstream request.
- The API-wide rate limit is 100 requests per 15 minutes per client. Snapshot and commentary registration/verification share a 30-per-hour limit.
- Request bodies are limited to 1 MB. Helmet adds common security headers, CORS uses the configured origin list, and errors avoid returning internal stack traces or API credentials.
- The editor publishing route is protected by a separate key. Public users can read published items and verify fingerprints; they cannot publish without the editor key.

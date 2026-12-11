# Cloudflare Image Host (Free)

A single Cloudflare Worker that gives you a permanent image host on your own domain — upload a file, get a URL, done. No S3, no monthly bill, no third-party dashboard holding your pictures.

This is the free, MIT-licensed part of a larger kit. It is the thing I actually run.

## What it does

- `POST /api/upload` — multipart upload, returns `{"ok":true,"url":"..."}`
- `GET /img/<key>` — serves the file with `cache-control: public, max-age=31536000, immutable`
- `GET /` — a minimal upload page you can open from a phone
- Token-protected writes; wrong token returns `401`, missing key returns `404`

## Two backends, one file

The same `src/index.js` talks to either backend:

| | R2 | KV |
|---|---|---|
| Cards required | yes (R2 needs a subscription on the account) | no |
| Max object size | large | 25 MiB per value |
| Cost at small scale | $0 inside free tier | $0 inside free tier |
| Good for | real photo libraries | getting started today |

It decides at runtime: if the binding has `.head()`, it's R2; otherwise KV. Use `wrangler.toml` for R2 or `wrangler.kv.toml` for KV.

## Deploy

```bash
npm install -g wrangler
wrangler login

# KV route — no payment method needed
wrangler kv namespace create KIT_IMAGES
# paste the id into wrangler.kv.toml

wrangler deploy -c wrangler.kv.toml
wrangler secret put UPLOAD_TOKEN -c wrangler.kv.toml
```

Then:

```bash
curl -X POST https://<your-worker>.workers.dev/api/upload \
  -H "Authorization: Bearer $UPLOAD_TOKEN" \
  -F "file=@photo.jpg"
```

## Two errors you will hit

**`code: 10042 Please enable R2 through the Cloudflare Dashboard`** — this is not a permissions problem. R2 has to be subscribed on the account first, and that flow asks for a payment method even though you stay inside the free tier. If you don't want to attach a card, use the KV config.

**PowerShell's `Invoke-WebRequest -Form` sends multipart parts without a `name`** — the Worker then answers `Content-Disposition header in FormData part is missing a name`. That's the client, not the Worker. Use `curl` or a 10-line Node script instead.

## Limits worth knowing

KV is not an atomic counter and has no listing-by-prefix pagination guarantees you'd want for millions of files. For an image host at hobby scale it's fine; for 100k images, use R2.

Free tier: 100k reads/day, 1k writes/day, 1 GB stored on KV.

## License

MIT. Do whatever you want with it.

---

If you want the rest of the stack — short links with click counts, uptime checks that only alert after 3 consecutive failures, and daily access logs without storing IPs — the full kit (4 Workers, 7 docs, deployment log with the real errors) is at **https://8397914996383.gumroad.com/l/cf-selfhost-kit**.
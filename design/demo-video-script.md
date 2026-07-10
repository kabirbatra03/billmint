# BillMint — 30-Second Product Demo Script

**Goal:** Show a small clothing vendor how BillMint handles daily **billing** and **inventory** with just a phone — no costly software or hardware.
**Format:** 9:16 vertical (Reels / Shorts / WhatsApp Status). 30.0s. Screen-recording of the real app + text overlays.
**Tone:** Fast, warm, practical. Indian small-retail context (₹, WhatsApp, kurtis).
**Music:** Upbeat, light percussive; duck under VO. Soft "whoosh" on each screen transition, "ding" on the two success beats.
**Brand:** Teal→emerald gradient (matches app `gradients.revenue`). Captions bottom-center, safe of tab bar.

> VO ≈ 70 words (comfortable at a brisk pace). Every screen named below exists in `src/app/`. If you go **caption-only/silent**, use the on-screen text column — it stands alone.

---

## Beat sheet

| # | Time | Screen / Action | On-screen text | Voiceover |
|---|------|-----------------|----------------|-----------|
| **HOOK** | 0:00–0:03 | Phone held in a fabric shop; BillMint logo animates in over teal gradient | **"Billing + inventory. No expensive software."** | "Running a clothing shop? Skip the costly billing machines." |
| **Home** | 0:03–0:05 | `(tabs)/index` — Revenue **₹24,800**, Quick Actions row | "Your whole shop — one app" | "BillMint does it all from your phone." |
| — | | *TITLE CARD: "1 · Bill a customer"* (0.6s wipe) | | |
| **Scan** | 0:05–0:07 | Tap **Scan** quick action → `(tabs)/scan` viewfinder, tap shutter | "Made a sale? Scan it." | "Made a sale? Just scan the item —" |
| **Match** | 0:07–0:09 | `scan-result` — "Barcode Matched", **Floral Kurti Set**, Sell **₹1,750**, +75% | "Recognized instantly" | "it's recognized instantly." |
| **Size** | 0:09–0:11 | Tap **Size** → `variant-select`, pick **S**, qty stepper | "Pick size & quantity" | "Pick the size," |
| **Customer** | 0:11–0:13 | **Add to Cart** → `customer-select` → tap **Priya Sharma** | "Choose the customer" | "choose the customer," |
| **Review** | 0:13–0:15 | `bill-review` — Total **₹1,750**, **WhatsApp** selected → tap **Generate & Send** | "Send on WhatsApp" | "and send it on WhatsApp." |
| **Sent** | 0:15–0:17 | `bill-success` — ✅ "Invoice Sent!" **₹1,750** · INV-3691 | "Done in seconds ✅" | "Done — in seconds." |
| — | | *TITLE CARD: "2 · Add new stock"* (0.6s wipe) | | |
| **Rescan** | 0:17–0:19 | `(tabs)/scan` viewfinder, tap shutter (new arrival) | "New stock arrived?" | "New stock arrived? Scan it —" |
| **Not found** | 0:19–0:21 | "Not in inventory" → tap **Add it** → `add-item`, toggle to **AI** | "Not in inventory? Add it." | "not in your list? Add it with AI." |
| **AI prompt** | 0:21–0:25 | `add-item` AI mode — text types into the box (typewriter) | **"Added 50 cotton kurtis, sizes S–XXL, buying ₹800, selling ₹1400, supplier Raza Textiles"** | "Just describe it in plain words." |
| **Filled** | 0:25–0:27 | Tap **Add with AI** → fields auto-fill / stock updated ✨ | "Fields filled automatically ✨" | "BillMint fills every detail." |
| **OUTRO** | 0:27–0:30 | Logo + tagline on teal gradient | **"BillMint — bill smart, stock smarter."** + app store badges | "BillMint. Simple billing for real shops." |

---

## Screen route order (for the screen recording / agentopus source)

**Flow 1 — Bill a sale:**
`(tabs)/index` → `(tabs)/scan` → `scan-result` → `variant-select` → `customer-select` → `bill-review` → `bill-success`

**Flow 2 — Add stock with AI:**
`(tabs)/scan` → (not-found prompt) → `add-item` (Form→AI toggle) → type prompt → **Add with AI**

---

## Production notes
- **Pacing:** ~13s flow 1, ~10s flow 2, ~7s hook+outro. Keep each screen ≥1.2s so it's readable.
- **Highlight taps:** add a soft teal tap-ripple where the finger lands (Scan, Size, Add to Cart, Priya Sharma, Generate & Send, Add it, Add with AI).
- **Typewriter beat (0:21–0:25)** is the star of flow 2 — let it breathe. Show the box empty → text appears word-by-word → button glows.
- **Numbers must stay consistent:** cost/sell shown are from the app (₹1,000 / ₹1,750). The *AI-typed* prompt intentionally uses different goods (₹800 / ₹1,400 cotton kurtis) as the user requested — that's fine, it's a new product being added.
- **Silent-first:** 80% of Reels autoplay muted — the on-screen text column is written to carry the story without VO.

## agentopus / Opus.pro handoff (after session restart)
- Source: either (a) a real screen recording of the routes above, or (b) the individual screens as stills + this beat sheet for it to animate.
- Aspect: 9:16, 1080×1920, 30s hard cap.
- Captions: burn-in, bottom-center, bold, high-contrast pill background.
- Provide this table as the shot list + the VO script as the narration track.
```

VO (continuous read, ~70 words):
"Running a clothing shop? Skip the costly billing machines. BillMint does it all from your phone.
Made a sale? Just scan the item — it's recognized instantly. Pick the size, choose the customer, and send it on WhatsApp. Done — in seconds.
New stock arrived? Scan it — not in your list? Add it with AI. Just describe it in plain words, and BillMint fills every detail.
BillMint. Simple billing for real shops."
```

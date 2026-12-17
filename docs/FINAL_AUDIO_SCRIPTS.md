# Final Locked ElevenLabs Voice Scripts — Stage 4 Final Review

**Status:** Locked & Approved (Final Natural-Cadence Revision)  
**Target Placement:** Stage 4 Final Review Voice Note (`public/audio/final-cta.mp3` or uploaded live via `/admin`)  
**Voice Profile:** Mature, calm, authoritative female voice (Aliax Engineering Desk). Warm, clear, unhurried, zero hype, zero salesiness.  
**Recommended ElevenLabs Settings:** Speed `0.94–0.97`, clean pauses between paragraphs (`~0.5–0.7s`). Note `C.A.C.` uses periods so TTS pronounces each letter cleanly (*See-Ay-See*).

---

## Version A — Nigeria-Direct *(Primary Market · ~38–41s)*

```text
Good day. Your project file is ready. Here is how we work at Aliax Services, a C.A.C. registered Nigerian firm.

You don't need any large deposit upfront. Instead, a Senior Engineer will review the details you provided, build a clickable preview, and send it to your WhatsApp and email so you can open and try it on your phone or laptop.

You'll only sign a one-page written agreement for the main project after you test and approve the preview we send you.

There is a five thousand naira setup deposit to begin, which counts toward your main project fee.

Tap the button below to complete your setup, and you'll be connected directly with your Senior Engineer immediately.
```

---

## Version B — Geo-Universal *(International Visitors · ~37–40s)*

```text
Good day. Your project file is ready. Here is how we work at Aliax Services, a registered software firm.

You don't need any large deposit upfront. Instead, a Senior Engineer will review the details you provided, build a clickable preview, and send it to your WhatsApp and email so you can open and try it on your phone or laptop.

You'll only sign a one-page written agreement for the main project after you test and approve the preview we send you.

There is a setup deposit to begin, which counts toward your main project fee.

Tap the button below to complete your setup, and you'll be connected directly with your Senior Engineer immediately.
```

---

## Psychological Architecture (Why Every Line Exists)

1. **Authority & Legitimacy Opening:** Establishes Aliax Services immediately as a registered firm (`C.A.C.`) with calm executive status — never begging, never over-excited.
2. **Immediate Risk Reversal + Sunk-Cost Anchor:** Opens with *"You don't need any large deposit upfront"* for instant relief, then references *"the details you provided"* before promising a real clickable preview sent to their WhatsApp and email to try on their phone or laptop.
3. **Written Agreement Protection:** Signals legal seriousness and removes fear of unclear terms (*"You'll only sign a one-page written agreement for the main project after you test and approve the preview we send you"*).
4. **Voice-Only Setup Deposit Reveal:** Introduces the ₦5,000 setup deposit calmly inside the voice note (never plastered cheaply on the screen or button) and frames it cleanly as counting toward the main project fee.
5. **Immediate Human Connection CTA:** Eliminates the *"paying into a faceless website"* hesitation by telling the listener clearly what happens after a calm breath pause: completing setup and getting connected directly with their Senior Engineer immediately.

---

## How to Publish the Generated Audio

- **Fastest (No Redeploy Needed):** Open `/admin` → Audio Gate section → upload the generated `.mp3` directly (stored in R2 and served live immediately).
- **Bundled Static Default:** Replace `public/audio/final-cta.mp3`, rebuild (`npm run build`), and deploy (`npx cf deploy --prebuilt`).

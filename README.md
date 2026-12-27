# Pattern Workshop

[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

[Open Pattern Workshop](https://suraj7450.github.io/pattern-workshop/) · [Desktop preview](Pattern-Workshop-desktop.png) · [Mobile preview](Pattern-Workshop-mobile.png)
An independent, browser-only app for Pollinations [Quest #24039 — Teach the AI](https://github.com/pollinations/pollinations/issues/24039).

**A teacher models a craft, not a generic chatbot:** demonstrate one of three repeating mosaics through a three-by-three tile board and natural-language explanation. An apprentice asks a single clarifying question, creates a four-by-four board, accepts your cell-level correction and then transfers the lesson to a wider board with a remapped display palette. The apprentice does not receive the private scoring guide. Scores are computed deterministically for each square, not by another AI. The rehearsal is clearly labeled scripted and deliberately demonstrates one wrong tile.

## Try locally

    python3 -m http.server 8765 --bind 127.0.0.1

Open http://127.0.0.1:8765/. Rehearsal uses no account, API requests or credits. Select the **Live apprentice** mode and choose **Connect Pollinations** for actual AI requests. Use HTTPS if hosting it. The initial verification used a locally served app; real Pollinations authentication and generation have not been exercised. It uses an OAuth authorization-code flow with PKCE (optional app key omitted), not pasted credentials.

- The visitor chooses their own permissions, budget, expiry and balance on Pollinations; the URL prefills a text permission, $1 budget and 1-day expiry, which visitors can change. Budget is not an app hard spending cap.
- Ordinary keys and Quest-only keys are accepted if valid and permitted; authenticated model discovery selects official text models with explicitly verified `paid_only: false` and structured-output support. The visitor can choose a model. No forced paid model, hidden fallback or automatic retry.
- A separate explicit consent precedes each of three generation requests. Ordinary keys may spend paid balance if Quest credit is insufficient; Quest eligibility does not mean zero cost. Check your own key settings before authorizing.
- The app does not request profile, usage, key-admin, or machine scopes. No name or recordings are requested. Only temporary PKCE state/verifier are stored in session storage; tokens and lesson data exist in memory. No analytics, third-party scripts or additional backend. Clear the lesson at any time, disconnect to forget the token locally, and revoke the key via Pollinations if desired.
- The app checks the current key and model catalog before each explicit request. JSON response shapes and tile dimensions are validated before use. Model errors preserve the current lesson, with no automatic retry.
- Real model responses can vary and perfect results are not guaranteed; a validated output may still disagree with the lesson rule, which is precisely the teach/correct interaction.

References: [Pollinations Pay](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md), [catalog](https://gen.pollinations.ai/models), [API docs](https://gen.pollinations.ai/docs).

## Test

    node --test core.test.mjs

[Pre-publication verification](TEST-REPORT.md) summarizes the separate Chromium test run with intercepted OAuth/model fixtures; no real provider call, account access or spending.

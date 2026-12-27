# Reliability-first delivery plan

Deadline 27 December 2026, 11:59 PM IST. M1 and M2 delivered. Targets M3 Dec 23, M4 Dec 24, M5 Dec 25, M6 Dec 26 and M7 Dec 27. Only M3 is authorized this run.

### P0 — Mandatory capabilities

These are release blockers.

1. Authentication and user isolation.
2. Correct restaurant and dish discovery.
3. All eight authenticated MCP tools.
4. Real external MCP client compatibility.
5. Deterministic dietary and allergen enforcement.
6. Explicit request-budget enforcement.
7. Default-budget warnings.
8. High-value order reconfirmation.
9. Expiring, user-bound checkout confirmations.
10. Safe, idempotent order placement.
11. Multi-turn Genie conversation.
12. Ambiguous-request clarification.
13. Reliable cart editing and replacement.
14. Genie confirmation without direct LLM order-placement access.
15. Order tracking and cancellation.
16. End-to-end evaluation of all 40 supplied intents.
17. Publicly accessible deployment.
18. Clear setup, API and architecture documentation.

### P1 — Strong product features

Implement after the dependent P0 capabilities work.

1. Streaming Genie responses.
2. Readable MCP tool-call trace.
3. Live synchronized cart.
4. Responsive, accessible frontend.
5. GitHub Actions CI.
6. Hinglish understanding and responses.
7. Voice input and spoken responses.
8. Real audio-to-order testing.
9. Browser-based end-to-end testing.
10. Robust error recovery and observability.

### P2 — Enhancements

1. Preference memory.
2. Proactive tracking notifications.
3. Better recommendation ranking.
4. Additional multilingual support.
5. Voice interruption and recovery improvements.

### P3 — Optional

1. Group ordering.
2. Complex multi-agent commerce workflows.
3. Additional personalization beyond the challenge requirements.

Never prioritize P2 or P3 over failing P0 tests.

## 3. Update milestone ownership

### Milestone 3 — Genie orchestration and Hinglish

Current milestone.

Deliver:

- Gemini provider integration.
- Secure MCP tool adapter.
- Persistent conversation state.
- Natural-language search and cart editing.
- Multi-turn context.
- Clarification logic.
- Trusted confirmation handling.
- Streaming agent events.
- English and Hinglish support.
- Real-model smoke tests.
- Deterministic regression tests.
- GitHub Actions CI if feasible without delaying core agent functionality.

### Milestone 4 — Frontend, voice and deployment

Deliver:

- React web application.
- Authentication UI.
- Streaming chat interface.
- Live cart.
- Visible tool traces.
- Trusted confirmation UI.
- Order tracking.
- Browser microphone input.
- Speech-to-text.
- Text-to-speech.
- Actual audio-based tests.
- Public frontend and backend deployment.

Voice must use the same agent and commerce services as text.

### Milestone 5 — Evaluations

Deliver:

- All 40 organizer intent evaluations.
- Safety and adversarial testing.
- English/Hinglish evaluation.
- Real-audio voice evaluation.
- Task success, violations, latency, tool calls and cost.
- Reproducible evaluation reports.

### Milestone 6 — Hardening

Deliver:

- Fix critical evaluation failures.
- MCP compatibility improvements.
- Deployment stability.
- Performance improvements.
- Security hardening.
- Optional bonus improvements if time permits.

### Milestone 7 — Submission

Deliver:

- Verified public repository.
- Verified live application.
- Verified live MCP endpoint.
- README and architecture documentation.
- Final evaluation report.
- Demonstration walkthrough.

The final submission form remains the user's responsibility.


## Gates
Verify P0 dependencies first. Require real MCP, persistent English/Hinglish editing, secure approval, full tests, build and documentation before advancing. Report missing live model access. Verify voice with real audio in M4. No waiting for calendar dates. Update progress, risks and public test evidence after each milestone.

After every successfully verified milestone, create a descriptive Git commit and push it to GitHub. Never push failing code, credentials, or incomplete work presented as complete.

## M3.5 · 21 December 2026
Verified 159 local tests, 109 synthetic database checks and authenticated SDK smoke. Atomic receipts cover cart writes, placement and cancellation. See TEST_MATRIX for live results. Keep M4 on hold pending reliable model verification. Configured model returned 404, temporary overrides encountered 503 and timeout. Private CI requires authorized TWIGGY_DATASET_URL. Interrupted responses may lack metrics. No voice work started.
M4A authorized independently of provider availability. React client and local browser tests complete. Next gate is Neon and Render first, Vercel second, then hosted browser and public SDK verification. No billing, voice or official evaluations authorized.
Hosted M4A shipped b742b5a. All eight MCP tools passed via human fallback. Pending hosted browser cancellation, independent database TLS check and follow-up on form elicitation. M4B and M5 remain out of scope.
Public browser cancellation and independent re-tracking passed. Keep database TLS audit, native MCP elicitation and dish ranking as follow-ups. Voice and official evaluations remain out of scope.
Architecture audit passed on e6be18a. Hosted SDK 8/8 and Chrome cancellation with fresh tracking confirmed. 4B browser speech implemented, 171 Vitest and 7 Chrome journeys passed with simulated speech. Pending hosted real English/Hinglish microphone, playback, noise, speed and physical mobile checks. Keep 4B open. No official evaluations.
Mixed-script ordinal handling 81c6664 passed locally. Voice draft layout revised after user could not see it. 179 Vitest and 8 Chrome tests passed. Verify manual Render deployment and real speech separately.
4B public UI and mixed-script fix verified on production. Finish real recorded speech matrix before closing. No Milestone 5.
4b0e8f2 fixes missing-list clarification with menu recovery. User confirmed English menu and audible replies for both languages. Exact Romanized phrase succeeded after English search but produced generic clarification with no candidates before the fix. Local 183 Vitest + 9 Chrome passed. Verify manual Render release and microphone before closing 4B.
Live 4b0e8f2 desktop Hinglish microphone test: two submitted requests, ten choices then one item quantity one, playback active both times. Speech network failed twice on subsequent attempts before submission. bda5dae handles spoken price suffixes. Local 192 Vitest and 9 browser checks passed. Keep remaining noise, rate, physical-device and safety audio cases open.
Public budget retest passed after rollout. Under 500 rupees returned eligible choices. The server preserved the original cart and version after refusing two items totaling 686. Source voice with submitted text, no audio. CI 51025065319 success, private archive step skipped. Real microphone network failures and physical mobile coverage remain open.

Voice reliability checkpoint — 228 tests, 11 Chrome journeys, 40 scripted cases and 3 repeats passed. Synthetic E01 failed STT before submission. See docs/VOICE_CHECKS.md. Pending hosted revision verification, human audio, offline packs, mobile and noise checks. Hold Milestone 5.

982086b pushed. CI 51088810904 success except skipped private suite. Vercel assets match. Hosted Chrome simulated speech Show dosa then Pehla wala add karo produced 10 choices then quantity 1. Separate API Do plate kar do returned clarification and quantity stayed 1. Manual Render deploy required before retesting, then physical mic. No checkout.

Post-deploy verification supersedes the pending Render note for 982086b. Hosted live microphone 3/3 reviewed submissions returned SSE 200, 10 choices then quantities 1 and 2. User confirmed audible replies. Raw STT accuracy unknown. Hosted 390x844 simulated transcript journey passed including decrement and undo. Duplicate add remained one, negated add left cart empty. SSE abort events consistent with reader cancellation. No checkout. Wider human audio, physical mobile and 95% targets remain open. Hold Milestone 5.

Audio audit — 4/40 synthetic Chrome audio scenarios passed, 19 no transcript and 17 differed. 3/3 hosted human reviewed turns previously passed. Spoken integer rating fix verified locally, 234 automated and 11 Chrome tests passed. See docs/VOICE_CHECKS.md. Human matrix, mobile and deployment of rating fix open. Hold Milestone 5.

e926daf deployment confirmed. Hosted reviewed-text spoken rating returned ten choices without a cart change. Ordinal and quantity sequence 1 then 2 passed. Frontend assets match, health and ready 200, unauthenticated MCP 401. SDK listed 8 and view_cart passed. CI 51095565414 green with private suite skipped. Synthetic audio 4/40, human matrix unresolved. No Milestone 5.

M5 authorized after M4B core. Extended human voice reliability pending. Official samples first 11/40 then 40/40 on deterministic rubric. Private reports in .local/evaluations. 244 app tests, 14 Chrome journeys, one 40-case audit passed. Local Gemini default returned MODEL_NOT_FOUND, prior verified 3.5 Flash Lite process override passed separately. Model availability, physical mobile and hidden evaluation remain unverified. Do not start M6 or submit.

M5 complete under local sample rubric. Baseline and final reports .local/evaluations/1797954539975.json and 1797955125472.json. Render fa55985 live. Public mobile focus shift fixed in frontend c47a759 and reproduced before/after. Final Chrome 14/14 and Vitest 244/244 passed, CI 51104850485 green except skipped private suite. Vercel assets matched and hosted SSE 200 returned ten named choices after one tap. Chrome reported stream cancellation with completed result. Local gallery .local/M5-screens.html. Deferred human voice matrix, local model override and hidden judge uncertainty. Stop before M6.

M1 commerce, M2 MCP and ordering, M3 orchestration, M3.5 reliability and security, M4A frontend and deployment completed. M4B voice core completed with comprehensive real audio pending. M5 official evaluation current, M6 production hardening and hidden-test readiness next, M7 documentation, demo and final submission last. Stop before M6.
Judge rerun 40/40 deterministic, 0 violations, 246 app tests, 14 Chrome, 6 transcript repeats. Live synthetic Gemini 1/2 with one provider timeout, no tools on timeout. See docs/EVALUATION.md. Preserve human checkout and private artifact boundaries.

M5 complete on supplied rubric. b282d91 deployed, CI 51107446745 passed except skipped private suite. Hosted SDK typed discovery 8/8, human review and simulated placement, tracking, cancellation and empty cart confirmed. Hosted English/Hinglish trace and REST 0/1/2/1 verified. Latest report .local/evaluations/1797956181446.json. Provider timeout and extended audio remain open. Await M6 approval.

M6 authorized and locally checked. Verify latest main CI and Render rollout before closing deployment. M7 on hold.
M6 deployment and CI verified f62eb16. Hold M7 pending explicit instruction. Keep hosted search relevance and voice reliability open.
M6A authorized for search precision, local conversational continuity, live Gemini and deployment. M6B microphone reliability, M6C acceptance, M7A documentation/demo and M7B manual submission each await separate approval.
M6A verified and deployed. Stop pending approval for M6B.
M6B authorized. Measure actual audio separately from simulated speech events. M6C, M7A and M7B remain on hold pending approval.
M6B open. Confirm hosted scrolling, human review and playback. Wait for explicit approval before any subsequent stage.

M6B.3 acceptance is open. Local .local/M6B3.md and .local/M6B3-evidence.md are private. Keep short-mode baseline separate from long-mode rechecks. Gate M6C and M7 on explicit approval.
M6B.4 stop gate. Await explicit approval before later work. M6B.3 full human suite still pending.
M6B.5H-R gate before M6B.6 requires deployed voice retest and explicit approval. Deadline 27 Dec 2026 23:59 IST.
R2 gate before M6B.6 requires manual Render deployment, human repeat of both failures plus three unseen requests and explicit approval. Keep M6B.6 through M7 paused.
M6B.5H-R3 implementation and generated diagnostic run recorded in TEST_MATRIX. Human verification and explicit approval required before M6B.6.
R4 awaiting manual Render deploy 43d55ef and X-Twiggy-Revision validation, then authenticated seven-turn replay. Stop for approval before M6B.6.
R4 production replay verified. Await explicit user review before M6B.6. Later human audio acceptance remains open.


### M6B.6 · 26 December 2026

M6B.6 pricing implemented locally. Gate release on regression, CI, exact Render revision and human-approved simulated checkout. Hold M6B.7.
M6B.6 hosted release verified on f1315bc. Stop before M6B.7 pending approval.


## M6B.7 cart and conversation UI

Cart, voice status, budget visibility and multilingual read-only requests under verification. Stop before M6B.8.

### M6B.7A and M6B.7B acceptance gates

Verify a single continuous session with a presented, bound preview, spoken approval, one simulated receipt and automatic microphone stop. Test uncertain recognition and stale previews separately. Compare three new Hinglish requests against independent delivered quotes, including two portions and ingredient limitations. Record real microphone outcomes separately. Hold M6B.8 until human acceptance.
M6B.7 multilingual discovery deployed at 68eea27. Keep human microphone, relistening and spoken consent acceptance open before any advancement.

## Voice acceptance and release preparation · 27 December 2026

**M6B.7A passed** in one monitored human session. M6B.8 pending. M6C pending. M7 preparation started, submission incomplete.

1. M6B.7A — verified one uninterrupted human session, one receipt and microphone shutdown. Require explicit approval before advancing.
2. M6B.8 — check remaining voice edge cases and preserve regression evidence against the approved scope.
3. M6C — recheck the release candidate, private evaluation, security, hosted UI and eight MCP tools. Save commit and CI evidence.
4. M7 — record a consent-safe demo video, verify public viewing, repository, hosted app and MCP links, and assemble judge evidence. Owner reviews and submits manually before 27 December 2026, 11:59 PM IST.

### M6B.7A human acceptance · 27 December 2026

The user confirmed the final Chrome run worked. Vercel served the verified e6a221c frontend against Render 3eaabd7. Earlier assisted runs remain excluded. From Start through placement the monitor recorded one click, no typing, eight microphone starts and seven completed readbacks. Each restart followed playback by 412–430 ms. All four network messages were voice-originated.

1. A Hinglish lunch request asked for vegetarian paneer or paratha, medium spice, 45 minutes and ₹480 including delivery. After draft review, two authenticated searches returned ten options with an empty cart.
2. One add operation put one regular Paneer Butter Masala in the cart. The first preview request had conflicting recognition alternatives. Genie asked for clarification. An unclear reply did not trigger a preview. The user repeated the request by voice.
3. One preview read the item, quantity, ₹0 delivery, ₹231 payable and saved address. The first spoken confirmation scored 0.635 and triggered another question. The next scored 0.908 and matched the pending preview ID and voice challenge.
4. One simulated placement receipt arrived, the cart cleared and the voice session returned to idle without restarting. Duplicate receipt replay is tested separately in tests/integration/genie.test.ts. The human session did not deliberately retry placement.

This is one successful session on one device. Recognition confidence varies. Retain manual review, the existing confidence threshold, server binding and the separate extra spending approvals. No later milestone was executed.


M6B.8 final multilingual voice acceptance. Keep M6C and M7 gated. Use 6 Hinglish, 3 English and 3 Hindi catalog scenarios plus distinct ASR replays and focused real microphone checks. Reuse M6B.7A for the uninterrupted checkout.
M6B.8 automated release verified e2ef6b5. Human English acceptance outstanding. Keep M6C and M7 on hold.
M6B.8 independent timebox — English native virtual audio checkout passed. Hindi and mixed-language generated audio insufficient. Retain prior human Hinglish evidence and English human gap. Recommend M6C production MCP/security next, then M7, subject to approval. No implementation of either.

## M6C production acceptance and M7 handoff

M6B.8 accepted with the recorded speech limitations. M6C covers the deployed SDK, policy and checkout, real catalog journeys and release verification. See TEST_MATRIX.md and PROGRESS.md for evidence. M7 needs explicit approval.

### M7 checklist for the owner

1. Check the signed-in Round 2 dashboard immediately. The [event timeline](https://acciojob.com/aiopen) says December 27 for submission and walkthrough. The [rules](https://acciojob.com/aiopen/rules) say December 26, 11:59 PM IST. The project target is December 27, 11:59 PM IST. Verify the actual window and leave time for the walkthrough.
2. Prepare the fields confirmed by the rules. Use [repository](https://github.com/vigneshsiva11/twiggy-genie), [live app](https://twiggy-genie-web-nine.vercel.app) and three lines describing the build. Check for track-specific fields on the actual form. Do not include credentials.
3. Review README, ARCHITECTURE.md, docs/DEVELOPER_GUIDE.md and docs/TEST_MATRIX.md. Keep history intact. The supplied dataset README requires at least 25 sample intents end to end. Link the 40-case report and distinguish controlled cases from hidden tests.
4. Prepare a short real-app demo showing filtering, price, cart correction, trusted preview, approval, tracking, cancellation and one safe refusal. Hide secrets and addresses. Verify whether the form asks for a video. The public rules separately describe a one-attempt 15–20 minute camera and microphone walkthrough covering design, failures, fixes and AI use.
5. Include [MCP](https://twiggy-genie-api-o9nn.onrender.com/mcp) and the developer guide. Obtain a fresh token via POST /api/eval/token with city, diet, allergens and budget. Use it as an Authorization Bearer credential over Streamable HTTP. Keep it out of recordings and submission text.
6. Recheck HTTPS, health, readiness, authenticated discovery, CI and frontend against the intended revision in a fresh session. Keep the live link available through January 31. The owner reviews and submits, retains the receipt and completes the official walkthrough.

## M6D · Explore and responsive navigation

After M6C acceptance, verify the deployed customer interface before demo preparation. Keep the same commerce, voice lifecycle and MCP contracts. Compare the same five viewports across authentication, discovery, conversation, settings, cart and simulated checkout. Require a fresh production check after Vercel publishes the frontend. M7 still requires approval.

## M7 · Release verification

Freeze application code at 1792f45. Verify isolated production discovery, checkout, cancellation, mobile layout, MCP schemas and published links. The entrant alone submits the form and completes the walkthrough.

# Risk register · 21 December 2026

| Priority | Risk and status | Mitigation and gate |
|---|---|---|
| Critical | Judge interoperability · residual | All eight specified names passed SDK tests. Check any additional judge argument schemas before submission |
| Critical | Approval or duplicate orders · tested | M2 passes race, expiry, changed state and replay tests. Keep bearer and human channels inaccessible to Genie |
| High | Session constraints lost when tokens change · open | Define conversation binding and revalidate policy at preview and placement before M3 |
| High | Remote ownership · published | Unlock timing, authenticated account and name checked. Rescan history before each push |
| High | Hosting and deadline · open | Arrange TLS, secrets, least-privilege database access and public smoke tests by M4. Reserve M6 for recovery |
| High | Local throttling and evaluation account growth · open | Define trusted proxy handling, deployment-wide quotas and cleanup before public exposure |
| Medium | Native database verified, Compose untested · open | Exercise fresh Compose initialization in a Docker-enabled environment before release |
| Medium | Unsupported body silently bypassed DELETE version · resolved | HTTP 415 and unchanged-cart regression in security suite |
| Medium | Evaluation reproducibility · open | Record model version, fixtures, run conditions, usage, timings and failures for M5 |
## M2 residual risks

- High · A malicious bearer holder can automate challenge answers. Restrict the Genie host to trusted approval UI and keep tokens outside prompts. Consider independent identity verification before real payments.
- High · Process-local MCP sessions require sticky routing, an unbuffered streaming proxy and client reconnection after restart. Verify on the M4 host.
- Medium · Expired confirmations and evaluation rows need retention limits. Rate limits are per process.
- Medium · Order progress is reconciled on reads and cancellation. Use the lifecycle service for live status. No delivery worker is running.

## M3 risks
No Gemini credential detected. Require opt-in smoke test. Prevent ambiguous edits, duplicate retries, session loss, tool injection and authority drift. CI requires licensed catalog input without public redistribution.

CI integration requires authorized TWIGGY_DATASET_URL. Gemini live compatibility remains unverified. Message reservations prevent duplicate dispatch but a crash between checkout and state persistence may require recovery. Verify human approval controls separately from voice in M4.

## M3.5 · 21 December 2026
Verified 159 local tests, 109 synthetic database checks and authenticated SDK smoke. Atomic receipts cover cart writes, placement and cancellation. See TEST_MATRIX for live results. Keep M4 on hold pending reliable model verification. Configured model returned 404, temporary overrides encountered 503 and timeout. Private CI requires authorized TWIGGY_DATASET_URL. Interrupted responses may lack metrics. No voice work started.
M4A held at live provider gate. Configured model 404, alternate intermittent 503 and three 429 responses in 21 model turns. No persistent model change. Obtain authorization before continuing.
M4A local checks passed with a model override. Default model still 404. Monitor quota, Render cold starts, session eviction, cross-origin streaming, tab storage, retention, free-plan limits and host proxy configuration. Public acceptance requires authenticated hosting access.
Hosted M4A: verify browser cancellation separately from SDK cancellation, investigate native form elicitation error, limit restaurant-only dish suggestions, check actual database TLS and Render seed file removal. Keep provider uptime distinct from interpretation accuracy.
Hosted cancellation gap closed by second browser run and fresh tracking. First browser timeout remains in the historical record.
Architecture audit passed on e6be18a. Hosted SDK 8/8 and Chrome cancellation with fresh tracking confirmed. 4B browser speech implemented, 171 Vitest and 7 Chrome journeys passed with simulated speech. Pending hosted real English/Hinglish microphone, playback, noise, speed and physical mobile checks. Keep 4B open. No official evaluations.
Mixed-script ordinal handling 81c6664 passed locally. Voice draft layout revised after user could not see it. 179 Vitest and 8 Chrome tests passed. Verify manual Render deployment and real speech separately.
Production now handles mixed-script ordinal selection. Public speech recognition and TTS remain browser and locale dependent. Simulation alone cannot establish real audio accuracy.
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

M6 residual risks include intermittent Chrome Hinglish recognition (H03), small Gemini sample, Render wake delay and one non-reproducing SDK timeout. Keep draft review, typed fallback and explicit confirmation.
Production dish-name precision remains open. Catalog search includes restaurant and cuisine matches. Do not classify the hosted mixed result as a confirmed model error or success.
M6A distinguishes direct dish matches from restaurant/cuisine-only discovery. Live discovery batch covered three synthetic food families and saw four transient retries. Do not extrapolate to open-ended or official accuracy. Render cold starts and browser speech remain separate risks.
M6B recognition below target. Remote speech can omit or distort short phrases. Desktop English voices poorly model Hindi. Local browser packs timed out in clean profiles. Gemini audio changed negated dish and quantity phrases, so no automatic upload. Preserve explicit transcript review and typed checkout. Physical mobile and human reliability need separate evidence.
The first M6B Render deployment failed with the generic startup error during a cold wake. Readiness returned 200 after 83.6 seconds. Retry of identical commit succeeded. Root cause unconfirmed. Recheck cold starts in M6C only with approval.
M6B. Browser no-speech events do not establish hardware cause. Synthetic multi-turn 0/2 on targeted recheck. Prior generic Render startup error lacks stage details. Keep manual retry and verify readiness.
M6B.3. First result truncation and browser early end can omit later negation. Require draft review. Public SSE does not expose tool arguments or model usage. Cart reads are indirect database evidence. No fee breakdown established. Do not equate safety clarifications with successful task completion.
M6B.4. Fee quote unavailable. Inclusive session blocks checkout. Live model softened hard caps twice, redundant query once and rejected response once. Local model default 404, production ID used per process only. Controlled tests do not prove free-form accuracy.
M6B.5H-R browser alternatives optional. Missing allergy words may remain undetectable. Guard scoped to conversation. Confirm real playback and relistening separately.
R2 unresolved speech holds discovery. Browser candidates and recognition may vary. Verify exact production behavior separately from local model 404 and controlled fallback.
Speech recognition still corrupts synthetic Hindi. Raw transcripts and corrected outcomes must stay separate. Local catalog shows no eligible Bengaluru vegetarian peanut-excluded biryani at ₹400. Only dish matches count.
R3. Long speech recognition unstable, especially code switching and Hindi. Review before sending. Generated audio and browser events cannot verify human speech, echo or pronunciation. No universal fallback for unsupported requests.
R4 search suite measures reviewed text in local organizer DB without live model. No live ASR reliability inference. Earlier hard session limit remains authoritative. Confirm ambiguous allergy explicitly before continuing. Deployment identity unverified until header or dashboard evidence.


### M6B.6 · 26 December 2026

Delivery tariff is simulated and depends on saved coordinates. Server rechecks fingerprint and policy under lock. Three official group scenarios use explicitly selected substitutes. Unavailable quotes cannot authorize placement. Production confirmation and human speech acceptance remain separate gates.
M6B.6 production approval verified for INR 343. Nonzero fee preview verified separately. Keep human microphone acceptance open for M6B.8.


## M6B.7 cart and conversation UI

The meal search has no oil-content data or future scheduling support. Disclose both. Human microphone quality remains unmeasured in this stage. The reduced mobile viewport is a keyboard approximation.


### M6B.7 continuous voice checkout

Browser speech is not biometric authentication. Only enable continuous mode in private. The saved address is spoken. Uncertain speech and extra approvals require review. Human verification remains open.

### M6B.7A/B

Browser recognition can return conflicting alternatives even for one word. Record numeric confidence and alternative counts without storing checkout speech or challenge values. Keep explicit approval and the typed fallback. A shared quote covers two portions of the same dish, without separate diner profiles. Jain-friendly metadata is a conservative filter and cannot prove individual ingredients or future availability.
M6B.7B voice acceptance must include currency words and alternate spellings from actual submitted drafts. Keep typed approvals separate from spoken approvals. Test each budget in a fresh session.
Spoken draft review only handles fully parsed read-only searches. Conflicting choices, unrecognized wording, hidden tabs or browser restrictions can still require manual review. Do not count manual fallback as hands-free acceptance.
M6B.7 voice. Recognition may turn vegetarian into unrelated words. Do not infer diet from noise. Model may omit alternate terms or no-action. Preserve server-side evidence and require human review of uncertain transcripts.

M6B.7 remains open. Alternative discovery has a finite dish and language vocabulary. Unsupported ingredient combinations, ASR substitutions and unobserved microphone lifecycle events require separate evidence. Never infer a live provider call from a successful menu or human speech from source metadata.

Script mismatch can make Roman text fixtures misleading for hi-IN. Keep Devanagari loanword and multi-turn tests. User review remains essential for dropped dishes and safety constraints.

## Voice acceptance and release preparation · 27 December 2026

**M6B.7A passed** in one monitored human session. M6B.8 pending. M6C pending. M7 preparation started, submission incomplete.

A click during draft review can pause playback. Leave the microphone alone after activation and wait through the quiet interval. Never count a manually resumed turn or a browser fixture as hands-free acceptance. Keep private recordings, credentials and address details out of the demo. Verify link access and allow submission time.
Chrome hi-IN returned zero confidence for four non-continuous approval captures despite matching words. Never accept a zero-confidence transcript. Keep typed fallback available and count it separately.

### M6B.7A human acceptance · 27 December 2026

The user confirmed the final Chrome run worked. Vercel served the verified e6a221c frontend against Render 3eaabd7. Earlier assisted runs remain excluded. From Start through placement the monitor recorded one click, no typing, eight microphone starts and seven completed readbacks. Each restart followed playback by 412–430 ms. All four network messages were voice-originated.

1. A Hinglish lunch request asked for vegetarian paneer or paratha, medium spice, 45 minutes and ₹480 including delivery. After draft review, two authenticated searches returned ten options with an empty cart.
2. One add operation put one regular Paneer Butter Masala in the cart. The first preview request had conflicting recognition alternatives. Genie asked for clarification. An unclear reply did not trigger a preview. The user repeated the request by voice.
3. One preview read the item, quantity, ₹0 delivery, ₹231 payable and saved address. The first spoken confirmation scored 0.635 and triggered another question. The next scored 0.908 and matched the pending preview ID and voice challenge.
4. One simulated placement receipt arrived, the cart cleared and the voice session returned to idle without restarting. Duplicate receipt replay is tested separately in tests/integration/genie.test.ts. The human session did not deliberately retry placement.

This is one successful session on one device. Recognition confidence varies. Retain manual review, the existing confidence threshold, server binding and the separate extra spending approvals. No later milestone was executed.


M6B.8 — Chrome may transcribe a price as clock notation or merge a dish conjunction. Review the complete draft including numeric units. A bare corrected number cannot reliably restore the prior meal. Keep review and manual fallback. Medium spice is a preference, not a dietary guarantee. A successful provider response may disagree with local dish evidence.
M6B.8 final — spoken English alternatives and medium Hindi corrected in hosted replay only. Do not infer prices from clock-like output. Prior Render revision logged ERR_ERL_UNEXPECTED_X_FORWARDED_FOR. Check proxy configuration separately before altering rate limits. No security settings changed.
M6B.8 independent — generated eSpeak Hindi lost safety-critical fields despite high recognizer confidence. Hold incomplete drafts for review, never infer missing limits or allergy. Windows speech also lost alternatives and confused preview with unrelated words. No confidence changes. Generated testing does not establish human English accuracy.

M6C — SDK output validation hid legitimate rejection reasons after tool discovery. The regression now calls listTools before testing structured errors. Preserve the success and error variants together. No rate-limit trust settings changed. Local throttling and hosted headers do not establish independent client quotas behind Render. Secret scanning covers Git and collected test logs, not all provider-retained logs. Verify the organizer dashboard deadline because the public rules and event timeline disagree.

M6D · Browser widths cover Chrome viewport emulation. Text stress tests used temporary Hindi headings and long unbroken labels in the browser only. No device-specific microphone accuracy or physical phone keyboard claim. Voice regression uses simulated recognition and synthesis with real app state. Reload and browser history contain no cart authority or confirmation proofs in navigation state.

## M7 · Release verification

Confirm the dashboard deadline directly. The public timeline and rules differ by one day. Exact brief unlock time is unverified. Monitor the live URL through 31 January 2027. Render can sleep after 15 idle minutes, Neon can suspend idle compute and hosting quotas can interrupt availability. Check readiness and account limits before judging. No uptime guarantee.

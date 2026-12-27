import { reviewedAlternative } from "../../../packages/contracts/src/alternative-frame";
import { compoundDiscovery } from "../../../packages/contracts/src/compound-discovery";
import { directSearch, voiceRepair, supportedSearch } from "./voice-repair";
import { useEffect, useRef, useState } from "react";
import { Mic, Square, VolumeX, SlidersHorizontal } from "lucide-react";

type Candidate = { transcript: string; confidence?: number };
interface Recognition {
  onspeechend?: () => void;
  lang: string;
  continuous?: boolean;
  interimResults?: boolean;
  maxAlternatives?: number;
  processLocally?: boolean;
  onsoundstart?: () => void;
  onspeechstart?: () => void;
  onstart: () => void;
  onend: () => void;
  onnomatch: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<Candidate> & { isFinal?: boolean }>;
  }) => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type Options = { langs: string[]; processLocally: true };
type Engine = {
  new (): Recognition;
  available?: (o: Options) => Promise<string>;
  install?: (o: Options) => Promise<boolean>;
};
function failure(error: string) {
  switch (error) {
    case "not-allowed":
      return "Microphone blocked. Allow it in site settings or type.";
    case "service-not-allowed":
      return "Browser speech service disabled. Check your browser settings or type.";
    case "network":
      return navigator.onLine
        ? "Speech service offline or unreachable. Nothing sent. Start recording again, use device recognition if available, or type."
        : "Your device appears offline. Reconnect before retrying. Nothing sent.";
    case "language-not-supported":
      return "This language isn’t available in the selected mode. Switch language or type.";
    case "no-speech":
      return "No speech detected. Check your microphone mute key and the input selected in Chrome, then try again.";
    case "audio-capture":
      return "No microphone available. Check your input device or type.";
    case "aborted":
      return "Recording interrupted. Nothing sent. Start again or type.";
    default:
      return "Speech unclear. Try again or type.";
  }
}
const browser = window as Window & {
  SpeechRecognition?: Engine;
  webkitSpeechRecognition?: Engine;
};
const EngineClass =
  browser.SpeechRecognition ?? browser.webkitSpeechRecognition;

import {
  currentPreview,
  simpleVoiceAction,
  voiceDecision,
  type Binding,
} from "./voice-order";

import type { Pending } from "./api";
export function useVoice(
  active: boolean,
  setText: (s: string) => void,
  blocked: boolean,
  occupied: boolean,
  sendVoice: (text: string, binding?: Binding) => void,
  preview?: Pending,
  firstDish?: string,
) {
  const [spokenReview, setSpokenReview] = useState(false);
  const repair = useRef<ReturnType<typeof voiceRepair>>(undefined);
  const failedReviews = useRef(0);
  const searchDraft = useRef<string | undefined>(undefined);
  const clarifyCommand = useRef<
    { kind: "add"; dish: string } | { kind: "preview" } | undefined
  >(undefined);
  const [recover, setRecover] = useState<{
    text: string;
    versions: string[];
    parts: Candidate[][];
  }>();
  function resetReview() {
    failedReviews.current = 0;
    repair.current = undefined;
    searchDraft.current = undefined;
    clarifyCommand.current = undefined;
    setRecover(undefined);
  }
  const armed = useRef<Binding | undefined>(undefined);
  const previewRef = useRef(preview);
  previewRef.current = preview;
  const stopping = useRef(false);
  const quiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mic = useRef<Recognition | null>(null);
  const audio = useRef<SpeechSynthesisUtterance | null>(null);
  const [language, choose] = useState("en-IN");
  // Remember only the capture preference in this tab. A reload must
  // never restore microphone consent or a pending voice decision.
  const [longPreference, setLongPreference] = useState(
    () => sessionStorage.getItem("twiggy.longRequest") === "yes",
  );
  const [shortFollowUp, setShortFollowUp] = useState(false);
  // A reviewed search enables short commands, but the next turn can be
  // another long discovery. Do not finalize its first recognition segment.
  const longRequest = longPreference;
  const allowShortCommand = !longPreference || shortFollowUp;
  const [liveText, setLiveText] = useState("");
  const liveBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = liveBox.current;
    if (box) box.scrollTop = box.scrollHeight;
  }, [liveText]);
  const [phase, change] = useState("");
  const [notice, report] = useState("");
  const [uncertain, flag] = useState(false);
  const [parts, setParts] = useState<Candidate[][]>([]);
  const [versions, setVersions] = useState<string[]>([]);
  const [draft, review] = useState(false);
  const [playing, play] = useState(false);
  // A fast speech engine can start and end in one React batch. Wake the
  // session effect even if the final playing state is unchanged.
  const [, playbackEnded] = useState(0);
  const [session, setSession] = useState<
    "off" | "running" | "paused" | "error"
  >("off");
  const sessionRef = useRef(session);
  const [autoSend, setAutoSend] = useState(true);
  const automatic = useRef(true);
  const emptyRetried = useRef(false);
  const pending = useRef(false);
  const playbackEpoch = useRef(0);
  const latestSend = useRef(sendVoice);
  latestSend.current = sendVoice;
  const [enabled, enable] = useState(false);
  const [spoken, allow] = useState(true);
  const [local, device] = useState(false);
  const [pack, setPack] = useState("");
  const [installing, setInstalling] = useState(false);
  useEffect(() => {
    let disposed = false;
    setPack("");
    if (
      enabled &&
      EngineClass?.available &&
      "processLocally" in EngineClass.prototype
    ) {
      EngineClass.available({ langs: [language], processLocally: true })
        .then((result) => {
          if (!disposed) setPack(result);
        })
        .catch(() => {
          if (!disposed) setPack("unavailable");
        });
    }
    return () => {
      disposed = true;
    };
  }, [enabled, language, installing]);
  async function install() {
    if (!EngineClass?.install) return;
    setInstalling(true);
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const ready = await Promise.race([
        EngineClass.install({ langs: [language], processLocally: true }),
        new Promise<boolean>((resolve) => {
          timer = setTimeout(() => resolve(false), 45000);
        }),
      ]);
      if (ready) device(true);
      report(
        ready
          ? "Device language ready. Start recording when ready."
          : "Language download incomplete. Retry or type.",
      );
    } catch {
      report(
        "Cannot install the language pack. Check your browser settings or type.",
      );
    } finally {
      clearTimeout(timer);
      setInstalling(false);
    }
  }
  const audible = useRef(false);
  useEffect(() => {
    audible.current = active && (enabled || session === "running") && spoken;
  }, [active, enabled, spoken, session]);
  function sessionState(next: typeof session) {
    if (next === "off") setShortFollowUp(false);
    if (next !== "running") {
      resetReview();
      armed.current = undefined;
      emptyRetried.current = false;
    }
    sessionRef.current = next;
    setSession(next);
  }
  function failSession() {
    if (sessionRef.current === "running") sessionState("error");
  }
  function stopSession(next: "off" | "paused" = "off") {
    sessionState(next);
    playbackEpoch.current++;
    pending.current = false;
    discard();
    silence();
  }
  function silence() {
    if (audio.current) {
      audio.current = null;
      window.speechSynthesis.cancel();
    }
    play(false);
  }
  function discard() {
    setLiveText("");
    const current = mic.current;
    clearTimeout(quiet.current);
    mic.current = null;
    change("");
    try {
      current?.abort();
    } catch {
      /* Already closed by the speech service. */
    }
  }
  useEffect(() => {
    if (!active) {
      stopSession();
    }
    return () => {
      playbackEpoch.current++;
      sessionRef.current = "off";
      armed.current = undefined;
      pending.current = false;
      audible.current = false;
      const current = mic.current;
      clearTimeout(quiet.current);
      mic.current = null;
      try {
        current?.abort();
      } catch {
        /* Already closed. */
      }
      if (audio.current) {
        audio.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [active]);
  function listen() {
    if (!active || !EngineClass || mic.current || installing) return;
    if (document.hidden) {
      failSession();
      return;
    }
    if (!local && !navigator.onLine) {
      failSession();
      report(failure("network"));
      return;
    }
    if (local && pack !== "available") {
      failSession();
      report(
        "Device language unavailable. Download it or select browser recognition.",
      );
      return;
    }
    // Cancel our own playback before capture. If the browser still reports
    // active speech, keep the microphone closed until a new user gesture.
    silence();
    if (window.speechSynthesis?.speaking) {
      failSession();
      report("Audio still playing. Start recording again when quiet.");
      return;
    }
    pending.current = false;
    report(emptyRetried.current ? "Retrying once. Please speak again." : "");
    change("Waiting for microphone…");
    try {
      const current = new EngineClass();
      mic.current = current;
      current.lang = language;
      current.interimResults = true;
      if ("maxAlternatives" in current) current.maxAlternatives = 3;
      let candidates: string[] = [];
      let captured: Candidate[][] = [];
      stopping.current = false;
      // Chrome may report zero confidence on every single-shot follow-up
      // after a continuous Hindi turn. Keep capture mode stable. Review and
      // checkout still require one final segment and unanimous alternatives.
      if (longRequest) current.continuous = true;
      if (local) current.processLocally = true;
      const valid = () => mic.current === current;
      // Browser sound events are hints only. Never retain audio or auto-send.
      let heardSound = false;
      current.onsoundstart = current.onspeechstart = () => {
        if (!valid()) return;
        clearTimeout(quiet.current);
        heardSound = true;
      };
      current.onspeechend = () => {
        if (!valid() || !longRequest || stopping.current) return;
        clearTimeout(quiet.current);
        quiet.current = setTimeout(() => {
          if (valid() && !stopping.current) stopRecording();
        }, 6000);
      };
      function noResult() {
        return heardSound
          ? "Sound detected but no transcript. Check the language and try again or type."
          : failure("no-speech");
      }
      current.onstart = () => {
        if (valid())
          change((previous) =>
            previous === "Waiting for microphone…" ? "Listening…" : previous,
          );
      };
      function retryEmpty() {
        if (sessionRef.current !== "running" || emptyRetried.current)
          return false;
        emptyRetried.current = true;
        discard();
        report(
          heardSound
            ? "Sound detected but no transcript. Retrying once. Please speak again."
            : "No speech detected. Retrying once.",
        );
        // The existing session effect owns the only restart timer.
        return true;
      }
      current.onerror = ({ error }) => {
        if (!valid()) return;
        if (error === "no-speech" && retryEmpty()) return;
        failSession();
        discard();
        report(error === "no-speech" ? noResult() : failure(error));
      };
      current.onnomatch = () => {
        if (!valid()) return;
        failSession();
        discard();
        report("Speech unclear. Nothing sent. Try again or type.");
      };
      // Continuous recognition returns the cumulative result list on each
      // callback. Keep just the latest snapshot, scoped to this recording.
      let text = "";
      let lowConfidence = false;
      const finish = () => {
        if (!valid()) return;
        clearTimeout(quiet.current);
        mic.current = null;
        setLiveText("");
        change("");
        if (!text) {
          if (retryEmpty()) return;
          failSession();
          return report(noResult());
        }
        emptyRetried.current = false;
        if (text.length > 600) {
          failSession();
          return report("Try a shorter, clearer request.");
        }
        // Close recognition before opening the network or playback boundary.
        try {
          current.abort();
        } catch {
          /* Already ended. */
        }
        if (sessionRef.current === "running") {
          if (
            /^(?:stop|pause|stop listening|cancel session|रुको|रुक जाओ|स्टॉप|बस करो|bas karo|ruk jao)[.!।]?$/iu.test(
              text,
            )
          ) {
            stopSession(/^pause/i.test(text) ? "paused" : "off");
            report("Microphone stopped.");
            return;
          }
          const correction = repair.current;
          if (correction) {
            if (
              previewRef.current ||
              /^(?:discard|no|try again)[.!]?$/i.test(text)
            ) {
              resetReview();
              speak(
                "Nothing sent. Please repeat your request.",
                playbackEpoch.current,
              );
              return;
            }
            const corrected = correction.correct(text);
            if (
              !corrected ||
              lowConfidence ||
              captured.length !== 1 ||
              !captured[0].every(
                (a) =>
                  correction.correct(a.transcript) === corrected ||
                  // An incomplete "only" cannot select a different dish.
                  // This proposes a draft. Sending still requires spoken review.
                  (/^only\s/i.test(text) &&
                    /^only$/i.test(a.transcript.trim())),
              )
            ) {
              speak(
                "Nothing sent. " + correction.question + " Or say discard.",
                playbackEpoch.current,
              );
              return;
            }
            repair.current = undefined;
            searchDraft.current = corrected;
            speak(
              "Corrected search: " +
                corrected +
                ". Say send search if correct, or discard.",
              playbackEpoch.current,
            );
            return;
          }
          const search = searchDraft.current;
          if (search) {
            const send =
              /^(?:send search|search now|सेंड सर्च|सर्च करो|खोजो)[.!।]?$/iu;
            if (
              previewRef.current ||
              /^(?:no|discard|discard search|try again|डिस्कार्ड|नहीं)[.!।]?$/iu.test(
                text,
              )
            ) {
              resetReview();
              speak(
                "Draft discarded. Please repeat your request.",
                playbackEpoch.current,
              );
            } else if (
              !lowConfidence &&
              captured.length === 1 &&
              captured[0].every((a) => send.test(a.transcript))
            ) {
              resetReview();
              pending.current = true;
              // The long draft has been explicitly reviewed. Listen for short
              // selection, preview and approval turns for the rest of checkout.
              setShortFollowUp(true);
              latestSend.current(search);
            } else if (++failedReviews.current >= 2) {
              // Keep the meal, never the unclear command, for explicit review.
              stopSession("paused");
              setParts(recover?.parts ?? []);
              setVersions(recover?.versions ?? [search]);
              setText(search);
              flag(true);
              review(true);
              report(
                "Voice review paused. Nothing sent. Check the original draft before sending.",
              );
            } else {
              speak(
                "Nothing sent. Say send search or search karo clearly, or discard.",
                playbackEpoch.current,
              );
            }
            return;
          }
          const proposed = clarifyCommand.current;
          if (proposed) {
            resetReview();
            const yes =
              proposed.kind === "add"
                ? /^(?:yes|yes add it|haan|हाँ|हां)[.!।]?$/iu
                : /^(?:yes|haan|हाँ|हां)[.!।]?$/iu;
            if (
              !previewRef.current &&
              !armed.current &&
              (proposed.kind === "preview" || proposed.dish === firstDish) &&
              !lowConfidence &&
              captured.length === 1 &&
              captured[0].every((a) => yes.test(a.transcript))
            ) {
              pending.current = true;
              latestSend.current(
                proposed.kind === "preview"
                  ? "preview order"
                  : "add " + proposed.dish,
              );
            } else {
              speak(
                proposed.kind === "preview"
                  ? "No preview requested. Please repeat your request."
                  : "Nothing added. Please say which option to add, or use the screen.",
                playbackEpoch.current,
              );
            }
            return;
          }
          const bound = armed.current;
          if (bound) {
            if (!currentPreview(bound, previewRef.current)) {
              stopSession("paused");
              report("Preview changed or expired. Request a new preview.");
              return;
            }
            const decision = voiceDecision(text);
            if (
              decision === "unclear" ||
              lowConfidence ||
              captured.length !== 1 ||
              captured[0].some((a) => voiceDecision(a.transcript) !== decision)
            ) {
              report(
                "Nothing approved. Say confirm or no clearly, or use the on-screen form.",
              );
              speak(
                "Nothing approved. Please repeat your decision clearly or use the screen.",
                playbackEpoch.current,
              );
              return;
            }
            armed.current = undefined;
            pending.current = true;
            latestSend.current(text, bound);
            return;
          }
          if (automatic.current && !previewRef.current) {
            const searchText =
              !spokenReview && !lowConfidence && directSearch(text);
            if (searchText) {
              pending.current = true;
              setShortFollowUp(true);
              latestSend.current(searchText);
              return;
            }
            const problem = voiceRepair(text);
            if (problem) {
              repair.current = problem;
              setRecover({ text, versions: candidates, parts: captured });
              speak(problem.question, playbackEpoch.current);
              return;
            }
          }
          const alternative = reviewedAlternative(text);
          const proposal = supportedSearch(text) ?? alternative;
          // The same complete, read-only grammar runs again on the server.
          // A draft decision never carries an order binding.
          if (
            (spokenReview || compoundDiscovery(text) || alternative) &&
            automatic.current &&
            !previewRef.current &&
            proposal
          ) {
            searchDraft.current = proposal;
            setRecover({ text, versions: candidates, parts: captured });
            speak(
              "I heard: " +
                proposal +
                ". If that is correct, say send search. Otherwise say discard.",
              playbackEpoch.current,
            );
            return;
          }
          // Ask about one specific operation. A reply never approves checkout.
          if (!previewRef.current && automatic.current && allowShortCommand) {
            const uncertain = lowConfidence || candidates.length !== 1;
            const first =
              /^(?:add (?:the )?first one|pehla wala add karo|(?:पहले|पहला) वाला ऐड करो)[.!।]?$/iu;
            const previewOnly =
              /^(?:preview(?: my)? order|order preview dikhao|(?:ऑर्डर |आर्डर )?प्रीव्यू दिखाओ)[.!।]?$/iu;
            if (
              firstDish &&
              ((uncertain && first.test(text)) ||
                /^(?:happy|appy|at|had) (?:the )?first (?:one|option)[.!]?$/i.test(
                  text,
                ))
            ) {
              clarifyCommand.current = { kind: "add", dish: firstDish };
            } else if (uncertain && previewOnly.test(text)) {
              clarifyCommand.current = { kind: "preview" };
            }
            if (clarifyCommand.current) {
              const question =
                clarifyCommand.current.kind === "add"
                  ? "Did you mean add the first option?"
                  : "Did you mean read the order preview only?";
              setRecover({ text, versions: candidates, parts: captured });
              report(question);
              speak(question + " Say yes or no.", playbackEpoch.current);
              return;
            }
          }
          if (
            allowShortCommand &&
            automatic.current &&
            !lowConfidence &&
            candidates.length === 1 &&
            simpleVoiceAction(text)
          ) {
            pending.current = true;
            latestSend.current(text);
            return;
          }
        }
        if (
          sessionRef.current === "running" &&
          allowShortCommand &&
          automatic.current &&
          !lowConfidence &&
          candidates.length === 1 &&
          !/allerg|energy|nut|gluten|dairy|egg|soy|shellfish|without|avoid|free|bina|jain|vegan|vegetarian/i.test(
            text,
          ) &&
          /^(?:(?:show|find|search) (?:me )?(?:[a-z]+ ){0,2}[a-z]+|view cart|track order|[a-z]+ dikhao)[.!?]?$/i.test(
            text,
          ) &&
          !/\b(?:add|put|order|cancel|remove|delete|set|change|confirm|approve|checkout|preview|mat|nahi|not|don't)\b/i.test(
            text,
          )
        ) {
          pending.current = true;
          latestSend.current(text);
          return;
        }
        setParts(captured);
        setVersions(candidates);
        flag(lowConfidence);
        setText(text);
        review(true);
      };
      current.onend = finish;
      current.onresult = ({ results }) => {
        if (!valid()) return;
        const finals = Array.from(results);
        // Chrome sends cumulative snapshots. Display tentative words, but never
        // submit a partial prefix while a correction or negation is unfinished.
        setLiveText(
          finals
            .map((r) => r[0]?.transcript.trim())
            .filter(Boolean)
            .join(" "),
        );
        if (!finals.length || finals.some((r) => r.isFinal === false)) {
          text = "";
          clearTimeout(quiet.current);
          if (finals.length) heardSound = true;
          return;
        }
        captured = finals.map((r) =>
          Array.from(r, (a) => ({
            transcript: a.transcript.trim(),
            confidence: a.confidence,
          })),
        );
        text = Array.from(finals, (r) => r[0]?.transcript.trim() ?? "")
          .filter(Boolean)
          .join(" ");
        // Vary one segment at a time. Only reviewed text goes to Genie.
        const segments = Array.from(finals, (r) =>
          Array.from(r)
            .slice(0, 3)
            .map((a) => a.transcript.trim()),
        );
        const choices = new Set([text]);
        for (const [i, segment] of segments.entries()) {
          for (const option of segment.slice(1)) {
            if (option && choices.size < 6)
              choices.add(
                segments
                  .map((part, j) => (i === j ? option : part[0]))
                  .filter(Boolean)
                  .join(" "),
              );
          }
        }
        candidates = [...choices];
        // Some continuous recognizers omit speechend between final segments.
        // End only a bounded discovery or a repair question after a quiet interval.
        if (
          current.continuous &&
          automatic.current &&
          sessionRef.current === "running"
        ) {
          clearTimeout(quiet.current);
          if (
            (spokenReview
              ? supportedSearch(text)
              : directSearch(text) || compoundDiscovery(text)) ||
            (shortFollowUp && simpleVoiceAction(text)) ||
            reviewedAlternative(text) ||
            voiceRepair(text)
          )
            quiet.current = setTimeout(() => {
              if (valid() && !stopping.current) stopRecording();
            }, 6000);
        }
        lowConfidence = finals.some(
          (r) =>
            typeof r[0]?.confidence !== "number" ||
            !Number.isFinite(r[0].confidence) ||
            r[0].confidence < 0.75 ||
            r[0].confidence > 1,
        );
        if (
          !longRequest ||
          armed.current ||
          repair.current ||
          searchDraft.current ||
          clarifyCommand.current ||
          /^(stop|pause|रुको|स्टॉप|bas karo)$/i.test(text)
        )
          finish();
      };
      current.start();
    } catch {
      discard();
      failSession();
      report("Could not start speech. Type instead.");
    }
  }
  function speak(text: string, epoch: number, binding?: Binding) {
    if (epoch !== playbackEpoch.current) return;
    if (
      !audible.current ||
      mic.current ||
      sessionRef.current === "paused" ||
      sessionRef.current === "error"
    )
      return;
    if (
      /bearer\s|eyJ[\w-]+\.|password|api[_ -]?key|APPROVE HIGH VALUE|ACK BUDGET|https?:\/\//i.test(
        text,
      )
    ) {
      if (binding) failSession();
      if (searchDraft.current || repair.current) failSession();
      report("Review this reply on screen.");
      return;
    }
    silence();
    const fallback = () => {
      audio.current = null;
      play(false);
      failSession();
      report("Playback unavailable. Read the reply in chat.");
    };
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const voice =
        voices.find((v) => v.lang.replace("_", "-") === language) ??
        voices.find((v) => v.lang.split(/[-_]/)[0] === language.slice(0, 2));
      if (voice) utterance.voice = voice;
      audio.current = utterance;
      utterance.onend = () => {
        if (audio.current === utterance) {
          if (
            binding &&
            sessionRef.current === "running" &&
            epoch === playbackEpoch.current
          )
            armed.current = binding;
          audio.current = null;
          play(false);
          playbackEnded((n) => n + 1);
        }
      };
      utterance.onerror = () => {
        if (audio.current === utterance) fallback();
      };
      play(true);
      window.speechSynthesis.speak(utterance);
    } catch {
      fallback();
    }
  }
  function clear() {
    resetReview();
    armed.current = undefined;
    discard();
    silence();
    setParts([]);
    setVersions([]);
    review(false);
    report("");
    return ++playbackEpoch.current;
  }
  function stopRecording() {
    if (stopping.current || !mic.current) return;
    stopping.current = true;
    clearTimeout(quiet.current);
    change("Transcribing…");
    try {
      mic.current?.stop();
    } catch {
      discard();
      failSession();
      report("Recording stopped. Try again or type.");
    }
  }
  useEffect(() => {
    const hide = () => {
      if (document.hidden && sessionRef.current === "running")
        stopSession("paused");
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, []);
  const recording = !!phase;
  useEffect(() => {
    if (!recording) return;
    const transcribing = phase === "Transcribing…";
    const longCapture = longRequest && phase === "Listening…";
    const timeout = setTimeout(
      () => {
        if (mic.current) {
          if (longCapture) return stopRecording();
          failSession();
          discard();
          report("Recording timed out. Try again or type.");
        }
      },
      transcribing ? 10000 : longCapture ? 50000 : 30000,
    );
    return () => clearTimeout(timeout);
  }, [recording, phase, longRequest]);
  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => {
      failSession();
      silence();
      report("Playback timed out. Read the reply in chat.");
    }, 60000);
    return () => clearTimeout(timer);
  }, [playing]);
  useEffect(() => {
    if (blocked) pending.current = false;
    if (
      session !== "running" ||
      !active ||
      blocked ||
      occupied ||
      draft ||
      recording ||
      playing ||
      pending.current
    )
      return;
    // Give the browser time to release speech output before opening capture.
    const timer = setTimeout(() => {
      if (sessionRef.current === "running" && !audio.current && !mic.current)
        listen();
    }, 400);
    return () => clearTimeout(timer);
  });
  function sessionControls() {
    return (
      <div className="voice-session">
        <strong role="status">
          {session === "running"
            ? playing
              ? "Speaking · Listening resumes after playback"
              : blocked
                ? "Thinking · Waiting for Genie"
                : phase ||
                  (draft ? "Review transcript" : "Preparing microphone")
            : session === "paused"
              ? "Paused"
              : "Voice session needs attention"}
        </strong>
        {recover && (
          <button
            type="button"
            onClick={() => {
              stopSession("paused");
              setParts(recover.parts);
              setVersions(recover.versions);
              flag(true);
              setText(recover.text);
              review(true);
            }}
          >
            Edit transcript
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            session === "running"
              ? stopSession("paused")
              : (sessionState("running"), listen())
          }
        >
          {session === "running" ? "Pause session" : "Resume session"}
        </button>
        <button type="button" onClick={() => stopSession()}>
          Stop session
        </button>
      </div>
    );
  }
  function controls(blocked: boolean, occupied: boolean) {
    if (draft)
      return (
        <div className="voice review-bar">
          {session !== "off" && sessionControls()}
          <strong role="status">
            Voice draft
            {longRequest && !uncertain ? " · Check for missing words." : ""}
            {uncertain ? " · Low confidence. Check every word." : ""}
          </strong>
          <details className="voice-versions">
            <summary>
              {versions.length > 1
                ? "Review alternatives"
                : "Original transcript"}
            </summary>
            <p>
              Edit individual words in the message box. Check allergies, amounts
              and negatives before sending.
            </p>
            {parts.map((part, index) => (
              <p key={index}>
                Segment {index + 1} ·{" "}
                {part.map(({ transcript, confidence }, rank) => {
                  const known =
                    typeof confidence === "number" &&
                    Number.isFinite(confidence) &&
                    confidence >= 0 &&
                    confidence <= 1;
                  const label =
                    transcript +
                    " (" +
                    (known
                      ? Math.round(confidence * 100) + "% confidence"
                      : "confidence unavailable") +
                    ")";
                  return (
                    <span key={rank}>
                      {rank > 0 ? " / " : ""}
                      {rank === 0 && (!known || confidence < 0.75) ? (
                        <mark>{label}</mark>
                      ) : (
                        label
                      )}
                    </span>
                  );
                })}
              </p>
            ))}
            {versions.map((v, i) => (
              <button
                key={v}
                type="button"
                disabled={blocked}
                onClick={() => setText(v)}
              >
                {i === 0 ? "Original" : "Alternative " + i} · {v}
              </button>
            ))}
          </details>
          <button
            type="button"
            onClick={() => {
              clear();
              setText("");
            }}
          >
            Discard draft
          </button>
          <button
            type="button"
            disabled={blocked}
            onClick={() => {
              clear();
              setText("");
              listen();
            }}
          >
            Record again
          </button>
        </div>
      );
    return (
      <div className="voice">
        {session !== "off" && sessionControls()}
        {EngineClass && session === "off" && !recording && (
          <>
            {" "}
            <button
              type="button"
              disabled={blocked || occupied || installing}
              aria-label="Start continuous voice"
              onClick={() => {
                allow(true);
                enable(false);
                // Preserve long capture across turns until the user stops it.
                sessionState("running");
              }}
            >
              <Mic size={16} />
              <span>
                Start <span className="voice-detail">continuous </span>voice
              </span>
            </button>
            <select
              aria-label="Speech language"
              disabled={blocked || recording || installing || session !== "off"}
              value={language}
              onChange={(e) => {
                choose(e.target.value);
                setPack("");
                report("");
              }}
            >
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hinglish / हिन्दी</option>
            </select>
          </>
        )}
        {session === "off" && !recording && (
          <button
            type="button"
            aria-expanded={enabled}
            aria-label="Voice settings"
            title="Voice settings"
            onClick={() => enable(!enabled)}
          >
            <SlidersHorizontal size={16} />
            <span className="voice-detail">Voice settings</span>
          </button>
        )}
        {session === "running" && recording && longRequest && (
          <button
            type="button"
            disabled={stopping.current}
            onClick={stopRecording}
          >
            Stop
          </button>
        )}
        {enabled &&
          (EngineClass ? (
            <div className="voice-settings">
              {!recording && pack === "available" && (
                <label>
                  <input
                    type="checkbox"
                    checked={local}
                    onChange={(e) => {
                      device(e.target.checked);
                      report("");
                    }}
                  />
                  On-device recognition
                </label>
              )}
              {!recording &&
                (pack === "downloadable" ||
                  pack === "downloading" ||
                  installing) &&
                EngineClass.install && (
                  <button
                    type="button"
                    disabled={installing || blocked}
                    onClick={install}
                  >
                    {installing ? "Downloading…" : "Download offline language"}
                  </button>
                )}
              {!recording && local && pack !== "available" && (
                <button type="button" onClick={() => device(false)}>
                  Use browser recognition
                </button>
              )}
              {recording ? (
                <>
                  <button
                    type="button"
                    onClick={stopRecording}
                    disabled={phase === "Transcribing…"}
                  >
                    <Square size={14} /> Stop
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      sessionRef.current === "running"
                        ? stopSession("paused")
                        : discard()
                    }
                  >
                    Discard
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={
                    blocked || occupied || installing || session !== "off"
                  }
                  className="record-once"
                  onClick={listen}
                >
                  Start recording
                </button>
              )}
              {!recording && (
                <label>
                  <input
                    type="checkbox"
                    checked={longRequest}
                    disabled={session !== "off"}
                    onChange={(e) => {
                      sessionStorage.setItem(
                        "twiggy.longRequest",
                        e.target.checked ? "yes" : "no",
                      );
                      setShortFollowUp(false);
                      setLongPreference(e.target.checked);
                    }}
                  />
                  Long request (50s)
                </label>
              )}
              <label>
                <input
                  type="checkbox"
                  checked={spoken}
                  onChange={(e) => {
                    allow(e.target.checked);
                    if (sessionRef.current === "running") stopSession("paused");
                    else silence();
                  }}
                />{" "}
                Read replies aloud
              </label>
              {session === "off" && !recording && (
                <div className="continuous-options">
                  <label>
                    <input
                      type="checkbox"
                      checked={spokenReview}
                      disabled={!autoSend}
                      onChange={(e) => setSpokenReview(e.target.checked)}
                    />
                    Read back supported meal searches for spoken review
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={autoSend}
                      onChange={(e) => {
                        setAutoSend(e.target.checked);
                        automatic.current = e.target.checked;
                      }}
                    />{" "}
                    Auto-send clear discovery requests, simple selections and
                    previews
                  </label>
                </div>
              )}
              <small>
                {local
                  ? "Recognition stays on device."
                  : "Browser speech services may process audio online."}{" "}
                Continuous voice reads the delivery address aloud. Confirm only
                after checking the order.
              </small>
            </div>
          ) : (
            <small>
              Speech recognition is unavailable in this browser. You can still
              type.
            </small>
          ))}
        {playing && (
          <button
            type="button"
            onClick={() =>
              sessionRef.current === "running"
                ? stopSession("paused")
                : silence()
            }
          >
            <VolumeX size={16} /> Stop playback
          </button>
        )}
        {session === "off" && !enabled && !playing && (
          <small>
            Hands-free mode can update your cart and reads your address aloud.
            Browser speech may use online services.
          </small>
        )}
        {recording && liveText && (
          <div
            className="live-transcript"
            ref={liveBox}
            aria-label="Live transcript"
            role="region"
            aria-live="off"
          >
            <strong>Hearing you · </strong>
            {liveText}
          </div>
        )}
        <small role="status">
          {recording && liveText
            ? "Live draft · words may change"
            : longRequest && phase === "Listening…"
              ? spokenReview && session === "running"
                ? "Speak, then pause for review."
                : "Listening… Press Stop when finished."
              : phase ||
                notice ||
                (blocked && enabled ? "Waiting for Genie…" : "")}
        </small>
      </div>
    );
  }
  return {
    draft,
    recording,
    controls,
    speak,
    spoken,
    clear,
    failSession,
    stopSession,
    running: () => sessionRef.current === "running",
  };
}

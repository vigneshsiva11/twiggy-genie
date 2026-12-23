import { useEffect, useRef, useState } from "react";
import { Mic, Square, VolumeX } from "lucide-react";

interface Recognition {
  lang: string;
  continuous?: boolean;
  processLocally?: boolean;
  onsoundstart?: () => void;
  onspeechstart?: () => void;
  onstart: () => void;
  onend: () => void;
  onnomatch: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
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
      return "No speech detected. Check your microphone and try again or type.";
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

export function useVoice(active: boolean, setText: (s: string) => void) {
  const mic = useRef<Recognition | null>(null);
  const audio = useRef<SpeechSynthesisUtterance | null>(null);
  const [language, choose] = useState("en-IN");
  const [longRequest, setLongRequest] = useState(false);
  const [phase, change] = useState("");
  const [notice, report] = useState("");
  const [uncertain, flag] = useState(false);
  const [draft, review] = useState(false);
  const [playing, play] = useState(false);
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
    audible.current = active && enabled && spoken;
  }, [active, enabled, spoken]);
  function silence() {
    if (audio.current) {
      audio.current = null;
      window.speechSynthesis.cancel();
    }
    play(false);
  }
  function discard() {
    const current = mic.current;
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
      discard();
      silence();
    }
    return () => {
      const current = mic.current;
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
    if (!EngineClass || mic.current || installing) return;
    if (!local && !navigator.onLine) {
      report(failure("network"));
      return;
    }
    if (local && pack !== "available") {
      report(
        "Device language unavailable. Download it or select browser recognition.",
      );
      return;
    }
    // Cancel our own playback before capture. If the browser still reports
    // active speech, keep the microphone closed until a new user gesture.
    silence();
    if (window.speechSynthesis?.speaking) {
      report("Audio still playing. Start recording again when quiet.");
      return;
    }
    report("");
    change("Waiting for microphone…");
    try {
      const current = new EngineClass();
      mic.current = current;
      current.lang = language;
      if (longRequest) current.continuous = true;
      if (local) current.processLocally = true;
      const valid = () => mic.current === current;
      // Browser sound events are hints only. Never retain audio or auto-send.
      let heardSound = false;
      current.onsoundstart = current.onspeechstart = () => {
        heardSound = true;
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
      current.onerror = ({ error }) => {
        if (!valid()) return;
        mic.current = null;
        change("");
        report(error === "no-speech" ? noResult() : failure(error));
      };
      current.onnomatch = () => {
        if (!valid()) return;
        discard();
        report("Speech unclear. Nothing sent. Try again or type.");
      };
      // Continuous recognition returns the cumulative result list on each
      // callback. Keep just the latest snapshot, scoped to this recording.
      let text = "";
      let lowConfidence = false;
      const finish = () => {
        if (!valid()) return;
        mic.current = null;
        change("");
        if (!text) return report(noResult());
        if (text.length > 600) return report("Try a shorter, clearer request.");
        flag(lowConfidence);
        setText(text);
        review(true);
      };
      current.onend = finish;
      current.onresult = ({ results }) => {
        if (!valid()) return;
        text = Array.from(results, (r) => r[0]?.transcript.trim() ?? "")
          .filter(Boolean)
          .join(" ");
        lowConfidence = Array.from(results).some(
          (r) => typeof r[0]?.confidence === "number" && r[0].confidence < 0.75,
        );
        if (!longRequest) finish();
      };
      current.start();
    } catch {
      discard();
      report("Could not start speech. Type instead.");
    }
  }
  function speak(text: string) {
    if (!audible.current || mic.current) return;
    if (
      /bearer\s|eyJ[\w-]+\.|password|api[_ -]?key|APPROVE HIGH VALUE|ACK BUDGET|https?:\/\//i.test(
        text,
      )
    ) {
      report("Review this reply on screen.");
      return;
    }
    silence();
    const fallback = () => {
      audio.current = null;
      play(false);
      report("Playback unavailable. Read the reply in chat.");
    };
    try {
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language;
      audio.current = utterance;
      utterance.onend = () => {
        if (audio.current === utterance) {
          audio.current = null;
          play(false);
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
    discard();
    silence();
    review(false);
    report("");
  }
  function stopRecording() {
    change("Transcribing…");
    try {
      mic.current?.stop();
    } catch {
      discard();
      report("Recording stopped. Try again or type.");
    }
  }
  const recording = !!phase;
  useEffect(() => {
    if (!recording) return;
    const transcribing = phase === "Transcribing…";
    const longCapture = longRequest && phase === "Listening…";
    const timeout = setTimeout(
      () => {
        if (mic.current) {
          if (longCapture) return stopRecording();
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
      silence();
      report("Playback timed out. Read the reply in chat.");
    }, 60000);
    return () => clearTimeout(timer);
  }, [playing]);
  function controls(blocked: boolean, occupied: boolean) {
    if (draft)
      return (
        <div className="voice review-bar">
          <strong role="status">
            Voice draft
            {longRequest && !uncertain ? " · Check for missing words." : ""}
            {uncertain ? " · Low confidence. Check every word." : ""}
          </strong>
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
        <button
          type="button"
          aria-expanded={enabled}
          onClick={() => {
            discard();
            silence();
            enable(!enabled);
          }}
        >
          <Mic size={16} /> Voice
        </button>
        {enabled &&
          (EngineClass ? (
            <>
              <select
                aria-label="Speech language"
                disabled={blocked || recording || installing}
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
                  <button type="button" onClick={discard}>
                    Discard
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={blocked || occupied || installing}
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
                    onChange={(e) => setLongRequest(e.target.checked)}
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
                    silence();
                  }}
                />{" "}
                Read replies aloud
              </label>
              <small>
                {local
                  ? "Recognition stays on device."
                  : "Browser speech services may process audio online."}{" "}
                Review text before sending.
              </small>
            </>
          ) : (
            <small>
              Speech recognition is unavailable in this browser. You can still
              type.
            </small>
          ))}
        {playing && (
          <button type="button" onClick={silence}>
            <VolumeX size={16} /> Stop playback
          </button>
        )}
        <small role="status">
          {longRequest && phase === "Listening…"
            ? "Listening… Press Stop when finished."
            : phase ||
              notice ||
              (blocked && enabled ? "Waiting for Genie…" : "")}
        </small>
      </div>
    );
  }
  return { draft, recording, controls, speak, spoken, clear };
}

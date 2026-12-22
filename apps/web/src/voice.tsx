import { useEffect, useRef, useState } from "react";
import { Mic, Square, VolumeX } from "lucide-react";

interface Recognition {
  lang: string;
  onstart: () => void;
  onend: () => void;
  onerror: (e: { error: string }) => void;
  onresult: (e: {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }) => void;
  start(): void;
  stop(): void;
  abort(): void;
}
type Engine = new () => Recognition;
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
  const [phase, change] = useState("");
  const [notice, report] = useState("");
  const [draft, review] = useState(false);
  const [playing, play] = useState(false);
  const [enabled, enable] = useState(false);
  const [spoken, allow] = useState(true);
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
    current?.abort();
    change("");
  }
  useEffect(() => {
    if (!active) {
      discard();
      silence();
    }
    return () => {
      const current = mic.current;
      mic.current = null;
      current?.abort();
      if (audio.current) {
        audio.current = null;
        window.speechSynthesis.cancel();
      }
    };
  }, [active]);
  function listen() {
    if (!EngineClass || mic.current) return;
    silence();
    report("");
    change("Waiting for microphone…");
    try {
      const current = new EngineClass();
      mic.current = current;
      current.lang = language;
      const valid = () => mic.current === current;
      current.onstart = () => {
        if (valid()) change("Listening…");
      };
      current.onerror = ({ error }) => {
        if (!valid()) return;
        mic.current = null;
        change("");
        report(
          ["not-allowed", "service-not-allowed"].includes(error)
            ? "Microphone blocked. Check site permissions or type instead."
            : error === "network"
              ? "Speech service offline. Try again or type."
              : error === "audio-capture"
                ? "No microphone available. Type instead."
                : "Speech unclear. Try again or type.",
        );
      };
      current.onend = () => {
        if (valid()) {
          mic.current = null;
          change("");
          report("No speech received. Try again or type.");
        }
      };
      current.onresult = ({ results }) => {
        if (!valid()) return;
        const text = Array.from(results, (r) => r[0]?.transcript ?? "")
          .join(" ")
          .trim();
        mic.current = null;
        change("");
        if (!text || text.length > 600) {
          report("Try a shorter, clearer request.");
          return;
        }
        setText(text);
        review(true);
      };
      current.start();
    } catch {
      discard();
      report("Could not start speech. Type instead.");
    }
  }
  function speak(text: string) {
    if (!audible.current) return;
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
  const recording = !!phase;
  useEffect(() => {
    if (!recording) return;
    const timeout = setTimeout(() => {
      if (mic.current) {
        discard();
        report("Recording timed out. Try again or type.");
      }
    }, 30000);
    return () => clearTimeout(timeout);
  }, [recording]);
  function controls(blocked: boolean, occupied: boolean) {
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
                disabled={blocked || recording}
                value={language}
                onChange={(e) => choose(e.target.value)}
              >
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hinglish / हिन्दी</option>
              </select>
              {recording ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      change("Transcribing…");
                      try {
                        mic.current?.stop();
                      } catch {
                        discard();
                        report("Recording stopped. Try again or type.");
                      }
                    }}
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
                  disabled={blocked || draft || occupied}
                  onClick={listen}
                >
                  Start recording
                </button>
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
                Browser speech services may process audio online. Review text
                before sending.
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
          {phase ||
            notice ||
            (draft
              ? "Voice draft · Edit before sending"
              : blocked && enabled
                ? "Waiting for Genie…"
                : "")}
        </small>
        {draft && (
          <button
            type="button"
            onClick={() => {
              clear();
              setText("");
            }}
          >
            Discard draft
          </button>
        )}
      </div>
    );
  }
  return { draft, recording, controls, speak, clear };
}

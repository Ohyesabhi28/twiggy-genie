import { useCallback, useEffect, useRef, useState } from "react";

type Recognition = {
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
};
type Recognizer = new () => Recognition;

function recognition() {
  const w = window as Window & { SpeechRecognition?: Recognizer; webkitSpeechRecognition?: Recognizer };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function useVoice(hinglish: boolean, setDraft: (text: string) => void) {
  const mic = useRef<Recognition | null>(null);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const [canSpeak, setCanSpeak] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);

  const silence = useCallback(() => {
    if (!utterance.current) return;
    utterance.current = null;
    window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  useEffect(() => {
    setCanSpeak(!!window.speechSynthesis && !!window.SpeechSynthesisUtterance);
    return () => {
      const active = mic.current;
      mic.current = null;
      active?.abort();
      silence();
    };
  }, [silence]);

  function dictate(draft: string) {
    if (mic.current) { mic.current.stop(); return; }
    silence();
    const Engine = recognition();
    if (!Engine || !window.isSecureContext) {
      setNotice("Dictation needs a supported browser on HTTPS or localhost. You can still type.");
      return;
    }
    setNotice("");
    try {
      const active = new Engine();
      mic.current = active;
      active.lang = hinglish ? "hi-IN" : "en-IN";
      active.onresult = e => {
        if (mic.current !== active) return;
        const text = Array.from(e.results, result => result[0].transcript).join(" ").trim();
        if (text) setDraft([draft.trim(), text].filter(Boolean).join(" "));
        setNotice(hinglish ? "Bhejne se pehle message check karein." : "Review your message before sending.");
      };
      active.onerror = e => {
        if (mic.current !== active) return;
        setNotice(e.error === "not-allowed" ? "Allow microphone access in your browser or type instead." :
          "Couldn’t hear you. Try the mic again or type your message.");
      };
      active.onend = () => {
        if (mic.current === active) { mic.current = null; setListening(false); }
      };
      setListening(true);
      active.start();
    } catch {
      setListening(false);
      mic.current = null;
      setNotice("Microphone unavailable. You can still type.");
    }
  }

  function read(text: string) {
    if (speaking) { silence(); return; }
    if (!canSpeak || !text) return;
    setNotice("");
    const speech = new SpeechSynthesisUtterance(text.replace(/\*\*|⚠/g, "").replace(/₹/g, " rupees "));
    speech.lang = /[\u0900-\u097f]/.test(text) ? "hi-IN" : "en-IN";
    utterance.current = speech;
    speech.onend = speech.onerror = (event: Event) => {
      if (utterance.current !== speech) return;
      utterance.current = null;
      setSpeaking(false);
      if (event.type === "error") setNotice("Playback unavailable. Check your device’s speech settings.");
    };
    setSpeaking(true);
    window.speechSynthesis.speak(speech);
  }

  return { listening, dictate, canSpeak, speaking, read, silence, notice, setNotice };
}

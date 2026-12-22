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

export function useVoice(hinglish: boolean, setDraft: (text: string) => void, api: string, token: string) {
  const mic = useRef<Recognition | null>(null);
  const recording = useRef<AbortController | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const [cloud, setCloud] = useState(false);
  const [processing, setProcessing] = useState(false);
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
      recording.current?.abort();
      silence();
    };
  }, [silence]);

  async function record(draft: string) {
    if (recording.current || mic.current) return;
    if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) {
      setNotice("Recording requires a supported browser and HTTPS or localhost.");
      return;
    }
    silence();
    const ac = new AbortController();
    recording.current = ac;
    setCloud(true);
    setListening(true);
    setNotice("");
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({audio:true});
      if (ac.signal.aborted) return;
      const type = ["audio/webm","audio/mp4","audio/ogg"].find(t => MediaRecorder.isTypeSupported(t));
      if (!type) throw new Error("Unsupported recording format.");
      const device = new MediaRecorder(stream, {mimeType:type, audioBitsPerSecond:64000});
      recorder.current = device;
      const chunks: Blob[] = [];
      await new Promise<void>((resolve,reject) => {
        const timer = setTimeout(() => { if (device.state === "recording") device.stop(); }, 20000);
        device.ondataavailable = e => chunks.push(e.data);
        device.onerror = () => { clearTimeout(timer); reject(new Error("Recording failed.")); };
        device.onstop = () => { clearTimeout(timer); resolve(); };
        ac.signal.addEventListener("abort", () => { if (device.state === "recording") device.stop(); }, {once:true});
        device.start();
      });
      stream.getTracks().forEach(track => track.stop());
      if (ac.signal.aborted) return;
      setProcessing(true);
      const res = await fetch(api + "/api/transcribe" + (hinglish ? "?lang=hi" : ""), {
        method:"POST", body:new Blob(chunks,{type}), headers:{authorization:"Bearer " + token},
        signal:AbortSignal.any([ac.signal,AbortSignal.timeout(22000)])
      });
      const body = await res.json();
      if (!res.ok || !body.text) throw new Error(body.error?.message ?? "No speech detected.");
      setDraft([draft.trim(),body.text].filter(Boolean).join(" "));
      setNotice("Review the transcript before sending.");
    } catch (e: any) {
      if (!ac.signal.aborted) setNotice(e.message || "Recording failed. Try typing instead.");
    } finally {
      stream?.getTracks().forEach(track => track.stop());
      recording.current = null;
      recorder.current = null;
      setCloud(false);
      setListening(false);
      setProcessing(false);
    }
  }

  function dictate(draft: string) {
    if (recording.current) {
      if (recorder.current?.state === "recording") recorder.current.stop();
      else recording.current.abort();
      return;
    }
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
      let received = false;
      active.lang = hinglish ? "hi-IN" : "en-IN";
      active.onresult = e => {
        if (mic.current !== active) return;
        const text = Array.from(e.results, result => result[0].transcript).join(" ").trim();
        received = !!text;
        if (text) setDraft([draft.trim(), text].filter(Boolean).join(" "));
        setNotice(hinglish ? "Bhejne se pehle message check karein." : "Review your message before sending.");
      };
      active.onerror = e => {
        if (mic.current !== active) return;
        received = true;
        setNotice(e.error === "not-allowed" ? "Allow microphone access in your browser or type instead." :
          "Couldn’t hear you. Try the mic again or type your message.");
      };
      active.onend = () => {
        if (mic.current === active) { mic.current = null; setListening(false); if (!received) setNotice("No transcript. Try Record with Groq or type instead."); }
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

  return { listening, cloud, processing, record, dictate, canSpeak, speaking, read, silence, notice, setNotice };
}

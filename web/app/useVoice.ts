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

function spokenText(text: string) {
  // Keep the visual receipt intact. Only narrate the known preview format.
  const preview = /^([^:\n]+): (\d+ × .+?)\. ₹([\d,]+) · (\d+) min · (.+?)\. Shall I place it\?([\s\S]*)$/.exec(text);
  if (preview) {
    const [, restaurant, items, total, minutes, address, warnings] = preview;
    const dishes = items.replace(/, (?=\d+ × )/g, " and ")
      .replace(/(\d+) × ([^,]+?) \(Regular\)/gi, "$1 regular $2")
      .replace(/(\d+) × /g, "$1 ").replace(/ +/g, " ").trim();
    text = `You've got ${dishes} from ${restaurant}. That's ₹${total}, with delivery to ${address} in about ${minutes} minutes.${warnings} Shall I place it?`;
  }
  return text.replace(/\*\*|⚠️?/g, "")
    .replace(/₹\d+ exceeds (₹\d+) budget\./g, "That's over your budget of $1.")
    .replace(/₹\s*(\d+(?:,\d+)*)/g, (_, amount: string) => amount.replaceAll(",", "") + " rupees")
    .replace(/\bETA\s+(\d+)\s*min\b/gi, "Delivery in $1 minutes")
    .replace(/(\d+)\s*×\s*/g, "$1 ")
    .replace(/\s*·\s*/g, ". ")
    .replace(/\s*\(Regular\)/gi, ", regular size")
    .replace(/\b(ord_[\w-]+)\b/g, "").trim();
}

function preferredVoice(hindi: boolean, hinglish: boolean) {
  const voices = speechSynthesis.getVoices().filter(v => v.lang.startsWith(hindi ? "hi" : "en"));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|premium|enhanced/i.test(v.name) ? 8 : 0) +
    (/[-_]IN$/i.test(v.lang) ? (hinglish ? 12 : 4) : 0) +
    (/Google/i.test(v.name) ? 3 : 0) + (/Heera/i.test(v.name) ? 1 : 0);
  return voices.sort((a,b) => score(b) - score(a))[0];
}

// Exact matches only. Never substitute a recording for a personalized reply.
const recordings = new Map([
  ["What kind of food are you in the mood for?", "mood"],
  ["Your cart is empty. What would you like to order?", "empty"],
  ["Shall I place this order? Reply yes to confirm.", "confirm"],
  ["How many would you like, from 1 to 20?", "quantity"],
  ["Which cart item should I replace?", "replace"],
  ["Please check your cart before trying again.", "retry"],
  ["No matching meal meets all your preferences. Would you like a different dish?", "meal"],
  ["No dessert matched your restrictions. Would you like another dish?", "dessert"],
  ["No matching replacement here within budget. Try a different dish?", "swap"],
  ["That’s a non-vegetarian dish and conflicts with your diet. Would you like a vegetarian alternative?", "vegetarian"],
]);

function createWorker() {
  return new Worker(new URL("./speech.worker.ts", import.meta.url));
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
  const worker = useRef<Worker | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const timeout = useRef<number | undefined>(undefined);

  const silence = useCallback(() => {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    if (audio.current) {
      clearTimeout(timeout.current);
      worker.current?.terminate();
      worker.current = null;
      void audio.current.close();
      audio.current = null;
      setNotice("");
    }
    setSpeaking(false);
  }, []);

  useEffect(() => {
    setCanSpeak(!!window.speechSynthesis && !!window.SpeechSynthesisUtterance);
    window.speechSynthesis?.getVoices();
    return () => {
      const active = mic.current;
      mic.current = null;
      active?.abort();
      recording.current?.abort();
      silence();
      worker.current?.terminate();
      worker.current = null;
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

  function deviceVoice(text: string) {
    const hindi = /[\u0900-\u097f]/.test(text);
    const speech = new SpeechSynthesisUtterance(text);
    speech.voice = preferredVoice(hindi, hinglish) ?? null;
    speech.lang = speech.voice?.lang ?? (hindi ? "hi-IN" : "en-IN");
    speech.rate = 0.96;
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

  function canUseNatural(reply: string) {
    const text = spokenText(reply);
    return !hinglish && !/[\u0900-\u097f]|\b(haan|kya|kar doon|hai|chahiye)\b/i.test(text) &&
      text.length <= 300 && !!window.AudioContext && !!window.Worker;
  }

  function prepare(reply: string, narrator: string) {
    if (worker.current || recordings.has(reply.trim()) || !canUseNatural(reply)) return;
    try {
      const pending = createWorker();
      worker.current = pending;
      pending.onerror = () => {
        if (worker.current === pending) worker.current = null;
        pending.terminate();
      };
      pending.postMessage({ text: "", narrator });
    } catch { /* Retry on play, with device speech as the fallback. */ }
  }

  function read(reply: string, narrator: string) {
    if (speaking) { silence(); return; }
    const text = spokenText(reply);
    if (!canSpeak || !text) return;
    setNotice("");
    // The local neural model is English-only. Never cut off a long reply.
    if (narrator === "device" || !canUseNatural(reply)) return deviceVoice(text);

    let ctx: AudioContext;
    try { ctx = new AudioContext({sampleRate: 24000}); } catch { return deviceVoice(text); }
    audio.current = ctx;
    let nextStart = 0;
    setSpeaking(true);
    const recordingId = recordings.get(reply.trim());
    setNotice(recordingId || worker.current ? "Preparing audio…" : "Loading natural voice… First download is about 100 MB.");
    const fallback = () => {
      if (audio.current !== ctx) return;
      silence();
      if (nextStart) setNotice("Playback interrupted. Tap read aloud to try again.");
      else {
        setNotice("Using your device voice because the selected voice couldn't load.");
        deviceVoice(text);
      }
    };
    const play = (buffer: AudioBuffer, last: boolean) => {
      if (audio.current !== ctx) return;
      clearTimeout(timeout.current);
      setNotice("");
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      if (!last) timeout.current = window.setTimeout(fallback, 90000);
      else source.onended = () => {
        if (audio.current !== ctx) return;
        audio.current = null;
        void ctx.close();
        setSpeaking(false);
      };
      nextStart = Math.max(ctx.currentTime, nextStart);
      source.start(nextStart);
      nextStart += buffer.duration + 0.12;
    };
    try {
      void ctx.resume().catch(fallback);
      if (recordingId) {
        timeout.current = window.setTimeout(fallback, 8000);
        const folder = narrator === "bella" ? "/voice/bella/" : "/voice/";
        void fetch(folder + recordingId + ".wav")
          .then(r => r.arrayBuffer()).then(bytes => ctx.decodeAudioData(bytes))
          .then(buffer => play(buffer, true)).catch(fallback);
        return;
      }
      worker.current ??= createWorker();
      timeout.current = window.setTimeout(fallback, 90000);
      worker.current.onerror = fallback;
      worker.current.onmessage = ({ data }) => {
        if (audio.current !== ctx) return;
        if (!data.samples?.length) return fallback();
        const buffer = ctx.createBuffer(1, data.samples.length, data.rate);
        buffer.copyToChannel(data.samples, 0);
        play(buffer, data.last);
      };
      worker.current.postMessage({ text, narrator });
    } catch { fallback(); }
  }

  return { listening, cloud, processing, record, dictate, canSpeak, canUseNatural, speaking, prepare, read, silence, notice, setNotice };
}

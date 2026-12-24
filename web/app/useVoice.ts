import { spokenText, speechParts } from "./speechText";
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
  const playback = useRef<AbortController | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const speech = useRef<{ key: string; controller: AbortController; parts: Promise<ArrayBuffer>[] } | null>(null);

  const silence = useCallback(() => {
    if (utterance.current) {
      utterance.current = null;
      window.speechSynthesis.cancel();
    }
    if (audio.current) {
      playback.current?.abort();
      playback.current = null;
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
      playback.current?.abort();
      playback.current = null;
      speech.current?.controller.abort();
      speech.current = null;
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
      text.length <= 300 && !!window.AudioContext;
  }

  // Start the server's model load early. The browser receives no model files.
  const warm = useCallback(() => {
    void fetch("/api/speech", { headers: { Authorization: "Bearer " + token } }).catch(() => {});
  }, [token]);

  // Server audio for the latest reply. Kept after Stop so replay does not synthesize again.
  function synthesize(reply: string, narrator: string) {
    const key = narrator + "\n" + reply.trim();
    if (speech.current?.key === key) return speech.current.parts;
    speech.current?.controller.abort();
    const controller = new AbortController();
    let previous: Promise<unknown> = Promise.resolve();
    // One part at a time, so the first is always generated first.
    const parts = speechParts(spokenText(reply)).map((_, part) => {
      const request = previous.then(async () => {
        const response = await fetch("/api/speech", {
          method: "POST", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]),
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
          body: JSON.stringify({ reply: reply.trim(), narrator, part }),
        });
        if (!response.ok) throw new Error("Speech unavailable");
        return response.arrayBuffer();
      });
      previous = request;
      return request;
    });
    const entry = { key, controller, parts };
    speech.current = entry;
    // Forget failures so the next tap tries again.
    void Promise.all(parts).catch(() => { if (speech.current === entry) speech.current = null; });
    return parts;
  }

  // Order previews take the longest to generate, so start before the tap.
  function prepare(reply: string, narrator: string) {
    if (!recordings.has(reply.trim()) && canUseNatural(reply) && speechParts(spokenText(reply)).length > 1) {
      synthesize(reply, narrator);
    }
  }

  function read(reply: string, narrator: string) {
    if (speaking) { silence(); return; }
    const text = spokenText(reply);
    if (!canSpeak || !text) return;
    setNotice("");
    // The neural model is English-only. Never cut off a long reply.
    if (narrator === "device" || !canUseNatural(reply)) return deviceVoice(text);

    let ctx: AudioContext;
    try { ctx = new AudioContext({sampleRate: 24000}); } catch { return deviceVoice(text); }
    audio.current = ctx;
    let nextStart = 0;
    setSpeaking(true);
    const recordingId = recordings.get(reply.trim());
    setNotice("Preparing audio…");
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
      setNotice("");
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);
      if (last) source.onended = () => {
        if (audio.current !== ctx) return;
        audio.current = null;
        void ctx.close();
        setSpeaking(false);
      };
      nextStart = Math.max(ctx.currentTime, nextStart);
      source.start(nextStart);
      nextStart += buffer.duration + 0.12;
    };
    const controller = new AbortController();
    playback.current = controller;
    async function load() {
      await ctx.resume();
      const folder = narrator === "bella" ? "/voice/bella/" : "/voice/";
      const parts = recordingId
        ? [fetch(folder + recordingId + ".wav", { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(8000)]) })
            .then(response => {
              if (!response.ok) throw new Error("Speech unavailable");
              return response.arrayBuffer();
            })]
        : synthesize(reply, narrator);
      for (let part = 0; part < parts.length; part++) {
        // Decoding detaches its input, so keep the cached copy intact.
        const buffer = await ctx.decodeAudioData((await parts[part]).slice(0));
        if (controller.signal.aborted) return;
        play(buffer, part === parts.length - 1);
      }
    }
    void load().catch(fallback);
  }

  return { listening, cloud, processing, record, dictate, canSpeak, canUseNatural, speaking, warm, prepare, read, silence, notice, setNotice };
}

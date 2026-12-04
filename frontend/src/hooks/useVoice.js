import { useCallback, useEffect, useRef, useState } from "react";

// Uses the browser's built-in Web Speech API: no extra packages or API keys.
// Recognition: Chrome, Edge, Safari. Synthesis: all modern browsers.
const SpeechRecognition =
  typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;
const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;

const ERROR_TEXT = {
  "not-allowed": "Microphone access is blocked. Allow it in your browser's address bar and try again.",
  "service-not-allowed": "Microphone access is blocked. Allow it in your browser's address bar and try again.",
  "no-speech": "I didn't hear anything. Tap the mic and try again.",
  "audio-capture": "No microphone was found on this device.",
  network: "Voice recognition needs an internet connection.",
};

/** Make a reply sound natural when read aloud. */
export function cleanForSpeech(text) {
  return text
    .replace(/₹\s?(\d+(?:,\d{2,3})*(?:\.\d+)?)(\s?(lakh|crore))?/gi, (_, n, __, unit) => `${n}${unit ? " " + unit : ""} rupees`)
    .replace(/\bIRS\b/g, "I R S")
    .replace(/\bCPF\b/g, "C P F")
    .replace(/\bBMS\b/g, "B M S")
    .replace(/\bCRS\b/g, "C R S")
    .replace(/\bPMC\b/g, "P M C")
    .replace(/\bBMI\b/g, "B M I")
    .replace(/mg\/dL/g, "milligrams per decilitre")
    .replace(/[*_#`>]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Long utterances get cut off by some browsers, so speak sentence by sentence.
function splitSentences(text) {
  const parts = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const chunks = [];
  let cur = "";
  for (const p of parts) {
    if ((cur + p).length > 180 && cur) {
      chunks.push(cur.trim());
      cur = p;
    } else cur += p;
  }
  if (cur.trim()) chunks.push(cur.trim());
  return chunks;
}

function pickVoice() {
  if (!synth) return null;
  const voices = synth.getVoices();
  const en = voices.filter((v) => v.lang?.toLowerCase().startsWith("en"));
  return (
    en.find((v) => v.lang === "en-IN" && /natural|google|neural/i.test(v.name)) ||
    en.find((v) => v.lang === "en-IN") ||
    en.find((v) => /natural|google|neural/i.test(v.name)) ||
    en.find((v) => v.default) ||
    en[0] ||
    null
  );
}

export default function useVoice() {
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [interim, setInterim] = useState("");
  const [error, setError] = useState("");

  const recRef = useRef(null);
  const heardRef = useRef("");
  const onFinalRef = useRef(null);
  const utterancesRef = useRef([]); // keep references so the browser doesn't garbage-collect them mid-speech
  const speakTokenRef = useRef(0);

  const recognitionSupported = Boolean(SpeechRecognition);
  const synthesisSupported = Boolean(synth);

  // Voices load asynchronously in Chrome
  useEffect(() => {
    if (!synth) return;
    const load = () => synth.getVoices();
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => synth.removeEventListener?.("voiceschanged", load);
  }, []);

  const cancelSpeech = useCallback(() => {
    speakTokenRef.current += 1;
    utterancesRef.current = [];
    synth?.cancel();
    setSpeaking(false);
  }, []);

  const speak = useCallback(
    (text, onDone) => {
      if (!synth || !text) {
        onDone?.();
        return;
      }
      synth.cancel();
      const token = ++speakTokenRef.current;
      const chunks = splitSentences(cleanForSpeech(text));
      const voice = pickVoice();
      if (!chunks.length) {
        onDone?.();
        return;
      }
      setSpeaking(true);
      utterancesRef.current = chunks.map((chunk, i) => {
        const u = new SpeechSynthesisUtterance(chunk);
        if (voice) {
          u.voice = voice;
          u.lang = voice.lang;
        } else u.lang = "en-IN";
        u.rate = 1;
        u.pitch = 1;
        const last = i === chunks.length - 1;
        u.onend = () => {
          if (token !== speakTokenRef.current) return; // cancelled or superseded
          if (last) {
            setSpeaking(false);
            onDone?.();
          }
        };
        u.onerror = () => {
          if (token !== speakTokenRef.current) return;
          if (last) setSpeaking(false);
        };
        return u;
      });
      utterancesRef.current.forEach((u) => synth.speak(u));
    },
    []
  );

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* already stopped */
    }
  }, []);

  /** Start listening once; `onFinal(text)` fires with the finished sentence. */
  const startListening = useCallback(
    (onFinal) => {
      if (!SpeechRecognition) return;
      cancelSpeech(); // never listen to ourselves
      setError("");
      try {
        recRef.current?.abort();
      } catch {
        /* ignore */
      }
      const rec = new SpeechRecognition();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      heardRef.current = "";
      onFinalRef.current = onFinal;

      rec.onstart = () => setListening(true);
      rec.onresult = (e) => {
        let text = "";
        for (let i = e.resultIndex; i < e.results.length; i++) text += e.results[i][0].transcript;
        heardRef.current = text;
        setInterim(text);
      };
      rec.onerror = (e) => {
        if (e.error !== "aborted") setError(ERROR_TEXT[e.error] || "Voice input stopped unexpectedly.");
        heardRef.current = "";
      };
      rec.onend = () => {
        setListening(false);
        setInterim("");
        const heard = heardRef.current.trim();
        heardRef.current = "";
        if (heard) onFinalRef.current?.(heard);
      };
      recRef.current = rec;
      try {
        rec.start();
      } catch {
        setError("Couldn't start the microphone. Try again.");
      }
    },
    [cancelSpeech]
  );

  const abortListening = useCallback(() => {
    heardRef.current = "";
    try {
      recRef.current?.abort();
    } catch {
      /* ignore */
    }
    setListening(false);
    setInterim("");
  }, []);

  // clean up when leaving the page
  useEffect(
    () => () => {
      try {
        recRef.current?.abort();
      } catch {
        /* ignore */
      }
      synth?.cancel();
    },
    []
  );

  return {
    recognitionSupported,
    synthesisSupported,
    listening,
    speaking,
    interim,
    error,
    clearError: () => setError(""),
    startListening,
    stopListening,
    abortListening,
    speak,
    cancelSpeech,
  };
}

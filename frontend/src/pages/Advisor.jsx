import { Headphones, Mic, Send, ShieldCheck, Sparkles, Square, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import api from "../api/client";
import useVoice from "../hooks/useVoice";

const STARTER_SUGGESTIONS = [
  "Which plan is best for me?",
  "What's my claim status?",
  "Explain my risk levels",
  "What is prior authorization?",
];

const GREETING = {
  role: "assistant",
  content:
    "Hi, I'm your InsureSync AI advisor. Ask me about your plans, claims, prior authorizations, health risks or your recommendation score. You can type, or tap the microphone and just talk to me.",
};

function VoiceBars({ className = "" }) {
  return (
    <span className={`inline-flex items-center gap-[3px] h-4 ${className}`} aria-hidden="true">
      {[0, 0.15, 0.3, 0.45, 0.2].map((d, i) => (
        <span key={i} className="voice-bar" style={{ animationDelay: `${d}s` }} />
      ))}
    </span>
  );
}

export default function Advisor() {
  const voice = useVoice();
  const [messages, setMessages] = useState([GREETING]);
  const [suggestions, setSuggestions] = useState(STARTER_SUGGESTIONS);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [voiceReplies, setVoiceReplies] = useState(true); // read answers aloud to spoken questions
  const [handsFree, setHandsFree] = useState(false); // keep listening after each answer
  const bottomRef = useRef(null);
  const messagesRef = useRef(messages);
  const voiceRepliesRef = useRef(voiceReplies);
  const handsFreeRef = useRef(handsFree);

  messagesRef.current = messages;
  voiceRepliesRef.current = voiceReplies;
  handsFreeRef.current = handsFree;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending, voice.interim]);

  const listen = useCallback(() => {
    // eslint-disable-next-line no-use-before-define
    voice.startListening((heard) => send(heard, true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice.startListening]);

  async function send(text, viaVoice = false) {
    const message = (text ?? input).trim();
    if (!message || sending) return;
    voice.cancelSpeech();

    const history = messagesRef.current
      .slice(1) // skip the static greeting
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((m) => [...m, { role: "user", content: message, viaVoice }]);
    setInput("");
    setSuggestions([]);
    setSending(true);

    let reply = "Sorry, I couldn't process that just now. Please try again in a moment.";
    let source;
    let chips = [];
    try {
      const { data } = await api.post("/advisor/chat", { message, history });
      reply = data.reply;
      source = data.source;
      chips = data.suggestions || [];
    } catch {
      /* keep the friendly error text */
    } finally {
      setSending(false);
    }

    setMessages((m) => [...m, { role: "assistant", content: reply, source }]);
    setSuggestions(chips.length ? chips : STARTER_SUGGESTIONS);

    const shouldSpeak = (viaVoice || handsFreeRef.current) && voiceRepliesRef.current && voice.synthesisSupported;
    if (shouldSpeak) {
      voice.speak(reply, () => {
        if (handsFreeRef.current) listen();
      });
    } else if (handsFreeRef.current && voice.recognitionSupported) {
      listen();
    }
  }

  function toggleMic() {
    if (voice.listening) {
      voice.stopListening();
    } else {
      listen();
    }
  }

  function toggleHandsFree() {
    if (handsFree) {
      setHandsFree(false);
      voice.abortListening();
      voice.cancelSpeech();
    } else {
      setHandsFree(true);
      listen();
    }
  }

  const status = voice.listening ? "listening" : voice.speaking ? "speaking" : null;

  return (
    <div className="max-w-3xl mx-auto flex flex-col h-[calc(100vh-8rem)]">
      <div className="mb-4 flex items-end justify-between gap-3">
        <div>
          <div className="eyebrow text-brand-dark mb-1.5 flex items-center gap-1.5">
            <Sparkles size={12} /> Voice &amp; Text Advisory
          </div>
          <h1 className="font-semibold text-3xl text-dark">Ask Your Advisor</h1>
        </div>

        {voice.synthesisSupported && (
          <div className="flex items-center gap-2 shrink-0">
            {voice.recognitionSupported && (
              <button
                type="button"
                onClick={toggleHandsFree}
                aria-pressed={handsFree}
                title="Hands-free: I'll keep listening after each answer"
                className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all ${
                  handsFree
                    ? "bg-brand text-white border-brand shadow-sm"
                    : "bg-white/90 border-line text-muted hover:border-brand hover:text-brand-dark"
                }`}
              >
                <Headphones size={13} /> Hands-free
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (voiceReplies) voice.cancelSpeech();
                setVoiceReplies((v) => !v);
              }}
              aria-pressed={voiceReplies}
              title={voiceReplies ? "Spoken answers are on" : "Spoken answers are off"}
              className={`flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-full border transition-all ${
                voiceReplies
                  ? "bg-white/90 border-brand text-brand-dark"
                  : "bg-white/90 border-line text-muted hover:border-brand"
              }`}
            >
              {voiceReplies ? <Volume2 size={13} /> : <VolumeX size={13} />}
              {voiceReplies ? "Voice on" : "Voice off"}
            </button>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 pr-1" aria-live="polite">
        {messages.map((m, i) => (
          <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
            {m.role === "assistant" && (
              <div className="w-8 h-8 rounded-full bg-dark flex items-center justify-center shrink-0 mr-2.5 mt-0.5">
                <ShieldCheck size={14} className="text-brand-mid" />
              </div>
            )}
            <div className={`max-w-[80%] ${m.role === "user" ? "" : "group"}`}>
              <div
                className={`rounded-lg px-4 py-2.5 text-sm leading-relaxed whitespace-pre-line ${
                  m.role === "user"
                    ? "bg-brand text-white rounded-tr-sm"
                    : "bg-white border border-line text-dark rounded-tl-sm shadow-card"
                }`}
              >
                {m.viaVoice && <Mic size={11} className="inline mr-1.5 -mt-0.5 opacity-80" />}
                {m.content}
              </div>
              {m.role === "assistant" && i > 0 && voice.synthesisSupported && (
                <button
                  type="button"
                  onClick={() => voice.speak(m.content)}
                  className="mt-1 ml-1 text-[11px] text-muted hover:text-brand-dark flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity"
                >
                  <Volume2 size={11} /> Listen
                </button>
              )}
            </div>
          </div>
        ))}
        {sending && (
          <div className="flex items-center gap-2 pl-10">
            <div className="flex gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-muted-light animate-bounce [animation-delay:-0.3s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-light animate-bounce [animation-delay:-0.15s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-muted-light animate-bounce" />
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="mt-4">
        {/* live voice status */}
        {(status || voice.error || !voice.recognitionSupported) && (
          <div
            className={`mb-3 rounded-lg px-4 py-2.5 text-sm flex items-center gap-3 border ${
              voice.error
                ? "bg-warn-light border-warn/30 text-warn"
                : "bg-brand-light/80 border-brand/20 text-brand-dark"
            }`}
          >
            {voice.error ? (
              <span className="flex-1">{voice.error}</span>
            ) : status === "listening" ? (
              <>
                <VoiceBars className="text-brand" />
                <span className="flex-1 min-w-0 truncate">
                  {voice.interim ? `“${voice.interim}”` : "Listening… go ahead and ask."}
                </span>
              </>
            ) : status === "speaking" ? (
              <>
                <VoiceBars className="text-brand" />
                <span className="flex-1">Speaking…</span>
                <button
                  type="button"
                  onClick={voice.cancelSpeech}
                  className="flex items-center gap-1 text-xs px-2.5 py-1 rounded-full bg-white border border-brand/30 hover:bg-brand hover:text-white transition-colors"
                >
                  <Square size={10} fill="currentColor" /> Stop
                </button>
              </>
            ) : (
              <span className="flex-1 text-muted">
                Voice input isn't supported in this browser. Try Chrome, Edge or Safari, or type your question.
              </span>
            )}
          </div>
        )}

        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-2 mb-3">
            {suggestions.map((s) => (
              <button
                key={s}
                onClick={() => send(s)}
                disabled={sending}
                className="text-xs px-3 py-1.5 rounded-full border border-line bg-white/90 text-muted hover:border-brand hover:text-brand-dark hover:bg-brand-light/60 transition-all disabled:opacity-50"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex gap-2"
        >
          <input
            value={voice.listening && voice.interim ? voice.interim : input}
            onChange={(e) => setInput(e.target.value)}
            readOnly={voice.listening}
            placeholder={voice.listening ? "Listening…" : "Ask about your policy, claims, or coverage..."}
            aria-label="Your question"
            className="flex-1 border border-line rounded-full px-4 py-2.5 text-sm bg-white/95 focus:border-brand focus:ring-2 focus:ring-brand/10 outline-none transition-all"
          />
          {voice.recognitionSupported && (
            <button
              type="button"
              onClick={toggleMic}
              aria-label={voice.listening ? "Stop listening" : "Speak your question"}
              title={voice.listening ? "Stop listening" : "Speak your question"}
              className={`w-11 h-11 shrink-0 rounded-full flex items-center justify-center transition-all shadow-sm ${
                voice.listening
                  ? "bg-danger text-white mic-listening"
                  : "bg-white border border-brand text-brand hover:bg-brand hover:text-white"
              }`}
            >
              {voice.listening ? <Square size={14} fill="currentColor" /> : <Mic size={18} />}
            </button>
          )}
          <button
            type="submit"
            disabled={sending || !input.trim()}
            aria-label="Send"
            className="w-11 h-11 shrink-0 rounded-full bg-brand text-white flex items-center justify-center hover:bg-brand-dark transition-all disabled:opacity-60 shadow-sm"
          >
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}

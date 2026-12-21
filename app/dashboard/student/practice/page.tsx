"use client";
import { useEffect, useRef, useState } from "react";
import { practiceApi } from "@/lib/api";
import { Badge, Button, Card, CardBody, ErrorBox, LoadingScreen, PageHeader, showToast } from "@/components/ui";
import {
  BookOpen,
  CheckCircle2,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";

type Mode = "free" | "roleplay" | "grammar";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  correction_es?: string;
  tip_es?: string;
  follow_up_en?: string;
  used_voice?: boolean;
}

function DoriAvatar({ speaking, listening, thinking }: { speaking: boolean; listening: boolean; thinking: boolean }) {
  const active = speaking || listening || thinking;
  return (
    <div className="relative flex items-center justify-center w-24 h-24 sm:w-28 sm:h-28 flex-shrink-0">
      <div
        className={
          "absolute inset-0 rounded-full transition-all duration-300 " +
          (speaking
            ? "bg-[#3D6FF5]/20 animate-ping"
            : listening
              ? "bg-[#FF6B4A]/25 animate-ping"
              : thinking
                ? "bg-amber-400/20 animate-pulse"
                : "bg-blue-100/60")
        }
      />
      <div
        className={
          "relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#3D6FF5] to-[#1B3A8C] p-1 shadow-lg transition-transform duration-300 " +
          (active ? "scale-105" : "")
        }
      >
        <svg viewBox="0 0 120 120" className="w-full h-full rounded-full bg-[#EEF3FF]" aria-label="Avatar animado Dori">
          <circle cx="60" cy="60" r="58" fill="#EEF3FF" />
          <path d="M26 116 C32 92, 88 92, 94 116 Z" fill="#3D6FF5" />
          <path d="M49 95 L60 107 L71 95" fill="#FF6B4A" />
          <path d="M24 60 C24 34, 96 34, 96 60" fill="none" stroke="#16224A" strokeWidth="6" strokeLinecap="round" />
          <rect x="17" y="52" width="12" height="22" rx="6" fill="#FF6B4A" />
          <rect x="91" y="52" width="12" height="22" rx="6" fill="#FF6B4A" />
          <circle cx="60" cy="62" r="30" fill="#FFE0C2" />
          <path d="M31 56 C33 34, 87 34, 89 56 C80 45, 42 45, 31 56 Z" fill="#16224A" />
          <circle cx="49" cy="61" r="4" fill="#16224A" />
          <circle cx="71" cy="61" r="4" fill="#16224A" />
          <circle cx="50.5" cy="59.5" r="1.3" fill="#FFFFFF" />
          <circle cx="72.5" cy="59.5" r="1.3" fill="#FFFFFF" />
          <circle cx="41" cy="68" r="4" fill="#FF6B4A" opacity="0.25" />
          <circle cx="79" cy="68" r="4" fill="#FF6B4A" opacity="0.25" />
          {speaking ? (
            <ellipse cx="60" cy="75" rx="8" ry="6" fill="#16224A">
              <animate attributeName="ry" values="2;7;3;6;2" dur="0.45s" repeatCount="indefinite" />
            </ellipse>
          ) : listening ? (
            <circle cx="60" cy="75" r="4.5" fill="#FF6B4A">
              <animate attributeName="r" values="3.5;5.5;3.5" dur="0.7s" repeatCount="indefinite" />
            </circle>
          ) : (
            <path d="M51 73 Q60 81 69 73" fill="none" stroke="#16224A" strokeWidth="3.2" strokeLinecap="round" />
          )}
          {speaking && (
            <g stroke="#3D6FF5" strokeWidth="2.5" strokeLinecap="round" fill="none">
              <path d="M10 56 Q6 63 10 70">
                <animate attributeName="opacity" values="0.2;1;0.2" dur="0.6s" repeatCount="indefinite" />
              </path>
              <path d="M110 56 Q114 63 110 70">
                <animate attributeName="opacity" values="0.2;1;0.2" dur="0.6s" repeatCount="indefinite" />
              </path>
            </g>
          )}
        </svg>
      </div>
    </div>
  );
}

const MODES: { key: Mode; label: string; desc: string; starter: string }[] = [
  {
    key: "free",
    label: "Conversación libre",
    desc: "Habla de tu día, intereses o metas",
    starter: "Hi Dori! Let's practice everyday English conversation.",
  },
  {
    key: "roleplay",
    label: "Situaciones reales",
    desc: "Café, viaje, entrevista o trabajo",
    starter: "Let's do a roleplay ordering food at a restaurant.",
  },
  {
    key: "grammar",
    label: "Gramática y corrección",
    desc: "Practica frases y mejora tus errores",
    starter: "Can you help me practice the past tense with short sentences?",
  },
];

export default function StudentPracticePage() {
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [tab, setTab] = useState<"tutor" | "challenge">("tutor");

  const [mode, setMode] = useState<Mode>("free");
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const [usedVoiceInTurn, setUsedVoiceInTurn] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hello! I'm Dori, your English practice tutor. Write or tap the microphone to start practicing today!",
      tip_es: "Puedes escribir o hablar en inglés. Te responderé a tu nivel y te daré correcciones amables en español.",
      follow_up_en: "How is your day going so far?",
    },
  ]);

  const [challenge, setChallenge] = useState<any>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [blankAnswer, setBlankAnswer] = useState("");
  const [blankChecked, setBlankChecked] = useState<null | "ok" | "wrong">(null);

  const recognitionRef = useRef<any>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      setSpeechSupported(Boolean(SR));
    }
    practiceApi
      .status()
      .then((s) => {
        setStatus(s);
        setLoading(false);
      })
      .catch((e: any) => {
        setErr(e?.message || "No se pudo cargar la práctica libre.");
        setLoading(false);
      });
    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {}
      }
    };
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [turns, sending]);

  const speakEnglish = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("error", "Tu navegador no soporta lectura en voz alta.");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "en-US";
    utter.rate = 0.95;
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  };

  const toggleMicrophone = () => {
    if (typeof window === "undefined") return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      showToast("error", "Tu navegador no soporta dictado por voz. Puedes escribir normalmente.");
      return;
    }
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }
    const rec = new SR();
    rec.lang = "en-US";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onstart = () => setIsListening(true);
    rec.onend = () => setIsListening(false);
    rec.onerror = () => {
      setIsListening(false);
      showToast("error", "No se pudo escuchar el micrófono. Verifica el permiso o escribe tu mensaje.");
    };
    rec.onresult = (event: any) => {
      const transcript = event?.results?.[0]?.[0]?.transcript || "";
      if (transcript) {
        setInput((prev) => (prev ? prev + " " + transcript : transcript));
        setUsedVoiceInTurn(true);
      }
    };
    recognitionRef.current = rec;
    rec.start();
  };

  const sendMessage = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    if (status && status.remaining <= 0) {
      showToast("error", "Ya alcanzaste tu límite diario de mensajes. Vuelve mañana.");
      return;
    }

    const userTurn: ChatTurn = {
      id: "u-" + Date.now(),
      role: "user",
      text,
      used_voice: usedVoiceInTurn,
    };
    const historyPayload = turns.slice(-6).map((t) => ({ role: t.role, text: t.text }));
    setTurns((prev) => [...prev, userTurn]);
    setInput("");
    setUsedVoiceInTurn(false);
    setSending(true);

    try {
      const res = await practiceApi.tutor({
        message: text,
        mode,
        used_voice: userTurn.used_voice,
        history: historyPayload,
      });
      const botTurn: ChatTurn = {
        id: "a-" + Date.now(),
        role: "assistant",
        text: res.reply_en,
        correction_es: res.correction_es,
        tip_es: res.tip_es,
        follow_up_en: res.follow_up_en,
      };
      setTurns((prev) => [...prev, botTurn]);
      if (res.usage) {
        setStatus((prev: any) => (prev ? { ...prev, ...res.usage } : prev));
      }
      if (autoSpeak && res.reply_en) {
        speakEnglish(res.follow_up_en ? res.reply_en + " " + res.follow_up_en : res.reply_en);
      }
    } catch (e: any) {
      showToast("error", e?.message || "No se pudo responder en este momento.");
    } finally {
      setSending(false);
    }
  };

  const loadDailyChallenge = async () => {
    setLoadingChallenge(true);
    setBlankAnswer("");
    setBlankChecked(null);
    try {
      const res = await practiceApi.dailyChallenge();
      setChallenge(res.challenge);
    } catch (e: any) {
      showToast("error", e?.message || "No se pudo generar el mini reto diario.");
    } finally {
      setLoadingChallenge(false);
    }
  };

  const checkFillBlank = () => {
    if (!challenge?.fill_blank?.answer) return;
    const expected = String(challenge.fill_blank.answer).trim().toLowerCase();
    const got = blankAnswer.trim().toLowerCase();
    setBlankChecked(got === expected ? "ok" : "wrong");
  };

  if (loading) return <LoadingScreen />;
  if (err) return <ErrorBox message={err} />;

  const used = status?.messages_used ?? 0;
  const limit = status?.daily_limit ?? 15;
  const remaining = status?.remaining ?? Math.max(0, limit - used);
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div className="max-w-4xl mx-auto pb-8">
      <PageHeader
        title="Práctica libre y Tutor IA"
        subtitle="Practica inglés a tu ritmo por texto o voz con Dori, adaptado a tu nivel CEFR."
      />

      <Card className="mb-5 overflow-hidden border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-orange-50/40">
        <CardBody className="p-4 sm:p-5">
          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap">
            <DoriAvatar speaking={isSpeaking} listening={isListening} thinking={sending} />
            <div className="flex-1 min-w-[200px]">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-lg font-extrabold text-[#16224A]">Dori · Tu tutor de inglés</h2>
                <Badge color="blue">Nivel {status?.level_code || "A1"}</Badge>
                <Badge color="amber">Práctica libre · Sin nota oficial</Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mb-3">
                {isSpeaking
                  ? "🔊 Dori está hablando en inglés..."
                  : isListening
                    ? "🎙️ Escuchando tu voz en inglés..."
                    : sending
                      ? "✨ Preparando tu respuesta y correcciones..."
                      : "Escribe o usa el micrófono para conversar. Tus errores aquí no afectan tus notas."}
              </p>

              <div className="bg-white/90 rounded-xl border border-slate-200 p-2.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-700 mb-1">
                  <span>Mensajes hoy ({status?.plan_name || "Tu plan"})</span>
                  <span className={remaining === 0 ? "text-red-600 font-bold" : "text-[#3D6FF5] font-bold"}>
                    {used} / {limit} mensajes hoy
                  </span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={"h-full transition-all " + (remaining === 0 ? "bg-red-500" : "bg-gradient-to-r from-[#3D6FF5] to-[#FF6B4A]")}
                    style={{ width: pct + "%" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {!status?.ai_ready && (
            <div className="mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
              ⚠️ El servidor aún no tiene configurada la clave de Gemini. Cuando esté activa, podrás conversar con Dori aquí mismo.
            </div>
          )}
        </CardBody>
      </Card>

      <div className="flex gap-2 mb-4">
        <button
          type="button"
          onClick={() => setTab("tutor")}
          className={
            "flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-bold transition inline-flex items-center justify-center gap-2 " +
            (tab === "tutor"
              ? "bg-[#3D6FF5] text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50")
          }
        >
          <Sparkles size={16} /> Tutor de texto y voz
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("challenge");
            if (!challenge && !loadingChallenge) loadDailyChallenge();
          }}
          className={
            "flex-1 sm:flex-none px-4 py-2.5 rounded-xl text-sm font-bold transition inline-flex items-center justify-center gap-2 " +
            (tab === "challenge"
              ? "bg-[#FF6B4A] text-white shadow-sm"
              : "bg-white text-slate-600 border border-slate-200 hover:bg-slate-50")
          }
        >
          <BookOpen size={16} /> Mini reto diario
        </button>
      </div>

      {tab === "tutor" ? (
        <Card>
          <CardBody className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
              <div className="flex gap-1.5 flex-wrap">
                {MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setMode(m.key)}
                    className={
                      "px-3 py-1.5 rounded-full text-xs font-bold transition " +
                      (mode === m.key
                        ? "bg-[#16224A] text-white"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200")
                    }
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = !autoSpeak;
                  setAutoSpeak(next);
                  if (!next && typeof window !== "undefined" && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                    setIsSpeaking(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white"
              >
                {autoSpeak ? <Volume2 size={14} className="text-[#3D6FF5]" /> : <VolumeX size={14} />}
                {autoSpeak ? "Voz automática: Sí" : "Voz automática: No"}
              </button>
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 mb-4">
              {turns.map((t) => (
                <div key={t.id} className={t.role === "user" ? "flex justify-end" : "flex justify-start"}>
                  <div
                    className={
                      "max-w-[90%] sm:max-w-[80%] rounded-2xl p-3.5 text-sm shadow-sm " +
                      (t.role === "user"
                        ? "bg-[#3D6FF5] text-white rounded-br-sm"
                        : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-sm")
                    }
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{t.text}</p>

                    {t.role === "assistant" && (
                      <div className="mt-2.5 space-y-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => speakEnglish(t.follow_up_en ? t.text + " " + t.follow_up_en : t.text)}
                            className="inline-flex items-center gap-1 text-xs font-bold text-[#3D6FF5] hover:underline"
                          >
                            <Volume2 size={14} /> Escuchar en inglés
                          </button>
                        </div>

                        {t.correction_es && (
                          <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-950">
                            <span className="font-bold">✏️ Corrección amable: </span>
                            {t.correction_es}
                          </div>
                        )}

                        {t.tip_es && (
                          <div className="rounded-xl bg-blue-50 border border-blue-100 p-2.5 text-xs text-blue-950">
                            <span className="font-bold">💡 Consejo: </span>
                            {t.tip_es}
                          </div>
                        )}

                        {t.follow_up_en && (
                          <div className="pt-1 border-t border-slate-200/80 text-xs text-slate-700">
                            <span className="font-bold text-[#16224A]">👉 Siguiente pregunta: </span>
                            {t.follow_up_en}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {sending && (
                <div className="flex justify-start">
                  <div className="rounded-2xl bg-slate-100 px-4 py-2.5 text-xs text-slate-500 animate-pulse">
                    Dori está pensando tu respuesta...
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {turns.length <= 1 && (
              <div className="mb-3 flex gap-2 flex-wrap">
                {MODES.map((m) => (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => {
                      setMode(m.key);
                      setInput(m.starter);
                    }}
                    className="text-xs px-3 py-1.5 rounded-full bg-blue-50 text-[#1B3A8C] hover:bg-blue-100 font-medium transition"
                  >
                    “{m.starter}”
                  </button>
                ))}
              </div>
            )}

            <div className="flex gap-2 items-center">
              <button
                type="button"
                onClick={toggleMicrophone}
                title={speechSupported ? "Dictar en inglés con micrófono" : "Dictado no disponible en este navegador"}
                className={
                  "p-3 rounded-xl border transition flex-shrink-0 " +
                  (isListening
                    ? "bg-[#FF6B4A] text-white border-[#FF6B4A] animate-pulse"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50")
                }
              >
                {isListening ? <MicOff size={18} /> : <Mic size={18} />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder="Escribe o dicta en inglés..."
                disabled={sending || remaining === 0}
                className="flex-1 px-3.5 py-2.5 text-sm border border-slate-200 rounded-xl focus:outline-none focus:border-[#3D6FF5]"
              />
              <Button onClick={() => sendMessage()} disabled={sending || !input.trim() || remaining === 0}>
                <Send size={16} />
              </Button>
            </div>

            {!speechSupported && (
              <p className="text-[11px] text-slate-500 mt-2">
                ℹ️ Tu navegador no admite dictado por micrófono, pero puedes escribir y escuchar las respuestas de Dori normalmente.
              </p>
            )}
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardBody className="p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2 flex-wrap mb-4">
              <div>
                <h3 className="font-extrabold text-base text-[#16224A]">
                  {challenge?.title || "Mini reto diario"}
                </h3>
                <p className="text-xs text-slate-500">
                  Adaptado a tu nivel {status?.level_code || "A1"} · Práctica libre (sin nota oficial)
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={loadDailyChallenge} disabled={loadingChallenge}>
                <RefreshCw size={14} className={loadingChallenge ? "animate-spin mr-1.5" : "mr-1.5"} />
                {loadingChallenge ? "Generando..." : "Nuevo reto"}
              </Button>
            </div>

            {loadingChallenge && !challenge ? (
              <div className="py-10 text-center text-sm text-slate-500">Preparando tu mini reto de hoy...</div>
            ) : challenge ? (
              <div className="space-y-5">
                {Array.isArray(challenge.vocabulary) && challenge.vocabulary.length > 0 && (
                  <div>
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                      1. Vocabulario clave
                    </h4>
                    <div className="grid sm:grid-cols-3 gap-2.5">
                      {challenge.vocabulary.map((v: any, idx: number) => (
                        <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                          <div className="flex items-center justify-between gap-1 mb-1">
                            <span className="font-extrabold text-[#16224A] text-sm">{v.word}</span>
                            <button
                              type="button"
                              onClick={() => speakEnglish(v.word + ". " + (v.example_en || ""))}
                              className="text-[#3D6FF5] hover:opacity-80"
                              title="Escuchar"
                            >
                              <Volume2 size={15} />
                            </button>
                          </div>
                          <p className="text-xs text-[#FF6B4A] font-semibold mb-1">{v.meaning_es}</p>
                          <p className="text-xs text-slate-600 italic">“{v.example_en}”</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {challenge.fill_blank && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#3D6FF5] mb-1.5">
                      2. Completa la frase
                    </h4>
                    <p className="text-sm font-bold text-[#16224A] mb-1">{challenge.fill_blank.sentence}</p>
                    {challenge.fill_blank.hint_es && (
                      <p className="text-xs text-slate-600 mb-3">💡 Pista: {challenge.fill_blank.hint_es}</p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <input
                        type="text"
                        value={blankAnswer}
                        onChange={(e) => {
                          setBlankAnswer(e.target.value);
                          setBlankChecked(null);
                        }}
                        placeholder="Escribe la palabra que falta..."
                        className="flex-1 min-w-[180px] px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                      />
                      <Button size="sm" onClick={checkFillBlank} disabled={!blankAnswer.trim()}>
                        Comprobar
                      </Button>
                    </div>
                    {blankChecked === "ok" && (
                      <p className="text-xs font-bold text-emerald-700 mt-2 inline-flex items-center gap-1">
                        <CheckCircle2 size={14} /> ¡Excelente! Respuesta correcta: “{challenge.fill_blank.answer}”.
                      </p>
                    )}
                    {blankChecked === "wrong" && (
                      <p className="text-xs font-semibold text-amber-800 mt-2">
                        Casi 😉 Intenta de nuevo o prueba con: <strong>{challenge.fill_blank.answer}</strong>.
                      </p>
                    )}
                  </div>
                )}

                {challenge.speaking_prompt && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-4">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#FF6B4A] mb-1.5">
                      3. Práctica oral / escrita
                    </h4>
                    <p className="text-sm font-bold text-[#16224A] mb-1">{challenge.speaking_prompt.question_en}</p>
                    {challenge.speaking_prompt.tip_es && (
                      <p className="text-xs text-slate-600 mb-3">💡 {challenge.speaking_prompt.tip_es}</p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => speakEnglish(challenge.speaking_prompt.question_en)}
                      >
                        <Volume2 size={14} className="mr-1.5" /> Escuchar pregunta
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          setTab("tutor");
                          setMode("free");
                          setInput("I want to answer today's challenge: " + challenge.speaking_prompt.question_en + " — ");
                        }}
                      >
                        Responder con Dori →
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center">
                <Button onClick={loadDailyChallenge}>Cargar mini reto de hoy</Button>
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}

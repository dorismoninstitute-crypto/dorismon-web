"use client";
import { useEffect, useRef, useState } from "react";
import { practiceApi } from "@/lib/api";
import { browserVoiceProvider } from "@/lib/voiceProvider";
import { Badge, Button, Card, CardBody, ErrorBox, LoadingScreen, PageHeader, showToast } from "@/components/ui";
import {
  BookOpen,
  CheckCircle2,
  Headphones,
  Layers,
  Mic,
  MicOff,
  RefreshCw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";

type Mode = "free" | "roleplay" | "grammar";
type TabKey = "tutor" | "vocab" | "listening" | "challenge";

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  correction_es?: string;
  tip_es?: string;
  follow_up_en?: string;
  used_voice?: boolean;
}

interface VocabCard {
  id: string;
  word: string;
  phonetic: string;
  meaning_es: string;
  example_en: string;
}

interface ListeningItem {
  id: string;
  full_sentence: string;
  sentence_with_blank: string;
  answer: string;
  hint_es: string;
}

function DoriAvatar({ speaking, listening }: { speaking: boolean; listening: boolean }) {
  return (
    <div className="relative flex items-center justify-center w-20 h-20 sm:w-28 sm:h-28 flex-shrink-0">
      <div
        className={
          "absolute inset-0 rounded-full transition-all duration-300 " +
          (speaking ? "bg-[#3D6FF5]/20 animate-ping" : listening ? "bg-[#FF6B4A]/20" : "bg-blue-100/60")
        }
      />
      <div
        className={
          "relative w-18 h-18 sm:w-24 sm:h-24 rounded-full bg-gradient-to-br from-[#3D6FF5] to-[#1B3A8C] p-1 shadow-lg transition-transform duration-300 " +
          (speaking ? "scale-105" : "")
        }
      >
        <svg viewBox="0 0 120 120" className="w-full h-full rounded-full bg-[#EEF3FF]" aria-label="Avatar ilustrado Dori">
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
    desc: "Habla de tu día, gustos o metas",
    starter: "Hi Dori! Today I want to practice talking about my daily routine.",
  },
  {
    key: "roleplay",
    label: "Roleplay práctico",
    desc: "Café, entrevista, aeropuerto o hotel",
    starter: "Hi! Can we do a short roleplay at a coffee shop?",
  },
  {
    key: "grammar",
    label: "Gramática aplicada",
    desc: "Frases cortas con corrección clara",
    starter: "Yesterday I go to the park with my friends. Is that correct?",
  },
];

export default function StudentPracticePage() {
  const [status, setStatus] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  const [tab, setTab] = useState<TabKey>("tutor");
  const [mode, setMode] = useState<Mode>("free");
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const [autoSpeak, setAutoSpeak] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [usedVoiceInTurn, setUsedVoiceInTurn] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);

  // Mini reto diario
  const [challenge, setChallenge] = useState<any>(null);
  const [loadingChallenge, setLoadingChallenge] = useState(false);
  const [blankAnswer, setBlankAnswer] = useState("");
  const [blankChecked, setBlankChecked] = useState<null | "ok" | "wrong">(null);

  // Vocabulario (tarjetas)
  const [vocabCards, setVocabCards] = useState<VocabCard[]>([]);
  const [loadingVocab, setLoadingVocab] = useState(false);
  const [flippedIds, setFlippedIds] = useState<Record<string, boolean>>({});
  const [masteredIds, setMasteredIds] = useState<Record<string, boolean>>({});

  // Escuchar y completar
  const [listeningItems, setListeningItems] = useState<ListeningItem[]>([]);
  const [loadingListening, setLoadingListening] = useState(false);
  const [listenAnswers, setListenAnswers] = useState<Record<string, string>>({});
  const [listenResults, setListenResults] = useState<Record<string, "ok" | "wrong">>({});

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSpeechSupported(browserVoiceProvider.isSpeechRecognitionSupported());
    practiceApi
      .status()
      .then((s) => {
        setStatus(s);
        setTurns([
          {
            id: "welcome",
            role: "assistant",
            text:
              "Hi! I'm Dori, your English practice tutor for level " +
              (s.level_code || "A1") +
              ". Tell me something about your day in English, or tap the microphone to speak!",
            tip_es:
              "Esta es práctica libre y no afecta tus calificaciones oficiales. Si cometes un error, te daré una corrección corta y amable en español.",
          },
        ]);
        setLoading(false);
      })
      .catch((e) => {
        setErr(e?.message || "No se pudo cargar la práctica libre.");
        setLoading(false);
      });

    return () => {
      browserVoiceProvider.stopListening();
      browserVoiceProvider.stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (turns.length > 1 || sending) {
      chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns, sending]);

  const speakEnglish = (text: string, rate = 0.94) => {
    if (!text) return;
    browserVoiceProvider.speak(text, {
      lang: "en-US",
      rate,
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: () => setIsSpeaking(false),
    });
  };

  const toggleMicrophone = () => {
    if (!browserVoiceProvider.isSpeechRecognitionSupported()) {
      showToast("info", "Tu navegador no soporta dictado por voz. Puedes escribir tu mensaje.");
      return;
    }
    if (isListening) {
      browserVoiceProvider.stopListening();
      setIsListening(false);
      return;
    }
    browserVoiceProvider.startListening({
      lang: "en-US",
      onStart: () => setIsListening(true),
      onEnd: () => setIsListening(false),
      onError: () => {
        setIsListening(false);
        showToast("info", "No pudimos escuchar el micrófono. Verifica el permiso o escribe tu mensaje.");
      },
      onTranscript: (transcript) => {
        setInput((prev) => (prev ? prev + " " + transcript : transcript));
        setUsedVoiceInTurn(true);
      },
    });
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

  const loadVocabulary = async () => {
    setLoadingVocab(true);
    try {
      const res = await practiceApi.vocabulary();
      setVocabCards(res.cards || []);
    } catch (e: any) {
      showToast("error", e?.message || "No se pudo cargar el vocabulario.");
    } finally {
      setLoadingVocab(false);
    }
  };

  const loadListening = async () => {
    setLoadingListening(true);
    try {
      const res = await practiceApi.listening();
      setListeningItems(res.items || []);
    } catch (e: any) {
      showToast("error", e?.message || "No se pudieron cargar los ejercicios de escucha.");
    } finally {
      setLoadingListening(false);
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

  const markVocabMastered = async (card: VocabCard) => {
    if (masteredIds[card.id]) return;
    setMasteredIds((prev) => ({ ...prev, [card.id]: true }));
    try {
      await practiceApi.logActivity({ kind: "vocabulary", topic: "Vocabulario: " + card.word });
    } catch {
      // non-blocking
    }
  };

  const checkListeningItem = async (item: ListeningItem) => {
    const expected = item.answer.trim().toLowerCase();
    const got = (listenAnswers[item.id] || "").trim().toLowerCase();
    const ok = got === expected;
    setListenResults((prev) => ({ ...prev, [item.id]: ok ? "ok" : "wrong" }));
    if (ok) {
      try {
        await practiceApi.logActivity({ kind: "listening", topic: "Escucha: " + item.answer });
      } catch {
        // non-blocking
      }
    }
  };

  const checkFillBlank = async () => {
    if (!challenge?.fill_blank?.answer) return;
    const expected = String(challenge.fill_blank.answer).trim().toLowerCase();
    const got = blankAnswer.trim().toLowerCase();
    const ok = got === expected;
    setBlankChecked(ok ? "ok" : "wrong");
    if (ok) {
      try {
        await practiceApi.logActivity({ kind: "challenge", topic: challenge.title || "Mini reto diario" });
      } catch {
        // non-blocking
      }
    }
  };

  if (loading) return <LoadingScreen />;
  if (err) return <ErrorBox message={err} />;

  const used = status?.messages_used ?? 0;
  const limit = status?.daily_limit ?? 15;
  const remaining = status?.remaining ?? Math.max(0, limit - used);
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;

  return (
    <div className="max-w-4xl mx-auto pb-8 overflow-x-hidden">
      <PageHeader
        title="Práctica libre y Tutor IA"
        subtitle="Practica inglés a tu ritmo con Dori, tarjetas de vocabulario y ejercicios de escucha."
      />

      <Card className="mb-5 overflow-hidden border-blue-200 bg-gradient-to-br from-white via-blue-50/40 to-orange-50/40">
        <CardBody className="p-4 sm:p-5">
          <div className="flex items-center gap-4 flex-wrap sm:flex-nowrap">
            <DoriAvatar speaking={isSpeaking} listening={isListening} />
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <h2 className="text-base sm:text-lg font-extrabold text-[#16224A]">Dori · Tu tutor de inglés</h2>
                <Badge variant="info">Nivel {status?.level_code || "A1"}</Badge>
                <Badge variant="warning">Práctica libre · Sin nota oficial</Badge>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mb-3">
                {isSpeaking
                  ? "Dori está hablando en inglés..."
                  : isListening
                    ? "Escuchando tu micrófono... habla en inglés."
                    : sending
                      ? "Dori está preparando tu respuesta y corrección..."
                      : "Escribe o usa el micrófono para practicar con feedback amable adaptado a tu nivel."}
              </p>

              <div className="flex items-center justify-between gap-2 text-xs text-slate-600 mb-1 flex-wrap">
                <span>
                  Cuota diaria IA ({status?.plan_name || "Práctica"}):{" "}
                  <strong className="text-[#16224A]">
                    {used} / {limit}
                  </strong>{" "}
                  mensajes
                </span>
                <span className={remaining <= 3 ? "text-amber-700 font-semibold" : "text-emerald-700 font-semibold"}>
                  Te quedan {remaining} hoy
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={"h-full rounded-full transition-all " + (remaining === 0 ? "bg-red-500" : "bg-[#3D6FF5]")}
                  style={{ width: pct + "%" }}
                />
              </div>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Pestañas limpias y responsivas */}
      <div className="grid grid-cols-2 sm:flex gap-2 mb-4 flex-wrap">
        <button
          type="button"
          onClick={() => setTab("tutor")}
          className={
            "px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition " +
            (tab === "tutor"
              ? "bg-[#3D6FF5] text-white shadow-sm"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50")
          }
        >
          <Sparkles size={15} /> Tutor IA
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("vocab");
            if (vocabCards.length === 0) loadVocabulary();
          }}
          className={
            "px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition " +
            (tab === "vocab"
              ? "bg-[#3D6FF5] text-white shadow-sm"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50")
          }
        >
          <Layers size={15} /> Vocabulario
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("listening");
            if (listeningItems.length === 0) loadListening();
          }}
          className={
            "px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition " +
            (tab === "listening"
              ? "bg-[#3D6FF5] text-white shadow-sm"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50")
          }
        >
          <Headphones size={15} /> Escuchar
        </button>
        <button
          type="button"
          onClick={() => {
            setTab("challenge");
            if (!challenge) loadDailyChallenge();
          }}
          className={
            "px-3 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition " +
            (tab === "challenge"
              ? "bg-[#FF6B4A] text-white shadow-sm"
              : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-50")
          }
        >
          <BookOpen size={15} /> Mini reto
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !autoSpeak;
            setAutoSpeak(next);
            if (!next) {
              browserVoiceProvider.stopSpeaking();
              setIsSpeaking(false);
            }
          }}
          className="col-span-2 sm:col-span-1 sm:ml-auto px-3 py-2 rounded-xl text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 flex items-center justify-center gap-1.5"
        >
          {autoSpeak ? <Volume2 size={14} className="text-[#3D6FF5]" /> : <VolumeX size={14} />}
          {autoSpeak ? "Voz activa" : "Voz silenciada"}
        </button>
      </div>

      {/* TAB 1: TUTOR IA */}
      {tab === "tutor" && (
        <Card>
          <CardBody className="p-3 sm:p-5">
            <div className="flex gap-2 flex-wrap mb-4">
              {MODES.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  onClick={() => setMode(m.key)}
                  className={
                    "px-3 py-1.5 rounded-full text-xs font-semibold transition border " +
                    (mode === m.key
                      ? "bg-[#16224A] text-white border-[#16224A]"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100")
                  }
                >
                  {m.label}
                </button>
              ))}
            </div>

            <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1 mb-4">
              {turns.map((t) => (
                <div key={t.id} className={"flex " + (t.role === "user" ? "justify-end" : "justify-start")}>
                  <div
                    className={
                      "max-w-[92%] sm:max-w-[82%] rounded-2xl p-3.5 text-sm shadow-sm break-words " +
                      (t.role === "user"
                        ? "bg-[#3D6FF5] text-white rounded-br-sm"
                        : "bg-slate-50 border border-slate-200 text-slate-800 rounded-bl-sm")
                    }
                  >
                    <p className="leading-relaxed whitespace-pre-wrap">{t.text}</p>

                    {t.role === "user" && t.used_voice && (
                      <p className="text-[11px] text-blue-100 mt-1 flex items-center gap-1">
                        <Mic size={11} /> Enviado por voz
                      </p>
                    )}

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
                    className="text-left text-xs px-3 py-1.5 rounded-xl bg-blue-50 text-[#1B3A8C] hover:bg-blue-100 font-medium transition"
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
                    ? "bg-[#FF6B4A] text-white border-[#FF6B4A]"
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
                placeholder="Escribe en inglés aquí..."
                disabled={sending || remaining <= 0}
                className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#3D6FF5]/30 focus:border-[#3D6FF5]"
              />
              <Button
                type="button"
                onClick={() => sendMessage()}
                disabled={sending || !input.trim() || remaining <= 0}
                className="px-3.5 py-2.5 flex-shrink-0"
              >
                <Send size={16} />
              </Button>
            </div>
            <p className="text-[11px] text-slate-500 mt-2">
              {remaining <= 0
                ? "Llegaste al límite diario de tu plan. Tu cuota se reinicia automáticamente mañana."
                : "Consejo: intenta responder en inglés aunque sea una frase corta. Dori te ayudará a mejorarla."}
            </p>
          </CardBody>
        </Card>
      )}

      {/* TAB 2: VOCABULARIO (TARJETAS) */}
      {tab === "vocab" && (
        <Card>
          <CardBody className="p-4 sm:p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-extrabold text-[#16224A]">Tarjetas de vocabulario · Nivel {status?.level_code || "A1"}</h3>
                <p className="text-xs text-slate-500">Toca cada tarjeta para revelar la traducción, el ejemplo y escuchar la pronunciación.</p>
              </div>
              <Badge variant="success">
                {Object.keys(masteredIds).length} / {vocabCards.length} dominadas
              </Badge>
            </div>

            {loadingVocab ? (
              <div className="py-10 text-center text-sm text-slate-500">Cargando tarjetas de tu nivel...</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {vocabCards.map((card) => {
                  const flipped = Boolean(flippedIds[card.id]);
                  const mastered = Boolean(masteredIds[card.id]);
                  return (
                    <div
                      key={card.id}
                      className={
                        "rounded-2xl border p-4 transition cursor-pointer " +
                        (mastered
                          ? "border-emerald-300 bg-emerald-50/50"
                          : flipped
                            ? "border-blue-300 bg-blue-50/40"
                            : "border-slate-200 bg-white hover:border-blue-200")
                      }
                      onClick={() => setFlippedIds((prev) => ({ ...prev, [card.id]: !prev[card.id] }))}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-base font-extrabold text-[#16224A] break-words">{card.word}</p>
                          <p className="text-xs text-slate-400">{card.phonetic}</p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakEnglish(card.word + ". " + card.example_en);
                          }}
                          className="p-2 rounded-lg bg-blue-50 text-[#3D6FF5] hover:bg-blue-100 flex-shrink-0"
                          title="Escuchar pronunciación"
                        >
                          <Volume2 size={16} />
                        </button>
                      </div>

                      {flipped ? (
                        <div className="mt-3 pt-3 border-t border-slate-200/80 space-y-2">
                          <p className="text-sm font-bold text-[#1B3A8C]">{card.meaning_es}</p>
                          <p className="text-xs text-slate-600 italic">“{card.example_en}”</p>
                          <div className="pt-1 flex justify-end">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                markVocabMastered(card);
                              }}
                              className={
                                "px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 " +
                                (mastered
                                  ? "bg-emerald-600 text-white"
                                  : "bg-white border border-emerald-300 text-emerald-700 hover:bg-emerald-50")
                              }
                            >
                              <CheckCircle2 size={13} /> {mastered ? "Dominada" : "Ya me la sé"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p className="mt-3 text-xs text-slate-400">Toca para voltear la tarjeta →</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 3: ESCUCHAR Y COMPLETAR */}
      {tab === "listening" && (
        <Card>
          <CardBody className="p-4 sm:p-5 space-y-4">
            <div>
              <h3 className="font-extrabold text-[#16224A]">Escuchar y completar · Nivel {status?.level_code || "A1"}</h3>
              <p className="text-xs text-slate-500">Escucha la frase en inglés (normal o lento) y escribe la palabra o expresión que falta.</p>
            </div>

            {loadingListening ? (
              <div className="py-10 text-center text-sm text-slate-500">Cargando ejercicios de escucha...</div>
            ) : (
              <div className="space-y-4">
                {listeningItems.map((item, idx) => {
                  const res = listenResults[item.id];
                  return (
                    <div key={item.id} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold text-[#3D6FF5]">Ejercicio {idx + 1}</span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => speakEnglish(item.full_sentence, 0.94)}
                            className="px-3 py-1.5 rounded-lg bg-[#3D6FF5] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#2E5CE0]"
                          >
                            <Volume2 size={14} /> Escuchar
                          </button>
                          <button
                            type="button"
                            onClick={() => speakEnglish(item.full_sentence, 0.72)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-100"
                          >
                            🐢 Lento
                          </button>
                        </div>
                      </div>

                      <p className="text-sm font-semibold text-[#16224A]">{item.sentence_with_blank}</p>
                      <p className="text-xs text-slate-500">Pista: {item.hint_es}</p>

                      <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                        <input
                          type="text"
                          value={listenAnswers[item.id] || ""}
                          onChange={(e) => {
                            setListenAnswers((prev) => ({ ...prev, [item.id]: e.target.value }));
                            setListenResults((prev) => {
                              const copy = { ...prev };
                              delete copy[item.id];
                              return copy;
                            });
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") checkListeningItem(item);
                          }}
                          placeholder="Escribe la palabra faltante..."
                          className="flex-1 min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                        />
                        <Button type="button" onClick={() => checkListeningItem(item)} className="flex-shrink-0">
                          Comprobar
                        </Button>
                      </div>

                      {res === "ok" && (
                        <p className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                          <CheckCircle2 size={14} /> ¡Excelente oído! Frase completa: “{item.full_sentence}”
                        </p>
                      )}
                      {res === "wrong" && (
                        <p className="text-xs text-amber-800 font-medium">
                          Casi — la respuesta esperada es <strong>{item.answer}</strong>. Escúchala de nuevo para fijarla.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* TAB 4: MINI RETO DIARIO */}
      {tab === "challenge" && (
        <Card>
          <CardBody className="p-4 sm:p-5 space-y-5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h3 className="font-extrabold text-[#16224A] text-base">
                  {challenge?.title || "Mini reto diario de 5 minutos"}
                </h3>
                <p className="text-xs text-slate-500">
                  Adaptado a tu nivel {status?.level_code || "A1"} · Práctica libre sin nota oficial
                </p>
              </div>
              <Button type="button" variant="secondary" onClick={loadDailyChallenge} disabled={loadingChallenge}>
                <RefreshCw size={14} className={loadingChallenge ? "animate-spin mr-1" : "mr-1"} />
                Nuevo reto
              </Button>
            </div>

            {loadingChallenge && (
              <div className="py-10 text-center text-sm text-slate-500">Generando tu mini reto...</div>
            )}

            {!loadingChallenge && challenge && (
              <>
                <div>
                  <h4 className="text-sm font-bold text-[#16224A] mb-2">1. Vocabulario clave</h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {(challenge.vocabulary || []).map((v: any, idx: number) => (
                      <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-extrabold text-sm text-[#1B3A8C]">{v.word}</span>
                          <button
                            type="button"
                            onClick={() => speakEnglish(v.word + ". " + (v.example_en || ""))}
                            className="text-[#3D6FF5] hover:opacity-80"
                            title="Escuchar pronunciación"
                          >
                            <Volume2 size={15} />
                          </button>
                        </div>
                        <p className="text-xs font-medium text-slate-700">{v.meaning_es}</p>
                        <p className="text-[11px] text-slate-500 italic">“{v.example_en}”</p>
                      </div>
                    ))}
                  </div>
                </div>

                {challenge.fill_blank && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50/40 p-4 space-y-2.5">
                    <h4 className="text-sm font-bold text-[#16224A]">2. Completa la frase</h4>
                    <p className="text-sm font-semibold text-slate-800">{challenge.fill_blank.sentence}</p>
                    {challenge.fill_blank.hint_es && (
                      <p className="text-xs text-slate-500">Pista: {challenge.fill_blank.hint_es}</p>
                    )}
                    <div className="flex gap-2 flex-wrap">
                      <input
                        type="text"
                        value={blankAnswer}
                        onChange={(e) => {
                          setBlankAnswer(e.target.value);
                          setBlankChecked(null);
                        }}
                        placeholder="Escribe la palabra faltante..."
                        className="flex-1 min-w-[160px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                      <Button type="button" onClick={checkFillBlank}>
                        Comprobar
                      </Button>
                    </div>
                    {blankChecked === "ok" && (
                      <p className="text-xs text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 size={14} /> ¡Correcto! Muy bien hecho.
                      </p>
                    )}
                    {blankChecked === "wrong" && (
                      <p className="text-xs text-amber-800 font-medium">
                        Casi — la respuesta esperada es: <strong>{challenge.fill_blank.answer}</strong>.
                      </p>
                    )}
                  </div>
                )}

                {challenge.speaking_prompt && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50/50 p-4 space-y-2">
                    <h4 className="text-sm font-bold text-[#16224A]">3. Practica en voz alta con Dori</h4>
                    <p className="text-sm font-semibold text-slate-800">“{challenge.speaking_prompt.question_en}”</p>
                    <p className="text-xs text-slate-600">{challenge.speaking_prompt.tip_es}</p>
                    <div className="flex gap-2 flex-wrap pt-1">
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() => speakEnglish(challenge.speaking_prompt.question_en)}
                      >
                        <Volume2 size={14} className="mr-1" /> Escuchar pregunta
                      </Button>
                      <Button
                        type="button"
                        onClick={() => {
                          setTab("tutor");
                          setMode("free");
                          setTurns((prev) => [
                            ...prev,
                            {
                              id: "prompt-" + Date.now(),
                              role: "assistant",
                              text: challenge.speaking_prompt.question_en,
                              tip_es: challenge.speaking_prompt.tip_es,
                            },
                          ]);
                        }}
                      >
                        Responderle a Dori
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  );
}

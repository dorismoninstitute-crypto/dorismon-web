/**
 * Capa de voz encapsulada para Práctica libre y Tutor IA.
 *
 * Implementación actual: Web Speech API del navegador (SpeechSynthesis + SpeechRecognition).
 * Para migrar en el futuro a un proveedor server-side (ej. Gemini Live / OpenAI Realtime / ElevenLabs),
 * basta con exportar otra implementación de `VoiceProvider` sin reescribir la página del tutor.
 */

export interface SpeakOptions {
  lang?: string;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: () => void;
}

export interface ListenCallbacks {
  lang?: string;
  onTranscript: (text: string) => void;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (code?: string) => void;
}

export interface VoiceProvider {
  readonly id: string;
  isSpeechSynthesisSupported(): boolean;
  isSpeechRecognitionSupported(): boolean;
  speak(text: string, options?: SpeakOptions): boolean;
  stopSpeaking(): void;
  startListening(callbacks: ListenCallbacks): boolean;
  stopListening(): void;
}

class BrowserVoiceProvider implements VoiceProvider {
  readonly id = "browser-web-speech";
  private recognition: any = null;

  isSpeechSynthesisSupported(): boolean {
    return typeof window !== "undefined" && "speechSynthesis" in window;
  }

  isSpeechRecognitionSupported(): boolean {
    if (typeof window === "undefined") return false;
    const w = window as any;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }

  speak(text: string, options: SpeakOptions = {}): boolean {
    if (!this.isSpeechSynthesisSupported() || !text.trim()) return false;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = options.lang || "en-US";
      utter.rate = options.rate ?? 0.94;
      const voices = window.speechSynthesis.getVoices();
      const enVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith("en-us")) ||
        voices.find((v) => v.lang.toLowerCase().startsWith("en"));
      if (enVoice) utter.voice = enVoice;
      utter.onstart = () => options.onStart?.();
      utter.onend = () => options.onEnd?.();
      utter.onerror = () => options.onError?.();
      window.speechSynthesis.speak(utter);
      return true;
    } catch {
      options.onError?.();
      return false;
    }
  }

  stopSpeaking(): void {
    if (this.isSpeechSynthesisSupported()) {
      window.speechSynthesis.cancel();
    }
  }

  startListening(callbacks: ListenCallbacks): boolean {
    if (!this.isSpeechRecognitionSupported()) return false;
    const w = window as any;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    try {
      this.stopListening();
      const rec = new SpeechRec();
      rec.lang = callbacks.lang || "en-US";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = () => callbacks.onStart?.();
      rec.onend = () => {
        this.recognition = null;
        callbacks.onEnd?.();
      };
      rec.onerror = (ev: any) => {
        this.recognition = null;
        callbacks.onError?.(ev?.error);
      };
      rec.onresult = (ev: any) => {
        const transcript = ev?.results?.[0]?.[0]?.transcript || "";
        if (transcript) callbacks.onTranscript(transcript);
      };
      this.recognition = rec;
      rec.start();
      return true;
    } catch {
      this.recognition = null;
      callbacks.onError?.("start_failed");
      return false;
    }
  }

  stopListening(): void {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
  }
}

export const browserVoiceProvider: VoiceProvider = new BrowserVoiceProvider();

"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Bell, BellRing, Check, Loader2, Smartphone } from "lucide-react";

/**
 * Mejora clases de prueba — Aviso visible para activar las notificaciones
 * del dispositivo.
 *
 * Reutiliza el mismo flujo que AvisosTelefono: /push/config, permiso del
 * navegador, suscripción PushManager y POST /push/subscribe.
 * Ningún sitio puede "forzar" las notificaciones: siempre hace falta que la
 * persona toque «Permitir». Por eso lo mostramos grande y claro.
 *
 * - Ya activadas: no muestra nada.
 * - Bloqueadas: una línea corta explicando cómo activarlas.
 * - iPhone sin agregar a inicio: una línea corta con el paso.
 * - Servidor sin push configurado: no muestra nada.
 */

function base64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const b64 = (base64 + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

const esIOS = () =>
  typeof navigator !== "undefined" && /iPad|iPhone|iPod/.test(navigator.userAgent);

const estaInstalada = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as any).standalone === true);

export default function AvisoNotificaciones({
  titulo = "Activa las notificaciones",
  texto = "Así te enteras al instante cuando tu clase quede agendada, aunque no revises el correo.",
  className = "",
}: {
  titulo?: string;
  texto?: string;
  className?: string;
}) {
  const [listo, setListo] = useState(false);
  const [configurado, setConfigurado] = useState(false);
  const [soportado, setSoportado] = useState(false);
  const [activo, setActivo] = useState(false);
  const [permiso, setPermiso] = useState<string>("default");
  const [ocupado, setOcupado] = useState(false);
  const [recienActivado, setRecienActivado] = useState(false);
  const [mensaje, setMensaje] = useState("");
  const [iosSinInstalar, setIosSinInstalar] = useState(false);

  useEffect(() => {
    setIosSinInstalar(esIOS() && !estaInstalada());
    const puede =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window;
    setSoportado(puede);
    if (puede) setPermiso(Notification.permission);

    api("/push/config")
      .then((r: any) => setConfigurado(!!r?.ready))
      .catch(() => setConfigurado(false));

    if (puede) {
      navigator.serviceWorker.ready
        .then((reg) => reg.pushManager.getSubscription())
        .then((sub) => setActivo(!!sub))
        .catch(() => {})
        .finally(() => setListo(true));
    } else {
      setListo(true);
    }
  }, []);

  const activar = async () => {
    setOcupado(true);
    setMensaje("");
    try {
      const cfg: any = await api("/push/config");
      if (!cfg?.ready || !cfg?.public_key) {
        setMensaje("Las notificaciones no están disponibles por ahora. Te seguimos avisando por correo.");
        return;
      }
      const p = await Notification.requestPermission();
      setPermiso(p);
      if (p !== "granted") return;

      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64ToUint8Array(cfg.public_key),
        });
      }
      await api("/push/subscribe", {
        method: "POST",
        auth: true,
        body: { subscription: sub.toJSON(), device: navigator.userAgent.slice(0, 100) },
      });
      setActivo(true);
      setRecienActivado(true);
      api("/push/test", { method: "POST", auth: true }).catch(() => {});
    } catch (e: any) {
      setMensaje(e?.message || "No se pudieron activar las notificaciones. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  };

  if (!listo || !configurado) return null;

  if (recienActivado) {
    return (
      <div className={"rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 flex items-center gap-2 text-sm font-semibold text-emerald-800 " + className}>
        <Check className="w-4 h-4 flex-shrink-0" /> ¡Listo! Te avisaremos en este dispositivo.
      </div>
    );
  }

  if (activo) return null;

  if (iosSinInstalar) {
    return (
      <p className={"text-xs text-brand-800 bg-brand-50 border border-brand-100 rounded-lg px-3 py-2 flex items-start gap-2 " + className}>
        <Smartphone className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>Para recibir notificaciones en tu iPhone, agrega <strong>dorismon.com</strong> a tu pantalla de inicio y ábrelo desde ahí.</span>
      </p>
    );
  }

  if (!soportado) return null;

  if (permiso === "denied") {
    return (
      <p className={"text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 flex items-start gap-2 " + className}>
        <Bell className="w-4 h-4 flex-shrink-0 mt-0.5 text-slate-400" />
        <span>Las notificaciones están bloqueadas. Actívalas en los ajustes del navegador para este sitio.</span>
      </p>
    );
  }

  return (
    <div className={"relative overflow-hidden rounded-2xl border-2 border-brand-200 bg-gradient-to-r from-brand-50 via-white to-orange-50 p-4 shadow-sm " + className}>
      <span className="absolute left-0 top-0 h-full w-1.5 bg-gradient-to-b from-brand-600 to-orange-500" aria-hidden />
      <div className="flex items-start gap-3 flex-wrap pl-1.5">
        <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-brand-600 to-orange-500 text-white flex items-center justify-center flex-shrink-0 shadow">
          <BellRing className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-[180px]">
          <p className="font-black text-brand-900 text-sm sm:text-base">{titulo}</p>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mt-0.5">{texto}</p>
        </div>
        <button
          type="button"
          onClick={activar}
          disabled={ocupado}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand-600 hover:bg-brand-700 text-white text-sm font-bold px-4 py-2.5 rounded-xl shadow transition disabled:opacity-60"
        >
          {ocupado ? <Loader2 className="w-4 h-4 animate-spin" /> : <Bell className="w-4 h-4" />}
          {ocupado ? "Activando..." : "Activar notificaciones"}
        </button>
      </div>
      {mensaje && <p className="text-xs text-slate-600 mt-2 pl-1.5">{mensaje}</p>}
    </div>
  );
}

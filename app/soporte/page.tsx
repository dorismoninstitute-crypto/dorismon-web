"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, supportApi } from "@/lib/api";
import { Button, Card, CardBody, ErrorBox, Input, showToast } from "@/components/ui";
import Logo from "@/components/Logo";
import { CheckCircle2, LifeBuoy, Mail, MessageCircle, Send } from "lucide-react";

const CATEGORIES: { value: "lost_email" | "login_issue" | "other"; label: string }[] = [
  { value: "lost_email", label: "Perdí acceso a mi correo anterior" },
  { value: "login_issue", label: "No puedo iniciar sesión / cambié de teléfono" },
  { value: "other", label: "Otra consulta de soporte" },
];

export default function PublicSupportPage() {
  const [form, setForm] = useState({
    full_name: "",
    contact_email: "",
    phone: "",
    account_email: "",
    category: "lost_email" as "lost_email" | "login_issue" | "other",
    message: "",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [inst, setInst] = useState<{ contact_email?: string | null; contact_phone?: string | null } | null>(null);

  useEffect(() => {
    api("/institute-settings")
      .then((d: any) => setInst(d || null))
      .catch(() => setInst(null));
  }, []);

  const waDigits = (inst?.contact_phone || "").replace(/\D/g, "");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (form.message.trim().length < 10) {
      setError("Cuéntanos un poco más en el mensaje (al menos 10 caracteres) para poder ayudarte rápido.");
      return;
    }
    setLoading(true);
    try {
      await supportApi.submitPublic({
        full_name: form.full_name.trim(),
        contact_email: form.contact_email.trim(),
        phone: form.phone.trim() || undefined,
        account_email: form.account_email.trim() || undefined,
        category: form.category,
        message: form.message.trim(),
      });
      setSent(true);
      showToast("success", "Solicitud enviada al equipo de soporte.");
    } catch (err: any) {
      setError(err?.message || "No pudimos enviar tu solicitud. Intenta de nuevo.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-brand-50 via-white to-accent-50 py-8 px-4">
      <div className="w-full max-w-lg mx-auto">
        <div className="flex items-center justify-between mb-6">
          <Logo size="md" asLink />
          <Link
            href="/login"
            className="text-xs sm:text-sm font-bold text-brand-600 hover:text-brand-700 border border-brand-200 bg-white px-3.5 py-2 rounded-full transition"
          >
            Iniciar sesión
          </Link>
        </div>

        <Card>
          <CardBody className="p-5 sm:p-7">
            {!sent ? (
              <>
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 flex items-center justify-center flex-shrink-0">
                    <LifeBuoy size={22} />
                  </div>
                  <div>
                    <h1 className="text-xl font-extrabold text-slate-900">Soporte técnico</h1>
                    <p className="text-xs sm:text-sm text-slate-600">
                      ¿Perdiste tu correo o no puedes entrar? Déjanos tus datos y el equipo te ayuda.
                    </p>
                  </div>
                </div>

                {error && (
                  <div className="mb-4">
                    <ErrorBox message={error} />
                  </div>
                )}

                <form onSubmit={submit} className="space-y-3.5">
                  <Input
                    label="Tu nombre completo"
                    required
                    value={form.full_name}
                    onChange={(e: any) => setForm({ ...form, full_name: e.target.value })}
                    placeholder="Ej. María Gómez"
                  />

                  <Input
                    label="Correo donde podemos responderte hoy"
                    type="email"
                    required
                    value={form.contact_email}
                    onChange={(e: any) => setForm({ ...form, contact_email: e.target.value })}
                    placeholder="tu-correo-actual@ejemplo.com"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <Input
                      label="Teléfono / WhatsApp (opcional)"
                      type="tel"
                      value={form.phone}
                      onChange={(e: any) => setForm({ ...form, phone: e.target.value })}
                      placeholder="809-000-0000"
                    />
                    <Input
                      label="Correo anterior de tu cuenta (opcional)"
                      type="email"
                      value={form.account_email}
                      onChange={(e: any) => setForm({ ...form, account_email: e.target.value })}
                      placeholder="correo-que-perdiste@..."
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      ¿En qué te podemos ayudar?
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) => setForm({ ...form, category: e.target.value as any })}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5">
                      Cuéntanos qué pasó
                    </label>
                    <textarea
                      required
                      rows={4}
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder="Ej. Cambié de teléfono y no tengo acceso a mi correo anterior. Mi nivel es A2..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                    />
                  </div>

                  <Button type="submit" disabled={loading} className="w-full" size="lg">
                    <Send size={15} className="inline mr-1.5" />
                    {loading ? "Enviando solicitud..." : "Enviar a soporte"}
                  </Button>
                </form>

                {(inst?.contact_email || waDigits) && (
                  <div className="mt-5 pt-4 border-t border-slate-100 space-y-2">
                    <p className="text-xs font-bold text-slate-500">También puedes escribirnos directo:</p>
                    <div className="flex flex-wrap gap-2">
                      {inst?.contact_email && (
                        <a
                          href={`mailto:${inst.contact_email}`}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 bg-brand-50 px-3 py-1.5 rounded-lg hover:bg-brand-100 transition"
                        >
                          <Mail size={13} /> {inst.contact_email}
                        </a>
                      )}
                      {waDigits && (
                        <a
                          href={`https://wa.me/${waDigits}?text=${encodeURIComponent("Hola, necesito ayuda para acceder a mi cuenta en Dorismon.")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg hover:bg-emerald-100 transition"
                        >
                          <MessageCircle size={13} /> WhatsApp ({inst?.contact_phone})
                        </a>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-center py-6 space-y-3">
                <div className="w-16 h-16 mx-auto rounded-full bg-emerald-50 flex items-center justify-center">
                  <CheckCircle2 className="text-emerald-600" size={32} />
                </div>
                <h2 className="text-xl font-extrabold text-slate-900">¡Solicitud recibida!</h2>
                <p className="text-sm text-slate-600">
                  Tu mensaje ya llegó al equipo administrativo de Dorismon. Te responderemos pronto a{" "}
                  <strong>{form.contact_email}</strong>
                  {form.phone ? ` o al ${form.phone}` : ""}.
                </p>
                <div className="pt-2 flex justify-center gap-3 flex-wrap">
                  <Link
                    href="/login"
                    className="px-4 py-2 rounded-xl bg-brand-600 text-white text-sm font-bold hover:bg-brand-700 transition"
                  >
                    Ir a iniciar sesión
                  </Link>
                  <Link
                    href="/"
                    className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-semibold hover:bg-slate-50 transition"
                  >
                    Volver al inicio
                  </Link>
                </div>
              </div>
            )}
          </CardBody>
        </Card>

        <p className="text-center text-xs text-slate-500 mt-4">
          <Link href="/login" className="hover:underline">
            ← Volver a iniciar sesión
          </Link>
        </p>
      </div>
    </div>
  );
}

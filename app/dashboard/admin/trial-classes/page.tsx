"use client";
import { useState, useEffect } from "react";
import Link from "next/link";
import { adminTrialClasses, adminApi, safeArray } from "@/lib/api";
import { LoadingScreen, ErrorBox, PageHeader, Card, CardBody, Badge, Button, Modal, Input, Select, showToast } from "@/components/ui";
import { Gift, Calendar, User as UserIcon, GraduationCap, MessageCircle, Phone, Pencil } from "lucide-react";
import SelectorVideo from "@/components/SelectorVideo";
import { enlaceWhatsApp, mensajeWhatsAppPrueba, normalizarTelefonoWA, formatearFechaHoraRD, partesFechaHoraRD } from "@/lib/whatsapp";

function BotonWhatsApp({ t }: { t: any }) {
  const texto =
    t.status === "scheduled" ? "Avisar por WhatsApp"
    : t.status === "no_show" && t.reschedule_requested ? "Responder por WhatsApp"
    : "Escribir por WhatsApp";
  const sinTel = !normalizarTelefonoWA(t.student_phone);
  return (
    <div className="inline-flex flex-col items-start gap-0.5">
      <a
        href={enlaceWhatsApp(t.student_phone, mensajeWhatsAppPrueba(t))}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-sm font-semibold px-3 py-1.5 rounded-lg shadow-sm transition"
        title={sinTel ? "Sin teléfono guardado: elige el contacto en WhatsApp" : `WhatsApp: ${t.student_phone}`}
      >
        <MessageCircle size={15} /> {texto}
      </a>
      {sinTel ? (
        <span className="text-[11px] text-slate-400">Sin teléfono guardado</span>
      ) : (
        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1"><Phone size={10} /> {t.student_phone}</span>
      )}
    </div>
  );
}

export default function AdminTrialClassesPage() {
  const [trials, setTrials] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [scheduling, setScheduling] = useState<any>(null);
  const [form, setForm] = useState({ teacher_id: "", date: "", time: "", meeting_url: "", video_provider: "dorismon" });
  const formVacio = { teacher_id: "", date: "", time: "", meeting_url: "", video_provider: "dorismon" };
  const [filter, setFilter] = useState<"pending" | "all">("pending");
  const [saving, setSaving] = useState(false);

  const load = () => {
    setLoading(true);
    // V3.0.4: 'all' trae el historial completo; 'pending' (default) solo lo accionable
    const listCall = filter === "all" ? adminTrialClasses.listAll() : adminTrialClasses.list();
    Promise.all([
      listCall,
      adminApi.users({ role: "teacher" }),
    ])
      .then(([t, u]: any) => {
        setTrials(safeArray(t));
        const items = (u && u.items) ? u.items : safeArray(u);
        setTeachers(items.filter((x: any) => x.role === "teacher" && x.is_active));
        setLoading(false);
      })
      .catch((e: any) => { setErr(e.message); setLoading(false); });
  };
  useEffect(load, [filter]);

  // V3.9.10: marcar el resultado de una prueba (asistió/no asistió)
  const markResult = async (trialId: string, attended: boolean) => {
    try {
      const r: any = await adminTrialClasses.setResult(trialId, attended);
      showToast("success", r.next_step_label || "Resultado guardado");
      load();
    } catch (e: any) { showToast("error", e.message); }
  };

  // Cambiar fecha / hora de una prueba ya agendada: abre el mismo modal precargado.
  const abrirEdicion = (t: any) => {
    const { date, time } = partesFechaHoraRD(t.scheduled_at);
    setScheduling(t);
    setForm({
      teacher_id: t.teacher_id || "",
      date,
      time,
      meeting_url: t.meeting_url || "",
      video_provider: t.video_provider === "meet" ? "meet" : "dorismon",
    });
  };
  const editando = scheduling?.status === "scheduled";

  const schedule = async () => {
    if (!form.teacher_id || !form.date || !form.time) {
      showToast("error", "Completa profesor, fecha y hora");
      return;
    }
    const usaExterno = scheduling?.modality !== "presencial" && form.video_provider === "meet";
    const enlace = form.meeting_url.trim();
    if (usaExterno && !enlace) {
      showToast("error", "Pega el enlace de Zoom o Google Meet");
      return;
    }
    if (usaExterno && !enlace.toLowerCase().startsWith("https://")) {
      showToast("error", "El enlace debe empezar con https://");
      return;
    }
    if (saving) return;  // V3.0.5: evitar doble click
    setSaving(true);
    try {
      const isoStr = `${form.date}T${form.time}:00-04:00`;  // RD timezone UTC-4
      await adminTrialClasses.schedule(scheduling.id, {
        teacher_id: form.teacher_id,
        scheduled_at: isoStr,
        video_provider: usaExterno ? "meet" : "dorismon",
        ...(usaExterno ? { meeting_url: enlace } : {}),
      });
      showToast("success", editando ? "✓ Horario de la clase actualizado" : "✓ Clase de prueba agendada");
      setScheduling(null);
      setForm(formVacio);
      load();
    } catch (e: any) { showToast("error", e.message); }
    finally { setSaving(false); }
  };

  if (err) return <ErrorBox message={err} />;

  return (
    <>
      <PageHeader
        title="🎁 Clases de prueba"
        subtitle="Estudiantes que pidieron su clase gratis. Asigna profesor y hora."
      />

      {/* V3.0.4: Filtro pendientes / historial */}
      <div className="flex gap-2 mb-4">
        <button
          onClick={() => setFilter("pending")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            filter === "pending" ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          Por atender
        </button>
        <button
          onClick={() => setFilter("all")}
          className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
            filter === "all" ? "bg-brand-600 text-white" : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
          }`}
        >
          Ver todas (historial)
        </button>
      </div>

      {loading ? <LoadingScreen /> : trials.length === 0 ? (
        <Card>
          <CardBody>
            <div className="text-center py-12">
              <Gift size={48} className="text-slate-300 mx-auto mb-3" />
              <p className="font-bold text-slate-700">{filter === "all" ? "No hay clases de prueba registradas" : "No hay clases de prueba por atender"}</p>
              <p className="text-sm text-slate-500 mt-1">Cuando un estudiante reserve, aparecerá aquí.</p>
            </div>
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-3">
          {trials.map(t => (
            <Card key={t.id} className={t.status === "requested" ? "border-amber-200" : ""}>
              <CardBody>
                <div className="flex items-start gap-3 flex-wrap md:flex-nowrap">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center flex-shrink-0">
                    <Gift size={22} className="text-white" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-2 flex-wrap">
                      <div>
                        <p className="font-bold text-slate-900">{t.student_name}</p>
                        <p className="text-xs text-slate-500">{t.student_email}</p>
                      </div>
                      {t.status === "requested" && <Badge variant="warning">Pendiente agendar</Badge>}
                      {t.status === "scheduled" && <Badge variant="success">Agendada</Badge>}
                      {t.status === "completed" && <Badge variant="info">Completada</Badge>}
                      {t.status === "cancelled" && <Badge variant="danger">Cancelada</Badge>}
                      {t.status === "no_show" && t.reschedule_requested && <Badge variant="warning">🔄 Pidió reagendar</Badge>}
                      {t.status === "no_show" && !t.reschedule_requested && <Badge variant="danger">No asistió</Badge>}
                    </div>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-x-3 gap-y-1 text-xs mb-2">
                      <div>
                        <span className="text-slate-500">Modalidad:</span><br />
                        <span className="font-semibold">
                          {t.modality === "online" && "💻 Online"}
                          {t.modality === "presencial" && "🏫 Presencial"}
                          {t.modality === "hibrida" && "🔄 Híbrida"}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">Nivel preferido:</span><br />
                        <span className="font-semibold">{t.preferred_level || "Por evaluar"}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Fecha preferida:</span><br />
                        <span className="font-semibold">{t.preferred_date || "Flexible"}</span>
                      </div>
                      <div>
                        <span className="text-slate-500">Horario:</span><br />
                        <span className="font-semibold">{t.preferred_time || "Flexible"}</span>
                      </div>
                    </div>

                    {t.notes && (
                      <p className="text-xs text-slate-600 italic bg-slate-50 p-2 rounded mb-2">
                        "📝 {t.notes}"
                      </p>
                    )}

                    {t.status === "requested" && (
                      <div className="flex items-start gap-2 flex-wrap">
                        <Button size="sm" onClick={() => { setScheduling(t); setForm(formVacio); }}>
                          <Calendar size={14} className="mr-1" /> Agendar clase
                        </Button>
                        <BotonWhatsApp t={t} />
                      </div>
                    )}
                    {t.status === "no_show" && t.reschedule_requested && (
                      <div className="bg-amber-50 border border-amber-200 rounded-lg p-2 mt-1">
                        <p className="text-xs text-amber-800 mb-2">
                          🔄 Este estudiante no asistió y pidió reagendar su clase de prueba.
                        </p>
                        <div className="flex items-start gap-2 flex-wrap">
                          <Button size="sm" onClick={() => { setScheduling(t); setForm(formVacio); }}>
                            <Calendar size={14} className="mr-1" /> Reagendar clase
                          </Button>
                          <BotonWhatsApp t={t} />
                        </div>
                      </div>
                    )}
                    {t.status === "scheduled" && (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-700">
                          <Calendar size={12} className="inline mr-1" />
                          Programada: {formatearFechaHoraRD(t.scheduled_at)}
                          {t.modality !== "presencial" && t.video_provider && (
                            <span className="ml-2 inline-flex items-center text-[11px] font-semibold px-2 py-0.5 rounded-full bg-brand-50 text-brand-700 border border-brand-100">
                              {t.video_provider === "dorismon" ? "🎥 Video de Dorismon" : "🔗 Enlace externo"}
                            </span>
                          )}
                        </p>
                        <div className="flex items-start gap-2 flex-wrap">
                          <BotonWhatsApp t={t} />
                          <Button size="sm" variant="outline" onClick={() => abrirEdicion(t)}>
                            <Pencil size={14} className="mr-1" /> Cambiar fecha / hora
                          </Button>
                        </div>
                        {/* V3.9.10: cerrar la prueba marcando si asistió */}
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                          <p className="text-xs text-slate-600 mb-2">¿Cómo terminó la clase de prueba?</p>
                          <div className="flex gap-2">
                            <Button size="sm" onClick={() => markResult(t.id, true)} className="bg-green-600 hover:bg-green-700">
                              ✅ Asistió
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => markResult(t.id, false)} className="text-red-600 border-red-200 hover:bg-red-50">
                              ✕ No asistió
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}
                    {/* V3.9.10: prueba completada → siguiente paso: inscribir */}
                    {t.status === "completed" && (
                      <div className="bg-green-50 border border-green-200 rounded-lg p-2.5 mt-1">
                        <p className="text-xs text-green-800 mb-2">
                          ✅ Asistió a su prueba. Siguiente paso: inscribirlo en un plan.
                        </p>
                        <Link href={`/dashboard/admin/students/${t.student_id}/profile`}>
                          <Button size="sm">
                            <GraduationCap size={14} className="mr-1" /> Ver perfil / inscribir
                          </Button>
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {/* Modal agendar */}
      <Modal open={!!scheduling} onClose={() => setScheduling(null)} title={editando ? "Cambiar fecha y hora" : "Agendar clase de prueba"} size="md">
        {scheduling && (
          <div className="space-y-3">
            <div className="bg-amber-50 border-l-4 border-amber-400 p-3 rounded text-sm">
              <p><strong>Estudiante:</strong> {scheduling.student_name}</p>
              <p><strong>Modalidad solicitada:</strong> {scheduling.modality}</p>
              <p><strong>Nivel:</strong> {scheduling.preferred_level || "Por evaluar"}</p>
            </div>

            <Select
              label="Profesor *"
              value={form.teacher_id}
              onChange={(e: any) => setForm({ ...form, teacher_id: e.target.value })}
            >
              <option value="">Seleccionar profesor...</option>
              {teachers.map(tc => (
                <option key={tc.id} value={tc.id}>{tc.full_name}</option>
              ))}
              {form.teacher_id && !teachers.some(tc => tc.id === form.teacher_id) && (
                <option value={form.teacher_id}>Profesor actual</option>
              )}
            </Select>

            <Input
              type="date"
              label="Fecha *"
              value={form.date}
              onChange={(e: any) => setForm({ ...form, date: e.target.value })}
            />

            <Input
              type="time"
              label="Hora *"
              value={form.time}
              onChange={(e: any) => setForm({ ...form, time: e.target.value })}
            />

            {scheduling?.modality === "presencial" ? (
              <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                🏫 Clase presencial: el estudiante asiste a la sede.
              </p>
            ) : (
              <div>
                <SelectorVideo
                  value={form.video_provider}
                  onChange={(v: string) => setForm({ ...form, video_provider: v })}
                  compacto
                  tituloDorismon="🎥 Video de Dorismon (sin descargar apps)"
                  tituloExterno="🔗 Enlace externo (Zoom / Meet)"
                  textoDorismon="Sin descargar apps: el estudiante entra desde el navegador."
                  textoExterno="Zoom, Google Meet o Teams."
                  mostrarNotaRespaldo={false}
                />
                {form.video_provider === "dorismon" ? (
                  <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-100 rounded-lg p-2.5 -mt-1 mb-2">
                    ✅ El estudiante entra directo desde el navegador en <strong>Mi calendario</strong>, sin descargar Zoom ni Google Meet.
                  </p>
                ) : (
                  <div className="mb-2">
                    <Input
                      type="url"
                      label="Enlace de Zoom / Google Meet *"
                      placeholder="https://meet.google.com/..."
                      value={form.meeting_url}
                      onChange={(e: any) => setForm({ ...form, meeting_url: e.target.value })}
                    />
                    <p className="text-xs text-slate-500 mt-1">
                      El estudiante lo verá en su calendario y lo recibirá por email.
                    </p>
                  </div>
                )}
              </div>
            )}

            <Button onClick={schedule} className="w-full" size="lg" loading={saving} disabled={saving}>
              <Calendar size={16} className="mr-2" />
              {saving ? (editando ? "Guardando..." : "Agendando...") : (editando ? "Guardar cambios" : "Agendar clase")}
            </Button>
          </div>
        )}
      </Modal>
    </>
  );
}

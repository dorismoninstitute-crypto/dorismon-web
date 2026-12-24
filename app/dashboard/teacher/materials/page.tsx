"use client";
import { useEffect, useRef, useState } from "react";
import { teacherApi, safeArray, api } from "@/lib/api";
import { LoadingScreen, ErrorBox, EmptyState, PageHeader, Card, CardBody, Badge, Button, Input, Textarea, Select, Modal, SuccessBox } from "@/components/ui";
import SelectorAudiencia from "@/components/SelectorAudiencia";  // V3.9.47
import { UploadCloud, Link2, FileText, X, Download, ExternalLink, CheckCircle2 } from "lucide-react";
import {
  ACCEPT_MATERIAL, MAX_MATERIAL_MB, formatoTamano, leerMetaMaterial,
  tipoMaterialDeArchivo, urlDescarga, validarArchivoMaterial,
} from "@/lib/materialesArchivo";

const TYPE_ICONS: any = { pdf: "📄", video: "📹", audio: "🎧", document: "📝", image: "🖼", link: "🔗" };

const FORM_VACIO = {
  title: "", description: "", type: "pdf", url: "",
  // V3.9.47 — A quién va el material
  level_id: "" as any,
  series_id: null as string | null,
  student_id: null as string | null,
};

export default function TeacherMaterialsPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [show, setShow] = useState(false);
  const [form, setForm] = useState({ ...FORM_VACIO });
  const [niveles, setNiveles] = useState<any[]>([]);
  const [misEstudiantes, setMisEstudiantes] = useState<any[]>([]);
  const [msg, setMsg] = useState("");

  // Subida directa de archivos
  const [modo, setModo] = useState<"archivo" | "enlace">("archivo");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [archivoErr, setArchivoErr] = useState("");
  const [arrastrando, setArrastrando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [guardando, setGuardando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // V3.9.47 — Para el selector: los niveles y estudiantes del profesor
  useEffect(() => {
    if (!show) return;
    api("/teacher/my-levels", { auth: true })
      .then((r: any) => setNiveles(r?.items || []))
      .catch(() => {});
    api("/teacher/my-students", { auth: true })
      .then((r: any) => setMisEstudiantes(safeArray(r?.items || r)))
      .catch(() => {});
  }, [show]);

  const load = () => {
    setLoading(true);
    teacherApi.materials()
      .then(d => { setItems(safeArray(d)); setLoading(false); })
      .catch(e => { setErr(e.message); setLoading(false); });
  };
  useEffect(() => { load(); }, []);

  const reiniciar = () => {
    setForm({ ...FORM_VACIO });
    setArchivo(null);
    setArchivoErr("");
    setProgreso(0);
    setModo("archivo");
  };

  const elegirArchivo = (f: File | null | undefined) => {
    if (!f) return;
    const e = validarArchivoMaterial(f);
    if (e) { setArchivoErr(e); setArchivo(null); return; }
    setArchivoErr("");
    setArchivo(f);
    setForm((prev) => ({
      ...prev,
      type: tipoMaterialDeArchivo(f.name),
      title: prev.title || f.name.replace(/\.[^.]+$/, ""),
    }));
  };

  const submit = async () => {
    setMsg("");
    let url = form.url.trim();
    let tipo = form.type;
    try {
      if (modo === "archivo") {
        const e = validarArchivoMaterial(archivo);
        if (e) { setArchivoErr(e); return; }
        setSubiendo(true);
        setProgreso(0);
        const subido = await teacherApi.uploadMaterialFile(archivo as File, (p) => setProgreso(p));
        setSubiendo(false);
        url = subido.url;
        tipo = subido.type || tipoMaterialDeArchivo((archivo as File).name);
      }
      setGuardando(true);
      await teacherApi.uploadMaterial({
        ...form,
        url,
        type: tipo,
        level_id: form.level_id ? Number(form.level_id) : null,
        series_id: form.series_id || null,
        student_id: form.student_id || null,
      });
      setMsg("✓ Material agregado");
      setShow(false);
      reiniciar();
      load();
    } catch (e: any) {
      setArchivoErr("");
      setMsg("✗ " + e.message);
    } finally {
      setSubiendo(false);
      setGuardando(false);
    }
  };

  const puedeGuardar = !!form.title && (modo === "archivo" ? !!archivo : !!form.url.trim()) && !subiendo && !guardando;

  if (loading) return <LoadingScreen />;
  if (err) return <ErrorBox message={err} />;

  return (
    <>
      <PageHeader
        title="Materiales"
        subtitle={`${items.length} recursos en la biblioteca`}
        action={<Button onClick={() => { setMsg(""); setShow(true); }}>+ Subir material</Button>}
      />
      {msg.startsWith("✓") && <div className="mb-4"><SuccessBox message={msg} /></div>}

      {items.length === 0 ? <EmptyState icon="📖" title="Sin materiales" /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {items.map((m: any) => {
            const meta = leerMetaMaterial(m);
            return (
              <Card key={m.id}>
                <CardBody>
                  <div className="flex items-start gap-3 mb-2">
                    <div className="text-3xl">{TYPE_ICONS[m.type] || "📎"}</div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 mb-1">
                        <Badge variant="info" className="uppercase">{m.type}</Badge>
                        {meta.esArchivo && <Badge variant="default">Archivo subido</Badge>}
                      </div>
                      <h3 className="font-bold text-sm">{m.title}</h3>
                    </div>
                  </div>
                  {m.description && <p className="text-xs text-slate-500">{m.description}</p>}
                  {meta.esArchivo ? (
                    <div className="mt-3">
                      {meta.nombre && (
                        <p className="text-[11px] text-slate-500 truncate mb-1.5" title={meta.nombre}>
                          📎 {meta.nombre}{meta.tamano ? ` · ${formatoTamano(meta.tamano)}` : ""}
                        </p>
                      )}
                      <div className="flex items-center gap-3">
                        <a href={meta.urlLimpia} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-brand-600 font-semibold hover:underline">
                          <ExternalLink size={13} /> Abrir
                        </a>
                        <a href={urlDescarga(meta.urlLimpia, meta.nombre)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-slate-600 font-semibold hover:underline">
                          <Download size={13} /> Descargar
                        </a>
                      </div>
                    </div>
                  ) : (
                    <a href={m.url} target="_blank" rel="noopener noreferrer" className="block mt-3 text-xs text-brand-600 font-semibold hover:underline">
                      Ver →
                    </a>
                  )}
                </CardBody>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={show} onClose={() => { if (!subiendo && !guardando) setShow(false); }} title="Subir material">
        <div className="space-y-3">
          {msg.startsWith("✗") && (
            <div role="alert" className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{msg.slice(2)}</div>
          )}

          {/* Subida directa o enlace */}
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl" role="tablist" aria-label="Origen del material">
            <button
              type="button" role="tab" aria-selected={modo === "archivo"}
              onClick={() => setModo("archivo")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${modo === "archivo" ? "bg-white text-brand-700 shadow-sm" : "text-slate-600"}`}
            >
              <UploadCloud size={16} /> Subir archivo
            </button>
            <button
              type="button" role="tab" aria-selected={modo === "enlace"}
              onClick={() => setModo("enlace")}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-semibold transition ${modo === "enlace" ? "bg-white text-brand-700 shadow-sm" : "text-slate-600"}`}
            >
              <Link2 size={16} /> Pegar enlace (URL)
            </button>
          </div>

          {modo === "archivo" ? (
            <div>
              <input
                ref={inputRef}
                type="file"
                accept={ACCEPT_MATERIAL}
                className="hidden"
                data-testid="material-file-input"
                onChange={(e) => { elegirArchivo(e.target.files?.[0]); e.target.value = ""; }}
              />
              {!archivo ? (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
                  onDragLeave={() => setArrastrando(false)}
                  onDrop={(e) => { e.preventDefault(); setArrastrando(false); elegirArchivo(e.dataTransfer.files?.[0]); }}
                  className={`w-full rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${arrastrando ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/40"}`}
                >
                  <UploadCloud size={30} className="mx-auto text-brand-600 mb-2" />
                  <p className="text-sm font-semibold text-slate-800">Toca para elegir un archivo</p>
                  <p className="text-xs text-slate-500 mt-0.5 hidden sm:block">o arrástralo aquí</p>
                  <p className="text-[11px] text-slate-500 mt-2">
                    PDF, imágenes, Word, PowerPoint, Excel, TXT o audio · hasta {MAX_MATERIAL_MB} MB
                  </p>
                </button>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-3" data-testid="material-file-selected">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-brand-50 text-brand-700 flex items-center justify-center shrink-0">
                      {subiendo || progreso === 100 ? <FileText size={20} /> : <CheckCircle2 size={20} />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate" title={archivo.name}>{archivo.name}</p>
                      <p className="text-xs text-slate-500">{formatoTamano(archivo.size)} · {tipoMaterialDeArchivo(archivo.name).toUpperCase()}</p>
                    </div>
                    {!subiendo && !guardando && (
                      <button type="button" aria-label="Quitar archivo" onClick={() => { setArchivo(null); setProgreso(0); }} className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100">
                        <X size={16} />
                      </button>
                    )}
                  </div>
                  {subiendo && (
                    <div className="mt-3">
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div className="h-full bg-brand-600 transition-all" style={{ width: `${progreso}%` }} />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        {progreso < 100 ? `Subiendo… ${progreso}%` : "Procesando el archivo…"}
                      </p>
                    </div>
                  )}
                  {!subiendo && !guardando && (
                    <button type="button" onClick={() => inputRef.current?.click()} className="mt-2 text-xs font-semibold text-brand-600 hover:underline">
                      Cambiar archivo
                    </button>
                  )}
                </div>
              )}
              {archivoErr && <p role="alert" className="text-xs text-red-600 mt-1.5">{archivoErr}</p>}
            </div>
          ) : null}

          <Input label="Título" value={form.title} onChange={(e: any) => setForm({ ...form, title: e.target.value })} />
          <Textarea label="Descripción" value={form.description} onChange={(e: any) => setForm({ ...form, description: e.target.value })} />

          {modo === "enlace" && (
            <>
              <Select label="Tipo" value={form.type} onChange={(e: any) => setForm({ ...form, type: e.target.value })}>
                <option value="pdf">📄 PDF</option>
                <option value="video">📹 Video</option>
                <option value="audio">🎧 Audio</option>
                <option value="document">📝 Documento</option>
                <option value="image">🖼 Imagen</option>
                <option value="link">🔗 Enlace</option>
              </Select>
              <Input label="URL" value={form.url} onChange={(e: any) => setForm({ ...form, url: e.target.value })} placeholder="https://... (YouTube, Google Drive, web)" />
            </>
          )}

          {/* V3.9.47 — ¿A quién va este material? Con nombres humanos. */}
          <Select
            label="Nivel"
            value={form.level_id}
            onChange={(e: any) => setForm({ ...form, level_id: e.target.value, series_id: null })}
          >
            <option value="">Todos mis niveles</option>
            {niveles.map((l: any) => (
              <option key={l.id} value={l.id}>{l.code} — {l.name}</option>
            ))}
          </Select>

          {!form.student_id && (
            <SelectorAudiencia
              levelId={form.level_id || null}
              value={{ series_id: form.series_id }}
              onChange={(v) => setForm({ ...form, series_id: v.series_id || null })}
              etiquetaTodos="Todos mis estudiantes"
            />
          )}

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              ¿O es para un estudiante en particular?
            </label>
            <select
              value={form.student_id || ""}
              onChange={(e: any) => setForm({
                ...form,
                student_id: e.target.value || null,
                series_id: e.target.value ? null : form.series_id,
              })}
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="">No — va al grupo elegido arriba</option>
              {misEstudiantes.map((s: any) => (
                <option key={s.student_id || s.id} value={s.student_id || s.id}>
                  Solo para {s.full_name || s.name}
                </option>
              ))}
            </select>
            {form.student_id && (
              <p className="text-[11px] text-slate-500 mt-2">
                💡 Solo esa persona lo verá. Útil para feedback o refuerzo.
              </p>
            )}
          </div>

          <Button onClick={submit} disabled={!puedeGuardar} className="w-full">
            {subiendo ? `Subiendo… ${progreso}%` : guardando ? "Guardando…" : "Guardar material"}
          </Button>
        </div>
      </Modal>
    </>
  );
}

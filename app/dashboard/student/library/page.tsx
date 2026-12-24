"use client";
import { useEffect, useState } from "react";
import { studentApi, safeArray } from "@/lib/api";
import { LoadingScreen, ErrorBox, EmptyState, PageHeader, Card, CardBody, Badge, Select } from "@/components/ui";
import { Download } from "lucide-react";
import { formatoTamano, leerMetaMaterial, urlDescarga } from "@/lib/materialesArchivo";

const TYPE_ICONS: any = { pdf: "📄", video: "📹", audio: "🎧", document: "📝", image: "🖼", link: "🔗" };

export default function LibraryPage() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");
  const [filterType, setFilterType] = useState("");

  const load = () => {
    setLoading(true);
    studentApi.library({ type: filterType || undefined })
      .then(d => { setItems(safeArray(d)); setLoading(false); })
      .catch(e => { setErr(e.message); setLoading(false); });
  };
  useEffect(() => { load(); }, [filterType]);

  if (err) return <ErrorBox message={err} />;

  return (
    <>
      <PageHeader title="Biblioteca académica" subtitle="Materiales de estudio organizados por tipo" />

      <div className="mb-5 max-w-xs">
        <Select value={filterType} onChange={(e: any) => setFilterType(e.target.value)} label="Filtrar por tipo">
          <option value="">Todos los tipos</option>
          <option value="pdf">📄 PDF</option>
          <option value="video">📹 Video</option>
          <option value="audio">🎧 Audio</option>
          <option value="document">📝 Documento</option>
          <option value="link">🔗 Enlace</option>
        </Select>
      </div>

      {loading ? <LoadingScreen /> : items.length === 0 ? <EmptyState icon="📖" title="Sin materiales disponibles" /> : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((m: any) => {
            const meta = leerMetaMaterial(m);
            return (
            <div key={m.id} className="group relative">
            <a href={meta.esArchivo ? meta.urlLimpia : m.url} target="_blank" rel="noopener noreferrer" className="block">
              <Card className="hover:shadow-md transition cursor-pointer group-hover:border-brand-300 h-full">
                <CardBody>
                  <div className="flex items-start gap-3 mb-2">
                    <div className="text-3xl">{TYPE_ICONS[m.type] || "📎"}</div>
                    <div className="flex-1 min-w-0">
                      <Badge variant="info" className="mb-1 uppercase">{m.type}</Badge>
                      <h3 className="font-bold text-sm truncate">{m.title}</h3>
                    </div>
                  </div>
                  {m.description && <p className="text-xs text-slate-500 line-clamp-2">{m.description}</p>}
                  {meta.esArchivo && (
                    <div className="mt-3 flex items-center justify-between gap-2">
                      <p className="text-[11px] text-slate-500 truncate" title={meta.nombre || ""}>
                        📎 {meta.nombre || "Archivo"}{meta.tamano ? ` · ${formatoTamano(meta.tamano)}` : ""}
                      </p>
                      <span className="inline-flex items-center gap-1 text-xs text-brand-600 font-semibold shrink-0">
                        Abrir →
                      </span>
                    </div>
                  )}
                </CardBody>
              </Card>
            </a>
            {meta.esArchivo && (
              <a
                href={urlDescarga(meta.urlLimpia, meta.nombre)}
                target="_blank" rel="noopener noreferrer"
                aria-label={`Descargar ${meta.nombre || m.title}`}
                className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-brand-700 hover:border-brand-300"
              >
                <Download size={12} /> Descargar
              </a>
            )}
            </div>
            );
          })}
        </div>
      )}
    </>
  );
}

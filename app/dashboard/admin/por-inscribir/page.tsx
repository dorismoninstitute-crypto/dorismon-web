"use client";
import Link from "next/link";
import { PageHeader, Card, CardBody, Button } from "@/components/ui";
import { Target, Sparkles, ArrowRight } from "lucide-react";

export default function PorInscribirPage() {
  return (
    <>
      <PageHeader
        title="Por inscribir"
        subtitle="Estudiantes en recorrido previo a su inscripción formal: prueba de nivel y clases de prueba gratis."
      />

      <div className="grid md:grid-cols-2 gap-4">
        <Card className="hover:border-brand-300 transition">
          <CardBody className="p-6 flex flex-col justify-between h-full">
            <div>
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-brand-600 flex items-center justify-center mb-4">
                <Target size={22} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mb-1">
                Resultados de Placement
              </h2>
              <p className="text-sm text-slate-600 mb-5">
                Revisa los resultados de la prueba de nivel CEFR, confirma el nivel final y da seguimiento a quienes están listos para elegir plan.
              </p>
            </div>
            <Link href="/dashboard/admin/placement-results">
              <Button className="w-full inline-flex items-center justify-center gap-2">
                Abrir Placement <ArrowRight size={16} />
              </Button>
            </Link>
          </CardBody>
        </Card>

        <Card className="hover:border-brand-300 transition">
          <CardBody className="p-6 flex flex-col justify-between h-full">
            <div>
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-4">
                <Sparkles size={22} />
              </div>
              <h2 className="text-lg font-extrabold text-slate-900 mb-1">
                Clases de prueba gratis
              </h2>
              <p className="text-sm text-slate-600 mb-5">
                Atiende las solicitudes de clase de prueba, asigna profesor y horario (con Video Dorismon o sede presencial) y registra la asistencia.
              </p>
            </div>
            <Link href="/dashboard/admin/trial-classes">
              <Button className="w-full inline-flex items-center justify-center gap-2">
                Abrir Clases de prueba <ArrowRight size={16} />
              </Button>
            </Link>
          </CardBody>
        </Card>
      </div>
    </>
  );
}

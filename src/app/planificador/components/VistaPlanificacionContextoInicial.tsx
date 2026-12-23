'use client';

import React from 'react';
import {
  Baby,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Info,
  User,
} from 'lucide-react';
import type { ContextPlanningInicialV1 } from '../../../lib/contracts/inicial/context-planning.types';

interface VistaPlanificacionContextoInicialProps {
  plan: ContextPlanningInicialV1;
  modoEdicion: boolean;
  onChangePlan: (planActualizado: ContextPlanningInicialV1) => void;
}

const INPUT_CLASS =
  'w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#101D49] outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/15';
const TEXTAREA_CLASS =
  'w-full rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs text-[#101D49] leading-relaxed outline-none transition focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/15 resize-y';

function linesToArray(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

function SectionHeading({
  numero,
  titulo,
}: {
  numero: string;
  titulo: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-6 h-6 rounded-lg bg-[#2457E8]/10 text-[#2457E8] text-xs font-bold flex items-center justify-center shrink-0">
        {numero}
      </span>
      <h3 className="text-sm font-bold text-[#101D49] font-display">{titulo}</h3>
    </div>
  );
}

export function VistaPlanificacionContextoInicial({
  plan,
  modoEdicion,
  onChangePlan,
}: VistaPlanificacionContextoInicialProps) {
  const update = (patch: Partial<ContextPlanningInicialV1>) => {
    onChangePlan({ ...plan, ...patch });
  };

  const secciones = [
    ['contexto-cunas-I', 'I', 'Caracterización del grupo'],
    ['contexto-cunas-II', 'II', 'Observación pedagógica'],
    ['contexto-cunas-III', 'III', 'Propósitos contextuales'],
    ['contexto-cunas-IV', 'IV', 'Espacios y materiales'],
    ['contexto-cunas-V', 'V', 'Momentos de cuidado'],
    ['contexto-cunas-VI', 'VI', 'Evidencias y revisión'],
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[210px_minmax(0,1fr)] gap-5 text-xs text-[#1E293B]">
      <aside className="lg:sticky lg:top-4 lg:self-start rounded-xl border border-[#E5EAF3] bg-white p-3">
        <p className="mb-2 px-2 text-[10px] font-bold uppercase tracking-wide text-[#64748B]">Índice del documento</p>
        <nav className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible" aria-label="Secciones de Planificación de Contexto">
          {secciones.map(([id, numero, titulo]) => (
            <a
              key={id}
              href={`#${id}`}
              className="shrink-0 rounded-lg px-2.5 py-2 text-[11px] font-medium text-[#475569] hover:bg-[#2457E8]/8 hover:text-[#2457E8] transition-colors"
            >
              <span className="mr-2 font-bold text-[#2457E8]">{numero}</span>{titulo}
            </a>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 space-y-8">
      {/* Cabecera editorial alineada al visor PCA */}
      <div className="border-b border-[#E5EAF3] pb-6 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[11px] font-bold text-[#2457E8] bg-[#2457E8]/10 px-2.5 py-0.5 rounded">
            Cunas · Ciclo I · 0 a 36 meses
          </span>
          <span className="text-[11px] font-bold text-[#101D49] bg-slate-100 px-2.5 py-0.5 rounded">
            {plan.identificacion.ageGroupLabel}
          </span>
          <span className="text-[11px] font-semibold text-[#64748B]">
            Educación Inicial
          </span>
        </div>

        {modoEdicion ? (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Título del documento
              </label>
              <input
                type="text"
                value={plan.titulo}
                onChange={(e) => update({ titulo: e.target.value })}
                className={`${INPUT_CLASS} text-sm sm:text-base font-bold`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                  Institución / Servicio
                </label>
                <input
                  type="text"
                  value={plan.identificacion.institucionEducativa}
                  onChange={(e) =>
                    update({
                      identificacion: {
                        ...plan.identificacion,
                        institucionEducativa: e.target.value,
                      },
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                  Grupo / Aula
                </label>
                <input
                  type="text"
                  value={plan.identificacion.nombreGrupoAula}
                  onChange={(e) =>
                    update({
                      identificacion: {
                        ...plan.identificacion,
                        nombreGrupoAula: e.target.value,
                      },
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                  Docente / Cuidador(a)
                </label>
                <input
                  type="text"
                  value={plan.identificacion.docente}
                  onChange={(e) =>
                    update({
                      identificacion: { ...plan.identificacion, docente: e.target.value },
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                  Periodo
                </label>
                <input
                  type="text"
                  value={plan.identificacion.periodo}
                  onChange={(e) =>
                    update({
                      identificacion: { ...plan.identificacion, periodo: e.target.value },
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-[#475569] mb-0.5">
                  Duración referencial
                </label>
                <input
                  type="text"
                  value={plan.identificacion.duracionReferencial}
                  onChange={(e) =>
                    update({
                      identificacion: {
                        ...plan.identificacion,
                        duracionReferencial: e.target.value,
                      },
                    })
                  }
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>
        ) : (
          <>
            <h1 className="text-lg sm:text-2xl font-bold text-[#101D49] font-editorial leading-tight">
              {plan.titulo}
            </h1>
            {plan.subtitulo && (
              <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">{plan.subtitulo}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-2 text-[11px] text-[#64748B]">
              <div className="flex items-center gap-1.5">
                <Baby className="w-3.5 h-3.5 text-[#2457E8] shrink-0" />
                <span>
                  <strong className="text-[#101D49]">Grupo / Aula:</strong>{' '}
                  {plan.identificacion.nombreGrupoAula}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <span>
                  <strong className="text-[#101D49]">Responsable:</strong>{' '}
                  {plan.identificacion.docente}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                <span>
                  <strong className="text-[#101D49]">Periodo:</strong>{' '}
                  {plan.identificacion.periodo}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>
                  <strong className="text-[#101D49]">Institución / Servicio:</strong>{' '}
                  {plan.identificacion.institucionEducativa}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>
                  <strong className="text-[#101D49]">Duración:</strong>{' '}
                  {plan.identificacion.duracionReferencial}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span>
                  <strong className="text-[#101D49]">Fecha:</strong> {plan.fechaGeneracion}
                </span>
              </div>
            </div>
          </>
        )}
      </div>

      {/* I. Caracterización del grupo */}
      <section id="contexto-cunas-I" className="space-y-3">
        <SectionHeading numero="I" titulo="Caracterización del Grupo" />
        <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                Descripción general
              </p>
              {modoEdicion ? (
                <textarea
                  rows={3}
                  className={TEXTAREA_CLASS}
                  value={plan.caracterizacionGrupo.descripcionGeneral}
                  onChange={(e) =>
                    update({
                      caracterizacionGrupo: {
                        ...plan.caracterizacionGrupo,
                        descripcionGeneral: e.target.value,
                      },
                    })
                  }
                />
              ) : (
                <p className="leading-relaxed text-[#334155]">
                  {plan.caracterizacionGrupo.descripcionGeneral}
                </p>
              )}
            </div>
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                Diversidad de edades y etapas
              </p>
              {modoEdicion ? (
                <textarea
                  rows={3}
                  className={TEXTAREA_CLASS}
                  value={plan.caracterizacionGrupo.diversidadEdadesYEtapas}
                  onChange={(e) =>
                    update({
                      caracterizacionGrupo: {
                        ...plan.caracterizacionGrupo,
                        diversidadEdadesYEtapas: e.target.value,
                      },
                    })
                  }
                />
              ) : (
                <p className="leading-relaxed text-[#334155]">
                  {plan.caracterizacionGrupo.diversidadEdadesYEtapas}
                </p>
              )}
            </div>
          </div>
          <div className="pt-3 border-t border-[#EEF2F8] space-y-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
              Necesidades particulares
            </p>
            {modoEdicion ? (
              <textarea
                rows={2}
                className={TEXTAREA_CLASS}
                value={plan.caracterizacionGrupo.necesidadesParticulares}
                onChange={(e) =>
                  update({
                    caracterizacionGrupo: {
                      ...plan.caracterizacionGrupo,
                      necesidadesParticulares: e.target.value,
                    },
                  })
                }
              />
            ) : (
              <p className="leading-relaxed text-[#334155]">
                {plan.caracterizacionGrupo.necesidadesParticulares}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* II. Observación pedagógica */}
      <section id="contexto-cunas-II" className="space-y-3">
        <SectionHeading numero="II" titulo="Observación Pedagógica" />
        <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[
              { key: 'interesesObservados' as const, label: 'Intereses observados' },
              { key: 'necesidadesIdentificadas' as const, label: 'Necesidades identificadas' },
              {
                key: 'actuacionesYExploracionesObservadas' as const,
                label: 'Actuaciones y exploraciones',
              },
              { key: 'interaccionesObservadas' as const, label: 'Interacciones observadas' },
            ].map(({ key, label }) => (
              <div key={key} className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
                  {label} {modoEdicion ? '(1 por línea)' : ''}
                </p>
                {modoEdicion ? (
                  <textarea
                    rows={3}
                    className={TEXTAREA_CLASS}
                    value={plan.observacionPedagogica[key].join('\n')}
                    onChange={(e) =>
                      update({
                        observacionPedagogica: {
                          ...plan.observacionPedagogica,
                          [key]: linesToArray(e.target.value),
                        },
                      })
                    }
                  />
                ) : (
                  <ul className="list-disc pl-4 space-y-1 leading-relaxed text-[#334155]">
                    {plan.observacionPedagogica[key].map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
          <div className="rounded-lg bg-[#F8FAFD] p-3.5 border border-[#E5EAF3] space-y-1">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
              Síntesis interpretativa
            </p>
            {modoEdicion ? (
              <textarea
                rows={2}
                className={TEXTAREA_CLASS}
                value={plan.observacionPedagogica.sintesisInterpretativa}
                onChange={(e) =>
                  update({
                    observacionPedagogica: {
                      ...plan.observacionPedagogica,
                      sintesisInterpretativa: e.target.value,
                    },
                  })
                }
              />
            ) : (
              <p className="leading-relaxed text-[#334155]">
                {plan.observacionPedagogica.sintesisInterpretativa}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* III. Propósitos contextuales y criterios de observación */}
      <section id="contexto-cunas-III" className="space-y-3">
        <SectionHeading numero="III" titulo="Propósitos Contextuales y Criterios de Observación" />
        <div className="overflow-x-auto rounded-xl border border-[#E5EAF3] bg-white">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="bg-[#F8FAFD] border-b border-[#E5EAF3] text-[10.5px] uppercase tracking-wider text-[#475569]">
                <th className="px-4 py-2.5 font-bold w-12">#</th>
                <th className="px-4 py-2.5 font-bold">Propósito contextual</th>
                <th className="px-4 py-2.5 font-bold">Criterio de observación</th>
              </tr>
            </thead>
            <tbody>
              {plan.propositosAprendizaje.map((prop, idx) => (
                <tr key={prop.id} className="border-b last:border-b-0 border-[#EEF2F8] align-top">
                  <td className="px-4 py-3 font-bold text-[#64748B]">{idx + 1}</td>
                  <td className="px-4 py-3 text-[#101D49]">
                    {modoEdicion ? (
                      <textarea
                        rows={2}
                        className={TEXTAREA_CLASS}
                        value={prop.descripcion}
                        onChange={(e) => {
                          const next = [...plan.propositosAprendizaje];
                          next[idx] = { ...prop, descripcion: e.target.value };
                          update({ propositosAprendizaje: next });
                        }}
                      />
                    ) : (
                      <p className="leading-relaxed font-medium">{prop.descripcion}</p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-[#334155]">
                    {modoEdicion ? (
                      <input
                        type="text"
                        className={INPUT_CLASS}
                        value={prop.criterioObservacion}
                        onChange={(e) => {
                          const next = [...plan.propositosAprendizaje];
                          next[idx] = { ...prop, criterioObservacion: e.target.value };
                          update({ propositosAprendizaje: next });
                        }}
                      />
                    ) : (
                      <p className="leading-relaxed">{prop.criterioObservacion}</p>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* IV. Espacios educativos y materiales */}
      <section id="contexto-cunas-IV" className="space-y-3">
        <SectionHeading numero="IV" titulo="Espacios Educativos y Materiales" />
        <div className="space-y-3">
          {plan.espaciosEducativos.map((esp, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-[#E5EAF3] bg-white p-4 sm:p-5 space-y-2"
            >
              <p className="text-xs sm:text-sm font-bold text-[#101D49]">{esp.nombre}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-[#334155]">
                <div>
                  <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#64748B] mb-0.5">
                    Disposición
                  </span>
                  <p className="leading-relaxed">{esp.descripcionDisposicion}</p>
                </div>
                <div>
                  <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#64748B] mb-0.5">
                    Propósito de desarrollo
                  </span>
                  <p className="leading-relaxed">{esp.propositoDesarrollo}</p>
                </div>
                <div>
                  <span className="block text-[10.5px] font-bold uppercase tracking-wide text-[#64748B] mb-0.5">
                    Seguridad y accesibilidad
                  </span>
                  <p className="leading-relaxed">{esp.seguridadYAccesibilidad}</p>
                </div>
              </div>
            </div>
          ))}

          <div className="overflow-x-auto rounded-xl border border-[#E5EAF3] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#101D49] text-white text-[10.5px] uppercase tracking-wider">
                  <th className="px-4 py-2.5 font-semibold">Material / Recurso</th>
                  <th className="px-4 py-2.5 font-semibold">Disposición</th>
                  <th className="px-4 py-2.5 font-semibold">Posibilidades de exploración</th>
                  <th className="px-4 py-2.5 font-semibold">Criterio de seguridad</th>
                </tr>
              </thead>
              <tbody>
                {plan.materialesYRecursos.map((mat, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-[#EEF2F8] align-top text-[#334155]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#101D49]">{mat.nombre}</td>
                    <td className="px-4 py-3 leading-relaxed">{mat.disposicion}</td>
                    <td className="px-4 py-3 leading-relaxed">{mat.posibilidadesExploracion}</td>
                    <td className="px-4 py-3 leading-relaxed">{mat.criterioSeguridad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* V. Momentos de cuidado, actividad autónoma y acompañamiento */}
      <section id="contexto-cunas-V" className="space-y-3">
        <SectionHeading
          numero="V"
          titulo="Momentos de Cuidado, Actividad Autónoma y Acompañamiento"
        />
        <div className="space-y-3">
          <div className="overflow-x-auto rounded-xl border border-[#E5EAF3] bg-white">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#F8FAFD] border-b border-[#E5EAF3] text-[10.5px] uppercase tracking-wider text-[#475569]">
                  <th className="px-4 py-2.5 font-bold">Momento de cuidado</th>
                  <th className="px-4 py-2.5 font-bold">Intención pedagógica</th>
                  <th className="px-4 py-2.5 font-bold">Anticipación y participación</th>
                </tr>
              </thead>
              <tbody>
                {plan.momentosCuidado.map((mc, idx) => (
                  <tr
                    key={idx}
                    className="border-b last:border-b-0 border-[#EEF2F8] align-top text-[#334155]"
                  >
                    <td className="px-4 py-3 font-semibold text-[#101D49]">{mc.momento}</td>
                    <td className="px-4 py-3 leading-relaxed">{mc.intencionPedagogica}</td>
                    <td className="px-4 py-3 leading-relaxed">{mc.anticipacionYParticipacion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#101D49]">
                Actividad autónoma y juego libre
              </p>
              {modoEdicion ? (
                <textarea
                  rows={3}
                  className={TEXTAREA_CLASS}
                  value={plan.actividadAutonomaYJuegoLibre.descripcionGeneral}
                  onChange={(e) =>
                    update({
                      actividadAutonomaYJuegoLibre: {
                        ...plan.actividadAutonomaYJuegoLibre,
                        descripcionGeneral: e.target.value,
                      },
                    })
                  }
                />
              ) : (
                <p className="leading-relaxed text-[#334155]">
                  {plan.actividadAutonomaYJuegoLibre.descripcionGeneral}
                </p>
              )}
              <p className="leading-relaxed text-[#334155]">
                <strong className="text-[#101D49]">Rol del niño:</strong>{' '}
                {plan.actividadAutonomaYJuegoLibre.rolDelNino}
              </p>
              <p className="leading-relaxed text-[#475569] pt-1 border-t border-[#EEF2F8]">
                <strong className="text-[#101D49]">No directividad:</strong>{' '}
                {plan.actividadAutonomaYJuegoLibre.alertasNoDirectividad}
              </p>
            </div>

            <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-[#101D49]">
                Acompañamiento e interacciones del adulto
              </p>
              {modoEdicion ? (
                <textarea
                  rows={3}
                  className={TEXTAREA_CLASS}
                  value={plan.acompanamientoEInteraccionesAdulto.interaccionesSensibles}
                  onChange={(e) =>
                    update({
                      acompanamientoEInteraccionesAdulto: {
                        ...plan.acompanamientoEInteraccionesAdulto,
                        interaccionesSensibles: e.target.value,
                      },
                    })
                  }
                />
              ) : (
                <p className="leading-relaxed text-[#334155]">
                  {plan.acompanamientoEInteraccionesAdulto.interaccionesSensibles}
                </p>
              )}
              <p className="leading-relaxed text-[#334155]">
                <strong className="text-[#101D49]">Comunicación y lenguaje:</strong>{' '}
                {plan.acompanamientoEInteraccionesAdulto.comunicacionYLenguaje}
              </p>
              <p className="leading-relaxed text-[#334155]">
                <strong className="text-[#101D49]">Contención emocional:</strong>{' '}
                {plan.acompanamientoEInteraccionesAdulto.contencionEmocional}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* VI. Evidencias, instrumentos y revisión del contexto */}
      <section id="contexto-cunas-VI" className="space-y-3">
        <SectionHeading numero="VI" titulo="Evidencias, Instrumentos y Revisión del Contexto" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-2.5">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
              <ClipboardList className="h-3.5 w-3.5 text-[#2457E8]" />
              Evidencias de aprendizaje
            </p>
            <div className="divide-y divide-[#EEF2F8]">
              {plan.evidenciasAprendizaje.map((ev, idx) => (
                <div key={idx} className="py-2 first:pt-0 last:pb-0 space-y-0.5">
                  <p className="font-semibold text-[#101D49]">{ev.tipoEvidencia}</p>
                  <p className="leading-relaxed text-[#334155]">{ev.queObservar}</p>
                  <p className="text-[11px] text-[#64748B]">
                    {ev.instrumento} · {ev.frecuenciaRegistro}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-[#E5EAF3] bg-white p-4 space-y-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#64748B]">
              Revisión y reajuste del contexto
            </p>
            <ul className="list-disc pl-4 space-y-1 leading-relaxed text-[#334155]">
              {plan.revisionYReajusteContexto.preguntasReflexionDocente.map((q, idx) => (
                <li key={idx}>{q}</li>
              ))}
            </ul>
            {modoEdicion ? (
              <textarea
                rows={2}
                className={TEXTAREA_CLASS}
                placeholder="Notas de reajuste tras la observación..."
                value={plan.revisionYReajusteContexto.notasReajuste || ''}
                onChange={(e) =>
                  update({
                    revisionYReajusteContexto: {
                      ...plan.revisionYReajusteContexto,
                      notasReajuste: e.target.value,
                    },
                  })
                }
              />
            ) : (
              plan.revisionYReajusteContexto.notasReajuste && (
                <p className="flex items-start gap-1.5 rounded-lg bg-[#F8FAFD] border border-[#E5EAF3] px-3 py-2 text-[11.5px] text-[#334155]">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 mt-0.5 text-emerald-600" />
                  <span>{plan.revisionYReajusteContexto.notasReajuste}</span>
                </p>
              )
            )}
          </div>
        </div>
      </section>

      {/* Única nota discreta sobre el estado del catálogo oficial en el apartado de referencias */}
      {plan.catalogMeta.status !== 'verified' && (
        <footer className="border-t border-[#E5EAF3] pt-4">
          <div className="flex items-start gap-2 rounded-lg bg-[#F8FAFD] border border-[#E5EAF3] px-3.5 py-2.5 text-[11px] text-[#64748B]">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#94A3B8]" />
            <p className="leading-relaxed">
              <strong className="font-semibold text-[#475569]">Referencias curriculares:</strong>{' '}
              Documento de planificación contextual para Cunas (Ciclo I). Catálogo{' '}
              <span className="font-medium">{plan.catalogMeta.catalogId}</span> v
              {plan.catalogMeta.catalogVersion} ({plan.catalogMeta.status}): la vinculación con
              competencias oficiales se incorporará cuando concluya su validación; los propósitos
              mostrados corresponden a intencionalidad pedagógica contextual.
            </p>
          </div>
        </footer>
      )}
      </div>
    </div>
  );
}

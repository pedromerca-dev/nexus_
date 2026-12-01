import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  Calendar,
  FileText,
  GraduationCap,
  Lightbulb,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import {
  AREAS_CURRICULARES_CNEB,
  GRADOS_CNEB,
} from '../../../lib/prompts';
import { NexusLogo } from './NexusLogo';

export interface ModalConfiguradorCurricularProps {
  abierto: boolean;
  onCerrar: () => void;
  // Estado de los parámetros curriculares
  grado: string;
  setGrado: (g: string) => void;
  area: string;
  setArea: (a: string) => void;
  periodo: string;
  setPeriodo: (p: string) => void;
  institucion: string;
  setInstitucion: (i: string) => void;
  ugel: string;
  setUgel: (u: string) => void;
  docente: string;
  setDocente: (d: string) => void;
  dre: string;
  setDre: (d: string) => void;
  director: string;
  setDirector: (dir: string) => void;
  diagnostico: string;
  setDiagnostico: (diag: string) => void;
  contexto: string;
  setContexto: (ctx: string) => void;
  // Ejecución de la generación
  onSubmit: (e: React.FormEvent) => void;
  isGenerating: boolean;
  bloqueoRetroalimentacionActivo: boolean;
  progresoGeneracionTexto: string | null;
  recomendacionActual?: string;
  indiceRecomendacionCarga?: number;
  totalRecomendaciones?: number;
  // Contexto opcional según la tarjeta pulsada
  tareaEnfoque?: 'pca' | 'unidad' | 'sesion' | null;
}

export const ModalConfiguradorCurricular: React.FC<ModalConfiguradorCurricularProps> = ({
  abierto,
  onCerrar,
  grado,
  setGrado,
  area,
  setArea,
  periodo,
  setPeriodo,
  institucion,
  setInstitucion,
  ugel,
  setUgel,
  docente,
  setDocente,
  dre,
  setDre,
  director,
  setDirector,
  diagnostico,
  setDiagnostico,
  contexto,
  setContexto,
  onSubmit,
  isGenerating,
  bloqueoRetroalimentacionActivo,
  progresoGeneracionTexto,
  recomendacionActual,
  indiceRecomendacionCarga = 0,
  totalRecomendaciones = 6,
  tareaEnfoque = 'pca',
}) => {
  const [pasoActivo, setPasoActivo] = useState<1 | 2 | 3>(1);

  if (!abierto) return null;

  const handleNext = () => {
    if (pasoActivo < 3) setPasoActivo((prev) => (prev + 1) as 1 | 2 | 3);
  };

  const handlePrev = () => {
    if (pasoActivo > 1) setPasoActivo((prev) => (prev - 1) as 1 | 2 | 3);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isGenerating) onCerrar();
      }}
    >
      <div
        className="bg-white rounded-3xl border border-[#E5EAF3] shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del Asistente */}
        <div className="px-5 sm:px-7 py-4.5 bg-gradient-to-r from-white via-[#F6F8FC] to-white border-b border-[#E5EAF3] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <NexusLogo size="sm" />
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#2457E8]/10 text-[#2457E8] border border-[#2457E8]/20">
                  <Sparkles className="w-3 h-3 text-[#2457E8]" />
                  <span>Configuración Curricular CNEB</span>
                </span>
                {tareaEnfoque === 'unidad' && (
                  <span className="text-[10px] font-semibold text-[#00A9CF] bg-[#00A9CF]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Unidad Didáctica
                  </span>
                )}
                {tareaEnfoque === 'sesion' && (
                  <span className="text-[10px] font-semibold text-[#5935D8] bg-[#5935D8]/10 px-2 py-0.5 rounded-md">
                    Enfoque: Sesión de Aprendizaje
                  </span>
                )}
              </div>
              <h2 className="text-base sm:text-lg font-extrabold text-[#101D49] font-display mt-0.5">
                Parámetros del Proyecto Curricular
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isGenerating}
            onClick={onCerrar}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer disabled:opacity-40"
            title="Cerrar configurador"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Barra de Pasos Progresivos (Tabs A, B, C) */}
        <div className="px-5 sm:px-7 py-3 bg-[#F6F8FC] border-b border-[#E5EAF3] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar shrink-0">
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Paso 1: Curricular */}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setPasoActivo(1)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                pasoActivo === 1
                  ? 'bg-white text-[#2457E8] shadow-nexus-sm border border-[#2457E8]/30'
                  : 'text-[#64748B] hover:text-[#101D49] hover:bg-white/60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  pasoActivo === 1 ? 'bg-[#2457E8] text-white' : 'bg-[#E5EAF3] text-[#64748B]'
                }`}
              >
                A
              </span>
              <span>1. Curricular</span>
            </button>

            {/* Paso 2: Institución */}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setPasoActivo(2)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                pasoActivo === 2
                  ? 'bg-white text-[#00A9CF] shadow-nexus-sm border border-[#00A9CF]/30'
                  : 'text-[#64748B] hover:text-[#101D49] hover:bg-white/60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  pasoActivo === 2 ? 'bg-[#00A9CF] text-white' : 'bg-[#E5EAF3] text-[#64748B]'
                }`}
              >
                B
              </span>
              <span>2. Institución</span>
            </button>

            {/* Paso 3: Contexto Pedagógico */}
            <button
              type="button"
              disabled={isGenerating}
              onClick={() => setPasoActivo(3)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                pasoActivo === 3
                  ? 'bg-white text-[#5935D8] shadow-nexus-sm border border-[#5935D8]/30'
                  : 'text-[#64748B] hover:text-[#101D49] hover:bg-white/60'
              }`}
            >
              <span
                className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-extrabold ${
                  pasoActivo === 3 ? 'bg-[#5935D8] text-white' : 'bg-[#E5EAF3] text-[#64748B]'
                }`}
              >
                C
              </span>
              <span>3. Contexto Pedagógico</span>
            </button>
          </div>

          <div className="hidden sm:block text-[11px] font-medium text-[#64748B]">
            Paso {pasoActivo} de 3
          </div>
        </div>

        {/* Contenido del Formulario Organizado en Secciones Progresivas */}
        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-5 sm:p-7 space-y-6">
          {/* SECCIÓN A: CONFIGURACIÓN CURRICULAR (PASO 1) */}
          {pasoActivo === 1 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Nota informativa de generación curricular progresiva */}
              <div className="p-3.5 rounded-2xl bg-[#2457E8]/5 border border-[#2457E8]/20 flex items-start gap-2.5 text-xs text-[#101D49]">
                <FileText className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  {tareaEnfoque === 'unidad' || tareaEnfoque === 'sesion'
                    ? 'Planificación curricular progresiva CNEB: primero generaremos tu Matriz Maestra PCA Anual y, a partir de ella, podrás generar cada Unidad Didáctica y Sesión de Aprendizaje vinculada.'
                    : 'Planificación curricular progresiva CNEB: primero generarás tu Matriz Maestra PCA Anual con las 8 Unidades Didácticas y, posteriormente, podrás crear cada Unidad y Sesión con IA.'}
                </p>
              </div>

              {/* Grado, Área y Periodo */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4 text-[#2457E8]" />
                    <span>Grado de Educación Primaria</span>
                  </label>
                  <select
                    value={grado}
                    disabled={isGenerating}
                    onChange={(e) => setGrado(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-xl text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  >
                    {GRADOS_CNEB.map((g) => (
                      <option key={g.valor} value={g.valor}>
                        {g.etiqueta} ({g.edadesReferencia})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-[#2457E8]" />
                    <span>Área Curricular Oficial CNEB</span>
                  </label>
                  <select
                    value={area}
                    disabled={isGenerating}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-xl text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  >
                    {AREAS_CURRICULARES_CNEB.map((a) => (
                      <option key={a.area} value={a.area}>
                        {a.area}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#101D49] mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-[#2457E8]" />
                    <span>Periodo de Planificación</span>
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={periodo}
                    onChange={(e) => setPeriodo(e.target.value)}
                    placeholder="Año Lectivo 2026 (I al IV Bimestre — 8 Unidades)"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-xl text-xs sm:text-sm text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 transition-all shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN B: INFORMACIÓN INSTITUCIONAL (PASO 2) */}
          {pasoActivo === 2 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="p-3.5 rounded-2xl bg-[#00A9CF]/5 border border-[#00A9CF]/20 flex items-start gap-2.5 text-xs text-[#101D49]">
                <Building2 className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                <p className="leading-relaxed">
                  Estos datos se plasmarán automáticamente en los encabezados y pie de firmas
                  oficiales de la documentación pedagógica para su presentación ante la dirección o
                  UGEL.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Institución Educativa (I.E.)
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={institucion}
                    onChange={(e) => setInstitucion(e.target.value)}
                    placeholder="I.E. N.° 1145 República de Colombia"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">UGEL</label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={ugel}
                    onChange={(e) => setUgel(e.target.value)}
                    placeholder="UGEL 05 San Juan de Lurigancho"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Docente Responsable
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={docente}
                    onChange={(e) => setDocente(e.target.value)}
                    placeholder="Lic. María Elena Paredes Rengifo"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    DRE (Dirección Regional de Educación)
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={dre}
                    onChange={(e) => setDre(e.target.value)}
                    placeholder="DRE Lima Metropolitana"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#101D49] mb-1">
                    Director(a) de la I.E.
                  </label>
                  <input
                    type="text"
                    disabled={isGenerating}
                    value={director}
                    onChange={(e) => setDirector(e.target.value)}
                    placeholder="Dr. Jorge Luis Mendoza Castro"
                    className="w-full px-3 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-1 focus:ring-[#2457E8]/30 disabled:opacity-60 shadow-2xs"
                  />
                </div>
              </div>
            </div>
          )}

          {/* SECCIÓN C: CONTEXTO PEDAGÓGICO (PASO 3) */}
          {pasoActivo === 3 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              {/* Diagnóstico de aprendizajes */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                    Diagnóstico de Aprendizajes del Aula
                  </label>
                  <span className="text-[10px] text-[#64748B]">SIAGIE / Evaluación Diagnóstica</span>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F8FC] border border-[#E5EAF3] text-[11px] text-[#64748B] flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-[#101D49] font-semibold">Tip pedagógico CNEB:</strong>{' '}
                    Describe fortalezas, necesidades de aprendizaje y aspectos que requieren
                    acompañamiento para que la IA adapte los propósitos y retos.
                  </p>
                </div>
                <textarea
                  rows={3}
                  disabled={isGenerating}
                  value={diagnostico}
                  onChange={(e) => setDiagnostico(e.target.value)}
                  placeholder="Ej.: En la evaluación diagnóstica, el 65% de estudiantes se encuentra en nivel de proceso en la competencia lectora; muestran gran entusiasmo por dinámicas participativas y requieren reforzar la inferencia textual..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 leading-relaxed shadow-2xs"
                />
              </div>

              {/* Contexto escolar y problemática */}
              <div className="space-y-2 pt-2 border-t border-[#E5EAF3]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-[#101D49] uppercase tracking-wider block">
                    Contexto Escolar y Problemática Local
                  </label>
                  <span className="text-[10px] text-[#64748B]">Entorno Sociocultural</span>
                </div>
                <div className="p-3 rounded-xl bg-[#F6F8FC] border border-[#E5EAF3] text-[11px] text-[#64748B] flex items-start gap-2">
                  <Lightbulb className="w-4 h-4 text-[#00A9CF] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <strong className="text-[#101D49] font-semibold">
                      Para la Situación Significativa:
                    </strong>{' '}
                    Indica vivencias del entorno (ej. hábitos de cuidado ambiental, reciclaje,
                    convivencia pacífica o fechas cívicas de la comunidad).
                  </p>
                </div>
                <textarea
                  rows={3}
                  disabled={isGenerating}
                  value={contexto}
                  onChange={(e) => setContexto(e.target.value)}
                  placeholder="Ej.: La I.E. se ubica en una zona urbana con alta actividad comercial. En la comunidad se evidencia la necesidad de fortalecer hábitos de cuidado ambiental, reciclaje y convivencia armónica..."
                  className="w-full px-3.5 py-2.5 bg-white border border-[#E5EAF3] rounded-xl text-xs text-[#101D49] focus:outline-none focus:border-[#2457E8] focus:ring-2 focus:ring-[#2457E8]/20 disabled:opacity-60 leading-relaxed shadow-2xs"
                />
              </div>
            </div>
          )}

          {/* Estado de Carga Durante Generación con Recomendación Dinámica */}
          {isGenerating && (
            <div className="bg-[#2457E8]/5 border border-[#2457E8]/20 rounded-2xl p-4 space-y-2.5">
              <div className="flex items-center gap-2.5 text-xs font-bold text-[#101D49]">
                <Loader2 className="w-4 h-4 animate-spin text-[#2457E8] shrink-0" />
                <span>
                  {progresoGeneracionTexto || 'Estructurando tu Matriz Maestra PCA con IA...'}
                </span>
              </div>
              {recomendacionActual && (
                <div className="p-3 rounded-xl bg-white border border-[#2457E8]/20 flex items-start gap-2 text-xs text-[#101D49]">
                  <Lightbulb className="w-4 h-4 text-[#2457E8] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    <span className="font-bold text-[#2457E8]">
                      Tip CNEB ({indiceRecomendacionCarga + 1}/{totalRecomendaciones}):
                    </span>{' '}
                    {recomendacionActual}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Footer de Acciones Progresivas */}
          <div className="pt-4 border-t border-[#E5EAF3] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              {pasoActivo > 1 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handlePrev}
                  className="px-4 py-2.5 bg-white hover:bg-[#F6F8FC] border border-[#E5EAF3] rounded-xl text-xs font-bold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Anterior</span>
                </button>
              )}

              {pasoActivo < 3 && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={handleNext}
                  className="px-4 py-2.5 bg-[#F6F8FC] hover:bg-[#E5EAF3] border border-[#E5EAF3] rounded-xl text-xs font-bold text-[#101D49] flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <span>Siguiente paso</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="submit"
                disabled={isGenerating || bloqueoRetroalimentacionActivo}
                className="w-full sm:w-auto px-6 py-2.5 bg-gradient-to-r from-[#2457E8] via-[#101D49] to-[#5935D8] hover:from-[#1b46bf] hover:to-[#4323b5] text-white text-xs sm:text-sm font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-nexus-md hover:shadow-nexus-lg cursor-pointer disabled:opacity-50 active:scale-95"
              >
                {isGenerating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generando...</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-4 h-4 text-[#00A9CF]" />
                    <span>Generar Matriz PCA Anual</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};

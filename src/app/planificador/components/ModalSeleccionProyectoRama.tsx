import React from 'react';
import {
  BookOpen,
  Calendar,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Layers,
  Plus,
  Sparkles,
  X,
} from 'lucide-react';
import { ConversacionPlanificacion } from './SidebarArbolProyectos';
import { NexusLogo } from './NexusLogo';

export interface ModalSeleccionProyectoRamaProps {
  abierto: boolean;
  tipoRama: 'unidad' | 'sesion' | null;
  historial: ConversacionPlanificacion[];
  onCerrar: () => void;
  onSeleccionarProyecto: (proyectoId: string) => void;
  onCrearNuevoProyecto: () => void;
}

export const ModalSeleccionProyectoRama: React.FC<ModalSeleccionProyectoRamaProps> = ({
  abierto,
  tipoRama,
  historial,
  onCerrar,
  onSeleccionarProyecto,
  onCrearNuevoProyecto,
}) => {
  if (!abierto || !tipoRama) return null;

  const esUnidad = tipoRama === 'unidad';
  const tituloRama = esUnidad ? 'Unidad Didáctica' : 'Sesión de Aprendizaje';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCerrar();
      }}
    >
      <div
        className="bg-white rounded-3xl border border-[#E5EAF3] shadow-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera del modal */}
        <div className="px-6 py-5 border-b border-[#E5EAF3] flex items-center justify-between shrink-0 bg-gradient-to-r from-white via-[#F6F8FC] to-white">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                esUnidad
                  ? 'bg-[#00A9CF]/10 text-[#00A9CF] border border-[#00A9CF]/20'
                  : 'bg-[#5935D8]/10 text-[#5935D8] border border-[#5935D8]/20'
              }`}
            >
              {esUnidad ? <Layers className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#2457E8]">
                Continuidad Curricular CNEB
              </span>
              <h3 className="text-base font-extrabold text-[#101D49] font-display">
                {esUnidad ? 'Planificar Unidad Didáctica' : 'Diseñar Sesión de Aprendizaje'}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            className="p-2 rounded-xl text-[#64748B] hover:text-[#101D49] hover:bg-[#F6F8FC] transition-colors cursor-pointer"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mensaje metodológico CNEB */}
        <div className="p-6 overflow-y-auto space-y-5">
          <p className="text-xs sm:text-sm text-[#64748B] leading-relaxed">
            De acuerdo con el CNEB, cada <strong className="text-[#101D49]">{tituloRama}</strong> se
            desprende y articula dentro de una <strong className="text-[#101D49]">Matriz Curricular Anual (PCA)</strong>.
            Selecciona el proyecto donde deseas trabajar o crea uno nuevo:
          </p>

          {/* Listado de Proyectos Existentes */}
          <div className="space-y-2.5">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#101D49] block">
              Proyectos Curriculares Existentes ({historial.length})
            </span>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {historial.map((p) => {
                const totalDocs = p.mensajes.filter((m) => m.documento).length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onSeleccionarProyecto(p.id)}
                    className="w-full text-left p-4 rounded-2xl border border-[#E5EAF3] hover:border-[#2457E8] bg-white hover:bg-[#2457E8]/5 transition-all flex items-center justify-between gap-3 group cursor-pointer shadow-2xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#2457E8]/10 text-[#2457E8] flex items-center justify-center shrink-0 group-hover:bg-[#2457E8] group-hover:text-white transition-colors">
                        <FolderOpen className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-[#101D49] truncate group-hover:text-[#2457E8] transition-colors">
                          {p.tituloSidebar}
                        </h4>
                        <div className="flex items-center gap-2 text-[10px] text-[#64748B] mt-0.5">
                          <span>{p.fechaActualizacion}</span>
                          <span>•</span>
                          <span>{totalDocs} doc{totalDocs === 1 ? '' : 's'}</span>
                        </div>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#2457E8] group-hover:translate-x-0.5 transition-transform shrink-0">
                      Continuar →
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opción de Crear Nuevo Proyecto Base */}
          <div className="pt-2 border-t border-[#E5EAF3]">
            <button
              type="button"
              onClick={onCrearNuevoProyecto}
              className="w-full p-3.5 rounded-2xl border border-dashed border-[#2457E8]/40 hover:border-[#2457E8] bg-[#F6F8FC] hover:bg-[#2457E8]/5 text-[#2457E8] hover:text-[#101D49] text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Crear nuevo proyecto PCA para este grado/área</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 bg-[#F6F8FC] border-t border-[#E5EAF3] flex justify-end">
          <button
            type="button"
            onClick={onCerrar}
            className="px-4 py-2 bg-white border border-[#E5EAF3] rounded-xl text-xs font-semibold text-[#64748B] hover:text-[#101D49] transition-colors cursor-pointer"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
};

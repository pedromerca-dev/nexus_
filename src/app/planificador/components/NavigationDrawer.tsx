import React from 'react';
import {
  BookOpen,
  FolderOpen,
  Info,
  MessageSquarePlus,
  X,
} from 'lucide-react';

type VistaPrincipal = 'planificador' | 'mis-planificaciones';

interface NavigationDrawerProps {
  abierto: boolean;
  vistaActiva: VistaPrincipal;
  onCerrar: () => void;
  onIrAPlanificador: () => void;
  onIrAMisPlanificaciones: () => void;
  onRetroalimentacion: () => void;
  onSobreNexus: () => void;
}

export function NavigationDrawer({
  abierto,
  vistaActiva,
  onCerrar,
  onIrAPlanificador,
  onIrAMisPlanificaciones,
  onRetroalimentacion,
  onSobreNexus,
}: NavigationDrawerProps) {
  if (!abierto) return null;

  const itemClass = (activo: boolean) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
      activo
        ? 'bg-[#2457E8]/10 text-[#2457E8]'
        : 'text-[#334155] hover:bg-[#F6F8FC] hover:text-[#101D49]'
    }`;

  return (
    <div className="fixed inset-0 z-[80]" role="presentation">
      <button
        type="button"
        aria-label="Cerrar menú"
        onClick={onCerrar}
        className="absolute inset-0 bg-[#101D49]/35 backdrop-blur-[1px]"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Navegación principal de NEXUS"
        className="absolute inset-y-0 left-0 flex w-[min(86vw,320px)] flex-col border-r border-[#E5EAF3] bg-white shadow-2xl animate-in slide-in-from-left duration-200"
      >
        <div className="flex items-center justify-between border-b border-[#E5EAF3] px-5 py-4">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2457E8]/10 text-[#2457E8]">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-wide text-[#101D49]">NEXUS</p>
              <p className="text-[10px] text-[#64748B]">Planificador curricular</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar menú"
            className="rounded-lg p-2 text-[#64748B] transition hover:bg-[#F6F8FC] hover:text-[#101D49]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1 p-3">
          <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#94A3B8]">
            Espacio de trabajo
          </p>
          <button type="button" onClick={onIrAPlanificador} className={itemClass(vistaActiva === 'planificador')}>
            <BookOpen className="h-4 w-4" />
            Planificador
          </button>
          <button type="button" onClick={onIrAMisPlanificaciones} className={itemClass(vistaActiva === 'mis-planificaciones')}>
            <FolderOpen className="h-4 w-4" />
            Mis planificaciones
          </button>
        </div>

        <div className="mx-5 border-t border-[#E5EAF3]" />
        <div className="space-y-1 p-3">
          <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#94A3B8]">
            Ayuda
          </p>
          <button type="button" onClick={onRetroalimentacion} className={itemClass(false)}>
            <MessageSquarePlus className="h-4 w-4 text-[#2457E8]" />
            Ayuda y retroalimentación
          </button>
          <button type="button" onClick={onSobreNexus} className={itemClass(false)}>
            <Info className="h-4 w-4 text-[#64748B]" />
            Sobre NEXUS
          </button>
        </div>

        <div className="mt-auto border-t border-[#E5EAF3] px-5 py-4">
          <p className="text-xs font-semibold text-[#101D49]">NEXUS · CNEB</p>
          <p className="mt-1 text-[10px] text-[#94A3B8]">Planificación curricular asistida por IA</p>
        </div>
      </aside>
    </div>
  );
}

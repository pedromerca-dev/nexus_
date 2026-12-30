import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NexusLogo } from './NexusLogo';
import { useAuth } from '../../../auth/AuthGate';
import {
  BookOpen,
  ChevronUp,
  FolderOpen,
  History,
  Info,
  LogOut,
  MessageSquarePlus,
  UserCircle,
  X,
} from 'lucide-react';

type VistaPrincipal = 'planificador' | 'mis-planificaciones' | 'historial-documentos';

interface NavigationDrawerProps {
  abierto: boolean;
  vistaActiva: VistaPrincipal;
  onCerrar: () => void;
  onIrAPlanificador: () => void;
  onIrAMisPlanificaciones: () => void;
  onIrAHistorialDocumentos: () => void;
  onRetroalimentacion: () => void;
  onSobreNexus: () => void;
  onConfiguracion?: () => void;
}

function getInitials(displayName: string, email: string): string {
  const parts = displayName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (email.trim().slice(0, 2) || 'NX').toUpperCase();
}

export function NavigationDrawer({
  abierto,
  vistaActiva,
  onCerrar,
  onIrAPlanificador,
  onIrAMisPlanificaciones,
  onIrAHistorialDocumentos,
  onRetroalimentacion,
  onSobreNexus,
  onConfiguracion,
}: NavigationDrawerProps) {
  const { user, openProfileSettings, logout } = useAuth();
  const [menuCuentaAbierto, setMenuCuentaAbierto] = useState(false);
  const [cerrandoSesion, setCerrandoSesion] = useState(false);
  const menuCuentaRef = useRef<HTMLDivElement | null>(null);

  const displayName = useMemo(() => {
    const fullName = [user?.nombres, user?.apellidos]
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean)
      .join(' ');
    if (fullName) return fullName;
    if (user?.email) {
      const localPart = user.email.split('@')[0]?.trim();
      return localPart || 'Usuario NEXUS';
    }
    return 'Usuario NEXUS';
  }, [user?.apellidos, user?.email, user?.nombres]);

  const userEmail = user?.email || '';
  const initials = useMemo(() => getInitials(displayName, userEmail), [displayName, userEmail]);

  useEffect(() => {
    if (!abierto) {
      setMenuCuentaAbierto(false);
    }
  }, [abierto]);

  useEffect(() => {
    if (!menuCuentaAbierto) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuCuentaRef.current && !menuCuentaRef.current.contains(event.target as Node)) {
        setMenuCuentaAbierto(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuCuentaAbierto(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuCuentaAbierto]);

  if (!abierto) return null;

  const itemClass = (activo: boolean) =>
    `flex w-full items-center gap-3 rounded-xl px-3 py-3 text-sm font-semibold transition ${
      activo
        ? 'bg-[#2457E8]/10 text-[#2457E8]'
        : 'text-[#334155] hover:bg-[#F6F8FC] hover:text-[#101D49]'
    }`;

  const handleAbrirPerfil = () => {
    setMenuCuentaAbierto(false);
    if (onConfiguracion) {
      onConfiguracion();
      return;
    }
    onCerrar();
    openProfileSettings();
  };

  const handleCerrarSesion = async () => {
    if (cerrandoSesion) return;
    setCerrandoSesion(true);
    setMenuCuentaAbierto(false);
    onCerrar();
    try {
      await logout();
    } finally {
      setCerrandoSesion(false);
    }
  };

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
        <div className="flex shrink-0 items-center justify-between border-b border-[#E5EAF3] px-5 py-4">
          <NexusLogo size="md" conSubtitulo />
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar menú"
            className="rounded-lg p-2 text-[#64748B] transition hover:bg-[#F6F8FC] hover:text-[#101D49]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="space-y-1 p-3">
            <button type="button" onClick={onIrAPlanificador} className={itemClass(vistaActiva === 'planificador')}>
              <BookOpen className="h-4 w-4" />
              Planificador
            </button>
            <button type="button" onClick={onIrAMisPlanificaciones} className={itemClass(vistaActiva === 'mis-planificaciones')}>
              <FolderOpen className="h-4 w-4" />
              Mis planificaciones
            </button>
            <button type="button" onClick={onIrAHistorialDocumentos} className={itemClass(vistaActiva === 'historial-documentos')}>
              <History className="h-4 w-4" />
              Historial de documentos
            </button>
          </div>

          <div className="mx-5 border-t border-[#E5EAF3]" />
          <div className="space-y-1 p-3">
            <p className="px-3 pb-2 pt-2 text-[10px] font-bold uppercase tracking-[0.14em] text-[#94A3B8]">
              Ayuda e información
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
        </div>

        <div ref={menuCuentaRef} className="relative shrink-0 border-t border-[#E5EAF3] bg-white p-3">
          {user && menuCuentaAbierto && (
            <div
              role="menu"
              aria-label="Opciones de cuenta"
              className="absolute bottom-[calc(100%+6px)] left-3 right-3 z-[90] overflow-hidden rounded-xl border border-[#E5EAF3] bg-white p-1.5 shadow-xl"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleAbrirPerfil}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-[#101D49] transition hover:bg-[#F6F8FC]"
              >
                <UserCircle className="h-4 w-4 shrink-0 text-[#2457E8]" />
                <span>Mi perfil</span>
              </button>
              <div className="my-1 border-t border-[#E5EAF3]" />
              <button
                type="button"
                role="menuitem"
                disabled={cerrandoSesion}
                onClick={handleCerrarSesion}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-60"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>{cerrandoSesion ? 'Cerrando sesión…' : 'Cerrar sesión'}</span>
              </button>
            </div>
          )}

          {user ? (
            <button
              type="button"
              onClick={() => setMenuCuentaAbierto((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={menuCuentaAbierto}
              className={`flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition ${
                menuCuentaAbierto ? 'bg-[#F6F8FC]' : 'hover:bg-[#F6F8FC]'
              }`}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#2457E8]/10 text-xs font-bold text-[#2457E8]">
                {initials}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-[#101D49]">{displayName}</span>
                <span className="block truncate text-xs text-[#64748B]">{userEmail}</span>
              </span>
              <ChevronUp
                className={`h-4 w-4 shrink-0 text-[#64748B] transition-transform ${
                  menuCuentaAbierto ? 'rotate-180' : ''
                }`}
              />
            </button>
          ) : (
            <div className="px-2 py-1">
              <p className="text-xs font-semibold text-[#101D49]">NEXUS · CNEB</p>
              <p className="mt-0.5 text-[10px] text-[#94A3B8]">Planificación curricular asistida por IA</p>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

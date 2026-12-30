'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileClock, FilePlus2, History, Loader2, RefreshCw, Search } from 'lucide-react';
import { fetchDocumentHistoryRemote, searchDocumentsRemote, type RemoteDocumentHistoryEntry } from '../../../lib/persistence-client';

interface ActivityRow extends RemoteDocumentHistoryEntry {
  documentId: string;
  title: string;
  documentType: string;
  educationalLevel: string;
}

const typeLabels: Record<string, string> = {
  PCA: 'PCA', UNIDAD: 'Unidad didáctica', SESION: 'Sesión de aprendizaje', PLANIFICACION_CONTEXTO: 'Planificación de contexto',
};

function formatDate(value: string | null): string {
  if (!value) return 'Fecha no disponible';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha no disponible';
  return new Intl.DateTimeFormat('es-PE', { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function HistorialDocumentosPage() {
  const [rows, setRows] = useState<ActivityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [actionFilter, setActionFilter] = useState<'all' | 'created' | 'updated'>('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');

  const cargar = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await searchDocumentsRemote({ page: 1, limit: 100, sortBy: 'updatedAt', sortOrder: 'desc' });
      const histories = await Promise.all(result.documents.map(async (document) => {
        try {
          const response = await fetchDocumentHistoryRemote(document.clientDocumentId);
          return response.history.map((entry) => ({
            ...entry,
            documentId: document.clientDocumentId,
            title: document.title,
            documentType: document.documentType,
            educationalLevel: document.educationalLevel,
          }));
        } catch {
          return [];
        }
      }));
      setRows(histories.flat().sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el historial.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void cargar(); }, []);

  const filteredItems = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('es');
    return rows.filter((item) => {
      const matchesQuery = !normalizedQuery || `${item.title} ${item.documentId} ${item.summary}`.toLocaleLowerCase('es').includes(normalizedQuery);
      const matchesAction = actionFilter === 'all' || item.action === actionFilter;
      const matchesType = typeFilter === 'all' || item.documentType === typeFilter;
      const matchesLevel = levelFilter === 'all' || item.educationalLevel === levelFilter;
      return matchesQuery && matchesAction && matchesType && matchesLevel;
    });
  }, [rows, query, actionFilter, typeFilter, levelFilter]);

  const latestActivity = rows[0]?.createdAt ? formatDate(rows[0].createdAt) : 'Sin actividad';

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#F6F8FC]">
      <div className="mx-auto w-full max-w-5xl px-4 py-5 sm:px-6 lg:px-8">
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-1 flex items-center gap-2 text-xs font-semibold text-[#2457E8]"><History className="h-4 w-4" /> ACTIVIDAD DE TU CUENTA</div>
            <h1 className="text-2xl font-bold tracking-tight text-[#101D49]">Historial de documentos</h1>
            <p className="mt-1 text-sm text-slate-500">Consulta cuándo se generaron o modificaron tus documentos.</p>
          </div>
          <button type="button" onClick={() => void cargar()} disabled={loading} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#E5EAF3] bg-white px-3.5 py-2 text-xs font-semibold text-[#334155] shadow-sm transition hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Actualizar
          </button>
        </div>

        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-4 py-3">
            <p className="text-xs text-slate-500">Actividades registradas</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-[#101D49]">{rows.length}</p>
          </div>
          <div className="rounded-xl border border-[#E5EAF3] bg-white px-4 py-3">
            <p className="text-xs text-slate-500">Última actividad</p>
            <p className="mt-1 text-sm font-semibold text-[#101D49]">{latestActivity}</p>
          </div>
        </div>

        <section className="mb-4 rounded-xl border border-[#E5EAF3] bg-white p-3 sm:p-4">
          <label className="flex min-h-10 items-center gap-2 rounded-lg border border-[#E5EAF3] bg-[#FBFCFE] px-3 focus-within:border-[#2457E8]">
            <Search className="h-4 w-4 shrink-0 text-slate-400" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar por nombre del documento..." className="w-full bg-transparent text-sm text-[#101D49] outline-none placeholder:text-slate-400" />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <select value={actionFilter} onChange={(event) => setActionFilter(event.target.value as typeof actionFilter)} aria-label="Filtrar por actividad" className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-2.5 text-xs text-slate-700">
              <option value="all">Todas las actividades</option><option value="created">Generados</option><option value="updated">Modificados</option>
            </select>
            <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filtrar por tipo de documento" className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-2.5 text-xs text-slate-700">
              <option value="all">Todos los tipos</option><option value="PCA">PCA</option><option value="UNIDAD">Unidad</option><option value="SESION">Sesión</option><option value="PLANIFICACION_CONTEXTO">Contexto</option>
            </select>
            <select value={levelFilter} onChange={(event) => setLevelFilter(event.target.value)} aria-label="Filtrar por nivel educativo" className="min-h-9 rounded-lg border border-[#E5EAF3] bg-white px-2.5 text-xs text-slate-700">
              <option value="all">Todos los niveles</option><option value="Inicial">Inicial</option><option value="Primaria">Primaria</option><option value="Secundaria">Secundaria</option>
            </select>
          </div>
        </section>

        <section className="overflow-hidden rounded-xl border border-[#E5EAF3] bg-white">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Cargando historial…</div>
          ) : error ? (
            <div className="flex items-center gap-2 p-5 text-sm text-red-700"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>
          ) : filteredItems.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-12 text-center text-slate-500"><History className="h-9 w-9 text-slate-300" /><p className="text-sm font-semibold text-slate-700">{rows.length ? 'No hay actividades que coincidan con los filtros.' : 'Todavía no hay actividad registrada.'}</p><p className="text-xs">Las generaciones y modificaciones futuras aparecerán aquí.</p></div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {filteredItems.map((item) => {
                const created = item.action === 'created';
                return (
                  <li key={item.id} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
                    <span className={`mt-0.5 rounded-lg p-2 ${created ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{created ? <FilePlus2 className="h-4 w-4" /> : <FileClock className="h-4 w-4" />}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#101D49]">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500">{typeLabels[item.documentType] || item.documentType} · {item.educationalLevel} · {formatDate(item.createdAt)}</p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-600">{created ? 'Documento generado' : 'Documento modificado'}{item.summary ? ` · ${item.summary}` : ''}</p>
                    </div>
                    <span className={`shrink-0 rounded-full px-2 py-1 text-[10px] font-semibold ${created ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{created ? 'Generado' : 'Modificado'}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
        <p className="mt-3 text-[11px] text-slate-400">El historial es informativo. No permite restaurar versiones anteriores.</p>
      </div>
    </main>
  );
}

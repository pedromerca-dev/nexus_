'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, FileText, History, Loader2, RefreshCw } from 'lucide-react';
import { fetchDocumentHistoryRemote, searchDocumentsRemote, type RemoteDocumentHistoryEntry } from '../../../lib/persistence-client';

interface ActivityRow extends RemoteDocumentHistoryEntry {
  documentId: string;
  title: string;
  documentType: string;
  educationalLevel: string;
}

const typeLabels: Record<string, string> = {
  PCA: 'PCA', UNIDAD: 'Unidad', SESION: 'Sesión', PLANIFICACION_CONTEXTO: 'Contexto',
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

  const items = useMemo(() => rows, [rows]);

  return (
    <main className="flex-1 min-h-0 overflow-y-auto bg-[#F6F8FC]">
      <div className="mx-auto w-full max-w-5xl px-3 py-4 sm:px-6">
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-[#101D49]">Historial de documentos</h1>
            <p className="mt-1 text-sm text-slate-500">Actividad de tus documentos, ordenada desde la más reciente.</p>
          </div>
          <button type="button" onClick={() => void cargar()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Actualizar
          </button>
        </div>

        <section className="overflow-hidden rounded-xl border border-[#E5EAF3] bg-white">
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Cargando historial…</div>
          ) : error ? (
            <div className="flex items-center gap-2 p-5 text-sm text-red-700"><AlertCircle className="h-4 w-4" />{error}</div>
          ) : items.length === 0 ? (
            <div className="flex flex-col items-center gap-2 p-10 text-center text-slate-500"><History className="h-8 w-8 text-slate-300" /><p className="text-sm font-semibold text-slate-700">Todavía no hay actividad registrada.</p><p className="text-xs">Los documentos nuevos y sus próximas modificaciones aparecerán aquí.</p></div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {items.map((item) => (
                <li key={item.id} className="flex items-start gap-3 px-4 py-3">
                  <span className={`mt-0.5 rounded-lg p-2 ${item.action === 'created' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}><FileText className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-[#101D49]">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{typeLabels[item.documentType] || item.documentType} · {item.educationalLevel} · {formatDate(item.createdAt)}</p>
                    <p className="mt-1 text-xs text-slate-600">{item.action === 'created' ? 'Documento generado' : 'Documento modificado'}{item.summary ? ` · ${item.summary}` : ''}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="mt-3 text-[11px] text-slate-400">El historial es informativo. No permite restaurar versiones anteriores.</p>
      </div>
    </main>
  );
}

'use client';

import React from 'react';
import { CheckCircle2, ExternalLink, MessageSquarePlus } from 'lucide-react';
import {
  GOOGLE_FORMS_FEEDBACK_URL,
  TITULO_MODAL_RETROALIMENTACION_OBLIGATORIA,
  UMBRAL_DOCUMENTOS_RETROALIMENTACION_OBLIGATORIA,
} from '../../../lib/feedback-config';

export interface ModalRetroalimentacionObligatoriaProps {
  abierto: boolean;
  documentosGeneradosCount: number;
  formularioAbierto: boolean;
  tituloUltimoDocumento?: string;
  onAbrirFormulario: () => void;
  onConfirmarRetroalimentacionEnviada: () => void;
}

export function ModalRetroalimentacionObligatoria({
  abierto,
  documentosGeneradosCount,
  formularioAbierto,
  tituloUltimoDocumento,
  onAbrirFormulario,
  onConfirmarRetroalimentacionEnviada,
}: ModalRetroalimentacionObligatoriaProps) {
  if (!abierto) return null;

  const total = Math.max(
    documentosGeneradosCount,
    UMBRAL_DOCUMENTOS_RETROALIMENTACION_OBLIGATORIA
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-feedback-obligatorio"
      className="fixed inset-0 z-[140] flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
    >
      <section className="w-full max-w-md overflow-hidden rounded-2xl border border-[#E5EAF3] bg-white shadow-2xl">
        <header className="flex items-center gap-3 border-b border-[#E5EAF3] px-5 py-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2457E8]/10 text-[#2457E8]">
            <MessageSquarePlus className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#2457E8]">
              NEXUS · Tu opinión importa
            </p>
            <h2 id="titulo-modal-feedback-obligatorio" className="text-base font-bold text-[#101D49]">
              {TITULO_MODAL_RETROALIMENTACION_OBLIGATORIA}
            </h2>
          </div>
        </header>

        <div className="space-y-3 px-5 py-5">
          <p className="text-sm leading-relaxed text-slate-700">
            Has generado <strong className="text-[#101D49]">{total} documentos curriculares</strong>.
            ¿Qué tan satisfecho estás con el resultado?
          </p>
          {tituloUltimoDocumento && (
            <div className="rounded-xl border border-[#E5EAF3] bg-[#F8FAFD] px-3 py-2 text-xs text-slate-600">
              <span className="font-semibold text-[#101D49]">Último documento: </span>
              {tituloUltimoDocumento}
            </div>
          )}
          {formularioAbierto && (
            <p role="status" className="flex items-center gap-2 text-xs text-emerald-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" /> Formulario abierto en otra pestaña.
            </p>
          )}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-[#E5EAF3] bg-[#F8FAFD] px-5 py-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onConfirmarRetroalimentacionEnviada}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#E5EAF3] bg-white px-4 py-2 text-xs font-semibold text-[#101D49] hover:bg-slate-50"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-700" /> Ya envié mi opinión
          </button>
          <a
            href={GOOGLE_FORMS_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onAbrirFormulario}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2457E8] to-[#101D49] px-4 py-2 text-xs font-bold text-white hover:brightness-105"
          >
            Enviar opinión <ExternalLink className="h-4 w-4" />
          </a>
        </footer>
      </section>
    </div>
  );
}

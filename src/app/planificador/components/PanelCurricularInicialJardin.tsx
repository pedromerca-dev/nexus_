'use client';

import React, { useMemo, useState } from 'react';
import { AlertCircle, BookOpen, X } from 'lucide-react';
import { getInicialCatalog, getInicialTransversalCompetencies } from '../../../lib/catalogs/inicial/catalog.adapter';

interface Props { open: boolean; onClose: () => void; }

/** Explorador curricular de Ciclo II. No genera documentos ni simula desempeños aún no transcritos. */
export function PanelCurricularInicialJardin({ open, onClose }: Props) {
  const catalog = useMemo(() => getInicialCatalog('II'), []);
  const transversal = useMemo(() => getInicialTransversalCompetencies(), []);
  const [areaId, setAreaId] = useState(catalog.areas[0]?.id || '');
  const [competencyId, setCompetencyId] = useState('');
  const selectedArea = catalog.areas.find((area) => area.id === areaId);
  const areaCompetencies = catalog.competencies.filter((item) => item.areaId === areaId);
  const selected = catalog.competencies.find((item) => item.id === competencyId) || areaCompetencies[0];
  if (!open) return null;

  return <div className="fixed inset-0 z-[80] flex items-center justify-center bg-[#101D49]/50 p-3 sm:p-6" role="dialog" aria-modal="true" aria-labelledby="inicial-jardin-title">
    <section className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[#DCE5F5] bg-white shadow-2xl">
      <header className="flex items-center justify-between border-b border-[#E5EAF3] px-5 py-4">
        <div><p className="text-xs font-bold uppercase tracking-wide text-[#7654E8]">Educación Inicial · Ciclo II</p><h2 id="inicial-jardin-title" className="text-xl font-bold text-[#101D49]">Jardín — consulta curricular CNEB</h2></div>
        <button type="button" onClick={onClose} aria-label="Cerrar" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
      </header>
      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[260px_1fr]">
        <aside className="space-y-2">
          <label className="block text-xs font-semibold text-slate-600" htmlFor="jardin-area">Área curricular</label>
          <select id="jardin-area" value={areaId} onChange={(e) => { setAreaId(e.target.value); setCompetencyId(''); }} className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-800">
            {catalog.areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select>
          <p className="pt-3 text-xs font-semibold text-slate-600">Competencias del área</p>
          {areaCompetencies.map((item) => <button key={item.id} type="button" onClick={() => setCompetencyId(item.id)} className={`w-full rounded-xl border p-3 text-left text-sm transition ${selected?.id === item.id ? 'border-[#7654E8] bg-violet-50 text-[#34216F]' : 'border-slate-200 hover:border-violet-300'}`}>{item.name}</button>)}
          <div className="mt-5 rounded-xl border border-slate-200 p-3"><p className="mb-2 text-xs font-bold text-slate-700">Competencias transversales</p>{transversal.map((item) => <p key={item.id} className="mb-2 text-xs text-slate-600">• {item.name}</p>)}</div>
        </aside>
        <main className="space-y-4">
          {selected ? <>
            <div><p className="text-xs text-slate-500">{selectedArea?.name} · Ciclo II</p><h3 className="mt-1 text-lg font-bold text-[#101D49]">{selected.name}</h3></div>
            <div className="rounded-xl border border-slate-200 p-4"><h4 className="mb-2 text-sm font-bold text-slate-800">Capacidades registradas</h4><ul className="list-disc space-y-1 pl-5 text-sm text-slate-700">{selected.capacities.map((cap) => <li key={cap.id}>{cap.name}</li>)}</ul><p className="mt-2 text-xs text-amber-700">Las denominaciones están estructuradas; requieren cotejo final de página para declararlas verificadas.</p></div>
            <div className="rounded-xl border border-slate-200 p-4"><h4 className="mb-2 text-sm font-bold text-slate-800">Estándar del Ciclo II</h4>{selected.standard?.text ? <p className="whitespace-pre-wrap text-sm text-slate-700">{selected.standard.text}</p> : <p className="text-sm text-slate-500">Texto oficial pendiente de transcripción y verificación. No se muestra una paráfrasis como si fuera oficial.</p>}</div>
            <div className="rounded-xl border border-slate-200 p-4"><h4 className="mb-2 text-sm font-bold text-slate-800">Desempeños por edad</h4><div className="grid gap-2 sm:grid-cols-3">{['3 años','4 años','5 años'].map((age) => { const entries = (selected.performancesByAge || []).filter((item) => item.age === age); return <div key={age} className="rounded-lg bg-slate-50 p-3"><p className="mb-1 text-xs font-bold text-slate-700">{age}</p>{entries.length ? entries.map((entry, i) => <p key={i} className="text-xs text-slate-600">{entry.text}</p>) : <p className="text-xs text-slate-500">Pendiente de extracción fiel del PDF.</p>}</div>; })}</div></div>
            <p className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />El catálogo mantiene estado de revisión parcial. Este panel permite consultar la estructura curricular; no habilita aún generación documental para Jardín.</p>
          </> : <p className="text-sm text-slate-500">Selecciona un área para consultar sus competencias.</p>}
          <div className="flex items-center gap-2 text-xs text-slate-500"><BookOpen className="h-4 w-4" />Fuente: Programa Curricular de Educación Inicial, MINEDU (2017).</div>
        </main>
      </div>
      <footer className="flex justify-end border-t border-slate-100 p-4"><button type="button" onClick={onClose} className="rounded-xl bg-[#101D49] px-5 py-2.5 text-sm font-semibold text-white">Cerrar</button></footer>
    </section>
  </div>;
}

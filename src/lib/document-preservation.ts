import type { DocumentoCurricularCNEB } from './prompts';

/**
 * Detecta cambios manuales comparando la versión guardada antes de abrir el editor
 * con el borrador que el docente solicita regenerar. Los arrays se tratan como
 * unidades para no desordenar secuencias ni perder la correspondencia de filas.
 */
export function detectarRutasEditadas(base: unknown, editado: unknown, ruta = ''): string[] {
  if (Object.is(base, editado)) return [];
  if (Array.isArray(base) || Array.isArray(editado)) {
    return JSON.stringify(base) === JSON.stringify(editado) ? [] : [ruta];
  }
  const esObjetoBase = base !== null && typeof base === 'object';
  const esObjetoEditado = editado !== null && typeof editado === 'object';
  if (!esObjetoBase || !esObjetoEditado) return [ruta];

  const a = base as Record<string, unknown>;
  const b = editado as Record<string, unknown>;
  const claves = new Set([...Object.keys(a), ...Object.keys(b)]);
  const rutas: string[] = [];
  for (const clave of claves) {
    if (['id', 'fechaGeneracion', CLAVE_EDICIONES].includes(clave)) continue;
    const siguiente = ruta ? `${ruta}.${clave}` : clave;
    rutas.push(...detectarRutasEditadas(a[clave], b[clave], siguiente));
  }
  return rutas;
}

function leerRuta(obj: unknown, ruta: string): unknown {
  return ruta.split('.').reduce<unknown>((actual, clave) => {
    if (actual === null || typeof actual !== 'object') return undefined;
    return (actual as Record<string, unknown>)[clave];
  }, obj);
}

function escribirRuta(obj: unknown, ruta: string, valor: unknown): void {
  const partes = ruta.split('.');
  let actual = obj as Record<string, unknown>;
  for (const parte of partes.slice(0, -1)) {
    if (actual[parte] === null || typeof actual[parte] !== 'object') return;
    actual = actual[parte] as Record<string, unknown>;
  }
  actual[partes[partes.length - 1]] = valor;
}

export interface ContextoPreservacionDocumento {
  base: DocumentoCurricularCNEB;
  editado: DocumentoCurricularCNEB;
}

/** Reaplica únicamente los campos que cambiaron en el editor sobre la nueva versión IA. */
export function preservarEdicionesManuales(
  generado: DocumentoCurricularCNEB,
  contexto?: ContextoPreservacionDocumento
): { documento: DocumentoCurricularCNEB; camposPreservados: string[] } {
  if (!contexto) return { documento: generado, camposPreservados: [] };
  const rutasTransitorias = detectarRutasEditadas(contexto.base, contexto.editado);
  const edicionesPersistidas = (contexto.editado as DocumentoConEdiciones)[CLAVE_EDICIONES] || {};
  const rutas = [...new Set([...Object.keys(edicionesPersistidas), ...rutasTransitorias])];
  const documento = JSON.parse(JSON.stringify(generado)) as DocumentoCurricularCNEB;
  for (const ruta of rutas) {
    const valor = Object.prototype.hasOwnProperty.call(edicionesPersistidas, ruta)
      ? edicionesPersistidas[ruta]
      : leerRuta(contexto.editado, ruta);
    escribirRuta(documento, ruta, valor);
  }
  const documentoConMetadata = documento as DocumentoConEdiciones;
  if (rutas.length) documentoConMetadata[CLAVE_EDICIONES] = { ...edicionesPersistidas };
  return { documento, camposPreservados: rutas };
}

const CLAVE_EDICIONES = '__nexusManualEdits';
type DocumentoConEdiciones = DocumentoCurricularCNEB & {
  [CLAVE_EDICIONES]?: Record<string, unknown>;
};

/** Registra de forma persistente las rutas editadas para futuras regeneraciones. */
export function registrarEdicionesManuales(
  base: DocumentoCurricularCNEB | undefined,
  editado: DocumentoCurricularCNEB
): DocumentoCurricularCNEB {
  if (!base) return editado;
  const rutas = detectarRutasEditadas(base, editado);
  const previo = (base as DocumentoConEdiciones)[CLAVE_EDICIONES] || {};
  const nuevas: Record<string, unknown> = { ...previo };
  for (const ruta of rutas) nuevas[ruta] = leerRuta(editado, ruta);
  const resultado = JSON.parse(JSON.stringify(editado)) as DocumentoConEdiciones;
  if (Object.keys(nuevas).length) resultado[CLAVE_EDICIONES] = nuevas;
  return resultado;
}

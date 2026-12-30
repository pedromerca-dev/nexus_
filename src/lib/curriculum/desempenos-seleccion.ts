/**
 * Utilidades puras para desglosar, identificar, filtrar y deduplicar desempeños
 * seleccionables individualmente en Inicial (Ciclos I y II), Primaria y Secundaria.
 *
 * No modifica los catálogos oficiales CNEB ni inventa relaciones capacidad-desempeño.
 */

export interface ItemDesempenoSeleccionable {
  /** Clave estable y determinista dentro de nivel/competencia/grado-edad. */
  key: string;
  /** Identificador oficial del catálogo cuando existe (p. ej. Secundaria). */
  id?: string;
  /** Texto exacto oficial conservado para validación y trazabilidad. */
  text: string;
  /** Texto legible para presentación en UI (espacios normalizados, sin guiones de salto de línea). */
  displayText: string;
  /** Ejemplo oficial separado cuando la fuente lo declara. */
  example?: string;
  examples?: string[];
  /** Nota documental oficial o errata registrada en la fuente. */
  note?: string;
  competencyId: string;
  competencyName: string;
  /** Solo presente si el catálogo declara explícitamente vínculo capacidad -> desempeño. */
  capacityLabel?: string;
  printedPage?: number;
  pdfPage?: number | null;
  sharedBySource?: boolean;
  /** Etiqueta de grado o edad (p. ej. "3.º", "4 años", "18 meses"). */
  ageOrGradeLabel?: string;
}

export interface RegistroDesempenoPrimaria {
  pdfPage: number;
  paginaImpresa?: number;
  texto: string;
  compartidoPorFuente: boolean;
}

export interface DesempenoInicialFuente {
  age?: string;
  text: string;
  example?: string;
  examples?: string[];
  note?: string;
  printedPage?: number;
  pdfPage?: number | null;
}

export interface DesempenoSecundariaFuente {
  id?: string;
  text: string;
  example?: string;
  examples?: string[];
  note?: string;
  printedPage?: number;
  pdfPage?: number;
}

export function normalizarTextoDesempeno(valor: string): string {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[ﬁ]/g, 'fi')
    .replace(/[ﬂ]/g, 'fl')
    .replace(/[‐‑‒–—]/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .trim()
    .toLocaleLowerCase('es');
}

export function deduplicarIds(ids: string[]): string[] {
  const vistos = new Set<string>();
  const resultado: string[] = [];
  for (const id of ids) {
    if (!id || vistos.has(id)) continue;
    vistos.add(id);
    resultado.push(id);
  }
  return resultado;
}

export function alternarId(ids: string[], id: string): string[] {
  if (!id) return deduplicarIds(ids);
  const limpios = deduplicarIds(ids);
  return limpios.includes(id)
    ? limpios.filter((item) => item !== id)
    : [...limpios, id];
}

export function filtrarDesempenosSeleccionados<T extends { key: string }>(
  disponibles: T[],
  seleccionKeys: string[]
): T[] {
  const set = new Set(seleccionKeys);
  return disponibles.filter((item) => set.has(item.key));
}

export function formatearContadorDesempenos(cantidad: number): string {
  return cantidad === 1
    ? '1 desempeño seleccionado'
    : `${cantidad} desempeños seleccionados`;
}

/**
 * Limpia saltos de línea de PDF y viñetas iniciales únicamente para lectura en pantalla.
 * No debe sustituir a `text` cuando se valida contra el texto fuente original.
 */
export function construirTextoLegibleDesempeno(raw: string): string {
  return String(raw || '')
    .replace(/^\s*[•●▪◦]\s*/, '')
    .replace(/\r?\n[ \t]*[•●▪◦][ \t]*/g, '\n• ')
    .replace(/([a-záéíóúüñA-ZÁÉÍÓÚÜÑ])-\r?\n([a-záéíóúüñ])/g, '$1$2')
    .replace(/\t+/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/[ \t]*\r?\n[ \t]*/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function esNotaPieOFooterSinDesempeno(texto: string): boolean {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (!limpio) return true;
  if (/^el contenido del área de religión ha sido elaborado por la/i.test(limpio)) return true;
  if (/^DESEMPEÑOS?\s+DE\s+(PRIMER|SEGUNDO|TERCER|CUARTO|QUINTO|SEXTO)\s+GRADO/i.test(limpio) && !/[•●▪◦]/.test(limpio)) {
    return true;
  }
  if (/^\d{1,2}\s+[A-ZÁÉÍÓÚÑ][^•●▪◦]{10,}$/.test(limpio) && !/Cuando el estudiante/i.test(limpio)) {
    return true;
  }
  return false;
}

function esEncabezadoIntroductorio(texto: string): boolean {
  const limpio = texto.replace(/\s+/g, ' ').trim();
  if (!limpio) return true;
  return (
    /cuando el estudiante .* realiza desempeños como los siguientes\s*:?\s*$/i.test(limpio) ||
    /^desempeños?\s+de\s+(primer|segundo|tercer|cuarto|quinto|sexto)\s+grado[^:]*$/i.test(limpio)
  );
}

interface SegmentoBullet {
  /** Posición exacta donde empieza el contenido del ítem (sin viñeta inicial). */
  contentStart: number;
  /** Posición donde termina el segmento (antes de la siguiente viñeta o fin de cadena). */
  contentEnd: number;
  /** True si el marcador de viñeta muestra sangría de sub-viñeta (p. ej. "•\t "). */
  pareceSubViñeta: boolean;
  markerRaw: string;
}

function extraerSegmentosViñeta(texto: string): SegmentoBullet[] {
  const regex = /(?:^|\r?\n)[ \t]*([•●▪◦])([ \t]*)/g;
  const coincidencias: Array<{
    matchStart: number;
    contentStart: number;
    markerRaw: string;
    wsAfter: string;
  }> = [];

  let m: RegExpExecArray | null;
  while ((m = regex.exec(texto)) !== null) {
    const contentStart = m.index + m[0].length;
    coincidencias.push({
      matchStart: m.index,
      contentStart,
      markerRaw: m[0],
      wsAfter: m[2] || '',
    });
  }

  return coincidencias.map((actual, idx) => {
    const contentEnd =
      idx + 1 < coincidencias.length ? coincidencias[idx + 1].matchStart : texto.length;
    // En los PDF de Primaria (p. ej. Matemática), las sub-viñetas usan "•\t " (tab + espacio)
    // o dos+ espacios después de la viñeta.
    const pareceSubViñeta =
      actual.wsAfter.includes('\t ') || /[ ]{2,}/.test(actual.wsAfter);
    return {
      contentStart: actual.contentStart,
      contentEnd,
      pareceSubViñeta,
      markerRaw: actual.markerRaw,
    };
  });
}

function esSubItemDePadre(textoPadre: string, segActual: SegmentoBullet, textoActual: string): boolean {
  const padreTrim = textoPadre.trim();
  if (!padreTrim.endsWith(':')) return false;
  if (segActual.pareceSubViñeta) return true;
  const actualTrim = textoActual.trim();
  // Si el padre termina en ":" y el siguiente ítem no inicia con verbo típico en presente
  // sino con frase nominal ("Estrategias...", "Procedimientos...", etc.).
  return /^(estrategias|procedimientos|reglas|criterios|formas|tecnicas|técnicas|recursos|representaciones|ejemplos?)\b/i.test(
    actualTrim
  );
}

/**
 * Desglosa bloques crudos de desempeños de Primaria en ítems individuales seleccionables.
 *
 * Garantía crítica de trazabilidad: cada `item.text` retornado es una subcadena contigua
 * exacta de `registro.texto`, por lo que `sourceTextContains(registro.texto, item.text)`
 * siempre evalúa `true`.
 */
export function desglosarDesempenosPrimaria(
  registros: RegistroDesempenoPrimaria[],
  meta: { competencyId: string; competencyName: string; grade: string }
): ItemDesempenoSeleccionable[] {
  if (!registros.length) return [];

  const hayBloquesConViñetas = registros.some((r) => /[•●▪◦]/.test(r.texto));
  const items: ItemDesempenoSeleccionable[] = [];
  const textosVistos = new Set<string>();

  for (const registro of registros) {
    const raw = registro.texto ?? '';
    if (!raw.trim()) continue;

    if (hayBloquesConViñetas && esNotaPieOFooterSinDesempeno(raw)) {
      continue;
    }

    const segmentos = extraerSegmentosViñeta(raw);
    if (segmentos.length === 0) {
      if (esEncabezadoIntroductorio(raw) || esNotaPieOFooterSinDesempeno(raw)) {
        continue;
      }
      const exacto = raw.trim();
      const norm = normalizarTextoDesempeno(exacto);
      if (!norm || textosVistos.has(norm)) continue;
      textosVistos.add(norm);
      items.push({
        key: `primaria:${meta.competencyId}:${meta.grade}:${registro.pdfPage}:${items.length}`,
        text: exacto,
        displayText: construirTextoLegibleDesempeno(exacto),
        competencyId: meta.competencyId,
        competencyName: meta.competencyName,
        printedPage: registro.paginaImpresa,
        pdfPage: registro.pdfPage,
        sharedBySource: registro.compartidoPorFuente,
        ageOrGradeLabel: meta.grade,
      });
      continue;
    }

    // Agrupar sub-viñetas con su ítem padre cuando el padre termina en ":"
    let i = 0;
    while (i < segmentos.length) {
      const inicio = segmentos[i];
      let fin = inicio.contentEnd;
      let textoAcumulado = raw.slice(inicio.contentStart, fin);

      if (textoAcumulado.trim().endsWith(':')) {
        let j = i + 1;
        while (j < segmentos.length) {
          const cand = segmentos[j];
          const candTexto = raw.slice(cand.contentStart, cand.contentEnd);
          if (
            cand.pareceSubViñeta ||
            esSubItemDePadre(textoAcumulado, cand, candTexto)
          ) {
            fin = cand.contentEnd;
            textoAcumulado = raw.slice(inicio.contentStart, fin);
            // Solo continuar agrupando si el sub-ítem también parece sub-viñeta
            j += 1;
            if (!cand.pareceSubViñeta && j < segmentos.length && !segmentos[j].pareceSubViñeta) {
              // Verificar si el siguiente también es frase nominal (p. ej. "Procedimientos de cálculo...")
              const sigTexto = raw.slice(segmentos[j].contentStart, segmentos[j].contentEnd);
              if (!/^(estrategias|procedimientos|reglas|criterios|formas|tecnicas|técnicas|recursos|representaciones)\b/i.test(sigTexto.trim())) {
                break;
              }
            }
          } else {
            break;
          }
        }
        i = j;
      } else {
        i += 1;
      }

      const exacto = raw.slice(inicio.contentStart, fin).trim();
      if (!exacto || esEncabezadoIntroductorio(exacto)) continue;

      const norm = normalizarTextoDesempeno(exacto);
      if (!norm || textosVistos.has(norm)) continue;
      textosVistos.add(norm);

      items.push({
        key: `primaria:${meta.competencyId}:${meta.grade}:${registro.pdfPage}:${items.length}`,
        text: exacto,
        displayText: construirTextoLegibleDesempeno(exacto),
        competencyId: meta.competencyId,
        competencyName: meta.competencyName,
        printedPage: registro.paginaImpresa,
        pdfPage: registro.pdfPage,
        sharedBySource: registro.compartidoPorFuente,
        ageOrGradeLabel: meta.grade,
      });
    }
  }

  return items;
}

export function convertirDesempenosInicialCicloII(
  perfs: DesempenoInicialFuente[],
  meta: { competencyId: string; competencyName: string; age: string }
): ItemDesempenoSeleccionable[] {
  const vistos = new Set<string>();
  const items: ItemDesempenoSeleccionable[] = [];
  for (let i = 0; i < perfs.length; i += 1) {
    const p = perfs[i];
    const norm = normalizarTextoDesempeno(p.text);
    if (!norm || vistos.has(norm)) continue;
    vistos.add(norm);
    items.push({
      key: `inicial2:${meta.competencyId}:${meta.age}:${i}`,
      text: p.text,
      displayText: construirTextoLegibleDesempeno(p.text),
      ...(p.example ? { example: p.example } : {}),
      ...(p.examples?.length ? { examples: p.examples } : {}),
      ...(p.note ? { note: p.note } : {}),
      competencyId: meta.competencyId,
      competencyName: meta.competencyName,
      printedPage: p.printedPage,
      pdfPage: p.pdfPage ?? null,
      ageOrGradeLabel: meta.age,
    });
  }
  return items;
}

export function convertirDesempenosSecundaria(
  perfs: DesempenoSecundariaFuente[],
  meta: { competencyId: string; competencyName: string; grade: string }
): ItemDesempenoSeleccionable[] {
  const vistos = new Set<string>();
  const items: ItemDesempenoSeleccionable[] = [];
  for (let i = 0; i < perfs.length; i += 1) {
    const p = perfs[i];
    const norm = normalizarTextoDesempeno(p.text);
    if (!norm || vistos.has(norm)) continue;
    vistos.add(norm);
    const key = p.id ? `secundaria:${p.id}` : `secundaria:${meta.competencyId}:${meta.grade}:${i}`;
    items.push({
      key,
      ...(p.id ? { id: p.id } : {}),
      text: p.text,
      displayText: construirTextoLegibleDesempeno(p.text),
      ...(p.example ? { example: p.example } : {}),
      ...(p.examples?.length ? { examples: p.examples } : {}),
      ...(p.note ? { note: p.note } : {}),
      competencyId: meta.competencyId,
      competencyName: meta.competencyName,
      printedPage: p.printedPage,
      pdfPage: p.pdfPage ?? null,
      ageOrGradeLabel: meta.grade,
    });
  }
  return items;
}

export function extraerMesesDeEtiquetaEdad(etiqueta?: string): number | null {
  if (!etiqueta) return null;
  const match = String(etiqueta).match(/(\d{1,2})\s*mes/i);
  if (!match) return null;
  const num = Number(match[1]);
  return Number.isFinite(num) ? num : null;
}

/**
 * Filtra desempeños de Inicial Ciclo I exclusivamente por las edades en meses
 * seleccionadas. Nunca mezcla edades no seleccionadas ni usa reemplazos automáticos.
 */
export function filtrarDesempenosInicialCicloIPorEdades(
  perfs: DesempenoInicialFuente[],
  edadesMeses: number[],
  meta: { competencyId: string; competencyName: string }
): ItemDesempenoSeleccionable[] {
  if (!perfs.length || !edadesMeses.length) return [];
  const permitidos = new Set(edadesMeses);
  const vistos = new Set<string>();
  const items: ItemDesempenoSeleccionable[] = [];

  for (let i = 0; i < perfs.length; i += 1) {
    const p = perfs[i];
    const mes = extraerMesesDeEtiquetaEdad(p.age);
    if (mes === null || !permitidos.has(mes)) continue;
    const dedupKey = `${mes}:${normalizarTextoDesempeno(p.text)}`;
    if (!p.text.trim() || vistos.has(dedupKey)) continue;
    vistos.add(dedupKey);
    const id = `inicial1:${meta.competencyId}:${mes}m:${i}`;
    items.push({
      key: id,
      id,
      text: p.text,
      displayText: construirTextoLegibleDesempeno(p.text),
      ...(p.example ? { example: p.example } : {}),
      ...(p.examples?.length ? { examples: p.examples } : {}),
      ...(p.note ? { note: p.note } : {}),
      competencyId: meta.competencyId,
      competencyName: meta.competencyName,
      printedPage: p.printedPage,
      pdfPage: p.pdfPage ?? null,
      ageOrGradeLabel: p.age || `${mes} meses`,
    });
  }

  return items;
}

import type { NivelEducativoCNEB } from '../prompts';

/** Regla mínima unificada de caracteres para diagnóstico/necesidades, contexto y periodo. */
export const MIN_CARACTERES_DIAGNOSTICO = 20;
export const MIN_CARACTERES_CONTEXTO = 20;
export const MIN_CARACTERES_PERIODO = 3;

export function obtenerEtiquetaEstudiantesPorNivel(nivel: NivelEducativoCNEB): string {
  return nivel === 'Inicial' ? 'niños del aula' : 'estudiantes del aula';
}

export function obtenerMensajeDiagnostico(
  nivel: NivelEducativoCNEB,
  minLen: number = MIN_CARACTERES_DIAGNOSTICO
): string {
  const destinatarios = obtenerEtiquetaEstudiantesPorNivel(nivel);
  return `Describe las necesidades de aprendizaje de los ${destinatarios} con al menos ${minLen} caracteres.`;
}

export function obtenerMensajeContexto(
  nivel: NivelEducativoCNEB,
  minLen: number = MIN_CARACTERES_CONTEXTO
): string {
  if (nivel === 'Inicial') {
    return `Describe el contexto del aula y las familias con al menos ${minLen} caracteres.`;
  }
  return `Describe el contexto escolar y comunitario del aula con al menos ${minLen} caracteres.`;
}

export function obtenerMensajePeriodo(minLen: number = MIN_CARACTERES_PERIODO): string {
  return `Indica el periodo de planificación con al menos ${minLen} caracteres.`;
}

/**
 * Formatea el estado de un campo con longitud mínima (sin límite máximo)
 * evitando contadores ambiguos tipo "20 / 20" o "150 / 20".
 */
export function formatearEstadoMinimoCaracteres(
  texto: string,
  minimo: number
): { longitud: number; cumplido: boolean; texto: string } {
  const longitud = texto.trim().length;
  const cumplido = longitud >= minimo;
  if (cumplido) {
    return {
      longitud,
      cumplido: true,
      texto: `${longitud} caracteres · mínimo cumplido`,
    };
  }
  const faltan = minimo - longitud;
  return {
    longitud,
    cumplido: false,
    texto: `${longitud} caracteres · mín. ${minimo} (faltan ${faltan})`,
  };
}

export interface ErrorValidacionCampoPaso {
  campo: string;
  id: string;
  mensaje: string;
}

export interface ParametrosValidacionPasoConfigurador {
  paso: 1 | 2 | 3 | 4;
  tipoActual: 'pca' | 'unidad' | 'sesion';
  nivel: NivelEducativoCNEB;
  grado: string;
  area: string;
  periodo: string;
  detallesDocumento: {
    titulo: string;
    duracion: string;
    situacionSignificativa: string;
    proposito: string;
    producto: string;
    evidencia: string;
    instrumento: string;
    criteriosEvaluacion: string;
    recursos: string;
  };
  areaValidaPaso2: boolean;
  competenciasAreaCount: number;
  todasConCapacidad: boolean;
  institucion: string;
  docente: string;
  ugel: string;
  dre: string;
  director: string;
  diagnostico: string;
  contexto: string;
}

/**
 * Valida los campos obligatorios de un paso del configurador curricular (PCA, Unidad o Sesión)
 * para Inicial, Primaria y Secundaria usando reglas unificadas con el backend.
 */
export function validarPasoConfigurador(
  params: ParametrosValidacionPasoConfigurador
): ErrorValidacionCampoPaso[] {
  const { paso, tipoActual, nivel } = params;
  const lista: ErrorValidacionCampoPaso[] = [];

  if (paso === 1) {
    if (tipoActual !== 'pca') {
      const d = params.detallesDocumento;
      if (!d.titulo.trim()) lista.push({ campo: 'titulo', id: 'cfg-titulo', mensaje: 'Ingresa un título para el documento.' });
      if (!d.duracion.trim()) lista.push({ campo: 'duracion', id: 'cfg-duracion', mensaje: 'Indica la duración estimada.' });
      if (!d.situacionSignificativa.trim()) lista.push({ campo: 'situacionSignificativa', id: 'cfg-situacion', mensaje: 'Describe la situación significativa o de aprendizaje.' });
      if (!d.proposito.trim()) lista.push({ campo: 'proposito', id: 'cfg-proposito', mensaje: 'Indica el propósito de aprendizaje.' });
      if (tipoActual === 'unidad' && !d.producto.trim()) {
        lista.push({ campo: 'producto', id: 'cfg-producto', mensaje: 'Indica el producto integrador de la unidad.' });
      }
      if (tipoActual === 'sesion') {
        if (!d.evidencia.trim()) lista.push({ campo: 'evidencia', id: 'cfg-evidencia', mensaje: 'Indica la evidencia observable.' });
        if (!d.instrumento.trim()) lista.push({ campo: 'instrumento', id: 'cfg-instrumento', mensaje: 'Indica el instrumento de evaluación.' });
      }
      if (!d.criteriosEvaluacion.trim()) lista.push({ campo: 'criteriosEvaluacion', id: 'cfg-criterios', mensaje: 'Define los criterios de evaluación.' });
      if (!d.recursos.trim()) lista.push({ campo: 'recursos', id: 'cfg-recursos', mensaje: 'Indica los recursos y materiales disponibles.' });
    }
    if (!params.grado.trim()) {
      lista.push({
        campo: 'grado',
        id: 'cfg-grado',
        mensaje: nivel === 'Inicial' ? 'Selecciona una edad de Ciclo II.' : 'Selecciona un grado educativo.',
      });
    }
    if (!params.area.trim()) {
      lista.push({ campo: 'area', id: 'cfg-area', mensaje: 'Selecciona un área curricular.' });
    }
    if (params.periodo.trim().length < MIN_CARACTERES_PERIODO) {
      lista.push({
        campo: 'periodo',
        id: 'cfg-periodo',
        mensaje: obtenerMensajePeriodo(MIN_CARACTERES_PERIODO),
      });
    }
  } else if (paso === 2) {
    if (!params.areaValidaPaso2) {
      lista.push({
        campo: 'competencias',
        id: 'cfg-competencias',
        mensaje:
          nivel === 'Inicial'
            ? 'Selecciona un área válida de Educación Inicial (Ciclo II).'
            : nivel === 'Secundaria'
              ? 'Selecciona un área válida de Educación Secundaria.'
              : 'Selecciona un área válida de Educación Primaria.',
      });
    } else if (params.competenciasAreaCount === 0) {
      lista.push({
        campo: 'competencias',
        id: 'cfg-competencias',
        mensaje: 'Selecciona al menos una competencia de área.',
      });
    } else if (!params.todasConCapacidad) {
      lista.push({
        campo: 'competencias',
        id: 'cfg-competencias',
        mensaje: 'Cada competencia seleccionada debe incluir al menos una capacidad.',
      });
    }
  } else if (paso === 3) {
    if (!params.institucion.trim()) {
      lista.push({
        campo: 'institucion',
        id: 'cfg-institucion',
        mensaje: nivel === 'Inicial' ? 'Ingresa el nombre de la I.E.I.' : 'Ingresa el nombre de la Institución Educativa.',
      });
    }
    if (!params.docente.trim()) {
      lista.push({ campo: 'docente', id: 'cfg-docente', mensaje: 'Ingresa el nombre del docente responsable.' });
    }
    if (nivel !== 'Inicial') {
      if (!params.ugel.trim()) lista.push({ campo: 'ugel', id: 'cfg-ugel', mensaje: 'Ingresa la UGEL correspondiente.' });
      if (!params.dre.trim()) lista.push({ campo: 'dre', id: 'cfg-dre', mensaje: 'Ingresa la DRE correspondiente.' });
      if (!params.director.trim()) lista.push({ campo: 'director', id: 'cfg-director', mensaje: 'Ingresa el nombre del director(a) de la I.E.' });
    }
  } else if (paso === 4) {
    if (params.diagnostico.trim().length < MIN_CARACTERES_DIAGNOSTICO) {
      lista.push({
        campo: 'diagnostico',
        id: 'cfg-diagnostico',
        mensaje: obtenerMensajeDiagnostico(nivel, MIN_CARACTERES_DIAGNOSTICO),
      });
    }
    if (params.contexto.trim().length < MIN_CARACTERES_CONTEXTO) {
      lista.push({
        campo: 'contexto',
        id: 'cfg-contexto',
        mensaje: obtenerMensajeContexto(nivel, MIN_CARACTERES_CONTEXTO),
      });
    }
  }

  return lista;
}

export interface EjemplosPasoConfigurador {
  periodo: string;
  titulo: string;
  duracion: string;
  situacionSignificativa: string;
  proposito: string;
  producto: string;
  criteriosEvaluacion: string;
  evidencia: string;
  instrumento: string;
  recursos: string;
  institucion: string;
  ugel: string;
  docente: string;
  dre: string;
  director: string;
  diagnostico: string;
  contexto: string;
}

/**
 * Genera ejemplos pedagógicos realistas y adaptables coherentes con el nivel,
 * grado/edad, área curricular y tipo de documento seleccionado.
 */
export function generarEjemploPasoConfigurador(params: {
  nivel: NivelEducativoCNEB;
  grado: string;
  area: string;
  tipoActual: 'pca' | 'unidad' | 'sesion';
  edadInicial?: string;
}): EjemplosPasoConfigurador {
  const { nivel, tipoActual } = params;
  const esSecundaria = nivel === 'Secundaria';
  const esInicial = nivel === 'Inicial';
  const edadTexto = params.edadInicial?.trim() || params.grado?.trim().replace(/\s+de\s+Inicial$/i, '') || '4 años';
  const areaTexto = params.area?.trim() || (esInicial ? 'Personal Social' : esSecundaria ? 'Comunicación' : 'Comunicación');
  const gradoTexto = esInicial
    ? edadTexto
    : params.grado?.trim() || (esSecundaria ? '1.° de Secundaria' : '4.° de Primaria');
  const sufijoNivel = esInicial ? 'niños y niñas' : esSecundaria ? 'estudiantes de secundaria' : 'estudiantes de primaria';

  return {
    periodo:
      tipoActual === 'pca'
        ? esInicial
          ? 'Año lectivo 2026: tres trimestres organizados por proyectos y experiencias lúdicas.'
          : 'Año lectivo 2026: cuatro bimestres y ocho unidades didácticas.'
        : esInicial
          ? 'Año lectivo 2026 — II trimestre'
          : 'Año lectivo 2026 — II bimestre',
    titulo:
      tipoActual === 'unidad'
        ? esInicial
          ? `Exploramos y cuidamos nuestro jardín (${edadTexto} · ${areaTexto})`
          : esSecundaria
            ? `Investigamos el uso sostenible del agua desde ${areaTexto} (${gradoTexto})`
            : `Cuidamos el agua y promovemos su uso responsable en ${areaTexto}`
        : esInicial
          ? `Exploramos hojas y semillas del patio (${edadTexto})`
          : esSecundaria
            ? `Analizamos fuentes sobre el uso sostenible del agua (${gradoTexto})`
            : `Leemos un texto informativo sobre el cuidado del agua (${gradoTexto})`,
    duracion: tipoActual === 'unidad' ? '3 semanas' : esInicial ? '45 minutos' : '90 minutos',
    situacionSignificativa: esInicial
      ? `Durante el juego en el patio, los niños y niñas de ${edadTexto} descubren hojas, semillas y huellas de agua de distintas formas y colores, y muestran curiosidad por explorarlas en experiencias vinculadas a ${areaTexto}.`
      : tipoActual === 'unidad'
        ? `En la comunidad se observa el uso ineficiente del agua en distintos espacios. Frente a esta situación, los ${sufijoNivel} de ${gradoTexto} investigarán desde ${areaTexto} cómo se utiliza el agua en su entorno y qué acciones sostenibles pueden promover. ¿Qué podemos hacer desde la escuela y el hogar para cuidar este recurso?`
        : `Los ${sufijoNivel} de ${gradoTexto} han identificado situaciones de desperdicio de agua en la escuela. Para comprender mejor el problema, analizarán una fuente pertinente en ${areaTexto} y recogerán ideas clave que fundamenten acciones de mejora.`,
    proposito: esInicial
      ? `Promover la exploración, la expresión oral y la participación autónoma de los niños y niñas de ${edadTexto} en experiencias de ${areaTexto}, respetando sus ritmos.`
      : tipoActual === 'unidad'
        ? `Que los ${sufijoNivel} de ${gradoTexto} comprendan la importancia del uso responsable del agua desde ${areaTexto}, analicen información de su entorno y propongan acciones comunicables.`
        : `Analizar información relevante sobre el cuidado del agua en ${areaTexto} con los ${sufijoNivel} de ${gradoTexto} para sustentar conclusiones con evidencias.`,
    producto: esInicial
      ? `Galería de exploraciones, dibujos y relatos de los niños y niñas de ${edadTexto}.`
      : esSecundaria
        ? `Informe breve y campaña escolar con propuestas de uso sostenible del agua elaboradas por ${gradoTexto}.`
        : `Campaña escolar con afiches y compromisos para el uso responsable del agua en ${gradoTexto}.`,
    criteriosEvaluacion: esInicial
      ? `Participa con curiosidad en la exploración de ${areaTexto} y expresa sus hallazgos con gestos, palabras o representaciones propias de ${edadTexto}.`
      : `Explica con información pertinente de ${areaTexto} por qué es importante cuidar el agua; propone acciones viables para ${gradoTexto} y sustenta sus ideas con claridad.`,
    evidencia: esInicial
      ? `Registro de observaciones en el cuaderno de campo y producciones de los niños y niñas de ${edadTexto}.`
      : esSecundaria
        ? `Organizador gráfico con evidencias de las fuentes consultadas y sustentación oral de conclusiones (${areaTexto}).`
        : `Ficha de comprensión resuelta y explicación oral de las ideas principales trabajadas en ${areaTexto}.`,
    instrumento: esInicial ? 'Cuaderno de campo' : esSecundaria ? 'Rúbrica analítica' : 'Lista de cotejo',
    recursos: esInicial
      ? 'Hojas, semillas, cestas, lupas plásticas, papelotes, temperas y crayolas gruesas.'
      : esSecundaria
        ? 'Textos y fuentes estadísticas impresas, papelotes, fichas de análisis y recursos digitales del aula.'
        : 'Textos informativos, recibos de agua, papelotes, colores y fichas de observación.',
    institucion: esInicial ? 'I.E.I. N.° 042 Semillitas de Luz' : 'I.E. N.° 1145 República de Colombia',
    ugel: 'UGEL 05 San Juan de Lurigancho',
    docente: 'Lic. María Elena Paredes Rengifo',
    dre: 'DRE Lima Metropolitana',
    director: 'Dr. Jorge Luis Mendoza Castro',
    diagnostico: esInicial
      ? `En el aula de ${edadTexto} (Educación Inicial, área ${areaTexto}), los niños y niñas muestran entusiasmo por el juego libre, la exploración de materiales concretos y las canciones grupales. Se observa necesidad de acompañar la autonomía en las rutinas, los turnos al conversar y la expresión verbal de sus descubrimientos e intereses cotidianos.`
      : esSecundaria
        ? `En la evaluación diagnóstica de ${areaTexto} (${gradoTexto}, Secundaria), los estudiantes evidencian avances en la comprensión literal y el trabajo colaborativo; sin embargo, requieren fortalecer el análisis crítico de fuentes diversas, la inferencia, la argumentación sustentada y la autorregulación de sus procesos de aprendizaje.`
        : `En la evaluación diagnóstica de ${areaTexto} (${gradoTexto}, Primaria), los estudiantes muestran avances en la comprensión de información explícita y la participación oral; sin embargo, requieren fortalecer la inferencia, la argumentación con ideas propias y la resolución autónoma de situaciones problemáticas cotidianas.`,
    contexto: esInicial
      ? `La I.E.I. atiende a familias del barrio que participan en actividades comunitarias y comerciales. El aula de ${edadTexto} cuenta con sectores de juego, biblioteca infantil y acceso al patio verde, lo que permite diseñar experiencias significativas de ${areaTexto} articuladas con las costumbres, el juego libre y el acompañamiento cercano de las familias.`
      : esSecundaria
        ? `La institución educativa se ubica en una zona urbana con intensa actividad comercial, espacios públicos compartidos y participación activa de adolescentes en iniciativas culturales y ambientales. Este entorno ofrece oportunidades concretas para vincular ${areaTexto} en ${gradoTexto} con proyectos sobre uso responsable del agua, convivencia democrática, ciudadanía digital y cuidado del ambiente.`
        : `La institución educativa se encuentra en una comunidad con actividad comercial y espacios públicos compartidos donde las familias valoran el cuidado del entorno. En ${gradoTexto} se identifican oportunidades para articular ${areaTexto} con proyectos vinculados al cuidado del ambiente, el uso responsable del agua, la convivencia respetuosa y la participación familiar.`,
  };
}

export const MAPA_CAMPO_A_PASO: Record<string, 1 | 2 | 3 | 4> = {
  grado: 1,
  edad: 1,
  area: 1,
  periodo: 1,
  titulo: 1,
  duracion: 1,
  situacionSignificativa: 1,
  proposito: 1,
  producto: 1,
  evidencia: 1,
  instrumento: 1,
  criteriosEvaluacion: 1,
  recursos: 1,
  competencias: 2,
  institucion: 3,
  ugel: 3,
  docente: 3,
  dre: 3,
  director: 3,
  diagnostico: 4,
  necesidadesAprendizaje: 4,
  necesidades: 4,
  contexto: 4,
};

export const MAPA_CAMPO_A_ELEMENT_ID: Record<string, string> = {
  grado: 'cfg-grado',
  edad: 'cfg-grado',
  area: 'cfg-area',
  periodo: 'cfg-periodo',
  titulo: 'cfg-titulo',
  duracion: 'cfg-duracion',
  situacionSignificativa: 'cfg-situacion',
  proposito: 'cfg-proposito',
  producto: 'cfg-producto',
  evidencia: 'cfg-evidencia',
  instrumento: 'cfg-instrumento',
  criteriosEvaluacion: 'cfg-criterios',
  recursos: 'cfg-recursos',
  competencias: 'cfg-competencias',
  institucion: 'cfg-institucion',
  ugel: 'cfg-ugel',
  docente: 'cfg-docente',
  dre: 'cfg-dre',
  director: 'cfg-director',
  diagnostico: 'cfg-diagnostico',
  necesidadesAprendizaje: 'cfg-diagnostico',
  necesidades: 'cfg-diagnostico',
  contexto: 'cfg-contexto',
};

export function normalizarNombreCampoModal(campo: string): string {
  const limpio = campo.trim();
  if (limpio === 'necesidadesAprendizaje' || limpio === 'necesidades') return 'diagnostico';
  if (limpio === 'edad') return 'grado';
  return limpio;
}

export function inferirCampoDesdeMensajeBackend(mensaje: string): string | null {
  const texto = mensaje.toLowerCase();
  if (
    texto.includes('"diagnostico"') ||
    texto.includes('diagnóstico') ||
    texto.includes('diagnostico') ||
    texto.includes('necesidades de aprendizaje') ||
    texto.includes('necesidadesaprendizaje')
  ) {
    return 'diagnostico';
  }
  if (texto.includes('"contexto"') || texto.includes('contexto')) {
    return 'contexto';
  }
  if (texto.includes('"grado"') || texto.includes('grado ') || texto.includes('edad válida') || texto.includes('ciclo ')) {
    return 'grado';
  }
  if (texto.includes('"area"') || texto.includes('área ')) {
    return 'area';
  }
  if (texto.includes('"periodo"') || texto.includes('periodo')) {
    return 'periodo';
  }
  if (texto.includes('competencia') || texto.includes('capacidad') || texto.includes('selección curricular')) {
    return 'competencias';
  }
  if (texto.includes('institución') || texto.includes('institucion') || texto.includes('i.e.i')) {
    return 'institucion';
  }
  if (texto.includes('docente')) {
    return 'docente';
  }
  if (texto.includes('ugel')) {
    return 'ugel';
  }
  if (texto.includes('dre')) {
    return 'dre';
  }
  if (texto.includes('director')) {
    return 'director';
  }
  return null;
}

export interface SnapshotValidacionPCA {
  diagnostico?: string;
  contexto?: string;
  periodo?: string;
  [campo: string]: string | undefined;
}

const MINIMO_POR_CAMPO: Record<string, number> = {
  diagnostico: MIN_CARACTERES_DIAGNOSTICO,
  necesidadesAprendizaje: MIN_CARACTERES_DIAGNOSTICO,
  necesidades: MIN_CARACTERES_DIAGNOSTICO,
  contexto: MIN_CARACTERES_CONTEXTO,
  periodo: MIN_CARACTERES_PERIODO,
};

/**
 * Determina si un mensaje de error de validación corresponde a la regla de
 * longitud mínima (por ejemplo, "al menos 20 caracteres").
 */
export function esErrorLongitudMinimaCampo(
  campo: string,
  mensaje?: string | null
): boolean {
  if (!mensaje || !mensaje.trim()) return false;
  const clave = normalizarNombreCampoModal(campo);
  if (!(clave in MINIMO_POR_CAMPO)) return false;
  const texto = mensaje.toLowerCase();
  if (texto.includes('al menos') && texto.includes('caracteres')) return true;
  if (clave === 'periodo' && texto.includes('periodo') && texto.includes('obligatorio')) {
    return true;
  }
  return false;
}

/**
 * Evalúa si el valor actual cumple el mínimo de caracteres exigido para el campo.
 */
export function cumpleLongitudMinimaCampo(campo: string, valor: string): boolean {
  const clave = normalizarNombreCampoModal(campo);
  const minimo = MINIMO_POR_CAMPO[clave];
  if (typeof minimo !== 'number') return true;
  return valor.trim().length >= minimo;
}

/**
 * Fuente única de verdad para decidir si un error guardado debe mostrarse
 * frente al valor vivo actual del campo.
 * - Si el error es de longitud mínima y el valor actual ya cumple el mínimo, devuelve undefined.
 * - Si el error es de otra regla (p. ej. formato/contenido inválido), lo conserva intacto.
 */
export function evaluarMensajeErrorCampo(params: {
  campo: string;
  valor: string;
  errorActual?: string | null;
}): string | undefined {
  const { campo, valor, errorActual } = params;
  if (!errorActual || !errorActual.trim()) return undefined;
  if (
    esErrorLongitudMinimaCampo(campo, errorActual) &&
    cumpleLongitudMinimaCampo(campo, valor)
  ) {
    return undefined;
  }
  return errorActual;
}

function obtenerValorSnapshot(
  snapshot: SnapshotValidacionPCA | undefined,
  campoNormalizado: string
): string | undefined {
  if (!snapshot) return undefined;
  if (typeof snapshot[campoNormalizado] === 'string') return snapshot[campoNormalizado];
  if (campoNormalizado === 'diagnostico') {
    if (typeof snapshot.necesidadesAprendizaje === 'string') return snapshot.necesidadesAprendizaje;
    if (typeof snapshot.necesidades === 'string') return snapshot.necesidades;
  }
  return undefined;
}

/**
 * Filtra errores de campo provenientes del backend para impedir que una
 * respuesta antigua/obsoleta reinyecte errores en campos que el usuario ya
 * modificó después del envío o que ya cumplen la regla de longitud mínima.
 */
export function filtrarErroresBackendVigentes(params: {
  erroresCampos: Record<string, string>;
  valoresActuales?: SnapshotValidacionPCA;
  valoresEnviados?: SnapshotValidacionPCA;
}): Record<string, string> {
  const { erroresCampos, valoresActuales, valoresEnviados } = params;
  const vigentes: Record<string, string> = {};

  for (const [rawCampo, rawMensaje] of Object.entries(erroresCampos)) {
    if (typeof rawMensaje !== 'string' || !rawMensaje.trim()) continue;
    const campo = normalizarNombreCampoModal(rawCampo);
    const mensaje = rawMensaje.trim();
    const valorActual = obtenerValorSnapshot(valoresActuales, campo);
    const valorEnviado = obtenerValorSnapshot(valoresEnviados, campo);

    // Si conocemos el valor enviado y el docente ya editó ese campo después del envío,
    // descartamos el error obsoleto sin afectar otros campos.
    if (
      typeof valorEnviado === 'string' &&
      typeof valorActual === 'string' &&
      valorActual.trim() !== valorEnviado.trim()
    ) {
      continue;
    }

    // Si el error es de longitud mínima y el valor actual ya cumple el mínimo, descartarlo.
    if (typeof valorActual === 'string') {
      const evaluado = evaluarMensajeErrorCampo({
        campo,
        valor: valorActual,
        errorActual: mensaje,
      });
      if (!evaluado) continue;
      vigentes[campo] = evaluado;
      continue;
    }

    vigentes[campo] = mensaje;
  }

  return vigentes;
}

/**
 * Convierte una respuesta de validación del backend en un mapa por campo del modal
 * y un mensaje general únicamente para los errores que no correspondan a un campo específico.
 * Si se proporcionan `valoresActuales` y/o `valoresEnviados`, descarta errores obsoletos
 * que ya no correspondan al estado vivo del formulario.
 */
export function mapearErroresBackendACampos(params: {
  error?: string | null;
  detalles?: string[];
  erroresCampos?: Record<string, string> | null;
  valoresActuales?: SnapshotValidacionPCA;
  valoresEnviados?: SnapshotValidacionPCA;
}): {
  campos: Record<string, string>;
  mensajeGeneral: string | null;
} {
  const camposRaw: Record<string, string> = {};
  const noMapeados: string[] = [];
  let tieneErroresCamposExplicitos = false;

  if (params.erroresCampos && typeof params.erroresCampos === 'object') {
    for (const [k, v] of Object.entries(params.erroresCampos)) {
      if (typeof v === 'string' && v.trim()) {
        const clave = normalizarNombreCampoModal(k);
        if (clave in MAPA_CAMPO_A_PASO) {
          camposRaw[clave] = v.trim();
          tieneErroresCamposExplicitos = true;
        } else {
          noMapeados.push(v.trim());
        }
      }
    }
  }

  if (Array.isArray(params.detalles)) {
    for (const rawMsg of params.detalles) {
      const msg = typeof rawMsg === 'string' ? rawMsg.trim() : '';
      if (!msg) continue;
      const campo = inferirCampoDesdeMensajeBackend(msg);
      if (campo) {
        // Evitar que un detalle textual genérico reinyecte errores en campos
        // distintos cuando el backend ya devolvió erroresCampos estructurado.
        if (tieneErroresCamposExplicitos) {
          if (camposRaw[campo]) continue;
          const esDuplicadoOtroCampo = Object.values(camposRaw).includes(msg);
          if (esDuplicadoOtroCampo) continue;
        }
        if (!camposRaw[campo]) {
          camposRaw[campo] = msg;
        }
      } else {
        noMapeados.push(msg);
      }
    }
  }

  const tieneCampos = Object.keys(camposRaw).length > 0;
  if (!tieneCampos && noMapeados.length === 0 && params.error && params.error.trim()) {
    const msgError = params.error.trim();
    const campo = inferirCampoDesdeMensajeBackend(msgError);
    if (campo) {
      camposRaw[campo] = msgError;
    } else {
      noMapeados.push(msgError);
    }
  }

  const campos =
    params.valoresActuales || params.valoresEnviados
      ? filtrarErroresBackendVigentes({
          erroresCampos: camposRaw,
          valoresActuales: params.valoresActuales,
          valoresEnviados: params.valoresEnviados,
        })
      : camposRaw;

  const unicos = Array.from(new Set(noMapeados));
  return {
    campos,
    mensajeGeneral: unicos.length > 0 ? unicos.join(' · ') : null,
  };
}

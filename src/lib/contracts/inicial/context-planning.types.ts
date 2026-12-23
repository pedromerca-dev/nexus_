/**
 * Contrato independiente para Planificación de Contexto — Educación Inicial, Ciclo I (Cuna).
 * No reutiliza la estructura pedagógica ni las competencias de Primaria.
 */

export interface ContextCatalogReference {
  catalogId: 'CNEB-INICIAL';
  catalogVersion: string;
  status: 'pending-extraction' | 'pending-visual-audit' | 'verified';
  itemId?: string;
  itemType?: 'competency' | 'capacity' | 'standard' | 'performance' | 'contextual-note';
  label: string;
  officialText?: string;
}

export interface ContextLearningPurpose {
  id: string;
  descripcion: string;
  origenCatalogo: 'pendiente-extraccion' | 'catalogo-verificado' | 'observacion-docente';
  catalogRef?: ContextCatalogReference;
  competenciaReferencia?: string;
  capacidadesReferencia?: string[];
  estandarReferencia?: string;
  desempenoReferencia?: string;
  criterioObservacion: string;
}

export interface ContextEducationalSpace {
  nombre: string;
  descripcionDisposicion: string;
  propositoDesarrollo: string;
  seguridadYAccesibilidad: string;
}

export interface ContextMaterialResource {
  nombre: string;
  tipo: 'natural' | 'no-estructurado' | 'cotidiano' | 'sensorial' | 'motriz' | 'lectura' | 'otro';
  disposicion: string;
  posibilidadesExploracion: string;
  criterioSeguridad: string;
}

export interface ContextCareMoment {
  momento:
    | 'Alimentación'
    | 'Higiene y cambio de pañal'
    | 'Descanso y sueño'
    | 'Vestido'
    | 'Acogida y despedida'
    | 'Otro momento de cuidado';
  intencionPedagogica: string;
  anticipacionYParticipacion: string;
  acompanamientoAdulto: string;
}

export interface ContextAutonomousPlay {
  descripcionGeneral: string;
  rolDelNino: string;
  organizacionTiempoYEspacio: string;
  respetoRitmoEIniciativa: string;
  alertasNoDirectividad: string;
}

export interface ContextAdultAccompaniment {
  presenciaYDisponibilidad: string;
  interaccionesSensibles: string;
  comunicacionYLenguaje: string;
  contencionEmocional: string;
  intervencionesRespetuosas: string;
}

export interface ContextObservationEvidence {
  tipoEvidencia: string;
  queObservar: string;
  instrumento: string;
  frecuenciaRegistro: string;
}

export interface ContextReviewAdjustment {
  aspectosARevisar: string[];
  preguntasReflexionDocente: string[];
  posiblesReajustesContexto: string[];
  notasReajuste?: string;
}

export interface ContextPlanningInputInicialV1 {
  // Paso 1: Características del grupo
  institucionEducativa: string;
  nombreGrupoAula: string;
  docente?: string;
  periodo?: string;
  fechaInicio?: string;
  fechaFin?: string;
  duracionReferencial?: string;
  edadesMeses: number[];
  cantidadNinos?: number;
  caracteristicasGrupo: string;
  necesidadesParticulares?: string;

  // Paso 2: Observación pedagógica
  interesesObservados: string;
  accionesJuegoLibre?: string;
  exploracionObjetosEspacios?: string;
  necesidadesIdentificadas: string;
  interaccionesObservadas?: string;
  situacionesMomentosCuidado?: string;

  // Paso 3: Propósitos de aprendizaje (sin inventar CNEB oficial)
  enfoqueIntencionalidad?: string;
  propositosContextuales?: string[];
  referenciasCatalogoSeleccionadas?: ContextCatalogReference[];

  // Paso 4: Organización del contexto
  espacioEducativo: string;
  materialesYObjetos: string;
  organizacionYDisposicion?: string;
  momentosCuidadoRelacionados?: string[];
  actividadAutonomaYJuegoLibre?: string;
  acompanamientoAdulto?: string;
  criteriosObservacion?: string;
  evidenciasEInstrumentos?: string;
}

export interface ContextPlanningInicialV1 {
  schemaVersion: 'ContextPlanningInicialV1';
  tipoDocumento: 'PLANIFICACION_CONTEXTO';
  titulo: string;
  subtitulo?: string;
  fechaGeneracion: string;

  identificacion: {
    institucionEducativa: string;
    nombreGrupoAula: string;
    docente: string;
    periodo: string;
    fechaInicio?: string;
    fechaFin?: string;
    duracionReferencial: string;
    level: 'Inicial';
    cycle: 'I';
    service: 'Cuna';
    agesMonths: number[];
    ageGroupLabel: string;
    cantidadNinos?: number;
  };

  catalogMeta: {
    catalogId: 'CNEB-INICIAL';
    catalogVersion: string;
    status: 'pending-extraction' | 'pending-visual-audit' | 'verified';
    avisoCatalogo: string;
  };

  caracterizacionGrupo: {
    descripcionGeneral: string;
    diversidadEdadesYEtapas: string;
    necesidadesParticulares: string;
    caracterizacionPorObservacion: string;
  };

  observacionPedagogica: {
    interesesObservados: string[];
    necesidadesIdentificadas: string[];
    actuacionesYExploracionesObservadas: string[];
    interaccionesObservadas: string[];
    situacionesEnCuidados: string[];
    sintesisInterpretativa: string;
  };

  propositosAprendizaje: ContextLearningPurpose[];
  criteriosObservacion: string[];

  espaciosEducativos: ContextEducationalSpace[];
  materialesYRecursos: ContextMaterialResource[];

  momentosCuidado: ContextCareMoment[];
  actividadAutonomaYJuegoLibre: ContextAutonomousPlay;
  acompanamientoEInteraccionesAdulto: ContextAdultAccompaniment;

  evidenciasAprendizaje: ContextObservationEvidence[];
  instrumentosObservacion: string[];

  revisionYReajusteContexto: ContextReviewAdjustment;
  notasDocente?: string;
}

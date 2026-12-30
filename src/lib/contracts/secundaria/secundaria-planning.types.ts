import type {
  SecundariaCycle,
  SecundariaGradeLabel,
  SecundariaGradeNumber,
} from '../../catalogs/secundaria/catalog.adapter.ts';

export type TipoDocumentoSecundaria = 'PCA' | 'UNIDAD' | 'SESION';

export interface SecundariaPerformanceSelectionV1 {
  id?: string;
  text: string;
  example?: string;
  examples?: string[];
  note?: string;
  printedPage?: number;
  pdfPage?: number;
}

export interface SecundariaCompetencySelectionV1 {
  catalogId: 'CNEB-SECUNDARIA';
  catalogVersion: string;
  cycle: SecundariaCycle;
  areaId: string;
  competencyId: string;
  competencyName: string;
  grade: SecundariaGradeLabel;
  gradeNumber: SecundariaGradeNumber;
  capacities: string[];
  standardText: string | null;
  performances: SecundariaPerformanceSelectionV1[];
  sourceAbsenceNote?: string;
}

export interface SeleccionCurricularSecundaria {
  catalogId: 'CNEB-SECUNDARIA';
  catalogVersion: string;
  catalogStatus: string;
  operationalStatus: 'ready' | 'disabled';
  documentaryAuditStatus: string;
  cycle: SecundariaCycle;
  grade: SecundariaGradeLabel;
  gradeNumber: SecundariaGradeNumber;
  areaId: string;
  areaName: string;
  competencies: SecundariaCompetencySelectionV1[];
  transversalCompetencyIds: string[];
}

export interface SecundariaPlanningInputV1 {
  tipoDocumento: TipoDocumentoSecundaria;
  nivel: 'Secundaria';
  ciclo: SecundariaCycle;
  grado: SecundariaGradeLabel;
  gradoNumero: SecundariaGradeNumber;
  areaId: string;
  area: string;
  periodo: string;
  contexto: string;
  necesidadesAprendizaje: string;
  institucion: string;
  dre: string;
  ugel: string;
  docente: string;
  director: string;
  detallesDocumento?: {
    titulo?: string;
    situacionSignificativa?: string;
    proposito?: string;
    duracion?: string;
    producto?: string;
    criteriosEvaluacion?: string;
    evidencia?: string;
    instrumento?: string;
    recursos?: string;
  };
  seleccionCurricularSecundaria: SeleccionCurricularSecundaria;
  instruccionRegeneracion?: string;
  unidadNumero?: number;
  sesionNumero?: number;
  parentDocumentoId?: string;
  pcaOrigenId?: string;
  contextoContinuidadRama?: string;
}

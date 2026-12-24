import type { InicialAgeCycleII, InicialCatalogStatus } from '../../catalogs/inicial/catalog.adapter.ts';

export type TipoDocumentoJardin = 'PCA' | 'UNIDAD' | 'SESION';

export interface JardinCompetencySelectionV1 {
  catalogId: 'CNEB-INICIAL';
  catalogVersion: string;
  cycle: 'II';
  areaId: string;
  competencyId: string;
  competencyName: string;
  age: InicialAgeCycleII;
  capacities: string[];
  standardText: string | null;
  performances: Array<{
    text: string;
    example?: string;
    printedPage?: number;
    pdfPage?: number | null;
  }>;
  sourceAbsenceNote?: string;
}

export interface SeleccionCurricularInicialCicloII {
  catalogId: 'CNEB-INICIAL';
  catalogVersion: string;
  catalogStatus: InicialCatalogStatus;
  cycle: 'II';
  service: 'Jardín';
  age: InicialAgeCycleII;
  areaId: string;
  areaName: string;
  competencies: JardinCompetencySelectionV1[];
  transversalCompetencyIds: string[];
}

export interface JardinPlanningInputV1 {
  tipoDocumento: TipoDocumentoJardin;
  nivel: 'Inicial';
  ciclo: 'II';
  servicio: 'Jardín';
  edad: InicialAgeCycleII;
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
  seleccionCurricularInicial: SeleccionCurricularInicialCicloII;
  instruccionRegeneracion?: string;
  unidadNumero?: number;
  sesionNumero?: number;
  parentDocumentoId?: string;
  pcaOrigenId?: string;
  contextoContinuidadRama?: string;
}

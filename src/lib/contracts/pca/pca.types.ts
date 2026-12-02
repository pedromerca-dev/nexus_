/** Contrato de datos PCA V2. Los textos curriculares oficiales se conservan separados de su contextualización. */

export type DocumentTypeV2 = 'PCA' | 'UNIDAD' | 'SESION';
export type GenerationStatus = 'completed' | 'partial' | 'failed' | 'manual';
export type GenerationProvider = 'gemini' | 'groq' | 'openrouter' | 'openai' | 'local' | 'unknown';

export interface CatalogReference {
  catalogId: string;
  entityType: 'area' | 'competency' | 'capacity' | 'standard' | 'performance' | 'transversalCompetency' | 'transversalApproach';
  /** Solo existe cuando el catálogo proporciona un ID estable real. */
  entityId?: string;
  /** Localizador de origen cuando la entidad no tiene ID propio en la fuente. */
  sourceLocator?: {
    areaId?: string;
    competencyId?: string;
    cycle?: 'III' | 'IV' | 'V';
    grade?: '1.º' | '2.º' | '3.º' | '4.º' | '5.º' | '6.º';
    pdfPage?: number;
  };
}

export interface ParentDocumentReference {
  documentId: string;
  documentType: 'PCA' | 'UNIDAD';
  documentRevision: number;
  schemaVersion: string;
}

export interface DocumentMetadataV2 {
  documentId: string;
  documentType: DocumentTypeV2;
  schemaVersion: '2.0.0';
  documentRevision: number;
  parentDocument: ParentDocumentReference | null;
  curriculumCatalog: { catalogId: string; version: string };
  timestamps: { createdAt: string; updatedAt: string };
  generation: {
    provider: GenerationProvider;
    model: string;
    promptVersion: string;
    status: GenerationStatus;
  };
}

export interface PcaCompetencyPurpose {
  competency: { catalogRef: CatalogReference; officialName: string };
  capacities: Array<{ catalogRef: CatalogReference; officialName: string }>;
  standard: { catalogRef: CatalogReference; officialDescription: string };
  performances: Array<{
    catalogRef: CatalogReference;
    officialDescription: string;
    contextualizedDescription: string;
  }>;
  assessmentCriteria: Array<{ criterionId: string; description: string }>;
  learningEvidence: Array<{ evidenceId: string; description: string }>;
  assessmentInstruments: Array<{ instrumentId: string; name: string }>;
}

export interface PcaUnitPlan {
  unitId: string;
  unitNumber: number;
  title: string;
  term: number;
  duration: { weeks: number; startWeek: number; endWeek: number };
  purpose: string;
  learningChallenge: { context: string; challenge: string; integrativeProduct: string };
  learningPurposeRefs: Array<{ competencyId: string; performanceIds: string[] }>;
  strategicActivities: string[];
  educationalResources: string[];
  suggestedSessions: Array<{
    sessionId: string;
    order: number;
    title: string;
    purpose: string;
    durationMinutes: number;
  }>;
}

export interface PcaV2Content {
  identification: {
    institution: { name: string; regionalDirectorate: string; localManagementUnit: string };
    academic: {
      level: 'Primaria'; grade: '1.°' | '2.°' | '3.°' | '4.°' | '5.°' | '6.°';
      cycle: 'III' | 'IV' | 'V'; area: string; academicYear: number; sections: string[];
    };
    staff: { teacher: string; principal: string };
    calendar: { totalWeeks: number; weeklyHours: number; terms: number };
  };
  pedagogicalContext: {
    generalDescription: string;
    studentCharacteristics: string[];
    learningNeeds: Array<{ description: string; evidenceSource: string }>;
    diagnosticFindings: Array<{ description: string; source: string }>;
  };
  annualLearningChallenge: {
    context: string; problematicSituation: string; guidingQuestion: string; annualProduct: string;
  };
  learningPurposes: PcaCompetencyPurpose[];
  transversalCompetencies: Array<{
    catalogRef: CatalogReference; officialName: string;
    capacities: string[]; contextualizedPerformances: string[];
  }>;
  transversalApproaches: Array<{
    catalogRef: CatalogReference; officialName: string; values: string[]; observableAttitudes: string[];
  }>;
  annualOrganization: PcaUnitPlan[];
  assessmentStrategy: {
    diagnostic: string[]; formative: string[]; summative: string[];
    feedbackStrategies: string[]; decisionMakingGuidelines: string[];
  };
  educationalResources: {
    teacherResources: string[]; studentResources: string[];
    normativeReferences: string[]; complementaryReferences: string[];
  };
}

export interface PcaV2Document {
  metadata: DocumentMetadataV2;
  content: PcaV2Content;
}

import { validatePcaV2 } from '../../contracts/pca/pca.validator.ts';
import { validatePcaCurricular } from '../validators/pca-curricular.validator.ts';

export interface PcaV2ValidationServiceResult {
  valid: boolean;
  documentType: 'PCA';
  catalog: { catalogId: string; version: string };
  errors: Array<{ code: string; path: string; message: string; severity: 'error' }>;
  warnings: Array<{ code: string; path: string; message: string; severity: 'warning' }>;
}

/** Ejecuta en secuencia la validación estructural y la curricular del PCA V2. */
export function validatePcaV2Document(input: unknown): PcaV2ValidationServiceResult {
  const structural = validatePcaV2(input);
  const curricular = validatePcaCurricular(input);

  const errors = [
    ...structural.errors.map((issue) => ({ ...issue, severity: 'error' as const })),
    ...curricular.errors.map((issue) => ({ ...issue, severity: 'error' as const })),
  ];
  const warnings = [
    ...structural.warnings.map((issue) => ({ ...issue, severity: 'warning' as const })),
    ...curricular.warnings.map((issue) => ({ ...issue, severity: 'warning' as const })),
  ];

  // El validador curricular informa el catálogo realmente cargado en runtime.
  return {
    valid: structural.valid && curricular.valid,
    documentType: 'PCA',
    catalog: curricular.catalog,
    errors,
    warnings,
  };
}

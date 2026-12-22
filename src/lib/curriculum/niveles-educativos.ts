import type { NivelEducativoCNEB } from '../prompts';
import { listarAreasCurriculares } from '../cneb-catalog';

export const OPCIONES_NIVEL = [
  { valor: 'Inicial', etiqueta: 'Educación Inicial' },
  { valor: 'Primaria', etiqueta: 'Educación Primaria' },
  { valor: 'Secundaria', etiqueta: 'Educación Secundaria' },
] as const;

export const OPCIONES_AREAS_PRIMARIA: ReadonlyArray<{ id: string; nombre: string }> =
  listarAreasCurriculares().map((area) => ({ id: area.id, nombre: area.nombre }));

export const CONFIGURACION_NIVELES: Record<NivelEducativoCNEB, { grados: string[]; areas: string[] }> = {
  Inicial: { grados: ['3 años de Inicial', '4 años de Inicial', '5 años de Inicial'], areas: ['Personal Social', 'Psicomotriz', 'Comunicación', 'Matemática', 'Ciencia y Tecnología'] },
  Primaria: { grados: ['1.° de Primaria', '2.° de Primaria', '3.° de Primaria', '4.° de Primaria', '5.° de Primaria', '6.° de Primaria'], areas: OPCIONES_AREAS_PRIMARIA.map((area) => area.nombre) },
  Secundaria: { grados: ['1.° de Secundaria', '2.° de Secundaria', '3.° de Secundaria', '4.° de Secundaria', '5.° de Secundaria'], areas: ['Desarrollo Personal, Ciudadanía y Cívica', 'Ciencias Sociales', 'Educación Física', 'Arte y Cultura', 'Comunicación', 'Castellano como Segunda Lengua', 'Inglés como Lengua Extranjera', 'Matemática', 'Ciencia y Tecnología', 'Educación para el Trabajo', 'Educación Religiosa'] },
};

export function obtenerCicloNivel(nivel: NivelEducativoCNEB, grado: string): string {
 if (nivel === 'Inicial') return 'Ciclo II';
 const n = Number(grado.match(/[1-6]/)?.[0] || 1);
 if (nivel === 'Primaria') return n <= 2 ? 'Ciclo III' : n <= 4 ? 'Ciclo IV' : 'Ciclo V';
 return n <= 2 ? 'Ciclo VI' : 'Ciclo VII';
}

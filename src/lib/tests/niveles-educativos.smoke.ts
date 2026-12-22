import {
  CONFIGURACION_NIVELES,
  OPCIONES_AREAS_PRIMARIA,
  obtenerCicloNivel,
} from '../curriculum/niveles-educativos';
import {
  listarAreasCurriculares,
  obtenerAreaCurricular,
  obtenerCapacidades,
  obtenerCicloDeGrado,
  obtenerDesempenosPorGrado,
  obtenerEstandaresPorGrado,
  validarAreaCurricular,
  validarCompetenciaCurricular,
} from '../cneb-catalog';

function assert(condicion: boolean, mensaje: string): void {
  if (!condicion) throw new Error(`Fallo smoke test: ${mensaje}`);
}

assert(CONFIGURACION_NIVELES.Inicial.grados.length === 3, 'Inicial debe ofrecer tres edades');
assert(CONFIGURACION_NIVELES.Primaria.grados.length === 6, 'Primaria debe ofrecer seis grados');
assert(CONFIGURACION_NIVELES.Secundaria.grados.length === 5, 'Secundaria debe ofrecer cinco grados');
assert(CONFIGURACION_NIVELES.Secundaria.areas.length === 11, 'Secundaria debe ofrecer once áreas');
assert(obtenerCicloNivel('Inicial', '4 años de Inicial') === 'Ciclo II', 'Inicial corresponde al Ciclo II');
assert(obtenerCicloNivel('Secundaria', '2.° de Secundaria') === 'Ciclo VI', '1.º y 2.º de Secundaria corresponden al Ciclo VI');
assert(obtenerCicloNivel('Secundaria', '5.° de Secundaria') === 'Ciclo VII', '3.º a 5.º de Secundaria corresponden al Ciclo VII');

// Validación de las 9 áreas de Educación Primaria alineadas con cneb-catalog.json
const areasCatalogo = listarAreasCurriculares();
assert(areasCatalogo.length === 9, 'El catálogo CNEB de Primaria debe contener 9 áreas');
assert(CONFIGURACION_NIVELES.Primaria.areas.length === 9, 'Primaria debe ofrecer 9 áreas');
assert(OPCIONES_AREAS_PRIMARIA.length === 9, 'OPCIONES_AREAS_PRIMARIA debe ofrecer 9 áreas');
assert(
  OPCIONES_AREAS_PRIMARIA.some((a) => a.id === 'ingles_lengua_extranjera' && a.nombre === 'Inglés como lengua extranjera'),
  'Primaria debe incluir Inglés como lengua extranjera con id oficial'
);
assert(
  OPCIONES_AREAS_PRIMARIA.some((a) => a.id === 'castellano_segunda_lengua' && a.nombre === 'Castellano como segunda lengua'),
  'Primaria debe incluir Castellano como segunda lengua con id oficial'
);
assert(
  !CONFIGURACION_NIVELES.Primaria.areas.includes('Inglés'),
  'Primaria no debe utilizar el nombre ambiguo Inglés'
);
assert(
  !validarAreaCurricular('Inglés'),
  'La validación curricular existente debe seguir rechazando el nombre incompleto Inglés'
);

for (const opcion of OPCIONES_AREAS_PRIMARIA) {
  const area = obtenerAreaCurricular(opcion.id);
  assert(Boolean(area), `El id ${opcion.id} debe existir en cneb-catalog.json`);
  assert(area?.nombre === opcion.nombre, `El nombre de ${opcion.id} debe coincidir exactamente con el catálogo`);
  assert(validarAreaCurricular(opcion.nombre), `El nombre oficial ${opcion.nombre} debe pasar validación curricular`);
  assert(CONFIGURACION_NIVELES.Primaria.areas.includes(opcion.nombre), `${opcion.nombre} debe figurar en CONFIGURACION_NIVELES.Primaria.areas`);

  for (const grado of CONFIGURACION_NIVELES.Primaria.grados) {
    const cicloNivel = obtenerCicloNivel('Primaria', grado);
    const cicloCatalogo = `Ciclo ${obtenerCicloDeGrado(grado)}`;
    assert(cicloNivel === cicloCatalogo, `El ciclo de ${grado} debe coincidir (${cicloNivel} vs ${cicloCatalogo})`);

    for (const competencia of area!.competencias) {
      assert(validarCompetenciaCurricular(area!.id, competencia.id), `Competencia ${competencia.id} debe ser válida en ${area!.id}`);
      assert(obtenerCapacidades(competencia).length > 0, `Competencia ${competencia.id} debe exponer capacidades oficiales`);
      const estandares = obtenerEstandaresPorGrado(competencia, grado);
      assert(estandares.length > 0, `Competencia ${competencia.id} debe recuperar estándar de ${cicloCatalogo}`);
      const desempenos = obtenerDesempenosPorGrado(competencia, grado);
      assert(Boolean(desempenos), `Competencia ${competencia.id} debe devolver estructura de desempeños para ${grado}`);
    }
  }
}

console.log('OK: smoke tests de niveles educativos y 9 áreas de Primaria superados.');


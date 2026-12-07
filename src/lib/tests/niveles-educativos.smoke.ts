import { CONFIGURACION_NIVELES, obtenerCicloNivel } from '../curriculum/niveles-educativos';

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

console.log('OK: smoke tests de niveles educativos superados.');

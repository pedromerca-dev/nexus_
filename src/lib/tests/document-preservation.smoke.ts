import { DOCUMENTO_EJEMPLO_INICIAL_CNEB } from '../cneb-initial-data';
import {
  preservarEdicionesManuales,
  registrarEdicionesManuales,
} from '../document-preservation';

const base = JSON.parse(JSON.stringify(DOCUMENTO_EJEMPLO_INICIAL_CNEB));
const editado = JSON.parse(JSON.stringify(base));
editado.tituloDocumento = 'Título ajustado por el docente';
editado.descripcionGeneralYCaracterizacion = 'Contexto manual del aula';
const guardado = registrarEdicionesManuales(base, editado);

const nuevoGenerado = JSON.parse(JSON.stringify(base));
nuevoGenerado.tituloDocumento = 'Título propuesto por IA';
nuevoGenerado.descripcionGeneralYCaracterizacion = 'Nuevo contexto generado';
nuevoGenerado.situacionSignificativa.retoPedagogico = 'Reto actualizado por IA';

const { documento, camposPreservados } = preservarEdicionesManuales(nuevoGenerado, {
  base: guardado,
  editado: guardado,
});

if (documento.tituloDocumento !== 'Título ajustado por el docente') {
  throw new Error('No se preservó el título editado manualmente.');
}
if (documento.descripcionGeneralYCaracterizacion !== 'Contexto manual del aula') {
  throw new Error('No se preservó el contexto editado manualmente.');
}
if (documento.situacionSignificativa.retoPedagogico !== 'Reto actualizado por IA') {
  throw new Error('Se bloqueó indebidamente un campo que no fue editado manualmente.');
}
if (camposPreservados.length !== 2) {
  throw new Error(`Se esperaban 2 campos preservados y se encontraron ${camposPreservados.length}.`);
}

console.log('OK: preservación de ediciones manuales superada.');
console.log(`Campos preservados: ${camposPreservados.join(', ')}`);

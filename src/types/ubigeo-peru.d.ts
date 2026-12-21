declare module 'ubigeo-peru' {
  export interface UbigeoEntry {
    departamento: string;
    provincia: string;
    distrito: string;
    nombre: string;
  }

  const ubigeo: {
    inei: UbigeoEntry[];
    reniec: UbigeoEntry[];
  };

  export default ubigeo;
  export const inei: UbigeoEntry[];
  export const reniec: UbigeoEntry[];
}

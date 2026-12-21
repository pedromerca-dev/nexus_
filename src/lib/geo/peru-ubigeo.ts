import ubigeoData from 'ubigeo-peru';

export interface CountryOption {
  code: string;
  name: string;
}

export interface GeoOption {
  code: string;
  name: string;
}

export interface ResolvedPeruLocation {
  regionCode: string;
  regionName: string;
  provinciaCode: string;
  provinciaName: string;
  distritoCode: string;
  distritoName: string;
}

export const DEFAULT_COUNTRY_CODE = 'PE';
export const DEFAULT_COUNTRY_NAME = 'Perú';

export const PAISES_LISTA: CountryOption[] = [
  { code: 'PE', name: 'Perú' },
  { code: 'AR', name: 'Argentina' },
  { code: 'BO', name: 'Bolivia' },
  { code: 'BR', name: 'Brasil' },
  { code: 'CL', name: 'Chile' },
  { code: 'CO', name: 'Colombia' },
  { code: 'CR', name: 'Costa Rica' },
  { code: 'CU', name: 'Cuba' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'SV', name: 'El Salvador' },
  { code: 'ES', name: 'España' },
  { code: 'US', name: 'Estados Unidos' },
  { code: 'GT', name: 'Guatemala' },
  { code: 'HN', name: 'Honduras' },
  { code: 'MX', name: 'México' },
  { code: 'NI', name: 'Nicaragua' },
  { code: 'PA', name: 'Panamá' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'DO', name: 'República Dominicana' },
  { code: 'UY', name: 'Uruguay' },
  { code: 'VE', name: 'Venezuela' },
  { code: 'OTHER', name: 'Otro país' },
];

export function findCountryByCode(code?: string | null): CountryOption | undefined {
  if (!code) return undefined;
  const upper = code.trim().toUpperCase();
  return PAISES_LISTA.find((c) => c.code === upper);
}

export function normalizeGeoText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

interface InternalProv extends GeoOption {
  regionCode: string;
}

interface InternalDist extends GeoOption {
  regionCode: string;
  provinciaCode: string;
}

const regionesList: GeoOption[] = [];
const provinciasByRegion = new Map<string, InternalProv[]>();
const distritosByProvincia = new Map<string, InternalDist[]>();
const regionByCode = new Map<string, GeoOption>();
const provinciaByCode = new Map<string, InternalProv>();
const distritoByCode = new Map<string, InternalDist>();

let catalogInitialized = false;

function ensureCatalogInitialized() {
  if (catalogInitialized) return;
  catalogInitialized = true;

  const rawEntries = Array.isArray(ubigeoData?.inei) ? ubigeoData.inei : [];
  const seenKeys = new Set<string>();

  for (const raw of rawEntries) {
    const dep = String(raw.departamento || '').padStart(2, '0');
    let prov = String(raw.provincia || '').padStart(2, '0');
    const dist = String(raw.distrito || '').padStart(2, '0');
    const nombre = String(raw.nombre || '').trim();
    if (!dep || !nombre) continue;

    // Corrección puntual de un error tipográfico conocido en ubigeo-peru 2.0.2:
    // Bagua (Amazonas, provincia 02) viene codificada como provincia "00".
    if (dep === '01' && prov === '00' && dist === '00' && normalizeGeoText(nombre) === 'bagua') {
      prov = '02';
    }

    const key = `${dep}${prov}${dist}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);

    if (prov === '00' && dist === '00') {
      const item: GeoOption = { code: dep, name: nombre };
      regionesList.push(item);
      regionByCode.set(dep, item);
    } else if (dist === '00') {
      const code = `${dep}${prov}`;
      const item: InternalProv = { code, name: nombre, regionCode: dep };
      provinciaByCode.set(code, item);
      const list = provinciasByRegion.get(dep) || [];
      list.push(item);
      provinciasByRegion.set(dep, list);
    } else {
      const provinciaCode = `${dep}${prov}`;
      const code = `${dep}${prov}${dist}`;
      const item: InternalDist = { code, name: nombre, regionCode: dep, provinciaCode };
      distritoByCode.set(code, item);
      const list = distritosByProvincia.get(provinciaCode) || [];
      list.push(item);
      distritosByProvincia.set(provinciaCode, list);
    }
  }

  const collator = new Intl.Collator('es', { sensitivity: 'base' });
  regionesList.sort((a, b) => collator.compare(a.name, b.name));
  for (const list of provinciasByRegion.values()) {
    list.sort((a, b) => collator.compare(a.name, b.name));
  }
  for (const list of distritosByProvincia.values()) {
    list.sort((a, b) => collator.compare(a.name, b.name));
  }
}

export function getRegionesPeru(): GeoOption[] {
  ensureCatalogInitialized();
  return regionesList;
}

export function getProvinciasPeru(regionCode?: string | null): GeoOption[] {
  if (!regionCode) return [];
  ensureCatalogInitialized();
  return provinciasByRegion.get(regionCode.trim()) || [];
}

export function getDistritosPeru(provinciaCode?: string | null): GeoOption[] {
  if (!provinciaCode) return [];
  ensureCatalogInitialized();
  return distritosByProvincia.get(provinciaCode.trim()) || [];
}

export function getPeruUbigeoHierarchy(params: {
  regionCode?: string | null;
  provinciaCode?: string | null;
  distritoCode?: string | null;
}): Partial<ResolvedPeruLocation> {
  ensureCatalogInitialized();
  const out: Partial<ResolvedPeruLocation> = {};

  const rCode = String(params.regionCode || '').trim();
  const pCode = String(params.provinciaCode || '').trim();
  const dCode = String(params.distritoCode || '').trim();

  if (rCode && regionByCode.has(rCode)) {
    const region = regionByCode.get(rCode)!;
    out.regionCode = region.code;
    out.regionName = region.name;
  }

  if (pCode && provinciaByCode.has(pCode)) {
    const prov = provinciaByCode.get(pCode)!;
    if (!out.regionCode || prov.regionCode === out.regionCode) {
      const region = regionByCode.get(prov.regionCode);
      if (region) {
        out.regionCode = region.code;
        out.regionName = region.name;
      }
      out.provinciaCode = prov.code;
      out.provinciaName = prov.name;
    }
  }

  if (dCode && distritoByCode.has(dCode)) {
    const dist = distritoByCode.get(dCode)!;
    if (
      (!out.regionCode || dist.regionCode === out.regionCode) &&
      (!out.provinciaCode || dist.provinciaCode === out.provinciaCode)
    ) {
      const region = regionByCode.get(dist.regionCode);
      const prov = provinciaByCode.get(dist.provinciaCode);
      if (region) {
        out.regionCode = region.code;
        out.regionName = region.name;
      }
      if (prov) {
        out.provinciaCode = prov.code;
        out.provinciaName = prov.name;
      }
      out.distritoCode = dist.code;
      out.distritoName = dist.name;
    }
  }

  return out;
}

export function resolvePeruUbigeoByNames(params: {
  region?: string | null;
  provincia?: string | null;
  distrito?: string | null;
}): Partial<ResolvedPeruLocation> {
  ensureCatalogInitialized();
  const out: Partial<ResolvedPeruLocation> = {};
  const regionQuery = normalizeGeoText(String(params.region || ''));
  const provQuery = normalizeGeoText(String(params.provincia || ''));
  const distQuery = normalizeGeoText(String(params.distrito || ''));

  if (!regionQuery) return out;
  const region = regionesList.find((r) => normalizeGeoText(r.name) === regionQuery);
  if (!region) return out;
  out.regionCode = region.code;
  out.regionName = region.name;

  if (!provQuery) return out;
  const provs = provinciasByRegion.get(region.code) || [];
  const prov = provs.find((p) => normalizeGeoText(p.name) === provQuery);
  if (!prov) return out;
  out.provinciaCode = prov.code;
  out.provinciaName = prov.name;

  if (!distQuery) return out;
  const dists = distritosByProvincia.get(prov.code) || [];
  const dist = dists.find((d) => normalizeGeoText(d.name) === distQuery);
  if (!dist) return out;
  out.distritoCode = dist.code;
  out.distritoName = dist.name;

  return out;
}

import { getCountryCode } from '@vvo/tzdb';
import { LS } from './storage.js';

export const USER_LOCATION_KEY = 'radio:userLocation';
const number = (value, min, max) => Number.isFinite(Number(value)) && Number(value) >= min && Number(value) <= max ? Number(value) : null;
const code = value => /^[A-Z]{2}$/.test(String(value || '').toUpperCase()) ? String(value).toUpperCase() : '';

function languageCountry(language) {
  if (!language) return '';
  try {
    const locale = new Intl.Locale(language);
    return code(locale.region || locale.maximize().region);
  } catch {
    return code(language.split(/[-_]/)[1]);
  }
}

function storedGps(value) {
  const lat = number(value?.lat, -90, 90), lon = number(value?.lon, -180, 180);
  if (lat === null || lon === null) return null;
  return {
    lat, lon,
    accuracy: Math.max(0, Number(value.accuracy) || 0),
    city: String(value.city || ''),
    countryCode: code(value.countryCode),
    updatedAt: value.updatedAt || '',
  };
}

/** Detección local e instantánea: la zona horaria tiene prioridad sobre el idioma. */
export function readUserLocation() {
  const previous = LS.get(USER_LOCATION_KEY, {});
  let timeZone = '';
  try { timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  timeZone ||= previous.timeZone || '';
  let timezoneCountry = '';
  try { timezoneCountry = code(getCountryCode(timeZone)); } catch {}
  const language = navigator.languages?.[0] || navigator.language || previous.language || '';
  const localeCountry = languageCountry(language);
  const gps = storedGps(previous.gps);
  const inferredCountry = timezoneCountry || localeCountry;
  const next = {
    version: 1,
    timeZone,
    timezoneCountry,
    language,
    languageCountry: localeCountry,
    inferredCountry,
    countryCode: gps?.countryCode || inferredCountry,
    city: gps?.city || '',
    gps,
    updatedAt: new Date().toISOString(),
  };
  LS.set(USER_LOCATION_KEY, next);
  return next;
}

export function saveGpsPosition(position, place = {}) {
  const current = readUserLocation();
  const lat = number(position?.coords?.latitude, -90, 90), lon = number(position?.coords?.longitude, -180, 180);
  if (lat === null || lon === null) return current;
  const gps = {
    lat, lon,
    accuracy: Math.max(0, Number(position.coords.accuracy) || 0),
    city: String(place.city ?? ''),
    countryCode: code(place.countryCode),
    updatedAt: new Date().toISOString(),
  };
  const next = {
    ...current, gps,
    city: gps.city,
    countryCode: gps.countryCode || current.inferredCountry,
    updatedAt: new Date().toISOString(),
  };
  LS.set(USER_LOCATION_KEY, next);
  return next;
}

export function requestUserPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      const error = new Error('Geolocalización no disponible');
      error.code = 2;
      reject(error);
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 20000,
      maximumAge: 60000,
    });
  });
}

export function geolocationErrorMessage(error) {
  if (!window.isSecureContext) return 'La ubicación GPS necesita HTTPS o localhost. Abre la app en un contexto seguro y vuelve a intentarlo.';
  if (error?.code === 1) return 'Permiso de ubicación denegado. Actívalo para esta app en los ajustes del navegador y vuelve a intentarlo.';
  if (error?.code === 3) return 'El GPS ha tardado demasiado. Sal al exterior o activa la ubicación del dispositivo y vuelve a intentarlo.';
  return 'No se pudo obtener tu ubicación. Comprueba que el GPS y los servicios de localización estén activados.';
}

export function distanceKm(aLat, aLon, bLat, bLon) {
  const rad = Math.PI / 180, dLat = (bLat - aLat) * rad, dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

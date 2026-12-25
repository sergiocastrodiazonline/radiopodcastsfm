const base = import.meta.env.BASE_URL || '/';

export const LANGUAGE_FLAGS = {
  es: `${base}flags/es.svg`,
  en: `${base}flags/gb.svg`,
  fr: `${base}flags/fr.svg`,
  de: `${base}flags/de.svg`,
  it: `${base}flags/it.svg`,
  pt: `${base}flags/pt.svg`,
};

export const languageFlag = code => LANGUAGE_FLAGS[code] || `${base}flags/gb.svg`;

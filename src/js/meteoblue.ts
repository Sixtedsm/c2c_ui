// The weather forecast of a place on meteoblue, in the language of the site when it has it (es for eu and ca)
const PATHS: Record<string, string> = {
  fr: 'fr/meteo/semaine',
  it: 'it/tempo/settimana',
  de: 'de/wetter/woche',
  es: 'es/tiempo/semana',
  eu: 'es/tiempo/semana',
  ca: 'es/tiempo/semana',
  en: 'en/weather/week',
};

export function meteoblueUrl([lon, lat]: number[], elevation?: number | null, lang?: string | null): string {
  const path = PATHS[lang ?? 'en'] ?? PATHS.en;
  return `https://meteoblue.com/${path}/${lat.toFixed(4)}N${lon.toFixed(4)}E${elevation ?? ''}`;
}

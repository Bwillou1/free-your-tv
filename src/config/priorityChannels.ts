/**
 * Curated priority channel name prefixes per country (zero stream URLs).
 * Used strictly to rank dynamically fetched iptv-org channels so household
 * favorites appear ahead of obscure community or niche feeds.
 */
const PRIORITY_BY_COUNTRY: Record<string, readonly string[]> = {
  CA: [
    'ici radio-canada',
    'ici rdi',
    'lcn',
    'tva',
    'savoir media',
    'tv5 quebec canada',
    'tv5 unis',
    'planete+ canada',
    'tele-quebec',
    'noovo',
    'cbc news network',
    'cbc television',
    'ctv',
    'ctv 2',
    'the weather network',
    'cp24',
    'bnn bloomberg',
    'love nature',
    'naturetime',
    'gusto tv',
    'tvokids',
    'kidoodle.tv',
    'knowledge network',
    'homeful',
    'tsn the ocho',
    'fight network',
    'wild tv',
    'haunttv',
    'qello concerts by stingray',
    'stingray classica',
    'stingray iconcerts',
    'stingray hit list',
    'citynews toronto',
    'citynews vancouver',
    'citynews calgary',
    'citynews edmonton',
    'cpac english',
    'global'
  ],
  US: [
    'pbs',
    'cbs news',
    'nbc news',
    'abc news',
    'live now from fox',
    'bloomberg',
    'reuters',
    'c-span',
    'nasa',
    'scripps news',
    'dw news'
  ],
  FR: [
    'franceinfo',
    'france 24',
    'france 2',
    'france 3',
    'france 4',
    'france 5',
    'arte',
    'bfm tv',
    'bfm business',
    'cnews',
    'lci',
    'tf1',
    'm6',
    'tv5 monde',
    'lcp',
    'public senat',
    'gulli',
    "l'equipe"
  ],
  BE: [
    'la une',
    'tipik',
    'la trois',
    'ln24',
    'rtl tvi',
    'bx1',
    'vrt',
    'arte',
    'france 24',
    'tv5 monde'
  ],
  CH: [
    'rts un',
    'rts deux',
    'rts info',
    'srf 1',
    'srf info',
    'rsi la 1',
    'arte',
    'tv5 monde'
  ],
  GB: [
    'bbc news',
    'bbc one',
    'bbc two',
    'sky news',
    'itv',
    'channel 4',
    'gb news',
    'bloomberg',
    'france 24'
  ],
  DE: [
    'tagesschau24',
    'das erste',
    'zdf',
    'zdfinfo',
    '3sat',
    'arte',
    'phoenix',
    'dw',
    'welt',
    'n-tv',
    'kika',
    'br fernsehen',
    'ndr',
    'wdr',
    'swr',
    'mdr'
  ],
  AT: [
    'orf 1',
    'orf 2',
    'orf iii',
    'servustv',
    'oe24',
    'puls 24',
    '3sat',
    'arte'
  ],
  ES: [
    '24h',
    'canal 24 horas',
    'la 1',
    'la 2',
    'rtve',
    'antena 3',
    'la sexta',
    'teledeporte',
    'tv3',
    'canal sur',
    'telemadrid'
  ],
  MX: [
    'canal once',
    'canal 22',
    'tv unam',
    'milenio',
    'adn 40',
    'foro tv',
    'azteca',
    'las estrellas',
    'imagen'
  ]
};

function normalizeForPriority(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Returns a descending priority boost (up to 400) for recognized mainstream
 * broadcasters in a given country, or 0 if not listed.
 */
export function getPriorityChannelBoost(countryCode: string, channelName: string): number {
  const list = PRIORITY_BY_COUNTRY[countryCode.toUpperCase()];
  if (!list) return 0;
  const normalized = normalizeForPriority(channelName);
  for (let i = 0; i < list.length; i += 1) {
    const keyword = list[i];
    if (normalized === keyword || normalized.startsWith(`${keyword} `) || normalized.includes(keyword)) {
      return Math.max(100, 500 - i * 10);
    }
  }
  return 0;
}

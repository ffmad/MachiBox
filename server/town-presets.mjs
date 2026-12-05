/**
 * Verified Real Japanese Municipality Presets for MachiBox (`data/town.sqlite`).
 * Default municipality: Niseko Town, Hokkaido (北海道 虻田郡 ニセコ町, JIS 01395-1).
 *
 * All town photos and static OpenStreetMap maps are bundled locally under `public/town/`
 * so MachiBox preserves its strict Zero-Egress CSP (`default-src 'self'`) and works 100%
 * offline during power/network outages, while linking externally to Google Maps on click.
 */

export const TOWN_PRESETS = [
  {
    slug: 'niseko',
    nameJa: 'ニセコ町',
    nameEn: 'Niseko Town',
    prefectureJa: '北海道',
    prefectureEn: 'Hokkaido',
    municipalityCode: '01395-1',
    population: 5061,
    mayorJa: '役場モデル（デモ環境）',
    mayorEn: 'Demo Town Hall Sandbox',
    addressJa: '〒048-1595 北海道虻田郡ニセコ町字富士見55番地（ニセコ町役場）',
    addressEn: '55 Fujimi, Niseko, Abuta District, Hokkaido 048-1595',
    phone: '0136-44-2121',
    domain: 'niseko.machibox.jp',
    officialUrl: 'https://www.town.niseko.lg.jp/',
    lat: 42.805,
    lng: 140.68792,
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=42.8050,140.68792',
    sloganJa: '羊蹄山と尻別川が育む、住民自治のまち（デモ環境）',
    sloganEn: 'Community-led town below Mt. Yotei & Shiribetsu River (Demo Sandbox)',
    crestUrl: '/mascots/sakuragawa-crest.png',
    heroPhotoUrl: '/town/niseko-yotei.jpg',
    hallPhotoUrl: '/town/niseko-hall.jpg',
    landmarkPhotoUrl: '/town/niseko-station.jpg',
    mapImageUrl: '/town/niseko-map.png',
    photoCredit: 'Photos: Wikimedia Commons (Public Domain / CC BY-SA 4.0) · Map: © OpenStreetMap contributors',
    isDemoSandbox: true,
    districts: [
      '富士見地区（役場周辺）',
      '本通・中央通',
      '元町・ニセコ駅前',
      '有島地区',
      '曽我・アンヌプリ',
      '近藤・羊蹄山麓',
    ],
  },
  {
    slug: 'obuse',
    nameJa: '小布施町',
    nameEn: 'Obuse Town',
    prefectureJa: '長野県',
    prefectureEn: 'Nagano Pref.',
    municipalityCode: '20541-9',
    population: 10420,
    mayorJa: '役場モデル（デモ環境）',
    mayorEn: 'Demo Town Hall Sandbox',
    addressJa: '〒381-0297 長野県上高井郡小布施町大字小布施1491-2（小布施町役場）',
    addressEn: '1491-2 Obuse, Kamitakai District, Nagano 381-0297',
    phone: '026-247-3111',
    domain: 'obuse.machibox.jp',
    officialUrl: 'https://www.town.obuse.nagano.jp/',
    lat: 36.6941,
    lng: 138.3164,
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=36.6941,138.3164',
    sloganJa: '栗と北斎と花のまち（デモ環境）',
    sloganEn: 'Town of chestnuts, Hokusai, and community gardens (Demo Sandbox)',
    crestUrl: '/mascots/sakuragawa-crest.png',
    heroPhotoUrl: '/town/obuse-hero.jpg',
    hallPhotoUrl: '/town/obuse-hero.jpg',
    landmarkPhotoUrl: '/town/obuse-hero.jpg',
    mapImageUrl: '/town/obuse-map.png',
    photoCredit: 'Photo: Wikimedia Commons (CC BY 4.0) · Map: © OpenStreetMap contributors',
    isDemoSandbox: true,
    districts: ['上町', '中松', '雁田', '都住', '大島', '千曲川河川敷'],
  },
  {
    slug: 'kamiyama',
    nameJa: '神山町',
    nameEn: 'Kamiyama Town',
    prefectureJa: '徳島県',
    prefectureEn: 'Tokushima Pref.',
    municipalityCode: '36342-1',
    population: 4610,
    mayorJa: '役場モデル（デモ環境）',
    mayorEn: 'Demo Town Hall Sandbox',
    addressJa: '〒771-3395 徳島県名西郡神山町神領字本野間100（神山町役場）',
    addressEn: '100 Jinryo Honnoma, Kamiyama, Myozai District, Tokushima 771-3395',
    phone: '088-676-1111',
    domain: 'kamiyama.machibox.jp',
    officialUrl: 'https://www.town.kamiyama.lg.jp/',
    lat: 33.966,
    lng: 134.3536,
    mapsUrl: 'https://www.google.com/maps/search/?api=1&query=33.9660,134.3536',
    sloganJa: '鮎喰川と杉の森、創造的過疎のまち（デモ環境）',
    sloganEn: 'Creative rural town along the Akui River (Demo Sandbox)',
    crestUrl: '/mascots/sakuragawa-crest.png',
    heroPhotoUrl: '/town/kamiyama-hero.jpg',
    hallPhotoUrl: '/town/kamiyama-hero.jpg',
    landmarkPhotoUrl: '/town/kamiyama-hero.jpg',
    mapImageUrl: '/town/kamiyama-map.png',
    photoCredit: 'Photo: Wikimedia Commons (CC BY-SA) · Map: © OpenStreetMap contributors',
    isDemoSandbox: true,
    districts: ['神領', '鬼籠野', '阿野', '下分', '上分'],
  },
];

export const DEFAULT_TOWN_PRESET = TOWN_PRESETS[0];

export function getTownPresetBySlug(slug) {
  return TOWN_PRESETS.find((p) => p.slug === slug) || null;
}

export function buildGoogleMapsUrl({ lat, lng, query = '' } = {}) {
  if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng)) && (Number(lat) !== 0 || Number(lng) !== 0)) {
    return `https://www.google.com/maps/search/?api=1&query=${Number(lat)},${Number(lng)}`;
  }
  const q = String(query || '').trim();
  if (!q) return DEFAULT_TOWN_PRESET.mapsUrl;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

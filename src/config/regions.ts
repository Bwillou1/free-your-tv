export type Continent = 'north_america' | 'western_europe';

export interface RegionConfig {
  /** ISO 3166-1 alpha-2 country code used by iptv-org/api. */
  code: string;
  /** i18n key for the region display name. */
  labelKey: string;
  /** Grouping continent. */
  continent: Continent;
  /** Default UI locale hint when a user selects this region. */
  defaultLocale: 'en' | 'fr' | 'es' | 'de';
}

export const PRIORITY_REGIONS: readonly RegionConfig[] = [
  { code: 'CA', labelKey: 'regions.CA', continent: 'north_america', defaultLocale: 'fr' },
  { code: 'US', labelKey: 'regions.US', continent: 'north_america', defaultLocale: 'en' },
  { code: 'MX', labelKey: 'regions.MX', continent: 'north_america', defaultLocale: 'es' },
  { code: 'FR', labelKey: 'regions.FR', continent: 'western_europe', defaultLocale: 'fr' },
  { code: 'BE', labelKey: 'regions.BE', continent: 'western_europe', defaultLocale: 'fr' },
  { code: 'CH', labelKey: 'regions.CH', continent: 'western_europe', defaultLocale: 'fr' },
  { code: 'GB', labelKey: 'regions.GB', continent: 'western_europe', defaultLocale: 'en' },
  { code: 'DE', labelKey: 'regions.DE', continent: 'western_europe', defaultLocale: 'de' },
  { code: 'AT', labelKey: 'regions.AT', continent: 'western_europe', defaultLocale: 'de' },
  { code: 'ES', labelKey: 'regions.ES', continent: 'western_europe', defaultLocale: 'es' }
];

export const DEFAULT_REGION_CODE = 'CA';

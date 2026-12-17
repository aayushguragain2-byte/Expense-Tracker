export interface CountryCurrencyOption {
  country_code: string;
  country_name: string;
  currency_code: string;
  locale: string;
  label: string;
}

export const COUNTRY_CURRENCY_OPTIONS: CountryCurrencyOption[] = [
  {
    country_code: 'US',
    country_name: 'United States',
    currency_code: 'USD',
    locale: 'en-US',
    label: 'United States (USD · $)',
  },
  {
    country_code: 'GB',
    country_name: 'United Kingdom',
    currency_code: 'GBP',
    locale: 'en-GB',
    label: 'United Kingdom (GBP · £)',
  },
  {
    country_code: 'DE',
    country_name: 'Eurozone (Germany)',
    currency_code: 'EUR',
    locale: 'de-DE',
    label: 'Eurozone (EUR · €)',
  },
  {
    country_code: 'FR',
    country_name: 'Eurozone (France)',
    currency_code: 'EUR',
    locale: 'fr-FR',
    label: 'France (EUR · €)',
  },
  {
    country_code: 'CA',
    country_name: 'Canada',
    currency_code: 'CAD',
    locale: 'en-CA',
    label: 'Canada (CAD · CA$)',
  },
  {
    country_code: 'AU',
    country_name: 'Australia',
    currency_code: 'AUD',
    locale: 'en-AU',
    label: 'Australia (AUD · A$)',
  },
  {
    country_code: 'JP',
    country_name: 'Japan',
    currency_code: 'JPY',
    locale: 'ja-JP',
    label: 'Japan (JPY · ¥)',
  },
  {
    country_code: 'IN',
    country_name: 'India',
    currency_code: 'INR',
    locale: 'en-IN',
    label: 'India (INR · ₹)',
  },
  {
    country_code: 'NP',
    country_name: 'Nepal',
    currency_code: 'NPR',
    locale: 'en-NP',
    label: 'Nepal (NPR)',
  },
  {
    country_code: 'CH',
    country_name: 'Switzerland',
    currency_code: 'CHF',
    locale: 'de-CH',
    label: 'Switzerland (CHF)',
  },
  {
    country_code: 'SG',
    country_name: 'Singapore',
    currency_code: 'SGD',
    locale: 'en-SG',
    label: 'Singapore (SGD · S$)',
  },
  {
    country_code: 'KR',
    country_name: 'South Korea',
    currency_code: 'KRW',
    locale: 'ko-KR',
    label: 'South Korea (KRW · ₩)',
  },
  {
    country_code: 'BR',
    country_name: 'Brazil',
    currency_code: 'BRL',
    locale: 'pt-BR',
    label: 'Brazil (BRL · R$)',
  },
  {
    country_code: 'MX',
    country_name: 'Mexico',
    currency_code: 'MXN',
    locale: 'es-MX',
    label: 'Mexico (MXN · MX$)',
  },
  {
    country_code: 'AE',
    country_name: 'United Arab Emirates',
    currency_code: 'AED',
    locale: 'en-AE',
    label: 'UAE (AED)',
  },
];

export function findOptionByCountry(countryCode: string): CountryCurrencyOption | undefined {
  return COUNTRY_CURRENCY_OPTIONS.find((opt) => opt.country_code === countryCode);
}

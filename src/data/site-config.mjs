export const SITE = {
  domain: 'https://fusesizecalculator.com',
  name: 'FuseSizeCalculator.com',
  shortName: 'FuseSizeCalculator',
  tagline: 'NEC, ABYC & BS 1362 Fuse and Wire Size Calculators',
  lastUpdated: '2026-12-31',
  year: 2027,
  email: 'contact@fusesizecalculator.com',
};

export const HEADER_NAV = [
  { label: 'Calculator', slug: '' },
  { label: '12V Fuse', slug: '12v-fuse-size-calculator' },
  { label: 'Automotive', slug: 'automotive-fuse-size-calculator' },
  { label: 'Solar PV', slug: 'solar-fuse-size-calculator' },
  { label: '3-Phase', slug: '3-phase-fuse-size-calculator' },
  { label: 'Fuse Chart', slug: 'fuse-size-chart' },
  { label: 'Wire Chart', slug: 'wire-gauge-fuse-chart' },
];

export const FOOTER_GROUPS = [
  {
    title: 'DC & Vehicle Calculators',
    links: [
      { label: 'Fuse Size Calculator (Main)', slug: '' },
      { label: '12V Fuse Size Calculator', slug: '12v-fuse-size-calculator' },
      { label: '24V Fuse Size Calculator', slug: '24v-fuse-size-calculator' },
      { label: '48V Fuse Size Calculator', slug: '48v-fuse-size-calculator' },
      { label: 'DC Fuse Size Calculator', slug: 'dc-fuse-size-calculator' },
      { label: 'Automotive Fuse Calculator', slug: 'automotive-fuse-size-calculator' },
      { label: 'Blade Fuse Size Calculator', slug: 'blade-fuse-size-calculator' },
      { label: 'Amplifier Fuse Calculator', slug: 'amplifier-fuse-size-calculator' },
    ],
  },
  {
    title: 'Solar, Marine & Industrial AC',
    links: [
      { label: 'Solar Fuse Size Calculator', slug: 'solar-fuse-size-calculator' },
      { label: 'Marine Fuse Size Calculator', slug: 'marine-fuse-size-calculator' },
      { label: 'Motor Fuse Size Calculator', slug: 'motor-fuse-size-calculator' },
      { label: '3-Phase Fuse Size Calculator', slug: '3-phase-fuse-size-calculator' },
      { label: 'Transformer Fuse Calculator', slug: 'transformer-fuse-size-calculator' },
      { label: 'Fuse & Wire Size Calculator', slug: 'fuse-and-wire-size-calculator' },
      { label: 'UK Plug Fuse Calculator (BS 1362)', slug: 'uk-plug-fuse-calculator' },
    ],
  },
  {
    title: 'Charts, Guides & Standards',
    links: [
      { label: 'Fuse Size Chart (Printable)', slug: 'fuse-size-chart' },
      { label: 'Wire Gauge to Fuse Chart', slug: 'wire-gauge-fuse-chart' },
      { label: 'How to Calculate Fuse Size', slug: 'how-to-calculate-fuse-size' },
      { label: 'About & Engineering Methodology', slug: 'about' },
      { label: 'Safety Disclaimer', slug: 'disclaimer' },
      { label: 'Privacy Policy', slug: 'privacy' },
    ],
  },
];

/**
 * Valid slugs across the entire site (used for build-time link validation):
 * Core pack (src/data/pages-core.mjs):
 *   '', '12v-fuse-size-calculator', '24v-fuse-size-calculator', '48v-fuse-size-calculator',
 *   'dc-fuse-size-calculator', 'automotive-fuse-size-calculator', 'blade-fuse-size-calculator',
 *   'amplifier-fuse-size-calculator', 'solar-fuse-size-calculator'
 * Extended pack (src/data/pages-extended.mjs):
 *   'marine-fuse-size-calculator', 'motor-fuse-size-calculator', '3-phase-fuse-size-calculator',
 *   'transformer-fuse-size-calculator', 'fuse-and-wire-size-calculator', 'uk-plug-fuse-calculator',
 *   'fuse-size-chart', 'how-to-calculate-fuse-size', 'wire-gauge-fuse-chart',
 *   'about', 'disclaimer', 'privacy'
 */
export function canonicalUrl(slug) {
  return slug ? `${SITE.domain}/${slug}/` : `${SITE.domain}/`;
}

export function relativeHref(slug) {
  return slug ? `/${slug}/` : '/';
}

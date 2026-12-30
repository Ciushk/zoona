export interface CategoryMapStyle {
  color: string;
  icon: string;
  label: string;
}

/** Distinct category colors. White icons meet WCAG AA (>= 4.5:1) on each. */
export const CATEGORY_MAP_STYLES: Record<string, CategoryMapStyle> = {
  'cat-auto': { color: '#1D4ED8', icon: 'Car', label: 'Auto & Moto' },
  'cat-piese': { color: '#B45309', icon: 'Wrench', label: 'Piese & Accesorii' },
  'cat-imobiliare': { color: '#047857', icon: 'Home', label: 'Imobiliare' },
  'cat-electronice': { color: '#6D28D9', icon: 'Smartphone', label: 'Electronice & Electrocasnice' },
  'cat-casa': { color: '#0F766E', icon: 'Sofa', label: 'Casă & Grădină' },
  'cat-moda': { color: '#BE185D', icon: 'Shirt', label: 'Modă & Frumusețe' },
  'cat-mama-copil': { color: '#C2410C', icon: 'Baby', label: 'Mamă & Copil' },
  'cat-sport': { color: '#3F6212', icon: 'Bike', label: 'Sport & Timp liber' },
  'cat-carti-arta': { color: '#7C2D12', icon: 'BookOpen', label: 'Cărți, Muzică & Artă' },
  'cat-munca': { color: '#1E3A8A', icon: 'Briefcase', label: 'Locuri de muncă' },
  'cat-servicii': { color: '#4338CA', icon: 'Sparkles', label: 'Servicii' },
  'cat-animale': { color: '#9F1239', icon: 'PawPrint', label: 'Animale' },
  'cat-agro': { color: '#365314', icon: 'Tractor', label: 'Agro & Industrie' },
  'cat-cazare': { color: '#155E75', icon: 'Compass', label: 'Cazare & Turism' },
};

export const DEFAULT_CATEGORY_MAP_STYLE: CategoryMapStyle = {
  color: '#334155',
  icon: 'Tag',
  label: 'Altele',
};

export function getCategoryMapStyle(categoryId: string | undefined): CategoryMapStyle {
  if (!categoryId) return DEFAULT_CATEGORY_MAP_STYLE;
  return CATEGORY_MAP_STYLES[categoryId] || DEFAULT_CATEGORY_MAP_STYLE;
}

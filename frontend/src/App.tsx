// frontend/src/App.tsx
import React, { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import './styles/customizer.css';
import {
  CatalogFilters,
  PartRecommendation,
  Product,
  RecommendationPreferences,
} from './types';
import { fetchAllProducts, fetchRecommendations } from './services/api';
import { productMatchesAnySubfilter } from './catalogSubfilters';
import { PREFERENCE_CATEGORIES, PreferenceCategoryKey} from './categories.ts';
import { FilterPanel } from './components/FilterPanel';
import {CartPanel} from './components/CartPanel.tsx';
import {LeftPanel, LeftMode} from './components/LeftPanel.tsx';
import {PreferenceCarouselRow} from './components/PreferenceCarouselRow';
import {InfoPanel} from './components/InfoPanel.tsx';
import {InfoIcon} from './icons.tsx';

type ByCategory<T> = Record<PreferenceCategoryKey, T>;
const zeroes = (): ByCategory<number> => ({size: 0, switch: 0, keycap: 0, plate: 0});
const emptyPreferences = (): RecommendationPreferences => ({
  keycap: '',
  switch: '',
  plate: '',
  size: '',
});
const initialCatalogFilters: CatalogFilters = {
  search: '',
  maxPrice: 125,
  keycaps: true,
  keycapProfiles: [],
  switches: true,
  switchTypes: [],
  pcbPlates: true,
  plateMaterials: [],
  cases: false,
  caseSizes: [],
};

export default function App() {
  const [centered, setCentered] = useState<ByCategory<number>>(zeroes);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [catalogError, setCatalogError] = useState('');
  const [catalogFilters, setCatalogFilters] = useState<CatalogFilters>(initialCatalogFilters);
  const [cartItems, setCartItems] = useState<Product[]>([]);
  const [leftMode, setLeftMode] = useState<LeftMode>('filters');
  const [leftOpen, setLeftOpen] = useState(true);
  const [infoOpen, setInfoOpen] = useState(true);
  const [preferences, setPreferences] = useState<RecommendationPreferences>(emptyPreferences);
  const [recommendations, setRecommendations] = useState<PartRecommendation[] | null>(null);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);
  const [recommendationError, setRecommendationError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAllProducts()
      .then((products) => {
        if (active) setCatalogProducts(products);
      })
      .catch((error: unknown) => {
        if (active) {
          setCatalogError(error instanceof Error ? error.message : 'Failed to load catalog products');
        }
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const hasPreferences = Object.values(preferences).some((value) => value.trim());

    setRecommendations(null);
    setRecommendationError('');
    if (!hasPreferences) {
      setRecommendationsLoading(false);
      return;
    }

    setRecommendationsLoading(true);
    fetchRecommendations(preferences)
      .then((items) => {
        if (active) setRecommendations(items);
      })
      .catch((error: unknown) => {
        if (active) {
          setRecommendationError(error instanceof Error ? error.message : 'Failed to recommend parts');
        }
      })
      .finally(() => {
        if (active) setRecommendationsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [preferences]);

  const filteredCatalog = catalogProducts.filter((product) => {
    const type = product.type.toLowerCase();
    const productText = [
      product.canonical_name,
      product.brand,
      product.product_type_raw,
      ...product.tags,
    ].join(' ').toLowerCase();
    const isKeycap = type === 'keycap' || type === 'keycaps';
    const isSwitch = type === 'switch';
    const isPlate = type === 'pcb_plate';
    const isCase = type === 'case' || (type === 'other' && /case/i.test(productText));

    if (
      !(isKeycap && catalogFilters.keycaps)
      && !(isSwitch && catalogFilters.switches)
      && !(isPlate && catalogFilters.pcbPlates)
      && !(isCase && catalogFilters.cases)
    ) {
      return false;
    }

    if (isKeycap && !productMatchesAnySubfilter(productText, catalogFilters.keycapProfiles, 'keycaps')) {
      return false;
    }
    if (isSwitch && !productMatchesAnySubfilter(productText, catalogFilters.switchTypes, 'switches')) {
      return false;
    }
    if (isPlate && !productMatchesAnySubfilter(productText, catalogFilters.plateMaterials, 'pcbPlates')) {
      return false;
    }
    if (isCase && !productMatchesAnySubfilter(productText, catalogFilters.caseSizes, 'cases')) {
      return false;
    }
    if (catalogFilters.search.trim() && !productText.includes(catalogFilters.search.trim().toLowerCase())) {
      return false;
    }
    if (
      catalogFilters.maxPrice < 125
      && (product.min_price == null || product.min_price > catalogFilters.maxPrice)
    ) {
      return false;
    }
    return true;
  });
  const setPreference = (category: PreferenceCategoryKey, value: string) => {
    const preferenceField = category === 'keycap' ? 'keycap' : category;
    setPreferences((current) => ({ ...current, [preferenceField]: value }));
  };

  const handleCatalogFiltersChange = (filters: CatalogFilters) => {
    setCatalogFilters(filters);
  };

  const addToCart = (product: Product) => {
    setCartItems((current) => (
      current.some((item) => item.id === product.id) ? current : [...current, product]
    ));
  };

  const removeFromCart = (productId: string) => {
    setCartItems((current) => current.filter((item) => item.id !== productId));
  };

  const step = (category: PreferenceCategoryKey, direction: 1 | -1) => {
    const options = PREFERENCE_CATEGORIES.find((item) => item.key === category)!.options;
    const nextIndex = (centered[category] + direction + options.length) % options.length;
    setCentered((current) => ({ ...current, [category]: nextIndex }));
    setPreference(category, options[nextIndex]);
  };

  const cartCount = cartItems.length;

  // Light/dark preview toggle sets theme 
  const toggleTheme = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    root.dataset.theme = dark ? 'light' : 'dark';
  };

  return (
    <div className="kc-app">
      <LeftPanel mode ={leftMode} open={leftOpen} cartCount={cartCount} onMode={(m) => {setLeftMode(m); setLeftOpen(true);}} onClose={() => setLeftOpen(false)} filters={
        <FilterPanel
          filters={catalogFilters}
          onFiltersChange={handleCatalogFiltersChange}
          catalogProducts={filteredCatalog}
          recommendationsLoading={recommendationsLoading}
          recommendationError={recommendationError}
        />
      }
      cart={<CartPanel items={cartItems} onRemove={removeFromCart} />}
      />
      <main className="kc-mid">
        {PREFERENCE_CATEGORIES.map((category) => (
          <PreferenceCarouselRow
            key={category.key}
            category={category}
            index={centered[category.key]}
            selected={preferences[category.key]}
            onStep={(direction) => step(category.key, direction)}
            onSelect={(value) => setPreference(category.key, value)}
            onChoose={(index) => setCentered((current) => ({ ...current, [category.key]: index }))}
          />
        ))}
        {catalogError && <p className="kc-recommend-error" role="alert">{catalogError}</p>}
        <button className="kc-theme-btn" onClick={toggleTheme}>Light/Dark</button>
        {!infoOpen && (
          <button className="kc-info-open" onClick={() => setInfoOpen(true)} aria-label="Open info"><InfoIcon /></button>
        )}
      </main>
      {infoOpen && (
        <InfoPanel
          preferences={preferences}
          recommendations={recommendations ?? []}
          cartItemIds={cartItems.map((item) => item.id)}
          onAddToCart={addToCart}
          onClose={() => setInfoOpen(false)}
        />
      )}
      <Analytics />
    </div>
  );
}
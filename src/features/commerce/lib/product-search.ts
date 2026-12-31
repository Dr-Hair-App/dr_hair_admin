import type { ProductRecord } from "../types";
import {
  adminProductBrand,
  adminProductDiseases,
  adminProductSalts,
} from "../components/product-filter-modal";

const SYNONYMS: Record<string, string[]> = {
  hairfall: ["hair fall", "hair thinning", "hair loss", "shedding"],
  hairloss: ["hair loss", "hair thinning", "hair fall", "alopecia"],
  dandruf: ["dandruff", "flaking", "ketoconazole"],
  rusi: ["dandruff", "flaking", "anti dandruff"],
  baal: ["hair"],
  jhadna: ["hair thinning", "hair fall", "shedding"],
  safed: ["premature greying"],
  tab: ["tablet", "tablets", "capsule"],
  goli: ["tablet", "tablets", "capsule"],
  shampu: ["shampoo"],
  minox: ["minoxidil"],
  minoxdil: ["minoxidil"],
  minoxydil: ["minoxidil"],
  fina: ["finasteride"],
  finastride: ["finasteride"],
  duta: ["dutasteride"],
  keto: ["ketoconazole"],
  ketokonazol: ["ketoconazole"],
  biotene: ["biotin"],
  tugan: ["tugain"],
  tugane: ["tugain"],
  mintopp: ["mintop"],
  folihair: ["follihair"],
};

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9%&\s-]/g, " ").replace(/\s+/g, " ").trim();
}

function tokenize(value: string): string[] {
  return [...new Set(normalize(value).split(/[\s-]+/).filter(Boolean))];
}

function editDistance(a: string, b: string, maxDist = 2): number {
  const alen = a.length;
  const blen = b.length;
  if (a === b) return 0;
  if (Math.abs(alen - blen) > maxDist) return maxDist + 1;
  const dp: number[][] = Array.from({ length: alen + 1 }, () => new Array<number>(blen + 1).fill(0));
  for (let i = 0; i <= alen; i++) dp[i][0] = i;
  for (let j = 0; j <= blen; j++) dp[0][j] = j;
  for (let i = 1; i <= alen; i++) {
    let rowMin = maxDist + 1;
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + cost);
      }
      dp[i][j] = best;
      if (best < rowMin) rowMin = best;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[alen][blen];
}

function maxTypos(term: string): number {
  if (term.length <= 3) return 0;
  if (term.length <= 6) return 1;
  return 2;
}

export function searchAdminProducts(
  products: ProductRecord[],
  rawQuery: string,
): { items: ProductRecord[]; didYouMean: string | null } {
  const clean = normalize(rawQuery);
  if (!clean) return { items: products, didYouMean: null };

  const terms = tokenize(clean);
  const scored: { product: ProductRecord; score: number; exact: boolean }[] = [];

  for (const product of products) {
    const brand = normalize(adminProductBrand(product));
    const diseases = normalize(adminProductDiseases(product).join(" "));
    const salts = normalize(adminProductSalts(product).join(" "));
    const sku = normalize(product.sku);
    const name = normalize(product.name);
    const category = normalize(product.category);
    const hay = `${sku} ${name} ${brand} ${salts} ${diseases} ${category}`;
    const words = tokenize(hay);

    let score = 0;
    let matched = 0;
    let exactTerms = 0;

    if (sku === clean || name === clean) {
      score += 1000;
      matched = terms.length;
      exactTerms = terms.length;
    } else {
      for (const term of terms) {
        const candidates = [term, ...(SYNONYMS[term] ?? []).map(normalize)];
        let best = 0;
        let isExact = false;
        for (const candidate of candidates) {
          const isSynonym = candidate !== term;
          if (name.includes(candidate) || sku.includes(candidate)) {
            best = Math.max(best, isSynonym ? 85 : 100);
            if (!isSynonym) isExact = true;
          } else if (brand.includes(candidate) || salts.includes(candidate) || diseases.includes(candidate)) {
            best = Math.max(best, isSynonym ? 70 : 82);
            if (!isSynonym) isExact = true;
          } else if (category.includes(candidate)) {
            best = Math.max(best, isSynonym ? 48 : 55);
            if (!isSynonym) isExact = true;
          } else if (!isSynonym) {
            const maxDist = maxTypos(candidate);
            if (maxDist > 0) {
              for (const word of words) {
                const d = editDistance(candidate, word, maxDist);
                if (d <= maxDist) {
                  best = Math.max(best, 55 - d * 15);
                  break;
                }
              }
            }
          }
        }
        if (best > 0) {
          matched += 1;
          if (isExact) exactTerms += 1;
          score += best;
        }
      }
    }

    const required = terms.length <= 2 ? terms.length : Math.ceil(terms.length * 0.65);
    if (matched >= required && score > 0) {
      scored.push({ product, score, exact: exactTerms === terms.length });
    }
  }

  scored.sort((a, b) => b.score - a.score);

  let didYouMean: string | null = null;
  if (scored.every((entry) => !entry.exact) && clean.length >= 3) {
    const syn = SYNONYMS[clean]?.[0];
    if (syn) didYouMean = syn.charAt(0).toUpperCase() + syn.slice(1);
    else {
      const vocab = new Set<string>();
      for (const product of products) {
        vocab.add(adminProductBrand(product));
        for (const s of adminProductSalts(product)) vocab.add(s);
        for (const d of adminProductDiseases(product)) vocab.add(d);
        for (const w of product.name.split(/\s+/)) if (w.length >= 4) vocab.add(w);
      }
      const maxDist = maxTypos(clean);
      let bestDist = maxDist + 1;
      for (const label of vocab) {
        const key = normalize(label);
        if (!key || key === clean) continue;
        const d = editDistance(clean, key, maxDist);
        if (d > 0 && d < bestDist) {
          bestDist = d;
          didYouMean = label;
        }
      }
    }
  }

  return { items: scored.map((entry) => entry.product), didYouMean };
}

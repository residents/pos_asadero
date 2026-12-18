import { getProducts, getCategories } from '../services/restaurantService';

const moneyFormatter = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
});

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const formatMoney = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) ? moneyFormatter.format(amount) : '';
};

const formatQty = (qty) => {
  const n = Number(qty);
  if (!Number.isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(3)));
};

const unitPlural = (unit) => {
  const u = String(unit || '').trim().toLowerCase();
  const plurals = {
    litro: 'Litros',
    litros: 'Litros',
    pieza: 'Piezas',
    piezas: 'Piezas',
    gramo: 'Gramos',
    gramos: 'Gramos',
    unidad: 'Unidades',
    unidades: 'Unidades',
    kg: 'kg',
    kgm: 'kg',
  };
  if (plurals[u]) return plurals[u];
  return u.charAt(0).toUpperCase() + u.slice(1) + 's';
};

const unitSingular = (unit) => {
  const u = String(unit || '').trim().toLowerCase();
  const singulars = {
    litros: 'Litro',
    litro: 'Litro',
    piezas: 'Pieza',
    pieza: 'Pieza',
    gramos: 'Gramo',
    gramo: 'Gramo',
    kg: 'kg',
  };
  if (singulars[u]) return singulars[u];
  return u.charAt(0).toUpperCase() + u.slice(1);
};

const formatQtyWithUnit = (qty, unit) => {
  const n = Number(qty);
  if (!Number.isFinite(n)) return '';
  const u = String(unit || '').trim().toLowerCase();

  // Gramos → kilogramos
  if (u === 'gramo' || u === 'gramos') {
    if (n === 1000) return '1 kg';
    if (n === 500) return '1/2 kg';
    const kg = n / 1000;
    if (Number.isFinite(kg) && kg > 0 && n % 500 === 0) {
      const kgInt = Number.isInteger(kg) ? kg : parseFloat(kg.toFixed(3));
      return kgInt === 1 ? '1 kg' : `${kgInt} kg`;
    }
    const q = formatQty(n);
    return `${q} ${n > 1 ? unitPlural(unit) : unitSingular(unit)}`;
  }

  // Litro 0.5 → 1/2
  if ((u === 'litro' || u === 'litros') && n === 0.5) {
    return `1/2 ${unitSingular(unit)}`;
  }

  const q = formatQty(n);
  const formattedUnit = n > 1 ? unitPlural(unit) : unitSingular(unit);
  return [q, formattedUnit].filter(Boolean).join(' ');
};

const qtyLabel = (qty, unit) => formatQtyWithUnit(qty, unit);

const byName = (a, b) => String(a?.name || '').localeCompare(String(b?.name || ''), 'es');

const normalizeSearchText = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

function getFoodCategoryRank(category) {
  const text = normalizeSearchText(`${category?.id || ''} ${category?.name || ''}`);
  if (['comida', 'alimento', 'platillo', 'principal', 'parrilla', 'asadero', 'corte', 'taco', 'hamburguesa', 'pizza', 'ensalada', 'sopa'].some((key) => text.includes(key))) return 0;
  if (['entrada', 'complement', 'acompanamiento', 'botana', 'guarnicion'].some((key) => text.includes(key))) return 1;
  if (text.includes('snack')) return 2;
  return 3;
}

function getDrinkCategoryRank(category) {
  const text = normalizeSearchText(`${category?.id || ''} ${category?.name || ''}`);
  if (['sin alcohol', 'no alcohol', 'refresco', 'agua', 'jugo', 'zumo', 'limonada', 'horchata', 'smoothie', 'malteada'].some((key) => text.includes(key))) return 0;
  if (['con alcohol', 'alcohol', 'cerveza', 'vino', 'tequila', 'mezcal', 'whisky', 'vodka', 'ron ', 'ginebra', 'brandy', 'coctel', 'cocktail', 'michelada', 'margarita', 'mojito', 'paloma'].some((key) => text.includes(key))) return 1;
  return 2;
}

function getDrinkProductRank(product) {
  const text = normalizeSearchText(`${product?.name || ''} ${product?.short_description || ''} ${product?.description || ''}`);
  if (['sin alcohol', 'no alcohol', 'refresco', 'agua', 'jugo', 'zumo', 'limonada', 'horchata', 'smoothie', 'malteada'].some((key) => text.includes(key))) return 0;
  if (['cerveza', 'vino', 'tequila', 'mezcal', 'whisky', 'vodka', 'ron', 'ginebra', 'brandy', 'coctel', 'cocktail', 'michelada', 'margarita', 'mojito', 'paloma', 'alcohol'].some((key) => text.includes(key))) return 1;
  return 0;
}

const byDrinkProduct = (a, b) => getDrinkProductRank(a) - getDrinkProductRank(b) || byName(a, b);

// Orden manual definido en Admin (drag and drop). Tiene prioridad sobre
// los criterios automáticos; con valores iguales (0) se aplica el respaldo.
const byDisplayOrder = (a, b) => (Number(a?.display_order) || 0) - (Number(b?.display_order) || 0);
const byDrinkProductWithManualOrder = (a, b) => byDisplayOrder(a, b) || byDrinkProduct(a, b);
const byFoodWithManualOrder = (a, b) => byDisplayOrder(a, b) || byName(a, b);

function sortGroupsForSection(groups, sectionType) {
  const rankFn = sectionType === 'bebida' ? getDrinkCategoryRank : getFoodCategoryRank;
  return groups
    .map((group, index) => ({ group, index }))
    .sort((a, b) => rankFn(a.group.category) - rankFn(b.group.category) || a.index - b.index)
    .map(({ group }) => group);
}

function groupProductsByCategory(products, categories, productComparator = byName) {
  const categoryById = new Map(categories.map((c) => [String(c.id), c]));
  const groupsById = new Map();
  const fallbackGroup = {
    category: { id: 'sin-categoria', name: 'Sin categoría' },
    products: [],
  };

  products.forEach((product) => {
    const category = categoryById.get(String(product.category || '')) || fallbackGroup.category;
    const key = String(category.id || 'sin-categoria');
    if (!groupsById.has(key)) {
      groupsById.set(key, { category, products: [] });
    }
    groupsById.get(key).products.push(product);
  });

  const ordered = categories
    .map((category) => groupsById.get(String(category.id)))
    .filter(Boolean);
  const fallback = groupsById.get(String(fallbackGroup.category.id));
  if (fallback?.products.length) ordered.push(fallback);

  ordered.forEach((group) => group.products.sort(productComparator));
  return ordered;
}

function paginateGroups(groups, firstPageCapacity = 16, restPageCapacity = 17) {
  const pages = [];
  let page = [];
  let used = 0;
  let capacity = firstPageCapacity;

  const startNewPage = () => {
    if (page.length) pages.push(page);
    page = [];
    used = 0;
    capacity = restPageCapacity;
  };

  groups.forEach((group) => {
    group.products.forEach((product, index) => {
      const needsHeader = index === 0;
      const headerCost = needsHeader ? 1.35 : 0;

      if (page.length && used + headerCost + 1 > capacity) {
        startNewPage();
      }

      const atPageStart = page.length === 0;
      if (needsHeader || (atPageStart && index > 0)) {
        page.push({
          kind: 'category',
          name: needsHeader ? group.category.name : `${group.category.name} (cont.)`,
        });
        used += 1.35;
      }

      page.push({ kind: 'product', product });
      used += 1;
    });
  });

  if (page.length) pages.push(page);
  return pages;
}

const FOOD_NORMAL_METRICS = {
  entriesBudgetMm: 226,
  categoryHeightMm: 10.4,
  productPaddingMm: 3.35,
  nameLineMm: 5.91,
  nameCharsPerLine: 44,
  descLineMm: 4.58,
  descMarginMm: 0.55,
  descCharsPerLine: 65,
  priceWithQtyMm: 9.03,
  priceOnlyMm: 4.91,
};

const FOOD_COMPACT_METRICS = {
  entriesBudgetMm: 233,
  categoryHeightMm: 9.1,
  productPaddingMm: 2.45,
  nameLineMm: 5.49,
  nameCharsPerLine: 46,
  descLineMm: 4.04,
  descMarginMm: 0.44,
  descCharsPerLine: 71,
  priceWithQtyMm: 8.48,
  priceOnlyMm: 4.69,
};

function estimateTextLines(text, charsPerLine, maxLines = Infinity) {
  const value = String(text || '').trim();
  if (!value) return 0;
  return Math.min(maxLines, Math.max(1, Math.ceil(value.length / charsPerLine)));
}

function estimateFoodProductHeight(product, metrics) {
  const description = product.short_description || product.description || '';
  const nameLines = estimateTextLines(product.name, metrics.nameCharsPerLine);
  const descLines = estimateTextLines(description, metrics.descCharsPerLine, 2);
  const mainHeight =
    nameLines * metrics.nameLineMm +
    (descLines ? metrics.descMarginMm + descLines * metrics.descLineMm : 0);
  const hasQty =
    Boolean(qtyLabel(product.single_qty, product.unit)) ||
    Boolean(qtyLabel(product.order_qty, product.unit));
  const priceHeight = hasQty ? metrics.priceWithQtyMm : metrics.priceOnlyMm;
  return metrics.productPaddingMm + Math.max(mainHeight, priceHeight);
}

function flattenFoodGroups(groups, metrics) {
  const flat = [];
  groups.forEach((group, groupIndex) => {
    group.products.forEach((product, productIndex) => {
      flat.push({
        group,
        groupIndex,
        productIndex,
        product,
        heightMm: estimateFoodProductHeight(product, metrics),
      });
    });
  });
  return flat;
}

function buildFoodEntries(flat, start, end) {
  const entries = [];
  let previousGroupIndex = null;

  for (let i = start; i < end; i += 1) {
    const item = flat[i];
    const needsHeader = i === start || item.groupIndex !== previousGroupIndex;
    if (needsHeader) {
      const isContinuation = i === start && item.productIndex > 0;
      entries.push({
        kind: 'category',
        name: isContinuation ? `${item.group.category.name} (cont.)` : item.group.category.name,
      });
    }
    entries.push({ kind: 'product', product: item.product });
    previousGroupIndex = item.groupIndex;
  }

  return entries;
}

function foodRangeHeightMm(flat, start, end, metrics) {
  let total = 0;
  let headers = 0;
  let previousGroupIndex = null;

  for (let i = start; i < end; i += 1) {
    const item = flat[i];
    if (i === start || item.groupIndex !== previousGroupIndex) headers += 1;
    total += item.heightMm;
    previousGroupIndex = item.groupIndex;
  }

  return total + headers * metrics.categoryHeightMm;
}

function tryBalancedFoodTwoPages(groups, metrics) {
  const flat = flattenFoodGroups(groups, metrics);
  if (!flat.length) return [];

  if (foodRangeHeightMm(flat, 0, flat.length, metrics) <= metrics.entriesBudgetMm) {
    return [buildFoodEntries(flat, 0, flat.length)];
  }

  let best = null;
  for (let split = 1; split < flat.length; split += 1) {
    const firstHeight = foodRangeHeightMm(flat, 0, split, metrics);
    if (firstHeight > metrics.entriesBudgetMm) continue;
    const secondHeight = foodRangeHeightMm(flat, split, flat.length, metrics);
    if (secondHeight > metrics.entriesBudgetMm) continue;

    const isCategoryBoundary = flat[split].productIndex === 0;
    const score = Math.max(firstHeight, secondHeight) + (isCategoryBoundary ? 0 : 0.25) + Math.abs(firstHeight - secondHeight) * 0.001;
    if (!best || score < best.score) {
      best = { split, score };
    }
  }

  if (!best) return null;
  return [
    buildFoodEntries(flat, 0, best.split),
    buildFoodEntries(flat, best.split, flat.length),
  ];
}

function tryFoodComidasBreakPages(groups, metrics) {
  const flat = flattenFoodGroups(groups, metrics);
  const split = flat.findIndex((item) => getFoodCategoryRank(item.group.category) !== 0);
  if (split <= 0 || split >= flat.length) return null;

  return [
    buildFoodEntries(flat, 0, split),
    buildFoodEntries(flat, split, flat.length),
  ];
}

function paginateFoodGroups(groups) {
  const forcedCompactPages = tryFoodComidasBreakPages(groups, FOOD_COMPACT_METRICS);
  if (forcedCompactPages) return { pages: forcedCompactPages, compact: true };

  const forcedNormalPages = tryFoodComidasBreakPages(groups, FOOD_NORMAL_METRICS);
  if (forcedNormalPages) return { pages: forcedNormalPages, compact: false };

  const normalPages = tryBalancedFoodTwoPages(groups, FOOD_NORMAL_METRICS);
  if (normalPages) return { pages: normalPages, compact: false };

  const compactPages = tryBalancedFoodTwoPages(groups, FOOD_COMPACT_METRICS);
  if (compactPages) return { pages: compactPages, compact: true };

  return { pages: paginateGroups(groups), compact: false };
}

function renderPriceBlock(price, qty, unit, label) {
  const amount = Number(price);
  if (!Number.isFinite(amount) || amount <= 0) return '<span class="muted">—</span>';

  const qtyText = qtyLabel(qty, unit);
  return [
    `<div class="price ${label === 'Orden' ? 'order-price' : ''}">${escapeHtml(formatMoney(amount))}</div>`,
    qtyText ? `<div class="qty">${escapeHtml(qtyText)}</div>` : '',
  ].join('');
}

function renderProduct(product) {
  const description = product.short_description || product.description || '';
  return `
    <article class="product">
      <div class="product-main">
        <h4>${escapeHtml(product.name || 'Producto')}</h4>
        ${description ? `<p>${escapeHtml(description)}</p>` : ''}
      </div>
      <div class="price-cell">${renderPriceBlock(product.single_price, product.single_qty, product.unit, 'Individual')}</div>
      <div class="price-cell">${renderPriceBlock(product.order_price, product.order_qty, product.unit, 'Orden')}</div>
    </article>
  `;
}

function renderEntries(entries) {
  return entries
    .map((entry) => {
      if (entry.kind === 'category') {
        return `<h3 class="category-title">${escapeHtml(entry.name || 'Categoría')}</h3>`;
      }
      return renderProduct(entry.product);
    })
    .join('');
}

function renderMasthead(section) {
  return `
    <header class="masthead">
      <div class="brand-name">ASADERO TÍO MARKOS</div>
      <div class="section-title">${escapeHtml(section.title)}</div>
    </header>
  `;
}

function renderSection(section, products, categories) {
  const sectionProducts = products.filter((product) => product.type === section.type);
  if (!sectionProducts.length) return '';

  const productComparator = section.type === 'bebida' ? byDrinkProductWithManualOrder : byFoodWithManualOrder;
  const groups = sortGroupsForSection(
    groupProductsByCategory(sectionProducts, categories, productComparator),
    section.type,
  );

  let pages;
  let sheetClass = 'sheet';
  if (section.type === 'alimento') {
    const foodPagination = paginateFoodGroups(groups);
    pages = foodPagination.pages;
    if (foodPagination.compact) sheetClass += ' sheet-food-compact';
  } else {
    pages = paginateGroups(groups);
  }

  return pages
    .map((entries) => `
        <section class="${sheetClass}">
          ${renderMasthead(section)}
          <div class="column-head" aria-hidden="true">
            <span></span><span>Individual</span><span>Orden</span>
          </div>
          ${renderEntries(entries)}
        </section>
      `)
    .join('');
}

const PRINT_SCRIPT = `
window.addEventListener('load', function () {
  setTimeout(function () { window.print(); }, 150);
});
`;

const MENU_PRINT_CSS = `
  @page { size: Letter portrait; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { margin: 0; padding: 0; }
  body {
    background: #E9DFCF;
    color: #2B211B;
    font-family: Arial, Helvetica, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .sheet {
    position: relative;
    width: 215.9mm;
    min-height: 279mm;
    margin: 0 auto 18px;
    padding: 9mm 12mm;
    background: #FFF9EF;
    box-shadow: 0 8px 30px rgba(43, 33, 27, 0.2);
    page-break-after: always;
  }
  .sheet:last-child { page-break-after: auto; }
  .masthead {
    text-align: center;
    border-bottom: 0.55mm double #B4551F;
    padding-bottom: 2.75mm;
    margin-bottom: 3.3mm;
  }
  .brand-name {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 22pt;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: #5B2118;
    text-transform: uppercase;
  }
  .section-title {
    margin-top: 2.2mm;
    font-size: 12pt;
    font-weight: 700;
    letter-spacing: 0.32em;
    color: #B4551F;
    text-transform: uppercase;
  }
  .column-head, .product {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 26mm 26mm;
    gap: 4mm;
    align-items: start;
  }
  .column-head {
    padding: 1.1mm 0 1.5mm;
    border-bottom: 0.4mm solid #C9A227;
    color: #7A6A5E;
    font-size: 8.3pt;
    font-weight: 700;
    letter-spacing: 0.16em;
    text-transform: uppercase;
    text-align: right;
  }
  .column-head span:first-child { text-align: left; }
  .category-title {
    margin: 3.3mm 0 1.2mm;
    padding-bottom: 0.9mm;
    border-bottom: 0.35mm solid #B4551F;
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 14.3pt;
    letter-spacing: 0.08em;
    color: #5B2118;
    text-transform: uppercase;
    page-break-after: avoid;
  }
  .product {
    padding: 1.55mm 0;
    border-bottom: 0.25mm dotted #CBB99E;
    page-break-inside: avoid;
  }
  .product-main h4 {
    font-family: Georgia, 'Times New Roman', serif;
    font-size: 13.2pt;
    line-height: 1.27;
    color: #2B211B;
  }
  .product-main p {
    margin-top: 0.55mm;
    font-size: 9.4pt;
    line-height: 1.38;
    color: #75665A;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .price-cell { text-align: right; }
  .price { font-size: 12.1pt; font-weight: 700; color: #B4551F; white-space: nowrap; }
  .price.order-price { color: #5B2118; }
  .qty { margin-top: 0.55mm; font-size: 8.8pt; color: #8A7663; white-space: nowrap; }
  .muted { color: #B7A18A; }
  .sheet.sheet-food-compact { padding: 7mm 12mm; }
  .sheet.sheet-food-compact .masthead { padding-bottom: 2.2mm; margin-bottom: 2.75mm; }
  .sheet.sheet-food-compact .brand-name { font-size: 19.8pt; }
  .sheet.sheet-food-compact .section-title { margin-top: 1.65mm; font-size: 11pt; }
  .sheet.sheet-food-compact .category-title { margin-top: 2.2mm; padding-bottom: 0.77mm; }
  .sheet.sheet-food-compact .product { padding: 1.1mm 0; }
  .sheet.sheet-food-compact .product-main h4 { font-size: 12.65pt; line-height: 1.23; }
  .sheet.sheet-food-compact .product-main p { margin-top: 0.44mm; font-size: 8.8pt; line-height: 1.3; }
  .sheet.sheet-food-compact .price { font-size: 11.55pt; }
  .sheet.sheet-food-compact .qty { margin-top: 0.44mm; font-size: 8.25pt; }
  .empty-state {
    padding: 24mm 0;
    text-align: center;
    color: #7A6A5E;
    font-size: 12pt;
  }
  @media print {
    body { background: #FFFFFF; }
    .sheet {
      width: auto;
      min-height: 277mm;
      margin: 0;
      box-shadow: none;
    }
  }
`;

export function buildPrintableMenuHtml(products = [], categories = []) {
  const activeProducts = products.filter((product) => product.is_active !== false);
  const sections = [
    { type: 'alimento', title: 'ALIMENTOS' },
    { type: 'bebida', title: 'BEBIDAS' },
  ];

  const bodyParts = [];
  sections.forEach((section) => {
    const rendered = renderSection(section, activeProducts, categories);
    if (rendered) bodyParts.push(rendered);
  });

  const content = bodyParts.length
    ? bodyParts.join('')
    : '<section class="sheet"><div class="empty-state">No hay productos activos para imprimir.</div></section>';

  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Menú · Asadero Tío Markos</title>
  <style>${MENU_PRINT_CSS}</style>
</head>
<body>
  ${content}
  <script>${PRINT_SCRIPT}</script>
</body>
</html>`;
}

export async function openMenuPrintPreview() {
  const printWindow = window.open('', '_blank', 'width=1000,height=850');
  if (!printWindow) throw new Error('El navegador bloqueó la ventana de impresión. Permite ventanas emergentes e inténtalo de nuevo.');

  try {
    const [products, categories] = await Promise.all([getProducts(), getCategories()]);
    if (printWindow.closed) return false;

    printWindow.document.open();
    printWindow.document.write(buildPrintableMenuHtml(products, categories));
    printWindow.document.close();
    printWindow.focus();
    return true;
  } catch (error) {
    if (!printWindow.closed) printWindow.close();
    throw error;
  }
}

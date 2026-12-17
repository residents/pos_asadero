import { useState, useEffect, Fragment } from 'react';
import { getProducts, getCategories, updateProduct, updateProductsOrder, createProduct, createCategory, deleteProduct, normalizeOptionGroups } from '../services/restaurantService';
import Swal from 'sweetalert2';
import { Plus, Search, RefreshCw, ChevronDown, ChevronRight, Download, Upload, Trash2, FileText, GripVertical } from 'lucide-react';
import ProductModal from './ProductModal';
import { openMenuPrintPreview } from '../utils/printableMenu';

const CSV_HEADERS = ['Categoria', 'Nombre', 'Opciones', 'Coccion', 'Unidad', 'Cantidad individual', 'Precio individual', 'Cantidad orden', 'Precio orden', 'Descripcion', 'Descripcion corta', 'Modifiadores unicos', 'Modificadores multiples'];

const csvEscape = (v) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const parseCSV = (text) => {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else if (c !== '\r') field += c;
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim() !== ''));
};

const splitLabels = (s) => (s || '')
  .split(/[;|]/)
  .map(x => x.trim())
  .filter(Boolean);

const formatQty = (qty) => {
  const n = Number(qty);
  if (!Number.isFinite(n)) return '';
  return Number.isInteger(n) ? String(n) : String(parseFloat(n.toFixed(3)));
};

const PriceCell = ({ price, qty, unit }) => {
  const q = formatQty(qty);
  const u = unit ? ` ${unit}` : '';
  return (
    <>
      ${price}
      {q && (
        <>
          <br />
          <span style={{ fontSize: '0.7rem', fontWeight: 400, color: '#fff' }}>({q}{u})</span>
        </>
      )}
    </>
  );
};

export default function AdminMenu() {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [expanded, setExpanded] = useState({});
  const [modalProduct, setModalProduct] = useState(undefined);
  const [csvBusy, setCsvBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [csvMsg, setCsvMsg] = useState('');
  const [draggingId, setDraggingId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);

  const handleExportCSV = () => {
    const lines = items.map(p => {
      const groups = normalizeOptionGroups(p.optionGroups || p.availableModifiers);
      const allLabels = groups.flatMap(g => g.choices.map(c => c.label));
      const uniq = groups.filter(g => g.type === 'single').flatMap(g => g.choices.map(c => c.label));
      const multi = groups.filter(g => g.type === 'multiple').flatMap(g => g.choices.map(c => c.label));
      return [
        categoryName(p.category),
        p.name,
        allLabels.join('; '),
        p.doneness || '',
        p.unit || '',
        p.single_qty ?? '',
        p.single_price ?? '',
        p.order_qty ?? '',
        p.order_price ?? '',
        p.description || '',
        p.short_description || '',
        uniq.join('; '),
        multi.join('; '),
      ].map(csvEscape).join(',');
    });
    const csv = '\uFEFF' + [CSV_HEADERS.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'menu_productos.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportMenuPdf = async () => {
    setPdfBusy(true);
    try {
      await openMenuPrintPreview();
    } catch (err) {
      console.error('Error al abrir el menú para impresión:', err);
      await Swal.fire({
        icon: 'error',
        title: 'No se pudo abrir el menú',
        text: err.message || 'Ocurrió un error al preparar el PDF.',
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' },
      });
    } finally {
      setPdfBusy(false);
    }
  };

  const normHeader = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const handleImportCSV = async (file) => {
    if (!file) return;
    setCsvBusy(true);
    setCsvMsg('');
    try {
      const text = await file.text();
      const rows = parseCSV(text);
      if (rows.length < 2) throw new Error('El CSV no tiene datos.');
      const headers = rows[0].map(normHeader);
      const col = (...names) => {
        for (const n of names) {
          const i = headers.indexOf(normHeader(n));
          if (i >= 0) return i;
        }
        return -1;
      };
      const iCat = col('Categoria');
      const iName = col('Nombre');
      const iOpc = col('Opciones');
      const iCocc = col('Coccion');
      const iUnit = col('Unidad');
      const iQtyI = col('Cantidad individual');
      const iPriceI = col('Precio individual');
      const iQtyO = col('Cantidad orden');
      const iPriceO = col('Precio orden');
      const iDesc = col('Descripcion');
      const iShortDesc = col('Descripcion corta');
      const iUniq = col('Modifiadores unicos', 'Modificadores unicos');
      const iMulti = col('Modificadores multiples');

      const catMap = new Map(categories.map(c => [normHeader(c.name), c.id]));
      const catByName = async (name) => {
        if (!name) return null;
        const key = normHeader(name);
        if (catMap.has(key)) return catMap.get(key);
        const created = await createCategory(name.trim());
        catMap.set(key, created.id);
        return created.id;
      };

      const existingByName = new Map(items.map(p => [normHeader(p.name), p.id]));
      let created = 0;
      let updated = 0;
      const errors = [];

      for (let r = 1; r < rows.length; r++) {
        const row = rows[r];
        const val = (i) => (i >= 0 ? (row[i] || '').trim() : '');
        const name = val(iName);
        if (!name) continue;
        try {
          const categoryId = await catByName(val(iCat));
          const uniq = splitLabels(val(iUniq));
          const multi = splitLabels(val(iMulti));
          const opciones = splitLabels(val(iOpc));
          const groups = [];
          if (uniq.length) groups.push({ id: `grp-uniq-${r}`, name: 'Modificadores únicos', type: 'single', required: false, choices: uniq.map((l, i) => ({ id: `u-${r}-${i}`, label: l, default: false })) });
          if (multi.length) groups.push({ id: `grp-multi-${r}`, name: 'Modificadores múltiples', type: 'multiple', required: false, choices: multi.map((l, i) => ({ id: `m-${r}-${i}`, label: l, default: false })) });
          if (!groups.length && opciones.length) groups.push({ id: `grp-opc-${r}`, name: 'Opciones', type: 'multiple', required: false, choices: opciones.map((l, i) => ({ id: `o-${r}-${i}`, label: l, default: false })) });

          const payload = {
            name,
            description: val(iDesc) || null,
            short_description: val(iShortDesc) || null,
            category_id: categoryId,
            doneness: val(iCocc) || null,
            unit: val(iUnit) || 'piece',
            single_qty: val(iQtyI) !== '' ? Number(val(iQtyI)) : 1,
            single_price: Number(val(iPriceI)) || 0,
            order_qty: val(iQtyO) !== '' ? Number(val(iQtyO)) : null,
            order_price: Number(val(iPriceO)) || 0,
            options: groups,
            is_active: true,
          };
          const key = normHeader(name);
          if (existingByName.has(key)) {
            await updateProduct(existingByName.get(key), payload);
            updated++;
          } else {
            await createProduct(payload);
            created++;
          }
        } catch (err) {
          errors.push(`${name}: ${err.message}`);
        }
      }
      setCsvMsg(`Importado: ${created} nuevos, ${updated} actualizados${errors.length ? `, ${errors.length} errores` : ''}.`);
      if (errors.length) console.warn('Errores import CSV:', errors);
      await loadMenu();
    } catch (err) {
      setCsvMsg(`Error: ${err.message}`);
    } finally {
      setCsvBusy(false);
    }
  };

  const loadMenu = async () => {
    setIsLoading(true);
    try {
      const [products, cats] = await Promise.all([getProducts(), getCategories()]);
      setItems(products);
      setCategories(cats);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMenu();
  }, []);

  const categoryName = (id) =>
    categories.find(c => c.id === id)?.name || id || 'Sin categoría';

  const toggleCategory = (id) =>
    setExpanded(prev => ({ ...prev, [id]: !prev[id] }));

  const handleToggleStatus = async (id, currentStatus) => {
    const nextStatus = !currentStatus;
    // Optimistic UI
    setItems(items.map(item => item.id === id ? { ...item, is_active: nextStatus } : item));
    try {
      await updateProduct(id, { is_active: nextStatus });
    } catch (err) {
      console.error('Error al actualizar estado:', err);
      loadMenu();
    }
  };

  const handleDeleteProduct = async (id, name) => {
    const result = await Swal.fire({
      title: '¿Eliminar producto?',
      text: `Se eliminará "${name}" permanentemente. Esta acción no se puede deshacer.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Sí, eliminar',
      cancelButtonText: 'Cancelar',
      reverseButtons: true,
    });
    if (!result.isConfirmed) return;
    try {
      await deleteProduct(id);
      Swal.fire('Eliminado', 'El producto se eliminó correctamente.', 'success');
      loadMenu();
    } catch (err) {
      console.error(err);
      Swal.fire('Error', 'No se pudo eliminar el producto.', 'error');
    }
  };

  const categoryKeyOf = (item) => item.category || 'sin-categoria';

  // El arrastre solo opera sobre la categoría completa (sin búsqueda activa),
  // para que el orden visible coincida con el orden persistido.
  const canDrag = !searchTerm.trim();

  const handleDragStart = (e, item) => {
    if (!canDrag) { e.preventDefault(); return; }
    setDraggingId(item.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(item.id));
    const row = e.currentTarget.closest('tr');
    if (row) e.dataTransfer.setDragImage(row, 16, 16);
  };

  const handleDragEnd = () => {
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleDragOverRow = (e, item) => {
    if (!draggingId || !canDrag || draggingId === item.id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverId !== item.id) setDragOverId(item.id);
  };

  const handleDropOnRow = async (targetItem) => {
    const sourceId = draggingId;
    setDragOverId(null);
    setDraggingId(null);
    if (!sourceId || sourceId === targetItem.id) return;

    const sourceItem = items.find(i => i.id === sourceId);
    if (!sourceItem) return;
    // Solo se reordena dentro de la misma categoría
    if (categoryKeyOf(sourceItem) !== categoryKeyOf(targetItem)) return;

    const catId = categoryKeyOf(sourceItem);
    const catItems = items.filter(i => categoryKeyOf(i) === catId);
    const from = catItems.findIndex(i => i.id === sourceId);
    const to = catItems.findIndex(i => i.id === targetItem.id);
    if (from < 0 || to < 0) return;

    const reordered = [...catItems];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(to, 0, moved);
    const withOrder = reordered.map((it, i) => ({ ...it, display_order: (i + 1) * 10 }));
    const orderedIds = withOrder.map(i => i.id);

    // Optimista: la tabla refleja el nuevo orden al instante
    setItems(prev => {
      let idx = 0;
      return prev.map(it => (categoryKeyOf(it) === catId ? withOrder[idx++] : it));
    });

    setSavingOrder(true);
    try {
      await updateProductsOrder(orderedIds);
    } catch (err) {
      console.error('Error al guardar orden:', err);
      await Swal.fire({
        icon: 'error',
        title: 'No se pudo guardar el orden',
        text: /display_order/.test(err.message || '')
          ? 'Falta aplicar la migración add_products_display_order.sql en Supabase (SQL Editor) y recargar.'
          : (err.message || 'Inténtalo de nuevo.'),
        confirmButtonColor: 'var(--primary)',
        customClass: { popup: 'swal-dark' },
      });
      loadMenu();
    } finally {
      setSavingOrder(false);
    }
  };

  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          item.description?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = selectedCat === 'all' || item.category === selectedCat;
    return matchesSearch && matchesCat;
  });

  const grouped = filteredItems.reduce((acc, item) => {
    const key = item.category || 'sin-categoria';
    if (!acc[key]) acc[key] = [];
    acc[key].push(item);
    return acc;
  }, {});

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <h2 style={{ fontSize: '1.25rem', margin: 0 }}>Menú Real del Asadero ({items.length} productos)</h2>
          <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: 0 }}>
            Platillos, bebidas, preparaciones y porciones conectados en vivo a Supabase
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button className="btn btn-outline" onClick={handleExportMenuPdf} disabled={pdfBusy || isLoading} title="Abrir menú en formato Carta para imprimir o guardar como PDF">
            <FileText size={16} /> {pdfBusy ? 'Preparando...' : 'Exportar menú PDF'}
          </button>
          <button className="btn btn-outline" onClick={handleExportCSV} disabled={csvBusy} title="Descargar catálogo en CSV">
            <Download size={16} /> Descargar CSV
          </button>
          <label className="btn btn-outline" style={{ cursor: csvBusy ? 'not-allowed' : 'pointer', opacity: csvBusy ? 0.6 : 1 }} title="Cargar catálogo desde CSV">
            <Upload size={16} /> {csvBusy ? 'Importando...' : 'Cargar CSV'}
            <input
              type="file"
              accept=".csv,text/csv"
              style={{ display: 'none' }}
              disabled={csvBusy}
              onChange={(e) => { handleImportCSV(e.target.files?.[0]); e.target.value = ''; }}
            />
          </label>
          <button className="btn btn-outline" onClick={loadMenu} title="Recargar desde Supabase">
            <RefreshCw size={16} /> Refrescar
          </button>
          <button className="btn btn-primary" onClick={() => setModalProduct(null)}>
            <Plus size={16} /> Nuevo Producto
          </button>
        </div>
      </div>

      {csvMsg && (
        <div className="card" style={{ padding: '10px 14px', marginBottom: '14px', fontSize: '0.85rem', color: 'var(--text-muted)' }}>
          {csvMsg}
        </div>
      )}

      {/* FILTROS & BUSCADOR */}
      <div style={{ display: 'flex', gap: '12px', marginBottom: '18px', flexWrap: 'wrap' }}>
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
          <input 
            className="input-base" 
            placeholder="Buscar por nombre o descripción..."
            style={{ paddingLeft: '38px', fontSize: '0.85rem' }}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            autoComplete="off"
          />
        </div>

        <select 
          className="input-base" 
          style={{ width: 'auto', minWidth: '180px', fontSize: '0.85rem' }}
          value={selectedCat}
          onChange={(e) => setSelectedCat(e.target.value)}
        >
          <option value="all">Todas las categorías</option>
          {categories.map(cat => (
            <option key={cat.id} value={cat.id}>{cat.name}</option>
          ))}
        </select>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px', fontSize: '0.8rem', color: 'var(--text-muted)', flexWrap: 'wrap' }}>
        <GripVertical size={14} />
        <span>
          Arrastra el controlador al inicio de cada fila para reordenar dentro de su categoría.
          El orden se guarda automáticamente y se refleja en el menú impreso.
          {searchTerm.trim() && ' Limpia la búsqueda para reordenar.'}
        </span>
        {savingOrder && <span style={{ color: 'var(--primary)' }}>Guardando orden…</span>}
      </div>

      {/* TABLA DE PRODUCTOS REALES */}
      <div className="card" style={{ padding: 0, overflow: 'auto', maxHeight: '60vh' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '700px' }}>
          <thead>
            <tr style={{ background: 'rgba(255,255,255,0.05)', borderBottom: '1px solid var(--border)' }}>
              <th style={{ padding: '12px 6px 12px 14px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2, width: '36px' }} aria-label="Orden"></th>
              <th style={{ padding: '12px 16px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Producto</th>
              <th style={{ padding: '12px 16px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Cocción / Unidad</th>
              <th style={{ padding: '12px 16px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Precio Indiv.</th>
              <th style={{ padding: '12px 16px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Precio Orden</th>
              <th style={{ padding: '12px 16px', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Estado</th>
              <th style={{ padding: '12px 16px', textAlign: 'right', position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 2 }}>Acciones</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr>
                <td colSpan="7" style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  Cargando catálogo desde Supabase...
                </td>
              </tr>
            ) : Object.keys(grouped).map(catId => (
              <Fragment key={catId}>
                <tr
                  onClick={() => toggleCategory(catId)}
                  style={{ background: 'rgba(255,255,255,0.04)', cursor: 'pointer', borderBottom: '1px solid var(--border)' }}
                >
                  <td colSpan="7" style={{ padding: '10px 16px', fontWeight: 600, color: '#fff' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {expanded[catId] ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      {categoryName(catId === 'sin-categoria' ? null : catId)}
                      <span className="badge badge-primary" style={{ fontSize: '0.7rem' }}>{grouped[catId].length}</span>
                    </span>
                  </td>
                </tr>
                {expanded[catId] && grouped[catId].map(item => (
                  <tr
                    key={item.id}
                    onDragOver={(e) => handleDragOverRow(e, item)}
                    onDragLeave={() => { if (dragOverId === item.id) setDragOverId(null); }}
                    onDrop={(e) => { e.preventDefault(); handleDropOnRow(item); }}
                    style={{
                      borderBottom: '1px solid var(--border)',
                      opacity: draggingId === item.id ? 0.45 : 1,
                      background: dragOverId === item.id && draggingId !== item.id ? 'rgba(139,92,246,0.12)' : undefined,
                      boxShadow: dragOverId === item.id && draggingId !== item.id ? 'inset 0 2px 0 var(--primary)' : undefined,
                    }}
                  >
                    <td style={{ padding: '12px 6px 12px 14px', width: '36px' }}>
                      <span
                        draggable={canDrag}
                        onDragStart={(e) => handleDragStart(e, item)}
                        onDragEnd={handleDragEnd}
                        onClick={(e) => e.stopPropagation()}
                        title={canDrag ? 'Arrastrar para reordenar' : 'Limpia la búsqueda para reordenar'}
                        aria-label={`Arrastrar para reordenar ${item.name}`}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          cursor: canDrag ? (draggingId === item.id ? 'grabbing' : 'grab') : 'not-allowed',
                          color: 'var(--text-muted)',
                          opacity: canDrag ? 1 : 0.35,
                          touchAction: 'none',
                          userSelect: 'none',
                        }}
                      >
                        <GripVertical size={16} />
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px 12px 4px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        {item.image && (
                          <img
                            src={item.image}
                            alt={item.name}
                            style={{ width: '38px', height: '38px', borderRadius: '6px', objectFit: 'cover' }}
                          />
                        )}
                        <div style={{ cursor: 'pointer' }} onClick={() => setModalProduct(item)} title="Editar producto">
                          <strong style={{ fontSize: '0.9rem', color: '#fff' }}>{item.name}</strong>
                          {item.description && (
                            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', maxWidth: '280px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.description}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ padding: '12px 16px', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      <div>{item.doneness || 'N/A'}</div>
                      <small>{item.unit}</small>
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 600, color: 'var(--success)' }}>
                      <PriceCell price={item.single_price || item.price} qty={item.single_qty} unit={item.unit} />
                    </td>
                    <td style={{ padding: '12px 16px', fontWeight: 500, color: '#a78bfa' }}>
                      {item.order_price ? <PriceCell price={item.order_price} qty={item.order_qty} unit={item.unit} /> : '-'}
                    </td>
                    <td style={{ padding: '12px 16px' }}>
                      <span className={`badge ${item.is_active === false ? 'badge-danger' : 'badge-success'}`}>
                        {item.is_active === false ? 'Inactivo' : 'Activo'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 16px', textAlign: 'right' }}>
                      <button
                        className="btn btn-outline"
                        style={{ padding: '4px 10px', fontSize: '0.75rem', marginRight: '6px' }}
                        onClick={() => handleToggleStatus(item.id, item.is_active !== false)}
                      >
                        {item.is_active === false ? 'Activar' : 'Desactivar'}
                      </button>
                      <button className="btn btn-outline" style={{ padding: '4px 8px', fontSize: '0.75rem' }} onClick={() => setModalProduct(item)}>
                        Editar
                      </button>
                      <button
                        className="btn btn-outline"
                        style={{ padding: '4px 8px', fontSize: '0.75rem', color: '#ef4444', borderColor: '#ef4444' }}
                        onClick={() => handleDeleteProduct(item.id, item.name)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </Fragment>
            ))}
            {!isLoading && filteredItems.length === 0 && (
              <tr>
                <td colSpan="7" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No se encontraron productos coincidentes.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalProduct !== undefined && (
        <ProductModal
          product={modalProduct}
          onClose={() => setModalProduct(undefined)}
          onSaved={() => { setModalProduct(undefined); loadMenu(); }}
        />
      )}
    </div>
  );
}

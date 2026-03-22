import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { fmt, fmtC, genId, getBalanceRows } from '../utils/helpers';
import SlidePanel from '../components/SlidePanel';
import { withErrorBoundary } from '../components/ErrorBoundary';
import QuickAddModal, { QuickAddBtn } from '../components/QuickAddModal';

// ── مساعدات ─────────────────────────────────────────────────────

// توليد رقم فاتورة تلقائي: REC-YYYYMMDD-XXXX
function genInvoiceNo(existing = []) {
  const d     = new Date();
  const stamp = `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
  const prefix = `REC-${stamp}-`;
  const used   = (existing || [])
    .map(r => r.invoiceNo || '')
    .filter(n => n.startsWith(prefix))
    .map(n => parseInt(n.replace(prefix, ''), 10))
    .filter(n => !isNaN(n));
  const next = used.length > 0 ? Math.max(...used) + 1 : 1;
  return `${prefix}${String(next).padStart(4, '0')}`;
}

function F({ label, required, error, span, children }) {
  return (
    <div className="sp-form-group" style={span ? { gridColumn: `span ${span}` } : {}}>
      <label className="sp-label">{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error && <div className="sp-err">⚠ {error}</div>}
    </div>
  );
}

function Badge({ text, color = 'blue' }) {
  const C = {
    green:  ['rgba(31,212,160,0.12)',  'var(--green)'],
    red:    ['rgba(240,82,82,0.12)',   'var(--red)'],
    blue:   ['rgba(91,164,245,0.12)',  'var(--blue)'],
    orange: ['rgba(251,146,60,0.12)',  'var(--orange)'],
    purple: ['rgba(167,139,250,0.12)', 'var(--purple)'],
    gray:   ['var(--surface2)',        'var(--text3)'],
  };
  const [bg, fg] = C[color] || C.blue;
  return <span style={{ background: bg, color: fg, padding: '2px 10px', borderRadius: 12, fontSize: 11, fontWeight: 800, whiteSpace: 'nowrap' }}>{text}</span>;
}

function KpiRow({ kpis }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${kpis.length},1fr)`, gap: 12, marginBottom: 18 }}>
      {kpis.map(({ icon, label, value, color = 'blue' }) => (
        <div key={label} className={`kpi-card ${color}`} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ fontSize: 22, flexShrink: 0 }}>{icon}</span>
          <div>
            <div className="kpi-value" style={{ fontSize: 18, fontFamily: 'IBM Plex Mono', fontWeight: 900 }}>{value}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{label}</div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// TAB 1: الوارد (الاستلامات)
// ══════════════════════════════════════════════════════════════════
function InboundTab({ inbound, setInbound, items, setItems, setRecipes, suppliers, setSuppliers, supplierReceipts, setSupplierReceipts, branches, branchVaultBalances, vaultTx, setVaultTx, addLog, currentUser }) {
  const empty = () => ({
    date: new Date().toISOString().slice(0, 10),
    supplierId: '', invoiceNo: genInvoiceNo(inbound), itemId: '',
    qty: '', unitCost: '', notes: '',
    paymentType: 'credit',
    vaultBranchId: '',   // الفرع اللي هيُدفع منه (كاش فقط)
  });

  const [open,   setOpen]   = useState(false);
  const [editId, setEditId] = useState(null);
  const [form,   setForm]   = useState(empty);
  const [errs,   setErrs]   = useState({});
  const [srch,   setSrch]   = useState('');
  const [dateF,  setDateF]  = useState('');
  const [supF,   setSupF]   = useState('');
  const [quickAddSup, setQuickAddSup] = useState(false);

  const openAdd  = () => { setForm(empty()); setEditId(null); setErrs({}); setOpen(true); };
  const openEdit = (r) => { setForm({ ...r, qty: String(r.qty), unitCost: String(r.unitCost) }); setEditId(r.id); setErrs({}); setOpen(true); };

  // الخامات المرتبطة بالمورد
  const linkedItems = useMemo(() => {
    if (!form.supplierId) return items;
    const sup = suppliers.find(s => s.id === form.supplierId);
    const linked = sup?.linkedItems || [];
    return linked.length > 0 ? items.filter(i => linked.includes(i.id)) : items;
  }, [form.supplierId, suppliers, items]);

  const setF = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const handleSupChange = (supId) => {
    setF('supplierId', supId);
    setF('itemId', '');
    setF('unitCost', '');
    setErrs(v => ({ ...v, supplierId: '' }));
  };

  const handleItemChange = (itemId) => {
    const item = items.find(i => i.id === itemId);
    setForm(f => ({ ...f, itemId, unitCost: item?.cost ? String(item.cost) : f.unitCost }));
    setErrs(v => ({ ...v, itemId: '' }));
  };

  const validate = () => {
    const e = {};
    if (!form.date)                            e.date       = 'مطلوب';
    if (!form.supplierId)                      e.supplierId = 'اختر المورد';
    if (!form.itemId)                          e.itemId     = 'اختر الخامة';
    if (!form.qty      || +form.qty      <= 0) e.qty        = 'كمية صحيحة مطلوبة';
    if (!form.unitCost || +form.unitCost <= 0) e.unitCost   = 'سعر صحيح مطلوب';
    if (form.paymentType === 'cash') {
      if (!form.vaultBranchId) {
        e.vaultBranchId = 'اختر الخزنة التي ستُدفع منها';
      } else {
        const total    = +form.qty * +form.unitCost;
        const vBalance = branchVaultBalances?.[form.vaultBranchId]?.balance ?? 0;
        if (total > vBalance) {
          e.vaultBranchId = `رصيد الخزنة غير كافٍ — المتاح: ${vBalance.toLocaleString('ar-EG', { minimumFractionDigits: 2 })} ج.م`;
        }
      }
    }
    setErrs(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const sup  = suppliers.find(s => s.id === form.supplierId);
    const item = items.find(i => i.id === form.itemId);
    const total = +form.qty * +form.unitCost;
    const entry = {
      ...form,
      id:           editId || genId(inbound, 'IN'),
      qty:          +form.qty,
      unitCost:     +form.unitCost,
      total,
      supplierName: sup?.name  || '',
      itemName:     item?.name || '',
      uom:          item?.uom  || '',
    };

    // ── تحديث سعر الخامة في دليل الأصناف والوصفات ─────────────
    const newCost = +form.unitCost;
    const oldCost = item?.cost || 0;
    const costChanged = newCost > 0 && newCost !== oldCost;

    if (costChanged) {
      // تحديث دليل الأصناف
      setItems(prev => prev.map(i =>
        i.id === form.itemId ? { ...i, cost: newCost } : i
      ));
      // تحديث تكلفة المادة داخل الوصفات
      setRecipes(prev => prev.map(recipe => {
        const hasIngredient = recipe.ingredients?.some(ing => ing.itemId === form.itemId);
        if (!hasIngredient) return recipe;
        const updatedIngredients = recipe.ingredients.map(ing =>
          ing.itemId === form.itemId ? { ...ing, cost: newCost } : ing
        );
        return { ...recipe, ingredients: updatedIngredients };
      }));
    }
    // ────────────────────────────────────────────────────────────

    if (editId) {
      setInbound(prev => prev.map(r => r.id === editId ? entry : r));
      addLog?.({ userName: currentUser, action: 'update', module: 'warehouse', recordId: entry.id, description: `تعديل استلام: ${entry.itemName} × ${entry.qty}${costChanged ? ` — تحديث سعر ${item?.name}: ${oldCost} ← ${newCost}` : ''}` });
    } else {
      setInbound(prev => [...prev, entry]);
      // ── تسجيل تلقائي في حساب المورد ──────────────────────────
      const isCash   = form.paymentType === 'cash';
      const srEntry = {
        id:          'SR-' + entry.id,
        supplierId:  form.supplierId,
        date:        form.date,
        invoiceNo:   form.invoiceNo || entry.id,
        amount:      total,
        paymentType: form.paymentType,
        paidStatus:  isCash ? 'paid' : 'unpaid',
        notes:       isCash
          ? `شراء كاش — ${entry.itemName} × ${entry.qty} ${entry.uom}`
          : `شراء أجل — ${entry.itemName} × ${entry.qty} ${entry.uom}`,
        source:      'inbound',
        inboundId:   entry.id,
      };
      setSupplierReceipts(prev => [...prev, srEntry]);

      // ── خصم من خزنة الفرع لو كاش ────────────────────────────
      if (isCash && form.vaultBranchId) {
        setVaultTx(prev => {
          const branchTxs = prev[form.vaultBranchId] || [];
          return {
            ...prev,
            [form.vaultBranchId]: [...branchTxs, {
              id:     'VTX-' + entry.id,
              dir:    'out',
              amount: total,
              date:   form.date,
              notes:  `دفع كاش — ${entry.itemName} × ${entry.qty} ${entry.uom} — ${entry.supplierName}`,
              ref:    entry.id,
            }],
          };
        });
      }
      // ────────────────────────────────────────────────────────────

      addLog?.({ userName: currentUser, action: 'create', module: 'warehouse', recordId: entry.id,
        description: `وارد جديد: ${entry.itemName} × ${entry.qty} من ${entry.supplierName} — ${isCash ? 'كاش' : 'أجل'}${costChanged ? ` — تحديث سعر: ${oldCost} ← ${newCost}` : ''}` });
    }
    setOpen(false);
  };

  const handleDelete = (r) => {
    if (!confirm(`حذف استلام "${r.itemName}"؟`)) return;
    setInbound(prev => prev.filter(x => x.id !== r.id));
    addLog?.({ userName: currentUser, action: 'delete', module: 'warehouse', recordId: r.id, description: `حذف استلام: ${r.itemName}` });
  };

  const rows = inbound.filter(r => {
    const ms = !srch  || r.itemName?.includes(srch) || r.supplierName?.includes(srch) || r.invoiceNo?.includes(srch);
    const md = !dateF || r.date === dateF;
    const mp = !supF  || r.supplierId === supF;
    return ms && md && mp;
  });

  const totQty = rows.reduce((s, r) => s + (r.qty || 0), 0);
  const totVal = rows.reduce((s, r) => s + (r.total || 0), 0);

  return (
    <div>
      <KpiRow kpis={[
        { icon: '📥', label: 'سجلات الوارد',    value: rows.length,      color: 'blue'   },
        { icon: '⚖️', label: 'إجمالي الكميات',  value: fmt(totQty, 2),   color: 'green'  },
        { icon: '💰', label: 'قيمة الوارد (ج.م)', value: fmtC(totVal), color: 'orange' },
      ]} />

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالخامة / المورد / الفاتورة..." value={srch} onChange={e => setSrch(e.target.value)} />
            </div>
            <div className="list-search" style={{ maxWidth: 180 }}><span className="list-search-icon">📅</span>
              <input className="form-input" type="date" value={dateF} onChange={e => setDateF(e.target.value)} />
            </div>
            <select className="form-select" style={{ minWidth: 160 }} value={supF} onChange={e => setSupF(e.target.value)}>
              <option value="">كل الموردين</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            {(srch || dateF || supF) && <button className="btn btn-ghost btn-sm" onClick={() => { setSrch(''); setDateF(''); setSupF(''); }}>✕ مسح</button>}
          </div>
          <div className="list-toolbar-left">
            <span style={{ color: 'var(--green)', fontWeight: 800, fontSize: 13 }}>{fmtC(totVal)}</span>
            <button className="btn-add" onClick={openAdd}>+ استلام جديد</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:900}}>
            <thead><tr>
              <th>التاريخ</th><th>المورد</th><th>رقم الفاتورة</th><th>الخامة</th>
              <th>الوحدة</th><th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>ملاحظات</th><th></th>
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={10}>
                <div className="empty-state"><div className="empty-state-icon">📥</div>
                  <div className="empty-state-title">لا توجد استلامات</div>
                  <div className="empty-state-sub">اضغط «+ استلام جديد» للبدء</div></div>
              </td></tr>}
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="td-mono">{r.date}</td>
                  <td className="td-main">{r.supplierName}</td>
                  <td className="td-mono" style={{ color: 'var(--accent)' }}>{r.invoiceNo || '—'}</td>
                  <td className="td-main">{r.itemName}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)' }}>{r.uom}</td>
                  <td className="td-mono" style={{ fontWeight: 900 }}>{fmt(r.qty, 3)}</td>
                  <td className="td-mono">{fmtC(r.unitCost)}</td>
                  <td className="td-mono" style={{ color: 'var(--green)', fontWeight: 700 }}>{fmtC(r.total)}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)', maxWidth: 110, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.notes || '—'}</td>
                  <td><div className="row-actions">
                    <button className="btn btn-sm" style={{ color:'var(--blue)' }} onClick={() => openEdit(r)}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>حذف</button>
                  </div></td>
                </tr>
              ))}
              {rows.length > 0 && <tr className="totals-row">
                <td colSpan={5} className="td-main">الإجمالي</td>
                <td className="td-mono">{fmt(totQty, 3)}</td>
                <td></td>
                <td className="td-mono" style={{ color: 'var(--green)' }}>{fmtC(totVal)}</td>
                <td colSpan={2}></td>
              </tr>}
            </tbody>
          </table>
        </div>
      </div>

      <SlidePanel open={open} onClose={() => setOpen(false)}
        title={editId ? 'تعديل استلام' : 'استلام جديد (وارد)'}
        subtitle="// تسجيل خامة واردة من مورد" icon="📥" width={500}>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <F label="التاريخ" required error={errs.date}>
            <input className={`form-input${errs.date ? ' error' : ''}`} type="date" value={form.date}
              onChange={e => { setF('date', e.target.value); setErrs(v => ({ ...v, date: '' })); }} />
          </F>
          <F label="رقم الفاتورة">
            <input className="form-input"
              value={form.invoiceNo}
              readOnly
              style={{
                fontFamily:'IBM Plex Mono', direction:'ltr', textAlign:'left',
                background:'var(--surface2)', color:'var(--text3)',
                cursor:'default', userSelect:'all',
              }} />
            <div style={{ fontSize:10, color:'var(--text3)', marginTop:3 }}>
              🔒 يُولَّد تلقائياً — لا يمكن تعديله
            </div>
          </F>
        </div>

        <F label="المورد" required error={errs.supplierId}>
          <div style={{ display:'flex', gap:6, alignItems:'center' }}>
            <select className={`form-select${errs.supplierId ? ' error' : ''}`} style={{ flex:1 }} value={form.supplierId}
              onChange={e => handleSupChange(e.target.value)}>
              <option value="">-- اختر المورد --</option>
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
            <QuickAddBtn onClick={() => setQuickAddSup(true)} label="مورد" />
          </div>
        </F>

        <F label="الخامة" required error={errs.itemId}>
          <select className={`form-select${errs.itemId ? ' error' : ''}`} value={form.itemId}
            onChange={e => handleItemChange(e.target.value)}>
            <option value="">-- اختر الخامة --</option>
            {linkedItems.map(i => <option key={i.id} value={i.id}>{i.name} — {i.uom}</option>)}
          </select>
          {form.supplierId && (
            <div style={{ fontSize: 10, color: 'var(--text3)', marginTop: 4 }}>
              {suppliers.find(s => s.id === form.supplierId)?.linkedItems?.length > 0
                ? `يعرض ${linkedItems.length} خامة مرتبطة بهذا المورد`
                : 'يعرض كل الخامات (لا توجد خامات مرتبطة محددة)'}
            </div>
          )}
        </F>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 14px' }}>
          <F label="الكمية" required error={errs.qty}>
            <input className={`form-input${errs.qty ? ' error' : ''}`} type="number" min="0.001" step="any"
              placeholder="0.000" value={form.qty}
              onChange={e => { setF('qty', e.target.value); setErrs(v => ({ ...v, qty: '' })); }} />
          </F>
          <F label="سعر الوحدة" required error={errs.unitCost}>
            <input className={`form-input${errs.unitCost ? ' error' : ''}`} type="number" min="0.01" step="any"
              placeholder="0.00" value={form.unitCost}
              onChange={e => { setF('unitCost', e.target.value); setErrs(v => ({ ...v, unitCost: '' })); }} />
          </F>
          <F label="الإجمالي">
            <input className="form-input" readOnly value={+form.qty > 0 && +form.unitCost > 0 ? fmtC(+form.qty * +form.unitCost) : '—'}
              style={{ background: 'rgba(31,212,160,0.06)', color: 'var(--green)', fontWeight: 800, cursor: 'default' }} />
          </F>
        </div>

        {/* طريقة الدفع */}
        <F label="طريقة الدفع" required>
          <div style={{ display: 'flex', gap: 8 }}>
            {[['cash','💵 كاش','green'],['credit','📋 أجل','orange']].map(([val, label, color]) => {
              const active = form.paymentType === val;
              return (
                <button key={val} type="button"
                  onClick={() => setF('paymentType', val)}
                  style={{
                    flex: 1, padding: '10px 0', borderRadius: 9, cursor: 'pointer',
                    border: `2px solid ${active ? `var(--${color})` : 'var(--border2)'}`,
                    background: active ? `rgba(${color==='green'?'31,212,160':'245,166,35'},0.1)` : 'var(--surface2)',
                    color: active ? `var(--${color})` : 'var(--text3)',
                    fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 14,
                    transition: 'all 0.15s',
                  }}>
                  {label}
                </button>
              );
            })}
          </div>
        </F>

        {/* اختيار الخزنة عند الكاش */}
        {form.paymentType === 'cash' && (
          <F label="الخزنة التي ستُدفع منها" required error={errs.vaultBranchId}>
            <select
              className={`form-select${errs.vaultBranchId ? ' error' : ''}`}
              value={form.vaultBranchId}
              onChange={e => { setF('vaultBranchId', e.target.value); setErrs(v => ({ ...v, vaultBranchId: '' })); }}>
              <option value="">-- اختر الخزنة --</option>
              {(branches || []).map(b => {
                const bal = branchVaultBalances?.[b.id]?.balance ?? 0;
                return (
                  <option key={b.id} value={b.id}>
                    {b.name} — {bal.toLocaleString('ar-EG', { minimumFractionDigits: 2 })} ج.م
                  </option>
                );
              })}
            </select>

            {/* بطاقة رصيد الخزنة المختارة */}
            {form.vaultBranchId && (() => {
              const bal   = branchVaultBalances?.[form.vaultBranchId]?.balance ?? 0;
              const total = +form.qty > 0 && +form.unitCost > 0 ? +form.qty * +form.unitCost : 0;
              const after = bal - total;
              const enough = total === 0 || after >= 0;
              return (
                <div style={{
                  marginTop: 10, padding: '12px 14px', borderRadius: 10,
                  background: enough ? 'rgba(31,212,160,0.07)' : 'rgba(240,82,82,0.08)',
                  border: `1.5px solid ${enough ? 'rgba(31,212,160,0.35)' : 'rgba(240,82,82,0.4)'}`,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text2)' }}>
                      🏦 {(branches || []).find(b => b.id === form.vaultBranchId)?.name}
                    </span>
                    <span style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'IBM Plex Mono' }}>
                      الرصيد الحالي
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
                    {[
                      ['الرصيد المتاح', bal, bal >= 0 ? 'var(--green)' : 'var(--red)'],
                      ['قيمة العملية', total > 0 ? -total : null, 'var(--orange)'],
                      ['الرصيد بعد الدفع', total > 0 ? after : null, after >= 0 ? 'var(--green)' : 'var(--red)'],
                    ].map(([lbl, val, clr]) => (
                      <div key={lbl} style={{ background: 'var(--surface)', borderRadius: 8, padding: '8px 4px', border: '1px solid var(--border)' }}>
                        <div style={{ fontSize: 9, color: 'var(--text3)', fontWeight: 700, marginBottom: 4 }}>{lbl}</div>
                        <div style={{ fontSize: 13, fontWeight: 900, fontFamily: 'IBM Plex Mono', color: clr }}>
                          {val !== null ? val.toLocaleString('ar-EG', { minimumFractionDigits: 2 }) : '—'}
                        </div>
                      </div>
                    ))}
                  </div>
                  {!enough && total > 0 && (
                    <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--red)', fontSize: 12, fontWeight: 800 }}>
                      🚫 رصيد الخزنة غير كافٍ — لا يمكن إتمام العملية
                    </div>
                  )}
                </div>
              );
            })()}
          </F>
        )}

        {/* تنبيه رصيد المورد عند الأجل */}
        {form.paymentType === 'credit' && form.supplierId && (() => {
          const supRecs  = supplierReceipts.filter(r => r.supplierId === form.supplierId);
          const totalDue = supRecs.reduce((s,r) => s + (r.paidStatus==='unpaid' ? r.amount : 0), 0);
          return (
            <div style={{ padding: '11px 14px', borderRadius: 9, background: 'rgba(245,166,35,0.08)', border: '1px solid rgba(245,166,35,0.3)', display: 'flex', gap: 10, alignItems: 'flex-start' }}>
              <span style={{ fontSize: 18, flexShrink: 0 }}>⚠️</span>
              <div>
                <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--accent)' }}>الرصيد الحالي لهذا المورد قبل العملية</div>
                <div style={{ fontSize: 13, fontWeight: 900, fontFamily: 'IBM Plex Mono', color: totalDue > 0 ? 'var(--red)' : 'var(--green)', marginTop: 3 }}>
                  {totalDue > 0 ? `مديونية: ${totalDue.toLocaleString('ar-EG', {minimumFractionDigits:2})} ج.م` : '✅ لا توجد مديونية'}
                </div>
                {+form.qty > 0 && +form.unitCost > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>
                    بعد هذه العملية: {(totalDue + (+form.qty * +form.unitCost)).toLocaleString('ar-EG', {minimumFractionDigits:2})} ج.م
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        <F label="ملاحظات">
          <input className="form-input" placeholder="اختياري" value={form.notes}
            onChange={e => setF('notes', e.target.value)} />
        </F>

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex: 1, background: form.paymentType==='cash' ? 'var(--green)' : 'var(--orange)', color:'#fff' }} onClick={handleSave}>
            {editId ? '💾 حفظ التعديل' : form.paymentType === 'cash' ? '💵 تسجيل — كاش' : '📋 تسجيل — أجل'}
          </button>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* ══ Quick Add: مورد جديد ══ */}
      <QuickAddModal
        open={quickAddSup}
        onClose={() => setQuickAddSup(false)}
        title="إضافة مورد جديد"
        icon="🏭"
        hint="سيتم اختيار المورد الجديد تلقائياً بعد الحفظ"
        fields={[
          { key:'name',    label:'اسم المورد',  required:true, autoFocus:true, placeholder:'مثال: شركة الأمل للتوريدات' },
          { key:'contact', label:'اسم المسؤول', placeholder:'اختياري' },
          { key:'phone',   label:'رقم الهاتف',  placeholder:'01X...' },
        ]}
        onSave={({ name, contact, phone }) => {
          const n = name.trim();
          if (!n) return false;
          const newSup = {
            id: genId(suppliers, 'SUP'),
            name: n, contact: contact||'', phone: phone||'',
            category:'متنوع', email:'', address:'', linkedItems:[],
          };
          setSuppliers(prev => [...prev, newSup]);
          setForm(f => ({ ...f, supplierId: newSup.id }));
          setErrs(v => ({ ...v, supplierId: '' }));
        }}
      />
    </div>
  );
}
function OutboundTab({ outbound, setOutbound, items, branches, inbound, balances, addLog, currentUser }) {
  const empty = () => ({
    date: new Date().toISOString().slice(0, 10),
    branchId: '', itemId: '', qty: '', unitCost: '', notes: '',
  });

  const [open,    setOpen]    = useState(false);
  const [editId,  setEditId]  = useState(null);
  const [form,    setForm]    = useState(empty);
  const [errs,    setErrs]    = useState({});
  const [srch,    setSrch]    = useState('');
  const [dateF,   setDateF]   = useState('');
  const [branchF, setBranchF] = useState('');

  const openAdd  = () => { setForm(empty()); setEditId(null); setErrs({}); setOpen(true); };
  const openEdit = (r) => { setForm({ ...r, qty: String(r.qty), unitCost: String(r.unitCost) }); setEditId(r.id); setErrs({}); setOpen(true); };

  const setF = (key, val) => setForm(f => ({ ...f, [key]: val }));

  // ── حساب رصيد أي خامة في المخزن الرئيسي ──────────────────────
  const getItemStock = useCallback((itemId) => {
    if (!itemId) return null;
    // رصيد أول المدة من balances (كل الفروع)
    let openQty = 0;
    Object.values(balances || {}).forEach(brData => {
      const b = getBalanceRows(brData).find(x => x?.itemId === itemId);
      if (b) openQty += b.openQty || 0;
    });
    const inQty  = (inbound  || []).filter(r => r.itemId === itemId).reduce((s, r) => s + (r.qty || 0), 0);
    const outQty = (outbound || []).filter(r => r.itemId === itemId).reduce((s, r) => s + (r.qty || 0), 0);
    return openQty + inQty - outQty;
  }, [inbound, outbound, balances]);

  // الرصيد الحالي للخامة المختارة
  const selectedItemStock = useMemo(() => getItemStock(form.itemId), [getItemStock, form.itemId]);

  const handleItemChange = (itemId) => {
    const item = items.find(i => i.id === itemId);
    setForm(f => ({ ...f, itemId, unitCost: item?.cost ? String(item.cost) : f.unitCost }));
    setErrs(v => ({ ...v, itemId: '', qty: '' }));
  };

  const validate = () => {
    const e = {};
    if (!form.date)                            e.date     = 'مطلوب';
    if (!form.branchId)                        e.branchId = 'اختر الفرع';
    if (!form.itemId)                          e.itemId   = 'اختر الخامة';
    if (!form.qty      || +form.qty      <= 0) e.qty      = 'كمية صحيحة مطلوبة';
    if (!form.unitCost || +form.unitCost <= 0) e.unitCost = 'سعر صحيح مطلوب';
    // التحقق من كفاية الرصيد
    if (form.itemId && +form.qty > 0) {
      const stock = getItemStock(form.itemId);
      // عند التعديل نستثني الكمية الأصلية للسجل المعدَّل
      const originalQty = editId ? (outbound.find(r => r.id === editId)?.qty || 0) : 0;
      const availableQty = (stock ?? 0) + originalQty;
      if (+form.qty > availableQty) {
        e.qty = `الكمية المطلوبة (${fmt(+form.qty, 3)}) تتجاوز الرصيد المتاح (${fmt(availableQty, 3)} ${items.find(i=>i.id===form.itemId)?.uom||''})`;
      }
    }
    setErrs(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const item   = items.find(i => i.id === form.itemId);
    const branch = branches.find(b => b.id === form.branchId);
    const entry = {
      ...form,
      id:         editId || genId(outbound, 'OUT'),
      qty:        +form.qty,
      unitCost:   +form.unitCost,
      total:      +form.qty * +form.unitCost,
      itemName:   item?.name   || '',
      uom:        item?.uom    || '',
      branchName: branch?.name || '',
      status:     editId ? (outbound.find(r=>r.id===editId)?.status || 'draft') : 'draft',
    };
    if (editId) {
      setOutbound(prev => prev.map(r => r.id === editId ? entry : r));
      addLog?.({ userName: currentUser, action: 'update', module: 'warehouse', recordId: entry.id, description: `تعديل منصرف: ${entry.itemName} × ${entry.qty}` });
    } else {
      setOutbound(prev => [...prev, entry]);
      addLog?.({ userName: currentUser, action: 'create', module: 'warehouse', recordId: entry.id, description: `صرف → ${entry.branchName}: ${entry.itemName} × ${entry.qty}` });
    }
    setOpen(false);
  };

  const handleDelete = (r) => {
    if (!confirm(`حذف منصرف "${r.itemName}"؟`)) return;
    setOutbound(prev => prev.filter(x => x.id !== r.id));
    addLog?.({ userName: currentUser, action: 'delete', module: 'warehouse', recordId: r.id, description: `حذف منصرف: ${r.itemName}` });
  };

  const rows = outbound.filter(r => {
    const ms = !srch    || r.itemName?.includes(srch) || r.branchName?.includes(srch);
    const md = !dateF   || r.date === dateF;
    const mb = !branchF || r.branchId === branchF;
    return ms && md && mb;
  });

  const totQty = rows.reduce((s, r) => s + (r.qty || 0), 0);
  const totVal = rows.reduce((s, r) => s + (r.total || 0), 0);

  return (
    <div>
      <KpiRow kpis={[
        { icon: '📤', label: 'سجلات المنصرف',      value: rows.length,   color: 'orange' },
        { icon: '⚖️', label: 'إجمالي الكميات',     value: fmt(totQty,2), color: 'blue'   },
        { icon: '💸', label: 'قيمة المنصرف (ج.م)', value: fmtC(totVal),  color: 'red'    },
      ]} />

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالخامة أو الفرع..." value={srch} onChange={e => setSrch(e.target.value)} />
            </div>
            <div className="list-search" style={{ maxWidth: 180 }}><span className="list-search-icon">📅</span>
              <input className="form-input" type="date" value={dateF} onChange={e => setDateF(e.target.value)} />
            </div>
            <select className="form-select" style={{ minWidth: 150 }} value={branchF} onChange={e => setBranchF(e.target.value)}>
              <option value="">كل الفروع</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
            {(srch || dateF || branchF) && <button className="btn btn-ghost btn-sm" onClick={() => { setSrch(''); setDateF(''); setBranchF(''); }}>✕ مسح</button>}
          </div>
          <div className="list-toolbar-left">
            <span style={{ color: 'var(--red)', fontWeight: 800, fontSize: 13 }}>{fmtC(totVal)}</span>
            <button className="btn-add" onClick={openAdd}>+ صرف جديد</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:850}}>
            <thead><tr>
              <th>التاريخ</th><th>الفرع</th><th>الخامة</th><th>الوحدة</th>
              <th>الكمية</th><th>سعر الوحدة</th><th>الإجمالي</th><th>ملاحظات</th><th></th>
            </tr></thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={9}>
                <div className="empty-state"><div className="empty-state-icon">📤</div>
                  <div className="empty-state-title">لا توجد منصرفات</div>
                  <div className="empty-state-sub">اضغط «+ صرف جديد» للبدء</div></div>
              </td></tr>}
              {rows.map(r => (
                <tr key={r.id}>
                  <td className="td-mono">{r.date}</td>
                  <td className="td-main">{r.branchName}</td>
                  <td className="td-main">{r.itemName}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)' }}>{r.uom}</td>
                  <td className="td-mono" style={{ fontWeight: 900 }}>{fmt(r.qty, 3)}</td>
                  <td className="td-mono">{fmtC(r.unitCost)}</td>
                  <td className="td-mono" style={{ color: 'var(--red)', fontWeight: 700 }}>{fmtC(r.total)}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.notes || '—'}</td>
                  <td><div className="row-actions">
                    <button className="btn btn-sm" style={{ color: 'var(--blue)' }} onClick={() => openEdit(r)}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>حذف</button>
                  </div></td>
                </tr>
              ))}
              {rows.length > 0 && <tr className="totals-row">
                <td colSpan={4} className="td-main">الإجمالي</td>
                <td className="td-mono">{fmt(totQty, 3)}</td>
                <td></td>
                <td className="td-mono" style={{ color: 'var(--red)' }}>{fmtC(totVal)}</td>
                <td colSpan={2}></td>
              </tr>}
            </tbody>
          </table>
        </div>
      </div>

      <SlidePanel open={open} onClose={() => setOpen(false)}
        title={editId ? 'تعديل منصرف' : 'صرف جديد (منصرف)'}
        subtitle="// صرف خامة من المخزن إلى فرع" icon="📤" width={480}>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <F label="التاريخ" required error={errs.date}>
            <input className={`form-input${errs.date ? ' error' : ''}`} type="date" value={form.date}
              onChange={e => { setF('date', e.target.value); setErrs(v => ({ ...v, date: '' })); }} />
          </F>
          <F label="الفرع" required error={errs.branchId}>
            <select className={`form-select${errs.branchId ? ' error' : ''}`} value={form.branchId}
              onChange={e => { setF('branchId', e.target.value); setErrs(v => ({ ...v, branchId: '' })); }}>
              <option value="">-- اختر الفرع --</option>
              {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </F>
        </div>

        <F label="الخامة" required error={errs.itemId}>
          <select className={`form-select${errs.itemId ? ' error' : ''}`} value={form.itemId}
            onChange={e => handleItemChange(e.target.value)}>
            <option value="">-- اختر الخامة --</option>
            {items.map(i => <option key={i.id} value={i.id}>{i.name} — {i.uom}</option>)}
          </select>

          {/* بطاقة رصيد الخامة */}
          {form.itemId && (() => {
            const item        = items.find(i => i.id === form.itemId);
            const stock       = selectedItemStock ?? 0;
            const reqQty      = +form.qty || 0;
            const afterQty    = stock - reqQty;
            const originalQty = editId ? (outbound.find(r => r.id === editId)?.qty || 0) : 0;
            const available   = stock + originalQty;
            const enough      = reqQty === 0 || reqQty <= available;
            return (
              <div style={{
                marginTop: 10, padding: '12px 14px', borderRadius: 10,
                background: enough ? 'rgba(31,212,160,0.07)' : 'rgba(240,82,82,0.08)',
                border: `1.5px solid ${enough ? 'rgba(31,212,160,0.35)' : 'rgba(240,82,82,0.45)'}`,
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--text2)' }}>
                    📦 {item?.name}
                  </span>
                  <span style={{ fontSize: 10, color: 'var(--text3)', fontFamily: 'IBM Plex Mono' }}>
                    الوحدة: {item?.uom}
                  </span>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, textAlign: 'center' }}>
                  {[
                    ['الرصيد المتاح', stock, stock > 0 ? 'var(--green)' : 'var(--red)'],
                    ['الكمية المطلوبة', reqQty > 0 ? -reqQty : null, 'var(--orange)'],
                    ['الرصيد بعد الصرف', reqQty > 0 ? afterQty : null, afterQty >= 0 ? 'var(--green)' : 'var(--red)'],
                  ].map(([lbl, val, clr]) => (
                    <div key={lbl} style={{ background: 'var(--surface)', borderRadius: 8, padding: '8px 4px', border: '1px solid var(--border)' }}>
                      <div style={{ fontSize: 9, color: 'var(--text3)', fontWeight: 700, marginBottom: 4 }}>{lbl}</div>
                      <div style={{ fontSize: 13, fontWeight: 900, fontFamily: 'IBM Plex Mono', color: clr }}>
                        {val !== null ? fmt(val, 3) : '—'}
                      </div>
                    </div>
                  ))}
                </div>
                {!enough && reqQty > 0 && (
                  <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--red)', fontSize: 12, fontWeight: 800 }}>
                    🚫 الكمية المطلوبة تتجاوز الرصيد — لا يمكن إتمام الصرف
                  </div>
                )}
              </div>
            );
          })()}
        </F>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 14px' }}>
          <F label="الكمية" required error={errs.qty}>
            <input className={`form-input${errs.qty ? ' error' : ''}`} type="number" min="0.001" step="any"
              placeholder="0.000" value={form.qty}
              onChange={e => { setF('qty', e.target.value); setErrs(v => ({ ...v, qty: '' })); }} />
          </F>
          <F label="سعر الوحدة" required error={errs.unitCost}>
            <input className={`form-input${errs.unitCost ? ' error' : ''}`} type="number" min="0.01" step="any"
              placeholder="0.00" value={form.unitCost}
              onChange={e => { setF('unitCost', e.target.value); setErrs(v => ({ ...v, unitCost: '' })); }} />
          </F>
          <F label="الإجمالي">
            <input className="form-input" readOnly value={+form.qty > 0 && +form.unitCost > 0 ? fmtC(+form.qty * +form.unitCost) : '—'}
              style={{ background: 'rgba(240,82,82,0.06)', color: 'var(--red)', fontWeight: 800, cursor: 'default' }} />
          </F>
        </div>

        <F label="ملاحظات">
          <input className="form-input" placeholder="اختياري" value={form.notes}
            onChange={e => setF('notes', e.target.value)} />
        </F>

        {/* تنبيه — سيصل إشعار للفرع */}
        {!editId && form.branchId && (
          <div style={{ padding: '10px 14px', borderRadius: 9, background: 'rgba(245,166,35,0.08)', border: '1px solid rgba(245,166,35,0.25)', marginBottom: 4, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
            <span style={{ fontSize: 16 }}>🔔</span>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--accent)' }}>سيصل إشعار للفرع</div>
              <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>
                ستظهر الصرفية في «استلامات الفرع» بحالة 🔔 انتظار تأكيد الفرع — بعد تأكيده يمكن الترحيل
              </div>
            </div>
          </div>
        )}

        <div className="sp-actions">
          <button className="btn btn-primary" style={{ flex: 1, background: 'var(--orange)', color: '#fff' }} onClick={handleSave}>
            {editId ? '💾 حفظ التعديل' : '📤 تسجيل الصرف'}
          </button>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// TAB 3: الموردين
// ══════════════════════════════════════════════════════════════════
function SuppliersTab({ suppliers, setSuppliers, items, addLog, currentUser }) {
  const CATS = ['لحوم','دواجن','ألبان','بقالة','خضروات','مخبوزات','مشروبات','مأكولات بحرية','متنوع'];
  const CAT_CLR = { 'لحوم':'red','دواجن':'orange','ألبان':'blue','بقالة':'purple','خضروات':'green','مخبوزات':'orange','مشروبات':'blue','مأكولات بحرية':'blue','متنوع':'gray' };

  const empty = (list) => ({ id: genId(list, 'SUP'), name: '', contact: '', phone: '', category: 'لحوم', email: '', address: '', linkedItems: [] });

  const [open,       setOpen]       = useState(false);
  const [editId,     setEditId]     = useState(null);
  const [form,       setForm]       = useState(() => empty([]));
  const [errs,       setErrs]       = useState({});
  const [srch,       setSrch]       = useState('');
  const [confirmDel, setConfirmDel] = useState(null);

  const openAdd  = () => { setForm(empty(suppliers)); setEditId(null); setErrs({}); setOpen(true); };
  const openEdit = (s) => { setForm({ ...s, linkedItems: s.linkedItems || [] }); setEditId(s.id); setErrs({}); setOpen(true); };
  const setF     = (key, val) => setForm(f => ({ ...f, [key]: val }));

  const toggleItem = (itemId) => setForm(f => ({
    ...f, linkedItems: f.linkedItems.includes(itemId)
      ? f.linkedItems.filter(x => x !== itemId)
      : [...f.linkedItems, itemId],
  }));

  const validate = () => {
    const e = {};
    if (!form.name.trim())  e.name  = 'اسم المورد مطلوب';
    if (!form.phone.trim()) e.phone = 'رقم الهاتف مطلوب';
    setErrs(e);
    return !Object.keys(e).length;
  };

  const handleSave = () => {
    if (!validate()) return;
    const entry = { ...form, linkedItems: form.linkedItems || [] };
    if (editId) {
      setSuppliers(prev => prev.map(s => s.id === editId ? entry : s));
      addLog?.({ userName: currentUser, action: 'update', module: 'warehouse', recordId: form.id, description: `تعديل مورد: ${form.name}` });
    } else {
      setSuppliers(prev => [...prev, entry]);
      addLog?.({ userName: currentUser, action: 'create', module: 'warehouse', recordId: form.id, description: `إضافة مورد: ${form.name}` });
    }
    setOpen(false);
  };

  const filtered = suppliers.filter(s => !srch || s.name.includes(srch) || s.category.includes(srch) || s.phone.includes(srch));

  return (
    <div>
      <KpiRow kpis={[
        { icon: '🏭', label: 'عدد الموردين',      value: suppliers.length,                                                    color: 'blue'   },
        { icon: '🔗', label: 'موردون مربوطون',    value: suppliers.filter(s => (s.linkedItems||[]).length > 0).length,        color: 'green'  },
        { icon: '📦', label: 'خامات مشمولة',      value: [...new Set(suppliers.flatMap(s => s.linkedItems||[]))].length,      color: 'orange' },
      ]} />

      <div className="card">
        <div className="list-toolbar">
          <div className="list-toolbar-right">
            <div className="list-search"><span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث باسم المورد أو الفئة..." value={srch} onChange={e => setSrch(e.target.value)} />
            </div>
          </div>
          <div className="list-toolbar-left">
            <button className="btn-add" onClick={openAdd}>+ مورد جديد</button>
          </div>
        </div>

        <div className="table-wrap">
          <table style={{minWidth:780}}>
            <thead><tr>
              <th>المورد</th><th>الفئة</th><th>جهة التواصل</th><th>الهاتف</th><th>البريد</th><th>الخامات المرتبطة</th><th></th>
            </tr></thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={7}>
                <div className="empty-state"><div className="empty-state-icon">🏭</div>
                  <div className="empty-state-title">لا يوجد موردون</div></div>
              </td></tr>}
              {filtered.map(s => (
                <tr key={s.id}>
                  <td className="td-main">{s.name}</td>
                  <td><Badge text={s.category} color={CAT_CLR[s.category] || 'blue'} /></td>
                  <td style={{ fontSize: 12, color: 'var(--text2)' }}>{s.contact || '—'}</td>
                  <td className="td-mono">{s.phone}</td>
                  <td style={{ fontSize: 11, color: 'var(--text3)' }}>{s.email || '—'}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {(s.linkedItems||[]).length === 0
                        ? <span style={{ fontSize: 11, color: 'var(--text3)' }}>كل الخامات</span>
                        : (s.linkedItems||[]).map(iid => {
                            const item = items.find(i => i.id === iid);
                            return item ? <Badge key={iid} text={item.name} color="blue" /> : null;
                          })}
                    </div>
                  </td>
                  <td><div className="row-actions">
                    <button className="btn btn-sm" style={{ color: 'var(--blue)' }} onClick={() => openEdit(s)}>تعديل</button>
                    <button className="btn btn-danger btn-sm" onClick={() => setConfirmDel(s.id)}>حذف</button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SlidePanel مورد */}
      <SlidePanel open={open} onClose={() => setOpen(false)}
        title={editId ? 'تعديل مورد' : 'مورد جديد'}
        subtitle="// بيانات المورد + الخامات المرتبطة" icon="🏭" width={540}>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 16px' }}>
          <F label="اسم المورد" required error={errs.name} span={2}>
            <input className={`form-input${errs.name ? ' error' : ''}`} placeholder="اسم الشركة / المورد"
              value={form.name} onChange={e => { setF('name', e.target.value); setErrs(v => ({ ...v, name: '' })); }} />
          </F>
          <F label="الفئة">
            <select className="form-select" value={form.category} onChange={e => setF('category', e.target.value)}>
              {CATS.map(c => <option key={c}>{c}</option>)}
            </select>
          </F>
          <F label="رقم الهاتف" required error={errs.phone}>
            <input className={`form-input${errs.phone ? ' error' : ''}`} placeholder="01XXXXXXXXX"
              value={form.phone} onChange={e => { setF('phone', e.target.value); setErrs(v => ({ ...v, phone: '' })); }}
              style={{ direction: 'ltr', textAlign: 'left' }} />
          </F>
          <F label="جهة التواصل">
            <input className="form-input" placeholder="اسم المسؤول" value={form.contact}
              onChange={e => setF('contact', e.target.value)} />
          </F>
          <F label="البريد الإلكتروني">
            <input className="form-input" type="email" placeholder="example@mail.com"
              value={form.email} onChange={e => setF('email', e.target.value)}
              style={{ direction: 'ltr', textAlign: 'left' }} />
          </F>
          <F label="العنوان" span={2}>
            <input className="form-input" placeholder="العنوان التفصيلي" value={form.address}
              onChange={e => setF('address', e.target.value)} />
          </F>
        </div>

        <div className="sp-section-title" style={{ marginTop: 8 }}>🔗 الخامات المرتبطة بهذا المورد</div>
        <p style={{ fontSize: 11, color: 'var(--text3)', margin: '0 0 10px' }}>
          الخامات المحددة تظهر تلقائياً عند اختيار هذا المورد في الوارد.
          إذا لم تحدد أي خامة تظهر كل الخامات.
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, maxHeight: 220, overflowY: 'auto', padding: '4px 2px' }}>
          {items.map(item => {
            const checked = (form.linkedItems||[]).includes(item.id);
            return (
              <div key={item.id} onClick={() => toggleItem(item.id)} style={{
                display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer',
                padding: '8px 10px', borderRadius: 8,
                background: checked ? 'rgba(91,164,245,0.1)' : 'var(--surface2)',
                border: `1px solid ${checked ? 'rgba(91,164,245,0.4)' : 'var(--border)'}`,
                transition: 'all 0.14s',
              }}>
                <div style={{
                  width: 16, height: 16, borderRadius: 4, flexShrink: 0,
                  border: `2px solid ${checked ? 'var(--blue)' : 'var(--border2)'}`,
                  background: checked ? 'var(--blue)' : 'transparent',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  {checked && <span style={{ color: '#fff', fontSize: 10, fontWeight: 900, lineHeight: 1 }}>✓</span>}
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: checked ? 700 : 400, color: checked ? 'var(--text)' : 'var(--text2)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.name}</div>
                  <div style={{ fontSize: 10, color: 'var(--text3)' }}>{item.uom} · {fmtC(item.cost)}</div>
                </div>
              </div>
            );
          })}
        </div>
        {(form.linkedItems||[]).length > 0 && (
          <div style={{ marginTop: 8, padding: '5px 12px', borderRadius: 8, background: 'rgba(91,164,245,0.08)', fontSize: 11, color: 'var(--blue)', fontWeight: 700 }}>
            ✓ {form.linkedItems.length} خامة محددة
          </div>
        )}

        <div className="sp-actions" style={{ marginTop: 16 }}>
          <button className="btn btn-primary" style={{ flex: 1 }} onClick={handleSave}>
            {editId ? '💾 حفظ التعديل' : '✅ إضافة المورد'}
          </button>
          <button className="btn btn-ghost" onClick={() => setOpen(false)}>إلغاء</button>
        </div>
      </SlidePanel>

      {/* حوار تأكيد الحذف */}
      {confirmDel && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999 }}>
          <div style={{ background: 'var(--surface)', borderRadius: 14, padding: '28px 32px', maxWidth: 360, width: '90%', textAlign: 'center', border: '1px solid rgba(240,82,82,0.3)' }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>🗑️</div>
            <div style={{ fontWeight: 900, fontSize: 15, marginBottom: 6 }}>حذف المورد؟</div>
            <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 20 }}>لا يمكن التراجع عن هذا الإجراء</div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
              <button onClick={() => { setSuppliers(prev => prev.filter(s => s.id !== confirmDel)); addLog?.({ userName: currentUser, action: 'delete', module: 'warehouse', recordId: confirmDel, description: 'حذف مورد' }); setConfirmDel(null); }}
                style={{ padding: '8px 24px', borderRadius: 8, border: 'none', background: 'var(--red)', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13, cursor: 'pointer' }}>حذف</button>
              <button onClick={() => setConfirmDel(null)}
                style={{ padding: '8px 22px', borderRadius: 8, border: '1px solid var(--border2)', background: 'var(--surface2)', color: 'var(--text2)', fontFamily: 'Cairo,sans-serif', fontSize: 13, cursor: 'pointer' }}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ══════════════════════════════════════════════════════════════════
// TAB 5: الجرد
// ══════════════════════════════════════════════════════════════════
function InventoryTab({ items, inbound, outbound, inventory, setInventory, balances, addLog, currentUser, onSaved }) {
  const [editMap, setEditMap] = useState({});
  const [saved,   setSaved]   = useState(false);
  const saveTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(saveTimerRef.current), []);

  const stockMap = useMemo(() => {
    const m = {};
    items.forEach(item => {
      let openQty = 0;
      Object.values(balances || {}).forEach(brData => {
        const b = getBalanceRows(brData).find(x => x?.itemId === item.id);
        if (b) openQty += b.openQty || 0;
      });
      const inQty  = (inbound  || []).filter(r => r.itemId === item.id).reduce((s, r) => s + r.qty, 0);
      const outQty = (outbound || []).filter(r => r.itemId === item.id).reduce((s, r) => s + r.qty, 0);
      const theoQty = openQty + inQty - outQty;
      const savedRec = (inventory || []).find(x => x.itemId === item.id);
      m[item.id] = { theoQty, savedQty: savedRec?.actualQty ?? null, unitCost: item.cost };
    });
    return m;
  }, [items, inbound, outbound, inventory, balances]);

  const getVal = (itemId) =>
    editMap[itemId] !== undefined
      ? editMap[itemId]
      : stockMap[itemId]?.savedQty !== null ? String(stockMap[itemId].savedQty) : '';

  const handleSaveAll = () => {
    const today = new Date().toISOString().slice(0, 10);
    const newEntries = items.map(item => {
      const raw = getVal(item.id);
      return {
        itemId:    item.id,
        actualQty: raw !== '' && !isNaN(+raw) ? +raw : (stockMap[item.id]?.savedQty ?? 0),
        unitCost:  item.cost,
        date:      today,
      };
    });
    setInventory(newEntries);
    setEditMap({});
    setSaved(true);
    addLog?.({ userName: currentUser, action: 'finance', module: 'warehouse', recordId: 'INV-MAIN', description: 'جرد المخزن الرئيسي' });
    clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      setSaved(false);
      onSaved?.();
    }, 1200);
  };

  const shortItems = items.filter(item => {
    const raw = getVal(item.id);
    if (raw === '') return false;
    return +raw - stockMap[item.id].theoQty < -0.001;
  });

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18, flexWrap: 'wrap' }}>
        <div style={{ flex: 1 }} />
        {saved && (
          <div style={{ padding: '5px 14px', borderRadius: 8, background: 'rgba(31,212,160,0.12)', color: 'var(--green)', fontWeight: 700, fontSize: 12 }}>
            ✅ تم حفظ الجرد — جاري الانتقال لتقرير المخزون...
          </div>
        )}
        {shortItems.length > 0 && (
          <div style={{ padding: '5px 14px', borderRadius: 8, background: 'rgba(240,82,82,0.1)', color: 'var(--red)', fontWeight: 700, fontSize: 12 }}>
            ⚠️ {shortItems.length} بند عجز
          </div>
        )}
        <button onClick={handleSaveAll}
          style={{ padding: '9px 24px', borderRadius: 9, border: 'none', background: 'linear-gradient(135deg,var(--accent),var(--accent2))', color: '#fff', fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13, cursor: 'pointer', boxShadow: '0 2px 10px rgba(245,166,35,0.25)' }}>
          💾 حفظ الجرد
        </button>
      </div>

      <div className="card">
        <div style={{ fontSize: 12, color: 'var(--text3)', marginBottom: 14, padding: '8px 12px', background: 'var(--surface2)', borderRadius: 8 }}>
          💡 أدخل الكمية الفعلية الموجودة في المخزن — النظام يحسب العجز أو الزيادة تلقائياً بالمقارنة مع الرصيد النظري
        </div>
        <div className="table-wrap">
          <table style={{ minWidth: 750 }}>
            <thead><tr>
              <th>الخامة</th><th>الوحدة</th><th>الرصيد النظري</th>
              <th style={{ minWidth: 160 }}>الكمية الفعلية (الجرد)</th>
              <th>الفرق</th><th>القيمة المفقودة</th><th>الحالة</th>
            </tr></thead>
            <tbody>
              {items.map(item => {
                const s      = stockMap[item.id];
                const rawVal = getVal(item.id);
                const actual = rawVal !== '' ? +rawVal : null;
                const diff   = actual !== null ? actual - s.theoQty : null;
                const diffVal = diff !== null ? Math.abs(diff) * s.unitCost : null;
                const isShort = diff !== null && diff < -0.001;
                const isOver  = diff !== null && diff > 0.001;
                return (
                  <tr key={item.id} style={{ background: isShort ? 'rgba(240,82,82,0.04)' : isOver ? 'rgba(31,212,160,0.04)' : 'transparent' }}>
                    <td className="td-main">{item.name}</td>
                    <td style={{ fontSize: 11, color: 'var(--text3)', textAlign: 'center' }}>{item.uom}</td>
                    <td className="td-mono" style={{ fontWeight: 900, textAlign: 'center' }}>{fmt(s.theoQty, 3)}</td>
                    <td>
                      <input type="number" min="0" step="any" placeholder="أدخل الكمية الفعلية"
                        value={rawVal}
                        onChange={e => setEditMap(prev => ({ ...prev, [item.id]: e.target.value }))}
                        style={{ width: '100%', padding: '6px 10px', borderRadius: 7, border: `1.5px solid ${isShort ? 'var(--red)' : isOver ? 'var(--green)' : 'var(--border2)'}`, background: 'var(--surface2)', color: 'var(--text)', fontFamily: 'IBM Plex Mono,monospace', fontWeight: 700, fontSize: 13, textAlign: 'center', outline: 'none' }} />
                    </td>
                    <td className="td-mono" style={{ fontWeight: 900, textAlign: 'center', color: isShort ? 'var(--red)' : isOver ? 'var(--green)' : 'var(--text3)' }}>
                      {diff !== null ? (diff > 0 ? '+' : '') + fmt(diff, 3) : '—'}
                    </td>
                    <td className="td-mono" style={{ textAlign: 'center', color: isShort ? 'var(--red)' : isOver ? 'var(--green)' : 'var(--text3)', fontSize: 12 }}>
                      {diffVal !== null && Math.abs(diff) > 0.001 ? fmtC(diffVal) : '—'}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      {diff === null
                        ? <Badge text="لم يُدخل" color="gray" />
                        : isShort ? <Badge text={`عجز ${fmt(Math.abs(diff),3)} ${item.uom}`} color="red" />
                        : isOver  ? <Badge text={`زيادة ${fmt(diff,3)} ${item.uom}`}          color="green" />
                        : <Badge text="✓ مطابق" color="blue" />}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// TAB 4: تقرير المخزون الشهري
// ══════════════════════════════════════════════════════════════════
const MONTH_NAMES_AR = ['يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];

function StockReportTab({ items, inbound, outbound, inventory, setInventory, balances, setBalances, periods, setPeriods, addLog, currentUser }) {
  const now   = new Date();
  const [selYear,  setSelYear]  = useState(now.getFullYear());
  const [selMonth, setSelMonth] = useState(now.getMonth() + 1);
  const [confirmPost, setConfirmPost] = useState(false);
  const [successMsg,  setSuccessMsg]  = useState('');
  const msgTimerRef = useRef(null);
  useEffect(() => () => clearTimeout(msgTimerRef.current), []);

  const showMsg = useCallback((msg) => {
    setSuccessMsg(msg);
    clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setSuccessMsg(''), 3500);
  }, []);

  // توليد قائمة السنوات (±2 من الحالية)
  const years = Array.from({ length: 5 }, (_, i) => now.getFullYear() - 2 + i);

  // مفتاح الشهر المحدد
  const monthKey = `${selYear}-${String(selMonth).padStart(2,'0')}`;
  const monthName = `${MONTH_NAMES_AR[selMonth-1]} ${selYear}`;

  // ── هل الشهر مقفول (snapshot محفوظ)؟ ──────────────────────────
  const snapshot = useMemo(() =>
    (periods || []).find(p => p.monthKey === monthKey),
    [periods, monthKey]
  );
  const isLocked = !!snapshot;

  // ── رصيد أول المدة للشهر المحدد ───────────────────────────────
  // يأتي من snapshot الشهر السابق أو من balances
  const openingMap = useMemo(() => {
    const prevKey = (() => {
      let y = selYear, m = selMonth - 1;
      if (m < 1) { m = 12; y--; }
      return `${y}-${String(m).padStart(2,'0')}`;
    })();
    const prevSnap = (periods || []).find(p => p.monthKey === prevKey);
    if (prevSnap) {
      // رصيد إغلاق الشهر السابق = رصيد أول المدة للشهر الحالي
      const m = {};
      (prevSnap.closingRows || []).forEach(r => { m[r.itemId] = r.closingQty; });
      return m;
    }
    // fallback: balances
    const m = {};
    Object.values(balances || {}).forEach(brData => {
      getBalanceRows(brData).forEach(b => {
        if (b?.itemId) m[b.itemId] = (m[b.itemId] || 0) + (b.openQty || 0);
      });
    });
    return m;
  }, [periods, selYear, selMonth, balances]);

  // ── حساب الوارد والمنصرف خلال الشهر ──────────────────────────
  const monthStart = `${monthKey}-01`;
  const monthEnd   = `${monthKey}-${String(new Date(selYear, selMonth, 0).getDate()).padStart(2,'0')}`;

  const monthRows = useMemo(() => {
    return items.map(item => {
      const openQty = openingMap[item.id] || 0;

      const inQty = inbound
        .filter(r => r.itemId === item.id && r.date >= monthStart && r.date <= monthEnd)
        .reduce((s, r) => s + (r.qty || 0), 0);
      const inVal = inbound
        .filter(r => r.itemId === item.id && r.date >= monthStart && r.date <= monthEnd)
        .reduce((s, r) => s + (r.total || 0), 0);

      const outQty = outbound
        .filter(r => r.itemId === item.id && r.date >= monthStart && r.date <= monthEnd)
        .reduce((s, r) => s + (r.qty || 0), 0);

      const consumption = outQty;
      const bookQty = openQty + inQty - outQty;

      // الرصيد الفعلي: من snapshot لو مقفول، أو من شاشة الجرد (inventory)
      let actualQty = null;
      if (isLocked) {
        const snapRow = (snapshot.rows || []).find(r => r.itemId === item.id);
        actualQty = snapRow?.actualQty ?? null;
      } else {
        const invRec = (inventory || []).find(x => x.itemId === item.id);
        actualQty = invRec?.actualQty ?? null;
      }

      const diff     = actualQty !== null ? actualQty - bookQty : null;
      const unitCost = item.cost || 0;

      return { ...item, openQty, inQty, inVal, outQty, consumption, bookQty, actualQty, diff, unitCost };
    });
  }, [items, openingMap, inbound, outbound, monthStart, monthEnd, isLocked, snapshot, inventory]);

  // ── إجماليات ──────────────────────────────────────────────────
  const T = useMemo(() => monthRows.reduce((acc, r) => ({
    openQty:     acc.openQty     + r.openQty,
    inQty:       acc.inQty       + r.inQty,
    inVal:       acc.inVal       + r.inVal,
    outQty:      acc.outQty      + r.outQty,
    bookQty:     acc.bookQty     + r.bookQty,
    actualQty:   acc.actualQty   + (r.actualQty ?? 0),
    shortVal:    acc.shortVal    + (r.diff !== null && r.diff < 0 ? Math.abs(r.diff) * r.unitCost : 0),
  }), { openQty:0, inQty:0, inVal:0, outQty:0, bookQty:0, actualQty:0, shortVal:0 }), [monthRows]);

  const shortCount = monthRows.filter(r => r.diff !== null && r.diff < -0.001).length;
  const overCount  = monthRows.filter(r => r.diff !== null && r.diff > 0.001).length;
  const missingActual = monthRows.filter(r => r.actualQty === null).length;

  // ── الترحيل النهائي ───────────────────────────────────────────
  const handleFinalPost = () => {
    if (missingActual > 0) {
      showMsg(`❌ يوجد ${missingActual} صنف بدون رصيد فعلي — أدخل جميع الكميات أولاً`);
      setConfirmPost(false);
      return;
    }

    const closingRows = monthRows.map(r => ({
      itemId:     r.id,
      itemName:   r.name,
      uom:        r.uom,
      openQty:    r.openQty,
      inQty:      r.inQty,
      outQty:     r.outQty,
      bookQty:    r.bookQty,
      actualQty:  r.actualQty,
      diff:       r.diff,
      unitCost:   r.unitCost,
      closingQty: r.actualQty,
    }));

    const newSnapshot = {
      monthKey,
      monthName,
      postedAt: new Date().toISOString(),
      postedBy: currentUser,
      rows: monthRows.map(r => ({ itemId: r.id, actualQty: r.actualQty })),
      closingRows,
    };

    setPeriods(prev => [...(prev || []).filter(p => p.monthKey !== monthKey), newSnapshot]);

    // ترحيل رصيد الإغلاق كـ balances للشهر التالي
    const nextOpeningRows = closingRows.map(r => ({
      itemId:    r.itemId,
      openQty:   r.closingQty,
      openValue: r.closingQty * r.unitCost,
    }));
    setBalances(prev => ({ ...prev, _monthly: nextOpeningRows }));

    addLog?.({ userName: currentUser, action: 'finance', module: 'warehouse',
      recordId: `SNAP-${monthKey}`,
      description: `ترحيل نهائي مخزون: ${monthName} — ${monthRows.length} صنف — عجز: ${shortCount} / زيادة: ${overCount}` });

    setConfirmPost(false);

    // ── انتقل تلقائياً للشهر التالي ──────────────────────────────
    let nextMonth = selMonth + 1, nextYear = selYear;
    if (nextMonth > 12) { nextMonth = 1; nextYear++; }
    setSelMonth(nextMonth);
    setSelYear(nextYear);

    showMsg(`✅ تم الترحيل النهائي لشهر ${monthName} — تم الانتقال لشهر ${MONTH_NAMES_AR[nextMonth-1]} ${nextYear}`);
  };

  // ── توليد PDF لشهر محدد ──────────────────────────────────────
  const printMonthPdf = (p) => {
    const rows = p.closingRows || [];
    const totIn    = rows.reduce((s,r) => s + r.inQty, 0);
    const totOut   = rows.reduce((s,r) => s + r.outQty, 0);
    const totOpen  = rows.reduce((s,r) => s + r.openQty, 0);
    const totBook  = rows.reduce((s,r) => s + r.bookQty, 0);
    const totAct   = rows.reduce((s,r) => s + (r.actualQty||0), 0);
    const totDiff  = rows.reduce((s,r) => s + (r.diff||0), 0);
    const shortVal = rows.filter(r=>r.diff<-0.001).reduce((s,r)=>s+Math.abs(r.diff)*r.unitCost,0);
    const shortCnt = rows.filter(r=>r.diff<-0.001).length;
    const overCnt  = rows.filter(r=>r.diff>0.001).length;

    const fmtN = (v, d=3) => v !== null && v !== undefined ? (+v).toFixed(d) : '—';
    const fmtMoney = (v) => v !== null && v !== undefined ? (+v).toLocaleString('ar-EG', {minimumFractionDigits:2}) : '—';
    const diffColor = (d) => d === null ? '#6b7280' : d < -0.001 ? '#dc2626' : d > 0.001 ? '#059669' : '#374151';

    const css = [
      "@import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;900&family=IBM+Plex+Mono:wght@400;700&display=swap');",
      "* { box-sizing:border-box; margin:0; padding:0; }",
      "body { font-family:'Cairo',sans-serif; background:#fff; color:#0f172a; direction:rtl; font-size:12px; }",
      ".page { padding:28px 32px; max-width:1100px; margin:0 auto; }",
      ".hdr { display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:20px; padding-bottom:16px; border-bottom:2px solid #e5e7eb; }",
      ".brand { font-family:'IBM Plex Mono',monospace; font-size:28px; font-weight:700; color:#2563eb; letter-spacing:-1px; }",
      ".brand-sub { font-size:10px; color:#6b7280; letter-spacing:0.15em; text-transform:uppercase; margin-top:2px; }",
      ".report-title { text-align:left; }",
      ".report-title h1 { font-size:18px; font-weight:900; color:#0f172a; margin-bottom:4px; }",
      ".report-title .meta { font-size:11px; color:#6b7280; }",
      ".report-title .locked { display:inline-flex; align-items:center; gap:5px; background:#f3f4f6; border:1px solid #d1d5db; border-radius:20px; padding:3px 10px; font-size:10px; color:#374151; font-weight:700; margin-top:6px; }",
      ".kpis { display:grid; grid-template-columns:repeat(5,1fr); gap:10px; margin-bottom:20px; }",
      ".kpi { background:#f8fafc; border:1px solid #e5e7eb; border-radius:10px; padding:10px 12px; text-align:center; }",
      ".kpi-val { font-family:'IBM Plex Mono',monospace; font-size:15px; font-weight:700; margin-bottom:3px; }",
      ".kpi-lbl { font-size:10px; color:#6b7280; font-weight:700; }",
      ".kpi.green .kpi-val { color:#059669; }",
      ".kpi.red .kpi-val { color:#dc2626; }",
      ".kpi.blue .kpi-val { color:#2563eb; }",
      ".kpi.purple .kpi-val { color:#7c3aed; }",
      ".kpi.orange .kpi-val { color:#d97706; }",
      "table { width:100%; border-collapse:collapse; font-size:11px; }",
      "thead tr { background:#1e3a8a; color:#fff; }",
      "thead th { padding:9px 8px; text-align:center; font-weight:700; font-size:10.5px; }",
      "thead th:first-child { text-align:right; padding-right:12px; }",
      "tbody tr:nth-child(even) { background:#f8fafc; }",
      "tbody tr:hover { background:#eff6ff; }",
      "td { padding:8px 8px; border-bottom:1px solid #e5e7eb; }",
      "td.name { font-weight:700; color:#0f172a; }",
      "td.mono { font-family:'IBM Plex Mono',monospace; font-weight:700; text-align:center; }",
      "td.green { color:#059669; } td.red { color:#dc2626; } td.blue { color:#2563eb; } td.gray { color:#9ca3af; }",
      ".tfoot-row { background:#1e3a8a !important; color:#fff; font-weight:900; }",
      ".tfoot-row td { border:none; color:#fff !important; }",
      ".badge { display:inline-block; padding:2px 8px; border-radius:10px; font-size:10px; font-weight:800; }",
      ".badge.red { background:#fee2e2; color:#dc2626; }",
      ".badge.green { background:#d1fae5; color:#059669; }",
      ".badge.gray { background:#f3f4f6; color:#6b7280; }",
      ".footer { margin-top:20px; padding-top:14px; border-top:1px solid #e5e7eb; display:flex; justify-content:space-between; align-items:center; }",
      ".footer-left { font-size:10px; color:#9ca3af; }",
      ".footer-right { font-family:'IBM Plex Mono',monospace; font-size:10px; color:#6b7280; }",
      ".powered { font-size:9px; color:#d1d5db; margin-top:2px; }",
      "@media print { body { -webkit-print-color-adjust:exact; print-color-adjust:exact; } .page { padding:15px 18px; } .no-print { display:none; } }",
    ].join('\n');

    const html = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8"/>
<title>تقرير مخزون — ${p.monthName}</title>
<style>${css}</style>
</head>
<body>
<div class="page">


  <!-- زر طباعة -->
  <div class="no-print" style="text-align:left;margin-bottom:16px;">
    <button onclick="window.print()" style="padding:8px 20px;background:#2563eb;color:#fff;border:none;border-radius:8px;font-family:'Cairo',sans-serif;font-size:13px;font-weight:700;cursor:pointer;">🖨️ طباعة / حفظ PDF</button>
  </div>

  <!-- Header -->
  <div class="hdr">
    <div>
      <div class="brand">O-Cash</div>
      <div class="brand-sub">Master the Menu · Control the Cash</div>
      <div style="margin-top:6px;font-size:10px;color:#9ca3af;">نظام إدارة المطاعم المتكامل</div>
    </div>
    <div class="report-title">
      <h1>📊 تقرير المخزون الشهري</h1>
      <div class="meta">شهر: <strong>${p.monthName}</strong></div>
      <div class="locked">🔒 مرحَّل بتاريخ ${new Date(p.postedAt).toLocaleDateString('ar-EG')} بواسطة ${p.postedBy}</div>
    </div>
  </div>

  <!-- KPIs -->
  <div class="kpis">
    <div class="kpi blue"><div class="kpi-val">${fmtN(totOpen,2)}</div><div class="kpi-lbl">📦 رصيد أول المدة</div></div>
    <div class="kpi green"><div class="kpi-val">${fmtN(totIn,2)}</div><div class="kpi-lbl">📥 إجمالي الوارد</div></div>
    <div class="kpi orange"><div class="kpi-val">${fmtN(totOut,2)}</div><div class="kpi-lbl">📤 إجمالي المنصرف</div></div>
    <div class="kpi blue"><div class="kpi-val">${fmtN(totBook,2)}</div><div class="kpi-lbl">📋 الرصيد الدفتري</div></div>
    <div class="kpi purple"><div class="kpi-val">${fmtN(totAct,2)}</div><div class="kpi-lbl">✅ الرصيد الفعلي</div></div>
  </div>
  ${shortCnt > 0 || overCnt > 0 ? `
  <div style="display:flex;gap:12px;margin-bottom:16px;padding:10px 14px;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;align-items:center;">
    <span style="font-size:18px;">⚠️</span>
    <div>
      ${shortCnt > 0 ? `<span style="font-weight:800;color:#dc2626;margin-left:16px;">عجز: ${shortCnt} صنف — قيمة: ${fmtMoney(shortVal)} ج.م</span>` : ''}
      ${overCnt  > 0 ? `<span style="font-weight:800;color:#d97706;">زيادة: ${overCnt} صنف</span>` : ''}
    </div>
  </div>` : `
  <div style="margin-bottom:16px;padding:10px 14px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:10px;font-weight:800;color:#059669;font-size:12px;">
    ✅ لا يوجد عجز أو زيادة في هذا الشهر
  </div>`}

  <!-- الجدول -->
  <table>
    <thead>
      <tr>
        <th style="text-align:right;min-width:130px;">الخامة</th>
        <th>الوحدة</th>
        <th>أول المدة</th>
        <th>الوارد</th>
        <th>المنصرف</th>
        <th>الدفتري</th>
        <th>الفعلي</th>
        <th>الفرق</th>
        <th>قيمة الفرق</th>
        <th>الحالة</th>
      </tr>
    </thead>
    <tbody>
      ${rows.map((r,i) => {
        const isShort = r.diff !== null && r.diff < -0.001;
        const isOver  = r.diff !== null && r.diff > 0.001;
        const diffVal = r.diff !== null ? Math.abs(r.diff) * r.unitCost : null;
        return `
        <tr>
          <td class="name">${r.itemName}</td>
          <td class="mono gray">${r.uom}</td>
          <td class="mono blue">${fmtN(r.openQty)}</td>
          <td class="mono green">${fmtN(r.inQty)}</td>
          <td class="mono red">${fmtN(r.outQty)}</td>
          <td class="mono" style="font-weight:900;">${fmtN(r.bookQty)}</td>
          <td class="mono" style="color:#7c3aed;font-weight:900;">${fmtN(r.actualQty)}</td>
          <td class="mono" style="color:${diffColor(r.diff)};font-weight:900;">${r.diff !== null ? (r.diff > 0 ? '+' : '') + fmtN(r.diff) : '—'}</td>
          <td class="mono" style="color:${isShort ? '#dc2626' : isOver ? '#059669' : '#9ca3af'};font-size:10px;">
            ${diffVal !== null && Math.abs(r.diff) > 0.001 ? fmtMoney(diffVal) + ' ج.م' : '—'}
          </td>
          <td style="text-align:center;">
            ${r.actualQty === null
              ? '<span class="badge gray">لم يُدخل</span>'
              : isShort
              ? '<span class="badge red">عجز</span>'
              : isOver
              ? '<span class="badge green">زيادة</span>'
              : '<span class="badge green">✓ مطابق</span>'}
          </td>
        </tr>`;
      }).join('')}
      <!-- صف الإجمالي -->
      <tr class="tfoot-row">
        <td class="name" colspan="2">الإجمالي</td>
        <td class="mono" style="text-align:center;">${fmtN(totOpen,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totIn,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totOut,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totBook,2)}</td>
        <td class="mono" style="text-align:center;">${fmtN(totAct,2)}</td>
        <td class="mono" style="text-align:center;color:${totDiff < -0.001 ? '#fca5a5' : totDiff > 0.001 ? '#6ee7b7' : '#fff'};">${(totDiff > 0 ? '+' : '') + fmtN(totDiff,2)}</td>
        <td class="mono" style="text-align:center;color:#fca5a5;">${shortVal > 0 ? fmtMoney(shortVal) + ' ج.م' : '—'}</td>
        <td></td>
      </tr>
    </tbody>
  </table>

  <!-- Footer -->
  <div class="footer">
    <div class="footer-left">
      <div>تاريخ الطباعة: ${new Date().toLocaleDateString('ar-EG')} — ${new Date().toLocaleTimeString('ar-EG')}</div>
      <div class="powered">powered by Ashraf Magdy</div>
    </div>
    <div class="footer-right">O-Cash v5.0 · تقرير مخزون ${p.monthName}</div>
  </div>

</div>
</body>
</html>`;

    const w = window.open('', '_blank', 'width=1200,height=900,scrollbars=yes');
    if (!w) { alert('يرجى السماح بالنوافذ المنبثقة'); return; }
    w.document.write(html);
    w.document.close();
    setTimeout(() => w.print(), 800);
  };

  return (
    <div>
      {/* رسالة نجاح */}
      {successMsg && (
        <div style={{ padding:'10px 16px', borderRadius:9, marginBottom:14,
          background:'rgba(31,212,160,0.1)', border:'1px solid rgba(31,212,160,0.3)',
          color:'var(--green)', fontWeight:700, fontSize:13 }}>
          {successMsg}
        </div>
      )}

      {/* ── شريط اختيار الشهر ── */}
      <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:18, flexWrap:'wrap' }}>
        <span style={{ fontSize:13, fontWeight:800, color:'var(--text2)' }}>📅 الشهر:</span>
        <select className="form-select" style={{ width:130 }} value={selMonth}
          onChange={e => { setSelMonth(+e.target.value); setConfirmPost(false); }}>
          {MONTH_NAMES_AR.map((n, i) => <option key={i+1} value={i+1}>{n}</option>)}
        </select>
        <select className="form-select" style={{ width:100 }} value={selYear}
          onChange={e => { setSelYear(+e.target.value); setConfirmPost(false); }}>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>

        {/* badge حالة الشهر */}
        {isLocked ? (
          <span style={{ padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:800,
            background:'rgba(124,58,237,0.12)', color:'var(--purple)',
            border:'1px solid rgba(124,58,237,0.3)' }}>
            🔒 مرحَّل — {new Date(snapshot.postedAt).toLocaleDateString('ar-EG')} بواسطة {snapshot.postedBy}
          </span>
        ) : (
          <span style={{ padding:'4px 12px', borderRadius:20, fontSize:12, fontWeight:800,
            background:'rgba(31,212,160,0.1)', color:'var(--green)',
            border:'1px solid rgba(31,212,160,0.3)' }}>
            🟢 مفتوح
          </span>
        )}

        <div style={{ flex:1 }} />

        {/* زر الترحيل النهائي */}
        {!isLocked && (
          <button onClick={() => setConfirmPost(true)}
            style={{ padding:'9px 22px', borderRadius:9, border:'none', cursor:'pointer',
              background: missingActual > 0
                ? 'var(--surface2)'
                : 'linear-gradient(135deg,#7c3aed,#5b21b6)',
              color: missingActual > 0 ? 'var(--text3)' : '#fff',
              fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13,
              boxShadow: missingActual > 0 ? 'none' : '0 2px 12px rgba(124,58,237,0.35)',
              transition:'all 0.2s' }}>
            🔒 ترحيل نهائي
            {missingActual > 0 && <span style={{ fontSize:10, marginRight:6 }}>({missingActual} ناقص)</span>}
          </button>
        )}
      </div>

      {/* ── KPIs ── */}
      <KpiRow kpis={[
        { icon:'📦', label:'رصيد أول المدة',  value: fmt(T.openQty, 2),   color:'blue'   },
        { icon:'📥', label:'الوارد',           value: fmtC(T.inVal),       color:'green'  },
        { icon:'📤', label:'المنصرف',          value: fmt(T.outQty, 2),    color:'orange' },
        { icon:'📊', label:'الرصيد الدفتري',  value: fmt(T.bookQty, 2),   color:'blue'   },
        { icon:'⚠️', label:'عجز / زيادة',     value: `${shortCount} / ${overCount}`, color: shortCount > 0 ? 'red' : 'green' },
      ]} />

      {/* ── الجدول ── */}
      <div className="card">
        {!isLocked && (
          <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14, padding:'8px 12px',
            background:'var(--surface2)', borderRadius:8 }}>
            💡 الرصيد الفعلي يُحدَّث تلقائياً من تبويب <strong>الجرد</strong> — أدخل الكميات هناك واضغط "حفظ الجرد" وسيظهر هنا فوراً
          </div>
        )}
        <div className="table-wrap" style={{ overflowX:'auto' }}>
          <table style={{ minWidth:1050 }}>
            <thead>
              <tr>
                <th style={{ minWidth:140 }}>الخامة</th>
                <th style={{ textAlign:'center' }}>الوحدة</th>
                <th style={{ textAlign:'center', background:'rgba(91,164,245,0.08)' }}>أول المدة</th>
                <th style={{ textAlign:'center', background:'rgba(31,212,160,0.08)' }}>الوارد (كمية)</th>
                <th style={{ textAlign:'center', background:'rgba(31,212,160,0.08)' }}>الوارد (قيمة)</th>
                <th style={{ textAlign:'center', background:'rgba(240,82,82,0.08)' }}>المنصرف</th>
                <th style={{ textAlign:'center', background:'rgba(240,82,82,0.08)' }}>الاستهلاك</th>
                <th style={{ textAlign:'center', background:'rgba(245,166,35,0.08)' }}>الدفتري</th>
                <th style={{ textAlign:'center', background:'rgba(167,139,250,0.08)', minWidth:100 }}>
                  الفعلي (من الجرد)
                </th>
                <th style={{ textAlign:'center' }}>الشورت/الأوفر</th>
                <th style={{ textAlign:'center' }}>الحالة</th>
              </tr>
            </thead>
            <tbody>
              {monthRows.map(r => {
                const isShort = r.diff !== null && r.diff < -0.001;
                const isOver  = r.diff !== null && r.diff > 0.001;
                return (
                  <tr key={r.id} style={{ background: isShort ? 'rgba(240,82,82,0.04)' : isOver ? 'rgba(31,212,160,0.04)' : 'transparent' }}>
                    <td className="td-main">{r.name}</td>
                    <td style={{ textAlign:'center', fontSize:11, color:'var(--text3)' }}>{r.uom}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(91,164,245,0.04)' }}>{fmt(r.openQty,3)}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(31,212,160,0.04)', color:'var(--green)' }}>{fmt(r.inQty,3)}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(31,212,160,0.04)', color:'var(--green)', fontSize:11 }}>{fmtC(r.inVal)}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(240,82,82,0.04)', color:'var(--red)' }}>{fmt(r.outQty,3)}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(240,82,82,0.04)', color:'var(--orange)' }}>{fmt(r.consumption,3)}</td>
                    <td className="td-mono" style={{ textAlign:'center', background:'rgba(245,166,35,0.04)', fontWeight:900 }}>{fmt(r.bookQty,3)}</td>
                    <td style={{ background:'rgba(167,139,250,0.04)', textAlign:'center' }}>
                      <span className="td-mono" style={{
                        display:'block', fontWeight:900,
                        color: r.actualQty !== null ? 'var(--purple)' : 'var(--text3)',
                      }}>
                        {r.actualQty !== null ? fmt(r.actualQty, 3) : '—'}
                      </span>
                    </td>
                    <td className="td-mono" style={{ textAlign:'center', fontWeight:900,
                      color: isShort?'var(--red)':isOver?'var(--green)':'var(--text3)' }}>
                      {r.diff !== null ? (r.diff > 0 ? '+' : '') + fmt(r.diff,3) : '—'}
                    </td>
                    <td style={{ textAlign:'center' }}>
                      {r.actualQty === null
                        ? <Badge text="لم يُدخل" color="gray" />
                        : isShort ? <Badge text={`عجز`}   color="red"   />
                        : isOver  ? <Badge text={`زيادة`} color="green" />
                        : <Badge text="✓ مطابق" color="blue" />}
                    </td>
                  </tr>
                );
              })}
              {/* صف الإجمالي */}
              <tr className="totals-row">
                <td colSpan={2} className="td-main">الإجمالي</td>
                <td className="td-mono" style={{ textAlign:'center' }}>{fmt(T.openQty,2)}</td>
                <td className="td-mono" style={{ textAlign:'center', color:'var(--green)' }}>{fmt(T.inQty,2)}</td>
                <td className="td-mono" style={{ textAlign:'center', color:'var(--green)' }}>{fmtC(T.inVal)}</td>
                <td className="td-mono" style={{ textAlign:'center', color:'var(--red)' }}>{fmt(T.outQty,2)}</td>
                <td className="td-mono" style={{ textAlign:'center', color:'var(--orange)' }}>{fmt(T.outQty,2)}</td>
                <td className="td-mono" style={{ textAlign:'center', fontWeight:900 }}>{fmt(T.bookQty,2)}</td>
                <td className="td-mono" style={{ textAlign:'center', color:'var(--purple)', fontWeight:900 }}>{fmt(T.actualQty,2)}</td>
                <td colSpan={2} className="td-mono" style={{ textAlign:'center', color:'var(--red)' }}>
                  {T.shortVal > 0 ? `خسارة عجز: ${fmtC(T.shortVal)}` : '✅ لا خسائر'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* ── أرشيف الأشهر المقفولة ── */}
      {(periods||[]).filter(p=>p.monthKey).length > 0 && (
        <div className="card" style={{ marginTop:16 }}>
          <div style={{ fontSize:14, fontWeight:800, marginBottom:12 }}>📁 أرشيف الأشهر المرحَّلة</div>
          <div className="table-wrap">
            <table style={{ minWidth:600 }}>
              <thead><tr>
                <th>الشهر</th>
                <th style={{ textAlign:'center' }}>الوارد</th>
                <th style={{ textAlign:'center' }}>المنصرف</th>
                <th style={{ textAlign:'center' }}>رصيد الإغلاق</th>
                <th style={{ textAlign:'center' }}>عجز</th>
                <th>تاريخ الترحيل</th>
                <th>بواسطة</th>
                <th style={{ textAlign:'center' }}>تقرير</th>
              </tr></thead>
              <tbody>
                {[...(periods||[])].filter(p=>p.monthKey)
                  .sort((a,b)=>b.monthKey.localeCompare(a.monthKey))
                  .map((p,i) => {
                    const totIn    = (p.closingRows||[]).reduce((s,r)=>s+r.inQty,0);
                    const totOut   = (p.closingRows||[]).reduce((s,r)=>s+r.outQty,0);
                    const totClose = (p.closingRows||[]).reduce((s,r)=>s+r.closingQty,0);
                    const totShort = (p.closingRows||[]).filter(r=>r.diff<-0.001).length;
                    const isActive = p.monthKey === monthKey;
                    return (
                      <tr key={p.monthKey} style={{
                        background: isActive ? 'rgba(124,58,237,0.06)' : i%2===0 ? 'transparent' : 'var(--surface2)',
                        cursor:'pointer',
                      }} onClick={() => {
                        const [y,m] = p.monthKey.split('-');
                        setSelYear(+y); setSelMonth(+m);
                      }}>
                        <td className="td-main">
                          {p.monthName}
                          {isActive && <span style={{ marginRight:6, fontSize:10, color:'var(--purple)', fontWeight:700 }}>← الحالي</span>}
                        </td>
                        <td className="td-mono" style={{ textAlign:'center', color:'var(--green)' }}>{fmt(totIn,2)}</td>
                        <td className="td-mono" style={{ textAlign:'center', color:'var(--red)' }}>{fmt(totOut,2)}</td>
                        <td className="td-mono" style={{ textAlign:'center', fontWeight:900 }}>{fmt(totClose,2)}</td>
                        <td style={{ textAlign:'center' }}>
                          {totShort > 0
                            ? <Badge text={`${totShort} بند`} color="red" />
                            : <Badge text="لا عجز" color="green" />}
                        </td>
                        <td style={{ fontSize:11, color:'var(--text3)', fontFamily:'IBM Plex Mono' }}>
                          {new Date(p.postedAt).toLocaleDateString('ar-EG')}
                        </td>
                        <td style={{ fontSize:12 }}>{p.postedBy}</td>
                        <td onClick={e => e.stopPropagation()}>
                          <button
                            onClick={() => printMonthPdf(p)}
                            style={{
                              padding:'4px 12px', borderRadius:7, border:'none',
                              background:'linear-gradient(135deg,#dc2626,#b91c1c)',
                              color:'#fff', fontFamily:'Cairo,sans-serif',
                              fontWeight:800, fontSize:11, cursor:'pointer',
                              display:'flex', alignItems:'center', gap:4,
                              boxShadow:'0 2px 8px rgba(220,38,38,0.3)',
                              whiteSpace:'nowrap',
                            }}>
                            🖨️ PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══ تأكيد الترحيل النهائي ══ */}
      {confirmPost && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.6)', display:'flex',
          alignItems:'center', justifyContent:'center', zIndex:9999, padding:20 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:460, width:'92%', border:'2px solid rgba(124,58,237,0.4)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:20 }}>
              <div style={{ fontSize:44, marginBottom:10 }}>🔒</div>
              <div style={{ fontSize:18, fontWeight:900, marginBottom:6 }}>ترحيل نهائي</div>
              <div style={{ fontSize:14, color:'var(--purple)', fontWeight:800 }}>{monthName}</div>
            </div>
            <div style={{ padding:'12px 16px', borderRadius:10,
              background:'rgba(240,82,82,0.07)', border:'1px solid rgba(240,82,82,0.25)',
              fontSize:13, color:'var(--text2)', marginBottom:16, lineHeight:1.8 }}>
              ⚠️ <strong>هل أنت متأكد؟</strong><br/>
              بعد الترحيل النهائي:
              <ul style={{ margin:'6px 0 0 0', paddingRight:18, fontSize:12 }}>
                <li>يتم قفل شهر {monthName} ولا يمكن تعديله</li>
                <li>يتم ترحيل رصيد الإغلاق تلقائياً كرصيد أول المدة للشهر التالي</li>
                <li>يُحفظ تقرير الجرد كـ snapshot ثابت</li>
              </ul>
            </div>
            {missingActual > 0 && (
              <div style={{ padding:'10px 14px', borderRadius:9,
                background:'rgba(240,82,82,0.1)', color:'var(--red)',
                fontWeight:800, fontSize:13, marginBottom:14 }}>
                🚫 يوجد {missingActual} صنف بدون رصيد فعلي — أكمل الإدخال أولاً
              </div>
            )}
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={handleFinalPost} disabled={missingActual > 0}
                style={{ padding:'11px 32px', borderRadius:9, border:'none', cursor: missingActual>0?'not-allowed':'pointer',
                  background: missingActual>0 ? 'var(--surface2)' : 'linear-gradient(135deg,#7c3aed,#5b21b6)',
                  color: missingActual>0 ? 'var(--text3)' : '#fff',
                  fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14,
                  boxShadow: missingActual>0 ? 'none' : '0 3px 14px rgba(124,58,237,0.4)' }}>
                ✅ نعم، رحّل الآن
              </button>
              <button onClick={() => setConfirmPost(false)}
                style={{ padding:'11px 24px', borderRadius:9, border:'1px solid var(--border2)',
                  background:'var(--surface2)', color:'var(--text2)',
                  fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════
// المكوّن الرئيسي
// ══════════════════════════════════════════════════════════════════
function WarehouseModule({
  items, setItems, suppliers, setSuppliers,
  recipes, setRecipes,
  inbound, setInbound,
  outbound, setOutbound,
  inventory, setInventory,
  balances, setBalances,
  periods, setPeriods,
  branches, addLog, currentUser,
  supplierReceipts, setSupplierReceipts,
  branchVaultBalances, vaultTx, setVaultTx,
}) {
  const TABS = [
    { id: 'inbound',   label: 'الوارد',       icon: '📥' },
    { id: 'outbound',  label: 'المنصرف',       icon: '📤' },
    { id: 'suppliers', label: 'الموردين',       icon: '🏭' },
    { id: 'report',    label: 'تقرير المخزون', icon: '📊' },
    { id: 'inventory', label: 'الجرد',          icon: '🔢' },
  ];

  const [tab, setTab] = useState('inbound');

  return (
    <div style={{ padding: '24px 28px' }}>
      <div className="page-header">
        <div>
          <div className="page-title">🏪 إدارة المخازن</div>
          <div className="page-sub">// الوارد · المنصرف · الموردين · تقارير المخزون · الجرد</div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 4, marginBottom: 22, borderBottom: '2px solid var(--border)', paddingBottom: 0 }}>
        {TABS.map(t => {
          const active = tab === t.id;
          return (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{
                padding: '9px 20px', borderRadius: '8px 8px 0 0', border: 'none',
                background: active ? 'var(--surface2)' : 'transparent',
                color: active ? 'var(--accent)' : 'var(--text3)',
                fontFamily: 'Cairo,sans-serif', fontWeight: 800, fontSize: 13, cursor: 'pointer',
                borderBottom: active ? '2px solid var(--accent)' : '2px solid transparent',
                marginBottom: -2, display: 'flex', alignItems: 'center', gap: 6,
                transition: 'all 0.15s',
              }}>
              <span>{t.icon}</span>{t.label}
            </button>
          );
        })}
      </div>

      {tab === 'inbound'   && <InboundTab   inbound={inbound} setInbound={setInbound} items={items} setItems={setItems} setRecipes={setRecipes} suppliers={suppliers} setSuppliers={setSuppliers} supplierReceipts={supplierReceipts} setSupplierReceipts={setSupplierReceipts} branches={branches} branchVaultBalances={branchVaultBalances} vaultTx={vaultTx} setVaultTx={setVaultTx} addLog={addLog} currentUser={currentUser} />}
      {tab === 'outbound'  && <OutboundTab  outbound={outbound} setOutbound={setOutbound} items={items} branches={branches} inbound={inbound} balances={balances} addLog={addLog} currentUser={currentUser} />}
      {tab === 'suppliers' && <SuppliersTab suppliers={suppliers} setSuppliers={setSuppliers} items={items} addLog={addLog} currentUser={currentUser} />}
      {tab === 'report'    && <StockReportTab items={items} inbound={inbound} outbound={outbound} inventory={inventory} setInventory={setInventory} balances={balances} setBalances={setBalances} periods={periods} setPeriods={setPeriods} addLog={addLog} currentUser={currentUser} />}
      {tab === 'inventory' && <InventoryTab  items={items} inbound={inbound} outbound={outbound} inventory={inventory} setInventory={setInventory} balances={balances} addLog={addLog} currentUser={currentUser} onSaved={() => setTab('report')} />}
    </div>
  );
}

// Wrap with ErrorBoundary
const WarehouseModuleSafe = withErrorBoundary(WarehouseModule, 'WarehouseModule');
export default WarehouseModuleSafe;

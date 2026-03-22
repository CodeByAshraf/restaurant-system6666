import { useState, useMemo } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmt, fmtC } from '../utils/helpers';
import SalesLog      from './sales/SalesLog';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';

// ══════════════════════════════════════════════════════════════════
// وحدة المبيعات — جدول ثابت بكل الأصناف، إدخال مباشر + ترحيل
// ══════════════════════════════════════════════════════════════════

function Sales({ sales, setSales, recipes, calc, branches, branchFilter, setBranchFilter, onPrint, items = [], addLog, currentUser, salesEntries = [], setSalesEntries = () => {} }) {

  const today = new Date().toISOString().slice(0, 10);

  // ── State ─────────────────────────────────────────────────────
  const [saleDate,    setSaleDate]    = useState(today);
  const [saleBranch,  setSaleBranch]  = useState(() => {
    if (branchFilter && branchFilter !== 'ALL') return branchFilter;
    return branches[0]?.id || '';
  });
  const [searchText,  setSearchText]  = useState('');
  const [postConfirm, setPostConfirm] = useState(false);
  const [postPanel,   setPostPanel]   = useState(false);
  // السجل المرحّل — فلتر من/إلى
  const [histFrom,    setHistFrom]    = useState('');
  const [histTo,      setHistTo]      = useState('');
  const [histTab,     setHistTab]     = useState('grid'); // 'grid' | 'history'
  // الفترة الزمنية لإدخال المبيعات (من/إلى)
  const [saleDateFrom, setSaleDateFrom] = useState(today);
  const [saleDateTo,   setSaleDateTo]   = useState(today);

  // ── الكميات الحالية في الجريد (recipeId → qty) ────────────────
  // يُبنى من آخر دورة غير مرحّلة للتاريخ والفرع المختار
  const currentSession = useMemo(() => {
    // آخر جلسة غير مرحّلة لنفس التاريخ والفرع
    const sessionMap = {};
    sales
      .filter(s => !s.posted && s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch)
      .forEach(s => {
        sessionMap[s.recipeId] = (sessionMap[s.recipeId] || 0) + s.qty;
      });
    return sessionMap;
  }, [sales, saleDateFrom, saleDateTo, saleBranch]);

  // ── الأصناف المعروضة (بحث) ───────────────────────────────────
  const displayedRecipes = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return recipes;
    return recipes.filter(r =>
      r.name.toLowerCase().includes(q) || r.id.toLowerCase().includes(q)
    );
  }, [recipes, searchText]);

  // ── تحديث كمية صنف في الجريد ─────────────────────────────────
  const updateQty = (recipeId, newQty) => {
    const qty = Math.max(0, +newQty || 0);
    setSales(prev => {
      // شيل الـ records الغير مرحّلة لنفس الصنف/التاريخ/الفرع
      const filtered = prev.filter(s =>
        !(s.recipeId === recipeId && !s.posted && s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch)
      );
      if (qty === 0) return filtered;
      // أضف record واحد بالكمية الجديدة
      const newId = 'S' + recipeId + saleDate.replace(/-/g,'') + saleBranch;
      return [...filtered, {
        id:       newId,
        date:     saleDateFrom,
        branchId: saleBranch,
        recipeId,
        qty,
        posted:   false,
      }];
    });
  };

  // ── المبيعات غير المرحّلة للفرع والتاريخ الحالي ──────────────
  const unpostedAll = useMemo(() =>
    sales.filter(s => !s.posted && s.branchId === saleBranch && s.date >= saleDateFrom && s.date <= saleDateTo),
    [sales, saleBranch, saleDateFrom, saleDateTo]
  );

  const totalRevenue = useMemo(() =>
    Object.entries(currentSession).reduce((sum, [rId, qty]) => {
      const r = recipes.find(rc => rc.id === rId);
      return sum + (r ? r.sellingPrice * qty : 0);
    }, 0),
    [currentSession, recipes]
  );

  const totalItems = Object.values(currentSession).reduce((s, v) => s + (v > 0 ? 1 : 0), 0);

  // ── استهلاك المواد للترحيل ────────────────────────────────────
  const postingConsumption = useMemo(() => {
    const consumption = {};
    unpostedAll.forEach(s => {
      const recipe = recipes.find(r => r.id === s.recipeId);
      if (!recipe || s.qty === 0) return;
      recipe.ingredients?.forEach(ing => {
        consumption[ing.itemId] = (consumption[ing.itemId] || 0) + ing.qty * s.qty;
      });
    });
    return Object.entries(consumption).map(([itemId, qty]) => {
      const item = items.find(i => i.id === itemId);
      return { itemId, itemName: item?.name || itemId, uom: item?.uom || '', qty };
    }).sort((a, b) => b.qty - a.qty);
  }, [unpostedAll, recipes, items]);

  const postingRecipeSummary = useMemo(() => {
    const map = {};
    unpostedAll.forEach(s => {
      if (s.qty > 0) map[s.recipeId] = (map[s.recipeId] || 0) + s.qty;
    });
    return Object.entries(map).map(([rId, qty]) => ({
      rId, qty, name: recipes.find(r => r.id === rId)?.name || rId,
    })).sort((a, b) => b.qty - a.qty);
  }, [unpostedAll, recipes]);

  const unpostedCount = unpostedAll.filter(s => s.qty > 0).length;

  // ── تنفيذ الترحيل ─────────────────────────────────────────────
  const handlePost = () => {
    if (!saleBranch) return; // لا ترحيل بدون فرع محدد
    const ids = new Set(unpostedAll.map(s => s.id));
    setSales(prev => prev.map(s => ids.has(s.id) ? { ...s, posted: true } : s));

    // ── مزامنة تلقائية مع تحليل المبيعات ────────────────────────
    const newEntries = unpostedAll
      .filter(s => s.qty > 0)
      .map(s => {
        const recipe    = recipes.find(r => r.id === s.recipeId);
        const unitPrice = recipe?.sellingPrice || 0;
        return {
          id:         'SA-' + s.id,
          date:       s.date,
          branchId:   s.branchId,
          recipeId:   s.recipeId,
          itemName:   recipe?.name || s.recipeId,
          qty:        s.qty,
          unitPrice,
          total:      s.qty * unitPrice,
          saleType:   s.saleType || 'صالة',
          notes:      'مرحّل من المبيعات',
          _fromSales: true,
        };
      });
    if (newEntries.length > 0) {
      const newIds = new Set(newEntries.map(e => e.id));
      setSalesEntries(prev => [...prev.filter(e => !newIds.has(e.id)), ...newEntries]);
    }
    // ─────────────────────────────────────────────────────────────

    addLog?.({
      userName: currentUser, action: 'finance', module: 'sales',
      recordId: `POST-${saleDate}-${saleBranch}`,
      description: `ترحيل مبيعات: ${postingRecipeSummary.length} صنف — استهلاك ${postingConsumption.length} مادة خام`,
    });
    setPostConfirm(false);
    setPostPanel(false);
  };

  // ── سجل المبيعات المرحّلة ─────────────────────────────────────
  const history = useMemo(() => {
    const rows = sales.filter(s =>
      s.posted && s.qty > 0 &&
      (branchFilter === 'ALL' || s.branchId === branchFilter) &&
      (!histFrom || s.date >= histFrom) &&
      (!histTo   || s.date <= histTo)
    );
    return rows.sort((a, b) => b.date.localeCompare(a.date));
  }, [sales, branchFilter, histFrom, histTo]);

  const histTotal = useMemo(() =>
    history.reduce((sum, s) => {
      const r = recipes.find(rc => rc.id === s.recipeId);
      return sum + (r ? r.sellingPrice * s.qty : 0);
    }, 0), [history, recipes]
  );

  // ── إجمالي الإيراد في نافذة الترحيل ─────────────────────────
  const postTotal = useMemo(() =>
    unpostedAll.reduce((sum, s) => {
      const r = recipes.find(rc => rc.id === s.recipeId);
      return sum + (r ? r.sellingPrice * s.qty : 0);
    }, 0), [unpostedAll, recipes]
  );

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">وحدة المبيعات</div>
          <div className="page-sub">// أدخل كميات البيع ثم اضغط ترحيل</div>
        </div>
        <div style={{ display:'flex', gap:8, alignItems:'center' }}>
          <button
            onClick={() => setPostPanel(true)}
            style={{
              display:'flex', alignItems:'center', gap:7,
              padding:'8px 18px', borderRadius:8, border:'none',
              fontFamily:'Cairo,sans-serif', fontSize:13, fontWeight:800, cursor:'pointer',
              background: unpostedCount > 0
                ? 'linear-gradient(135deg,#7c3aed,#5b21b6)'
                : 'var(--surface2)',
              color: unpostedCount > 0 ? '#fff' : 'var(--text3)',
              boxShadow: unpostedCount > 0 ? '0 2px 10px rgba(124,58,237,0.35)' : 'none',
            }}>
            <span style={{ fontSize:16 }}>⟳</span>
            ترحيل المبيعات
            {unpostedCount > 0 && (
              <span style={{ background:'rgba(255,255,255,0.25)', borderRadius:10, padding:'1px 8px', fontSize:11 }}>
                {unpostedCount}
              </span>
            )}
          </button>
          <PrintPdfBtn title="سجل المبيعات" reportType="sales"
          calc={calc} items={items} recipes={recipes} purchases={[]}
          sales={sales} filteredSales={history}
          waste={[]} transfers={[]} balances={{}} branches={branches} suppliers={[]} branchFilter={branchFilter} />
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* ── تبويبان ── */}
      <div className="tabs">
        <div className={`tab${histTab === 'grid' ? ' active' : ''}`} onClick={() => setHistTab('grid')}>
          📝 إدخال المبيعات
        </div>
        <div className={`tab${histTab === 'history' ? ' active' : ''}`} onClick={() => setHistTab('history')}>
          📋 السجل المرحّل
        </div>
      </div>

      {/* ════════ تبويب الإدخال ════════ */}
      {histTab === 'grid' && (
        <div className="card">
          {/* شريط التاريخ والفرع */}
          <div style={{ display:'flex', gap:10, alignItems:'center', marginBottom:16, flexWrap:'wrap' }}>
            {/* من */}
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700, whiteSpace:'nowrap' }}>📅 من</span>
              <input type="date" value={saleDateFrom}
                onChange={e => { setSaleDateFrom(e.target.value); if(e.target.value > saleDateTo) setSaleDateTo(e.target.value); }}
                className="form-input" style={{ width:155 }} />
            </div>
            {/* إلى */}
            <div style={{ display:'flex', alignItems:'center', gap:6 }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700, whiteSpace:'nowrap' }}>إلى</span>
              <input type="date" value={saleDateTo}
                onChange={e => { setSaleDateTo(e.target.value); if(e.target.value < saleDateFrom) setSaleDateFrom(e.target.value); }}
                className="form-input" style={{ width:155 }} />
            </div>
            {/* الفرع */}
            <div style={{ display:'flex', gap:8, alignItems:'center' }}>
              <span style={{ fontSize:12, color:'var(--text3)', fontWeight:700 }}>🏢 الفرع</span>
              <select value={saleBranch} onChange={e => setSaleBranch(e.target.value)}
                className="form-select" style={{ width:180 }}>
                <option value="">-- اختر الفرع --</option>
                {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
            {/* مؤشر الفترة */}
            {saleDateFrom !== saleDateTo && (
              <span style={{ fontSize:11, color:'var(--accent)', fontWeight:700, background:'rgba(124,58,237,0.08)', padding:'3px 10px', borderRadius:8, border:'1px solid rgba(124,58,237,0.2)', whiteSpace:'nowrap' }}>
                📅 {saleDateFrom} ← {saleDateTo}
              </span>
            )}

            {/* ملخص سريع */}
            <div style={{ marginRight:'auto', display:'flex', gap:16, alignItems:'center' }}>
              {totalItems > 0 && (
                <span style={{ fontSize:12, color:'var(--text3)' }}>
                  <strong style={{ color:'var(--accent)', fontFamily:'IBM Plex Mono' }}>{totalItems}</strong> صنف مُدخل
                </span>
              )}
              {totalRevenue > 0 && (
                <span style={{ fontSize:14, fontWeight:900, color:'var(--green)', fontFamily:'IBM Plex Mono' }}>
                  {fmtC(totalRevenue)}
                </span>
              )}
              {totalItems > 0 && (
                <button
                  onClick={() => {
                    // صفّر كل الكميات للتاريخ والفرع الحالي (غير مرحّلة)
                    setSales(prev => prev.filter(s =>
                      !(s.date >= saleDateFrom && s.date <= saleDateTo && s.branchId === saleBranch && !s.posted)
                    ));
                  }}
                  style={{ fontSize:11, padding:'4px 10px', borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text3)', cursor:'pointer', fontFamily:'Cairo,sans-serif', fontWeight:700 }}>
                  ↺ مسح الكميات
                </button>
              )}
            </div>

            {/* بحث */}
            <div className="list-search" style={{ maxWidth:220 }}>
              <span className="list-search-icon">🔍</span>
              <input className="form-input" placeholder="بحث بالاسم أو الكود..."
                value={searchText} onChange={e => setSearchText(e.target.value)} />
            </div>
          </div>

          {/* الجدول الثابت */}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>الكود</th>
                  <th>اسم الصنف</th>
                  <th>سعر البيع</th>
                  <th>تكلفة الطعام</th>
                  <th style={{ width:110, textAlign:'center' }}>كمية البيع</th>
                  <th>الإيراد</th>
                  <th>التكلفة</th>
                </tr>
              </thead>
              <tbody>
                {displayedRecipes.length === 0 && (
                  <tr><td colSpan={7}>
                    <div className="empty-state">
                      <div className="empty-state-icon">🍽️</div>
                      <div className="empty-state-title">لا توجد أصناف</div>
                      <div className="empty-state-sub">أضف وصفات من صفحة الوصفات أولاً</div>
                    </div>
                  </td></tr>
                )}
                {displayedRecipes.map(r => {
                  const qty     = currentSession[r.id] || 0;
                  const rc      = calc?.recipeCosts?.[r.id];
                  const revenue = r.sellingPrice * qty;
                  const cost    = (rc?.stdCost || 0) * qty;
                  const hasQty  = qty > 0;

                  return (
                    <tr key={r.id} style={{
                      background: hasQty ? 'rgba(31,212,160,0.04)' : 'transparent',
                      outline: hasQty ? '1px solid rgba(31,212,160,0.15)' : 'none',
                    }}>
                      <td><span className="td-code">{r.id}</span></td>
                      <td className="td-main">
                        {r.name}
                        {hasQty && <span style={{ fontSize:10, marginRight:6, color:'var(--green)', fontWeight:800 }}>●</span>}
                      </td>
                      <td className="td-mono" style={{ color:'var(--text2)' }}>{fmtC(r.sellingPrice)}</td>
                      <td className="td-mono" style={{ color:'var(--accent)', fontSize:11 }}>
                        {rc ? fmtC(rc.stdCost) : '—'}
                      </td>
                      <td style={{ textAlign:'center', padding:'6px 8px' }}>
                        <div style={{ display:'flex', alignItems:'center', justifyContent:'center', gap:4 }}>
                          <button
                            onClick={() => updateQty(r.id, qty - 1)}
                            style={{ width:26, height:26, borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text2)', cursor:'pointer', fontSize:15, lineHeight:1, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>−</button>
                          <input
                            type="number" min="0" step="1" value={qty || ''}
                            placeholder="0"
                            onChange={e => updateQty(r.id, e.target.value)}
                            style={{
                              width:54, padding:'5px 4px', textAlign:'center',
                              background: hasQty ? 'rgba(31,212,160,0.08)' : 'var(--surface2)',
                              border: hasQty ? '1.5px solid rgba(31,212,160,0.5)' : '1px solid var(--border2)',
                              borderRadius:6, color: hasQty ? 'var(--green)' : 'var(--text)',
                              fontFamily:'IBM Plex Mono,monospace', fontWeight:900, fontSize:14,
                            }} />
                          <button
                            onClick={() => updateQty(r.id, qty + 1)}
                            style={{ width:26, height:26, borderRadius:6, border:'1px solid var(--border2)', background:'var(--surface2)', color:'var(--text2)', cursor:'pointer', fontSize:15, lineHeight:1, display:'flex', alignItems:'center', justifyContent:'center', flexShrink:0 }}>+</button>
                        </div>
                      </td>
                      <td className="td-mono" style={{ color: hasQty ? 'var(--green)' : 'var(--text3)', fontWeight: hasQty ? 800 : 400 }}>
                        {hasQty ? fmtC(revenue) : '—'}
                      </td>
                      <td className="td-mono" style={{ color: hasQty ? 'var(--accent)' : 'var(--text3)', fontSize:11 }}>
                        {hasQty ? fmtC(cost) : '—'}
                      </td>
                    </tr>
                  );
                })}

                {/* صف الإجماليات */}
                {totalItems > 0 && (
                  <tr className="totals-row">
                    <td colSpan={4} className="td-main">
                      الإجمالي — {totalItems} صنف
                    </td>
                    <td style={{ textAlign:'center' }}>
                      <span style={{ fontFamily:'IBM Plex Mono', fontWeight:900, color:'var(--accent)' }}>
                        {Object.values(currentSession).reduce((s, v) => s + v, 0)} وحدة
                      </span>
                    </td>
                    <td className="td-mono" style={{ color:'var(--green)', fontWeight:900 }}>{fmtC(totalRevenue)}</td>
                    <td></td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* شريط الترحيل السفلي */}
          {totalItems > 0 && (
            <div style={{
              marginTop:14, padding:'12px 16px', borderRadius:10,
              background:'rgba(124,58,237,0.07)', border:'1px solid rgba(124,58,237,0.2)',
              display:'flex', justifyContent:'space-between', alignItems:'center',
            }}>
              <div style={{ fontSize:13, color:'var(--text2)' }}>
                <strong style={{ color:'#7c3aed' }}>{totalItems} صنف</strong> جاهز للترحيل —
                إجمالي <strong style={{ color:'var(--green)', fontFamily:'IBM Plex Mono' }}>{fmtC(totalRevenue)}</strong>
              </div>
              <button onClick={() => setPostPanel(true)} style={{
                padding:'9px 22px', borderRadius:8, border:'none', cursor:'pointer',
                background:'linear-gradient(135deg,#7c3aed,#5b21b6)',
                color:'#fff', fontFamily:'Cairo,sans-serif', fontSize:13, fontWeight:800,
                boxShadow:'0 2px 8px rgba(124,58,237,0.35)',
              }}>
                ⟳ ترحيل الآن
              </button>
            </div>
          )}
        </div>
      )}

      {/* ════════ تبويب السجل ════════ */}
      {histTab === 'history' && (
        <div className="card">
          <SalesLog
            salesEntries={salesEntries}
            branches={branches}
            recipes={recipes}
          />
        </div>
      )}

      {/* ════════ نافذة الترحيل ════════ */}
      {postPanel && (
        <div style={{
          position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', zIndex:1000,
          display:'flex', alignItems:'center', justifyContent:'center', padding:20,
        }} onClick={e => { if (e.target === e.currentTarget) { setPostPanel(false); setPostConfirm(false); } }}>
          <div style={{
            background:'var(--surface)', borderRadius:16, width:'100%', maxWidth:560,
            maxHeight:'88vh', overflowY:'auto', boxShadow:'0 20px 60px rgba(0,0,0,0.5)',
            border:'1px solid var(--border)',
          }}>
            {/* header */}
            <div style={{ padding:'18px 22px', borderBottom:'1px solid var(--border)', display:'flex', justifyContent:'space-between', alignItems:'center' }}>
              <div>
                <div style={{ fontSize:17, fontWeight:900, color:'var(--text)' }}>⟳ ترحيل المبيعات</div>
                <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>نقل الاستهلاك إلى تقرير القصور والزيادة</div>
              </div>
              <button onClick={() => { setPostPanel(false); setPostConfirm(false); }}
                style={{ background:'none', border:'none', fontSize:20, cursor:'pointer', color:'var(--text3)' }}>✕</button>
            </div>

            <div style={{ padding:'18px 22px' }}>
              {!saleBranch ? (
                <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text3)' }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>🏢</div>
                  <div style={{ fontSize:15, fontWeight:700, marginBottom:6, color:'var(--orange, #f97316)' }}>يجب اختيار الفرع أولاً</div>
                  <div style={{ fontSize:12 }}>ارجع لتبويب الإدخال واختر الفرع من القائمة</div>
                </div>
              ) : unpostedCount === 0 ? (
                <div style={{ textAlign:'center', padding:'40px 20px', color:'var(--text3)' }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>✅</div>
                  <div style={{ fontSize:15, fontWeight:700, marginBottom:6 }}>كل المبيعات مرحّلة</div>
                  <div style={{ fontSize:12 }}>أدخل كميات جديدة ثم ارجع هنا</div>
                </div>
              ) : (
                <>
                  {/* ملخص KPIs */}
                  <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:10, marginBottom:16 }}>
                    {[
                      ['📦 أصناف', postingRecipeSummary.length, 'var(--blue)'],
                      ['💰 إجمالي الإيراد', fmtC(postTotal), 'var(--green)'],
                      ['🧪 مواد خام', postingConsumption.length, 'var(--accent)'],
                    ].map(([l, v, c]) => (
                      <div key={l} style={{ textAlign:'center', padding:'10px 8px', background:'var(--surface2)', borderRadius:9, border:'1px solid var(--border)' }}>
                        <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:4 }}>{l}</div>
                        <div style={{ fontSize:15, fontWeight:900, color:c, fontFamily:'IBM Plex Mono' }}>{v}</div>
                      </div>
                    ))}
                  </div>

                  {/* ملخص الأصناف */}
                  <div style={{ fontWeight:800, fontSize:12, color:'var(--text2)', marginBottom:8, borderRight:'3px solid var(--accent)', paddingRight:8 }}>
                    الأصناف المباعة
                  </div>
                  <div style={{ background:'var(--surface2)', borderRadius:8, padding:10, border:'1px solid var(--border)', marginBottom:14, maxHeight:140, overflowY:'auto' }}>
                    {postingRecipeSummary.map(rs => {
                      const r = recipes.find(rc => rc.id === rs.rId);
                      const rev = r ? r.sellingPrice * rs.qty : 0;
                      return (
                        <div key={rs.rId} style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'5px 0', borderBottom:'1px solid var(--border)', fontSize:12 }}>
                          <span style={{ fontWeight:700 }}>{rs.name}</span>
                          <div style={{ display:'flex', gap:12 }}>
                            <span style={{ fontFamily:'IBM Plex Mono', fontWeight:800, color:'var(--accent)' }}>× {rs.qty}</span>
                            <span style={{ fontFamily:'IBM Plex Mono', fontWeight:700, color:'var(--green)' }}>{fmtC(rev)}</span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* استهلاك المواد */}
                  {postingConsumption.length > 0 && (
                    <>
                      <div style={{ fontWeight:800, fontSize:12, color:'var(--text2)', marginBottom:8, borderRight:'3px solid var(--orange)', paddingRight:8 }}>
                        الاستهلاك المحسوب للمواد الخام
                      </div>
                      <div style={{ border:'1px solid var(--border)', borderRadius:8, overflow:'hidden', marginBottom:14, maxHeight:160, overflowY:'auto' }}>
                        <table style={{ width:'100%', borderCollapse:'collapse' }}>
                          <thead>
                            <tr style={{ background:'var(--surface2)' }}>
                              {['المادة الخام','الاستهلاك','الوحدة'].map(h => (
                                <th key={h} style={{ padding:'7px 10px', textAlign:'right', fontSize:11, fontWeight:800, color:'var(--text2)', borderBottom:'1px solid var(--border)' }}>{h}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {postingConsumption.map((c, i) => (
                              <tr key={c.itemId} style={{ background: i%2===0?'transparent':'var(--surface2)' }}>
                                <td style={{ padding:'7px 10px', fontSize:12, fontWeight:700 }}>{c.itemName}</td>
                                <td style={{ padding:'7px 10px', fontFamily:'IBM Plex Mono', fontSize:12, fontWeight:800, color:'var(--accent)' }}>{fmt(c.qty, 3)}</td>
                                <td style={{ padding:'7px 10px', fontSize:11, color:'var(--text3)' }}>{c.uom}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}

                  {/* تأكيد الترحيل */}
                  {!postConfirm ? (
                    <div style={{ display:'flex', gap:10 }}>
                      <button onClick={() => setPostConfirm(true)} style={{
                        flex:1, padding:'11px 0', borderRadius:8, border:'none', cursor:'pointer',
                        background:'linear-gradient(135deg,#7c3aed,#5b21b6)',
                        color:'#fff', fontFamily:'Cairo,sans-serif', fontSize:14, fontWeight:800,
                        boxShadow:'0 2px 10px rgba(124,58,237,0.35)',
                      }}>⟳ تأكيد الترحيل ({unpostedCount} صنف)</button>
                      <button onClick={() => setPostPanel(false)}
                        className="btn btn-ghost" style={{ padding:'11px 20px' }}>إلغاء</button>
                    </div>
                  ) : (
                    <div style={{ background:'rgba(124,58,237,0.08)', border:'2px solid #7c3aed', borderRadius:10, padding:16, textAlign:'center' }}>
                      <div style={{ fontSize:14, fontWeight:800, color:'#7c3aed', marginBottom:6 }}>
                        هل أنت متأكد من ترحيل {unpostedCount} صنف؟
                      </div>
                      <div style={{ fontSize:12, color:'var(--text3)', marginBottom:14 }}>
                        بعد الترحيل تنتقل المبيعات للسجل وتُحسب في تقرير القصور والزيادة
                      </div>
                      <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
                        <button onClick={handlePost} style={{
                          padding:'9px 28px', borderRadius:8, border:'none',
                          background:'#7c3aed', color:'#fff', fontWeight:800, fontSize:13,
                          fontFamily:'Cairo,sans-serif', cursor:'pointer',
                        }}>✓ نعم، رحّل الآن</button>
                        <button onClick={() => setPostConfirm(false)}
                          className="btn btn-ghost" style={{ padding:'9px 20px' }}>تراجع</button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const SalesSafe = withErrorBoundary(Sales, 'Sales');
export default SalesSafe;

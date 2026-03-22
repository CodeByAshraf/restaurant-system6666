import { useState, useMemo, useRef, useCallback, useEffect } from 'react';
import { withErrorBoundary } from '../components/ErrorBoundary';
import { fmt, fmtC, safeId } from '../utils/helpers';
import CatBadge from '../components/CatBadge';

// ── ثوابت ─────────────────────────────────────────────────────
const MONTH_NAMES = [
  'يناير','فبراير','مارس','أبريل','مايو','يونيو',
  'يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'
];

const todayYM  = () => { const d=new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`; };
const ymToLabel = (ym) => { if (!ym) return '—'; const [y,m]=ym.split('-'); return `${MONTH_NAMES[+m-1]} ${y}`; };
const nextYM   = (ym) => { const [y,m]=ym.split('-').map(Number); return m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`; };

// ── badge الحالة ──────────────────────────────────────────────
const PERIOD_STATUS = {
  open:   { label:'مفتوحة',   icon:'🟢', color:'var(--green)',  bg:'rgba(16,185,129,0.1)'  },
  closed: { label:'مغلقة',    icon:'🔒', color:'var(--text3)',  bg:'var(--surface2)'        },
  audit:  { label:'جرد مؤقت', icon:'🔍', color:'var(--blue)',   bg:'rgba(37,99,235,0.1)'   },
};

function PeriodBadge({ status }) {
  const s = PERIOD_STATUS[status] || PERIOD_STATUS.open;
  return (
    <span style={{ background:s.bg, color:s.color, padding:'3px 11px',
      borderRadius:10, fontSize:11, fontWeight:800 }}>
      {s.icon} {s.label}
    </span>
  );
}

// ══════════════════════════════════════════════════════════════
function BalanceManagement({
  balances, setBalances,
  items, branches,
  onPrint, addLog, currentUser,
  calc
}) {
  const [selectedBranch, setSelectedBranch] = useState(branches[0]?.id || '');
  const [localEdits,     setLocalEdits]     = useState({});   // itemId → closeQty
  const [confirmDlg,     setConfirmDlg]     = useState(null); // 'close_period' | 'audit'
  const [successMsg,     setSuccessMsg]     = useState('');
  const msgTimerRef = useRef(null);
  const showMsg = useCallback((msg) => {
    clearTimeout(msgTimerRef.current);
    setSuccessMsg(msg);
    msgTimerRef.current = setTimeout(() => setSuccessMsg(''), 4000);
  }, []);
  useEffect(() => () => clearTimeout(msgTimerRef.current), []);

  // ── بيانات الفرع المحدد ───────────────────────────────────────
  const branch = branches.find(b => b.id === selectedBranch);

  // الفترة الحالية للفرع: نستخرجها من balances metadata
  // الشكل الجديد: balances[branchId] = { currentPeriod, history[], rows[] }
  // نحوّل الشكل القديم تلقائياً
  const branchData = useMemo(() => {
    const raw = balances[selectedBranch];
    if (!raw) return { currentPeriod: null, status:'open', rows:[], history:[] };

    // شكل قديم: مصفوفة مباشرة (migration تلقائي)
    if (Array.isArray(raw)) {
      return {
        currentPeriod: todayYM(),
        status: 'open',
        rows: raw,
        history: [],
        isLegacy: true,
      };
    }
    // شكل جديد — currentPeriod ممكن يكون null (لم تُفتح فترة بعد)
    return {
      currentPeriod: raw.currentPeriod || null,
      status:        raw.status        || 'open',
      rows:          raw.rows          || [],
      history:       raw.history       || [],
    };
  }, [balances, selectedBranch]);

  const { currentPeriod, status, rows, history } = branchData;
  const isOpen    = status === 'open'  || status === 'audit';
  const isFirstEntry = !currentPeriod || rows.length === 0 || rows.every(r => !(r.openQty > 0));

  // ── getVal: اقرأ قيمة من الأرصدة أو من local edits ───────────
  const getOpenQty  = (itemId) => rows.find(r=>r.itemId===itemId)?.openQty  || 0;
  const getCloseQty = (itemId) => {
    if (localEdits[itemId] !== undefined) return localEdits[itemId];
    return rows.find(r=>r.itemId===itemId)?.closeQty ?? '';
  };

  const handleCloseChange = (itemId, val) => {
    setLocalEdits(prev => ({ ...prev, [itemId]: val === '' ? '' : +val }));
  };

  // ── الرصيد النظري من الشورت والأوفر (calc engine) ────────────
  const theoMap = useMemo(() => {
    if (!calc?.reportRows) return {};
    const m = {};
    calc.reportRows.forEach(r => { m[r.id] = r.theoQty ?? 0; });
    return m;
  }, [calc]);

  // ── الفرق (جرد فعلي - نظري) ──────────────────────────────────
  const getDiff = (itemId) => {
    const actual = getCloseQty(itemId);
    if (actual === '' || actual === undefined) return null;
    const theo = theoMap[itemId] ?? getOpenQty(itemId);
    return +actual - theo;
  };

  // ── إجماليات ──────────────────────────────────────────────────
  const totals = useMemo(() => {
    let openQty=0, openVal=0, closeQty=0, closeVal=0;
    items.forEach(item => {
      const oq = getOpenQty(item.id);
      const cq = getCloseQty(item.id);
      openQty  += oq;
      openVal  += oq * item.cost;
      if (cq !== '') {
        closeQty += +cq;
        closeVal += +cq * item.cost;
      }
    });
    return { openQty, openVal, closeQty, closeVal };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, rows, localEdits]);

  // ── حفظ آخر المدة (مسودة) ────────────────────────────────────
  const handleSaveDraft = () => {
    const newRows = items.map(item => {
      const existing = rows.find(r=>r.itemId===item.id) || { itemId:item.id, openQty:0, openValue:0 };
      const cq = localEdits[item.id] !== undefined ? localEdits[item.id] : (existing.closeQty ?? 0);
      return {
        ...existing,
        closeQty:   cq === '' ? 0 : +cq,
        closeValue: (cq === '' ? 0 : +cq) * item.cost,
      };
    });

    setBalances(prev => ({
      ...prev,
      [selectedBranch]: {
        currentPeriod,
        status,
        rows:    newRows,
        history: history,
      }
    }));
    setLocalEdits({});
    addLog?.({ userName:currentUser, action:'update', module:'balances',
      recordId:selectedBranch, description:`حفظ مسودة آخر المدة — ${ymToLabel(currentPeriod)} — ${branch?.name}` });
    showMsg(`✅ تم حفظ المسودة — ${ymToLabel(currentPeriod)}`);
  };

  // ── إغلاق الفترة (ترحيل نهائي) ───────────────────────────────
  // آخر المدة الحالية يصبح أول المدة للشهر الجديد
  const handleClosePeriod = () => {
    const closingRows = items.map(item => {
      const existing = rows.find(r=>r.itemId===item.id) || { itemId:item.id, openQty:0, openValue:0 };
      const cq = localEdits[item.id] !== undefined ? localEdits[item.id]
               : (existing.closeQty ?? 0);
      return {
        itemId:     item.id,
        openQty:    existing.openQty  || 0,
        openValue:  existing.openValue|| 0,
        closeQty:   cq === '' ? 0 : +cq,
        closeValue: (cq===''?0:+cq) * item.cost,
      };
    });

    const nextPeriod = nextYM(currentPeriod);

    // الفترة الجديدة: أول المدة = آخر المدة القديمة
    const newRows = closingRows.map(r => ({
      itemId:     r.itemId,
      openQty:    r.closeQty,
      openValue:  r.closeValue,
      closeQty:   '',
      closeValue: 0,
    }));

    const historyEntry = {
      period:       currentPeriod,
      periodLabel:  ymToLabel(currentPeriod),
      closedAt:     new Date().toISOString(),
      closedBy:     currentUser,
      rows:         closingRows,
      isAudit:      false,
    };

    setBalances(prev => ({
      ...prev,
      [selectedBranch]: {
        currentPeriod: nextPeriod,
        status:        'open',
        rows:          newRows,
        history:       [...history, historyEntry],
      }
    }));
    setLocalEdits({});
    setConfirmDlg(null);
    addLog?.({ userName:currentUser, action:'finance', module:'balances',
      recordId:selectedBranch,
      description:`إغلاق فترة ${ymToLabel(currentPeriod)} وفتح ${ymToLabel(nextPeriod)} — ${branch?.name}` });
    showMsg(`✅ تم إغلاق ${ymToLabel(currentPeriod)} وفتح فترة ${ymToLabel(nextPeriod)} — أول المدة محوّل تلقائياً`);
  };

  // ── جرد مؤقت (رقابي — لا يغلق الفترة) ───────────────────────
  // يحفظ snapshot ويرحّل للشورت والأوفر مؤقتاً
  const handleAuditPost = () => {
    const auditRows = items.map(item => {
      const existing  = rows.find(r=>r.itemId===item.id) || { itemId:item.id, openQty:0, openValue:0 };
      const cq = localEdits[item.id] !== undefined ? localEdits[item.id] : (existing.closeQty ?? 0);
      return {
        itemId:     item.id,
        openQty:    existing.openQty || 0,
        openValue:  existing.openValue || 0,
        closeQty:   cq === '' ? 0 : +cq,
        closeValue: (cq===''?0:+cq) * item.cost,
      };
    });

    const historyEntry = {
      period:      currentPeriod,
      periodLabel: ymToLabel(currentPeriod),
      closedAt:    new Date().toISOString(),
      closedBy:    currentUser,
      rows:        auditRows,
      isAudit:     true,
    };

    setBalances(prev => ({
      ...prev,
      [selectedBranch]: {
        currentPeriod,
        status:  'audit',
        rows:    auditRows,
        history: [...history, historyEntry],
      }
    }));
    setLocalEdits({});
    setConfirmDlg(null);
    addLog?.({ userName:currentUser, action:'finance', module:'balances',
      recordId:selectedBranch,
      description:`جرد مؤقت — ${ymToLabel(currentPeriod)} — ${branch?.name} — يُرحَّل مؤقتاً للشورت والأوفر` });
    showMsg(`✅ تم الجرد المؤقت — ${ymToLabel(currentPeriod)} — الفترة لا تزال مفتوحة`);
  };

  // ── إدخال أول المدة يدوياً (أول مرة فقط) ────────────────────
  const [openEdits, setOpenEdits] = useState({});
  const isEditingOpen = Object.keys(openEdits).length > 0 || isFirstEntry;

  const handleSaveOpenBalance = () => {
    const newRows = items.map(item => ({
      itemId:     item.id,
      openQty:    openEdits[item.id] !== undefined ? +openEdits[item.id] : 0,
      openValue:  (openEdits[item.id] !== undefined ? +openEdits[item.id] : 0) * item.cost,
      closeQty:   '',
      closeValue: 0,
    }));
    // لو currentPeriod = null (أول مرة) نستخدم الشهر الحالي
    const effectivePeriod = currentPeriod || todayYM();
    setBalances(prev => ({
      ...prev,
      [selectedBranch]: {
        currentPeriod: effectivePeriod,
        status: 'open',
        rows:   newRows,
        history,
      }
    }));
    setOpenEdits({});
    addLog?.({ userName:currentUser, action:'create', module:'balances',
      recordId:selectedBranch,
      description:`إدخال رصيد أول المدة — ${ymToLabel(currentPeriod)} — ${branch?.name}` });
    showMsg(`✅ تم حفظ رصيد أول المدة — ${ymToLabel(currentPeriod)}`);
  };

  const shortCount = items.filter(item => {
    const d = getDiff(item.id);
    return d !== null && d < -0.001;
  }).length;
  const overCount = items.filter(item => {
    const d = getDiff(item.id);
    return d !== null && d > 0.001;
  }).length;

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">أرصدة المخزون — إدارة الفترات</div>
          <div className="page-sub">// رصيد أول المدة · رصيد آخر المدة · ترحيل الفترات</div>
        </div>
      </div>

      {/* ── رسالة نجاح ── */}
      {successMsg && (
        <div style={{ padding:'11px 16px', borderRadius:10, marginBottom:14,
          background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.3)',
          color:'var(--green)', fontWeight:700, fontSize:13, display:'flex', alignItems:'center', gap:8 }}>
          {successMsg}
        </div>
      )}

      {/* ── اختيار الفرع ── */}
      <div style={{ display:'grid', gridTemplateColumns:`repeat(${branches.length},1fr)`, gap:10, marginBottom:18 }}>
        {branches.map(b => {
          const bd = balances[b.id];
          const bStatus = Array.isArray(bd)?'open':(bd?.status||'open');
          const bPeriod = Array.isArray(bd)?todayYM():(bd?.currentPeriod||todayYM());
          return (
            <div key={b.id} onClick={() => { setSelectedBranch(b.id); setLocalEdits({}); setOpenEdits({}); }}
              style={{ cursor:'pointer', padding:'14px 16px', borderRadius:10, transition:'all 0.15s',
                background:selectedBranch===b.id?'rgba(37,99,235,0.08)':'var(--surface)',
                border:`2px solid ${selectedBranch===b.id?'var(--blue)':'var(--border)'}` }}>
              <div style={{ fontSize:13, fontWeight:800, marginBottom:5,
                color:selectedBranch===b.id?'var(--blue)':'var(--text)' }}>
                🏢 {b.name}
              </div>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
                <PeriodBadge status={bStatus}/>
                <span style={{ fontSize:11, color:'var(--text3)', fontFamily:'IBM Plex Mono' }}>
                  {bPeriod ? ymToLabel(bPeriod) : 'لم تُفتح بعد'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── شريط معلومات الفترة الحالية ── */}
      <div style={{ padding:'14px 18px', borderRadius:10, marginBottom:16,
        background:status==='audit'?'rgba(37,99,235,0.06)':status==='closed'?'var(--surface2)':'rgba(16,185,129,0.06)',
        border:`1px solid ${status==='audit'?'rgba(37,99,235,0.25)':status==='closed'?'var(--border)':'rgba(16,185,129,0.25)'}`,
        display:'flex', flexWrap:'wrap', gap:12, alignItems:'center' }}>
        <div style={{ display:'flex', alignItems:'center', gap:10 }}>
          <PeriodBadge status={status}/>
          <div>
            <div style={{ fontSize:15, fontWeight:900 }}>
              {branch?.name} — {ymToLabel(currentPeriod)}
            </div>
            <div style={{ fontSize:11, color:'var(--text3)', marginTop:2 }}>
              {isFirstEntry
                ? '⚠️ لم يُدخَل رصيد أول المدة بعد — أدخله يدوياً'
                : status==='audit'
                  ? '🔍 تم إجراء جرد مؤقت — الفترة لا تزال مفتوحة لإدخال آخر المدة النهائي'
                  : '✅ الفترة مفتوحة — أدخل آخر المدة ثم أغلق الفترة'}
            </div>
          </div>
        </div>
        {/* KPIs سريعة */}
        <div style={{ display:'flex', gap:12, marginRight:'auto', flexWrap:'wrap' }}>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>إجمالي أول المدة</div>
            <div style={{ fontFamily:'IBM Plex Mono', fontWeight:900, color:'var(--green)' }}>{fmtC(totals.openVal)}</div>
          </div>
          <div style={{ textAlign:'center' }}>
            <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>إجمالي آخر المدة</div>
            <div style={{ fontFamily:'IBM Plex Mono', fontWeight:900, color:'var(--blue)' }}>{fmtC(totals.closeVal)}</div>
          </div>
          {shortCount>0 && (
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>عجز</div>
              <div style={{ fontWeight:900, color:'var(--red)' }}>{shortCount} صنف</div>
            </div>
          )}
          {overCount>0 && (
            <div style={{ textAlign:'center' }}>
              <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700 }}>زيادة</div>
              <div style={{ fontWeight:900, color:'var(--green)' }}>{overCount} صنف</div>
            </div>
          )}
        </div>
        {/* أزرار العمليات */}
        {isOpen && !isFirstEntry && currentPeriod && (
          <div style={{ display:'flex', gap:8, flexWrap:'wrap' }}>
            <button onClick={handleSaveDraft}
              style={{ padding:'7px 14px', borderRadius:8, border:'1px solid var(--border2)',
                background:'var(--surface2)', color:'var(--text2)',
                fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12, cursor:'pointer' }}>
              💾 حفظ مسودة
            </button>
            <button onClick={() => setConfirmDlg('audit')}
              style={{ padding:'7px 14px', borderRadius:8, border:'1px solid rgba(37,99,235,0.4)',
                background:'rgba(37,99,235,0.07)', color:'var(--blue)',
                fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12, cursor:'pointer' }}>
              🔍 جرد مؤقت
            </button>
            <button onClick={() => setConfirmDlg('close_period')}
              style={{ padding:'8px 16px', borderRadius:8, border:'none', cursor:'pointer',
                background:'linear-gradient(135deg,#16a34a,#15803d)', color:'#fff',
                fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:12,
                boxShadow:'0 2px 10px rgba(22,163,74,0.3)' }}>
              🔒 إغلاق الفترة → {ymToLabel(nextYM(currentPeriod))}
            </button>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════
          حالة: أول مرة — إدخال رصيد أول المدة
      ══════════════════════════════════════════ */}
      {isFirstEntry && (
        <div className="card" style={{ borderTop:'3px solid var(--green)' }}>
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
            <div>
              <div className="card-title" style={{ marginBottom:4 }}>
                📥 إدخال رصيد أول المدة — {ymToLabel(currentPeriod)}
              </div>
              <div style={{ fontSize:12, color:'var(--text3)' }}>
                يُدخَل يدوياً مرة واحدة فقط — بعدها يُنقَل تلقائياً من آخر المدة السابقة
              </div>
            </div>
            <button onClick={handleSaveOpenBalance}
              style={{ padding:'9px 22px', borderRadius:9, border:'none', cursor:'pointer',
                background:'linear-gradient(135deg,var(--green),#15803d)', color:'#fff',
                fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:13,
                boxShadow:'0 2px 10px rgba(22,163,74,0.3)' }}>
              💾 حفظ رصيد أول المدة
            </button>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>الصنف</th><th>الفئة</th><th>الوحدة</th><th>التكلفة المعيارية</th>
                <th style={{ background:'rgba(16,185,129,0.08)', color:'var(--green)' }}>
                  كمية أول المدة (يدوي)
                </th>
                <th style={{ background:'rgba(16,185,129,0.06)', color:'var(--green)' }}>القيمة ⚡</th>
              </tr></thead>
              <tbody>
                {items.map(item => {
                  const qty = openEdits[item.id] !== undefined ? openEdits[item.id] : 0;
                  return (
                    <tr key={item.id}>
                      <td className="td-main">{item.name}</td>
                      <td><CatBadge cat={item.category}/></td>
                      <td className="td-mono">{item.uom}</td>
                      <td className="td-mono">{fmtC(item.cost)}</td>
                      <td style={{ background:'rgba(16,185,129,0.03)' }}>
                        <input className="form-input" type="number" min="0" step="any"
                          value={openEdits[item.id] ?? ''}
                          placeholder="0"
                          onChange={e => setOpenEdits(prev=>({...prev,[item.id]:e.target.value}))}
                          style={{ width:110, padding:'5px 8px', fontSize:13 }}/>
                      </td>
                      <td style={{ background:'rgba(16,185,129,0.05)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:5,
                          background:'rgba(16,185,129,0.1)', border:'1px solid rgba(16,185,129,0.25)',
                          borderRadius:8, padding:'7px 12px', justifyContent:'center' }}>
                          <span style={{ fontSize:11, color:'var(--green)' }}>⚡</span>
                          <span style={{ fontFamily:'IBM Plex Mono', fontSize:12, color:'var(--green)', fontWeight:800 }}>
                            {fmtC(+qty * item.cost)}
                          </span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════
          حالة: فترة مفتوحة — إدخال آخر المدة
      ══════════════════════════════════════════ */}
      {!isFirstEntry && (
        <div className="card">
          <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14, flexWrap:'wrap', gap:10 }}>
            <div>
              <div className="card-title" style={{ marginBottom:2 }}>
                جرد {ymToLabel(currentPeriod)} — {branch?.name}
              </div>
              <div style={{ fontSize:11, color:'var(--text3)' }}>
                أدخل كمية آخر المدة الفعلية · الفرق يُحسب تلقائياً مقارنةً بالرصيد النظري
              </div>
            </div>
            {isOpen && (
              <div style={{ display:'flex', gap:8 }}>
                <button onClick={handleSaveDraft}
                  style={{ padding:'7px 14px', borderRadius:8, border:'1px solid var(--border2)',
                    background:'var(--surface2)', color:'var(--text2)',
                    fontFamily:'Cairo,sans-serif', fontWeight:700, fontSize:12, cursor:'pointer' }}>
                  💾 حفظ مسودة
                </button>
              </div>
            )}
          </div>

          <div className="table-wrap">
            <table style={{ minWidth:950 }}>
              <thead>
                <tr>
                  <th>الصنف</th><th>الفئة</th><th>الوحدة</th><th>التكلفة</th>
                  <th style={{ background:'rgba(16,185,129,0.08)' }}>أول المدة</th>
                  <th style={{ background:'rgba(16,185,129,0.05)', color:'var(--green)', fontSize:11 }}>قيمة أول المدة</th>
                  <th style={{ background:'rgba(37,99,235,0.08)' }}>
                    {!isOpen ? 'آخر المدة' : 'آخر المدة (اكتب)'}
                  </th>
                  <th style={{ background:'rgba(37,99,235,0.05)', color:'var(--blue)', fontSize:11 }}>قيمة آخر المدة</th>
                  <th style={{ background:'rgba(0,0,0,0.03)', fontSize:11 }}>الفرق عن النظري</th>
                </tr>
              </thead>
              <tbody>
                {items.map(item => {
                  const openQty  = getOpenQty(item.id);
                  const closeQty = getCloseQty(item.id);
                  const openVal  = openQty  * item.cost;
                  const closeVal = closeQty !== '' ? +closeQty * item.cost : 0;
                  const diff     = getDiff(item.id);
                  const isShort  = diff !== null && diff < -0.001;
                  const isOver   = diff !== null && diff > 0.001;
                  return (
                    <tr key={item.id} style={{
                      background: isShort?'rgba(240,82,82,0.03)':isOver?'rgba(16,185,129,0.03)':'transparent'
                    }}>
                      <td className="td-main">{item.name}</td>
                      <td><CatBadge cat={item.category}/></td>
                      <td className="td-mono">{item.uom}</td>
                      <td className="td-mono">{fmtC(item.cost)}</td>
                      {/* أول المدة — للقراءة فقط */}
                      <td style={{ background:'rgba(16,185,129,0.03)', textAlign:'center' }}>
                        <div style={{ fontFamily:'IBM Plex Mono', fontWeight:700, fontSize:13,
                          color:'var(--green)' }}>
                          {fmt(openQty)}
                        </div>
                      </td>
                      <td style={{ background:'rgba(16,185,129,0.04)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:5,
                          background:'rgba(16,185,129,0.08)', border:'1px solid rgba(16,185,129,0.2)',
                          borderRadius:7, padding:'5px 10px', justifyContent:'center' }}>
                          <span style={{ fontFamily:'IBM Plex Mono', fontSize:11, color:'var(--green)', fontWeight:700 }}>
                            {fmtC(openVal)}
                          </span>
                        </div>
                      </td>
                      {/* آخر المدة — قابل للتعديل لو الفترة مفتوحة */}
                      <td style={{ background:'rgba(37,99,235,0.03)' }}>
                        {isOpen ? (
                          <input className="form-input" type="number" min="0" step="any"
                            value={closeQty}
                            placeholder="أدخل الكمية..."
                            onChange={e => handleCloseChange(item.id, e.target.value)}
                            style={{ width:120, padding:'6px 9px', fontSize:13, textAlign:'center',
                              border:`1.5px solid ${isShort?'var(--red)':isOver?'var(--green)':'var(--border2)'}` }}/>
                        ) : (
                          <div style={{ fontFamily:'IBM Plex Mono', fontWeight:700, fontSize:13,
                            color:'var(--blue)', textAlign:'center' }}>
                            {fmt(+closeQty||0)}
                          </div>
                        )}
                      </td>
                      <td style={{ background:'rgba(37,99,235,0.04)' }}>
                        <div style={{ display:'flex', alignItems:'center', gap:5,
                          background:'rgba(37,99,235,0.08)', border:'1px solid rgba(37,99,235,0.2)',
                          borderRadius:7, padding:'5px 10px', justifyContent:'center' }}>
                          <span style={{ fontFamily:'IBM Plex Mono', fontSize:11, color:'var(--blue)', fontWeight:700 }}>
                            {closeQty !== '' ? fmtC(closeVal) : '—'}
                          </span>
                        </div>
                      </td>
                      {/* الفرق */}
                      <td style={{ textAlign:'center' }}>
                        {diff === null ? (
                          <span style={{ color:'var(--text3)', fontSize:11 }}>—</span>
                        ) : (
                          <div>
                            <div style={{ fontFamily:'IBM Plex Mono', fontWeight:900, fontSize:13,
                              color:isShort?'var(--red)':isOver?'var(--green)':'var(--text3)' }}>
                              {diff>0?'+':''}{fmt(diff,3)}
                            </div>
                            {Math.abs(diff) > 0.001 && (
                              <div style={{ fontSize:10, color:isShort?'var(--red)':'var(--green)',
                                fontWeight:700, marginTop:1 }}>
                                {isShort?'⬇ عجز':'⬆ زيادة'}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                <tr className="totals-row">
                  <td colSpan={4} className="td-main">الإجماليات</td>
                  <td className="td-mono" style={{ color:'var(--green)', textAlign:'center' }}>{fmt(totals.openQty,2)}</td>
                  <td className="td-mono" style={{ color:'var(--green)' }}>{fmtC(totals.openVal)}</td>
                  <td className="td-mono" style={{ color:'var(--blue)', textAlign:'center' }}>{fmt(totals.closeQty,2)}</td>
                  <td className="td-mono" style={{ color:'var(--blue)' }}>{fmtC(totals.closeVal)}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── سجل الفترات السابقة ── */}
      {history.length > 0 && (
        <div className="card" style={{ marginTop:16 }}>
          <div className="card-title">📁 سجل الفترات السابقة</div>
          <div className="table-wrap">
            <table>
              <thead><tr>
                <th>الفترة</th><th>النوع</th><th>تاريخ الإغلاق</th>
                <th>أُغلقت بواسطة</th><th>إجمالي أول المدة</th><th>إجمالي آخر المدة</th><th></th>
              </tr></thead>
              <tbody>
                {[...history].reverse().map((h,i) => {
                  const openTot  = h.rows.reduce((s,r) => s + (r.openQty ||0)*( items.find(x=>x.id===r.itemId)?.cost||0), 0);
                  const closeTot = h.rows.reduce((s,r) => s + (r.closeQty||0)*( items.find(x=>x.id===r.itemId)?.cost||0), 0);
                  return (
                    <tr key={i} style={{ background:i%2===0?'transparent':'var(--surface2)' }}>
                      <td className="td-main">{h.periodLabel}</td>
                      <td>
                        <span style={{ fontSize:11, fontWeight:700, padding:'2px 9px', borderRadius:8,
                          background:h.isAudit?'rgba(37,99,235,0.1)':'rgba(16,185,129,0.1)',
                          color:h.isAudit?'var(--blue)':'var(--green)' }}>
                          {h.isAudit?'🔍 جرد مؤقت':'✅ إغلاق نهائي'}
                        </span>
                      </td>
                      <td className="td-mono" style={{ fontSize:11 }}>{h.closedAt?.slice(0,10)}</td>
                      <td style={{ fontSize:12, color:'var(--text3)' }}>{h.closedBy}</td>
                      <td className="td-mono" style={{ color:'var(--green)' }}>{fmtC(openTot)}</td>
                      <td className="td-mono" style={{ color:'var(--blue)' }}>{fmtC(closeTot)}</td>
                      <td>
                        <button className="btn btn-ghost btn-sm"
                          onClick={() => {
                            const detail = h.rows.map(r => {
                              const item = items.find(x=>x.id===r.itemId);
                              return `${item?.name||r.itemId}: أول ${r.openQty} → آخر ${r.closeQty}`;
                            }).join('\n');
                            alert(`تفاصيل ${h.periodLabel}:\n\n${detail}`);
                          }}>
                          تفاصيل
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

      {/* ══ حوار تأكيد الجرد المؤقت ══ */}
      {confirmDlg === 'audit' && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex',
          alignItems:'center', justifyContent:'center', zIndex:9999 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:440, width:'92%', border:'1px solid rgba(37,99,235,0.3)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <div style={{ fontSize:44, marginBottom:8 }}>🔍</div>
              <div style={{ fontWeight:900, fontSize:17, marginBottom:6 }}>جرد مؤقت (رقابي)</div>
              <div style={{ fontSize:12, color:'var(--text3)', lineHeight:1.6 }}>
                يُرحَّل الجرد مؤقتاً للشورت والأوفر لمعرفة وضع الفرع<br/>
                <strong>الفترة لا تُغلق</strong> — يمكن الاستمرار في إدخال بيانات الشهر
              </div>
            </div>
            <div style={{ padding:'12px 16px', borderRadius:10, background:'rgba(37,99,235,0.06)',
              border:'1px solid rgba(37,99,235,0.2)', marginBottom:16, fontSize:12 }}>
              <div style={{ fontWeight:700, marginBottom:4 }}>📊 ما سيحدث:</div>
              <div style={{ color:'var(--text3)', lineHeight:1.8 }}>
                ✅ تُحفظ قيم آخر المدة الحالية كـ snapshot<br/>
                ✅ تُرحَّل مؤقتاً للشورت والأوفر<br/>
                ✅ الفترة تبقى مفتوحة للتعديل<br/>
                ⚠️ يمكن تشغيل جرد مؤقت أكثر من مرة في نفس الشهر
              </div>
            </div>
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={handleAuditPost}
                style={{ padding:'11px 28px', borderRadius:9, border:'none', cursor:'pointer',
                  background:'linear-gradient(135deg,#2563eb,#1d4ed8)', color:'#fff',
                  fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14 }}>
                🔍 تأكيد الجرد المؤقت
              </button>
              <button onClick={() => setConfirmDlg(null)}
                style={{ padding:'11px 20px', borderRadius:9, border:'1px solid var(--border2)',
                  background:'var(--surface2)', color:'var(--text2)',
                  fontFamily:'Cairo,sans-serif', fontSize:13, cursor:'pointer' }}>
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ══ حوار تأكيد إغلاق الفترة ══ */}
      {confirmDlg === 'close_period' && (
        <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.55)', display:'flex',
          alignItems:'center', justifyContent:'center', zIndex:9999 }}>
          <div style={{ background:'var(--surface)', borderRadius:16, padding:'28px 32px',
            maxWidth:460, width:'92%', border:'1px solid rgba(22,163,74,0.3)',
            boxShadow:'0 20px 60px rgba(0,0,0,0.5)' }}>
            <div style={{ textAlign:'center', marginBottom:18 }}>
              <div style={{ fontSize:44, marginBottom:8 }}>🔒</div>
              <div style={{ fontWeight:900, fontSize:17, marginBottom:6 }}>إغلاق الفترة</div>
              <div style={{ fontSize:13, color:'var(--blue)', fontWeight:700 }}>
                {ymToLabel(currentPeriod)} → {ymToLabel(nextYM(currentPeriod))}
              </div>
            </div>
            <div style={{ padding:'12px 16px', borderRadius:10, background:'rgba(16,185,129,0.06)',
              border:'1px solid rgba(16,185,129,0.2)', marginBottom:14, fontSize:12 }}>
              <div style={{ fontWeight:700, marginBottom:4 }}>🔄 ما سيحدث تلقائياً:</div>
              <div style={{ color:'var(--text3)', lineHeight:1.9 }}>
                ✅ تُحفظ آخر المدة لـ {ymToLabel(currentPeriod)} في السجل<br/>
                ✅ آخر المدة {ymToLabel(currentPeriod)} = أول المدة {ymToLabel(nextYM(currentPeriod))}<br/>
                ✅ الفترة الجديدة تُفتح تلقائياً<br/>
                ✅ تُرحَّل الأرصدة للشورت والأوفر<br/>
                ⚠️ لا يمكن التراجع عن إغلاق الفترة
              </div>
            </div>
            <div style={{ display:'flex', justifyContent:'space-between', marginBottom:16, gap:12 }}>
              <div style={{ flex:1, padding:'10px', borderRadius:9, background:'var(--surface2)', textAlign:'center' }}>
                <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>آخر المدة الحالية</div>
                <div style={{ fontFamily:'IBM Plex Mono', fontWeight:900, color:'var(--blue)' }}>{fmtC(totals.closeVal)}</div>
              </div>
              <div style={{ display:'flex', alignItems:'center', fontSize:20 }}>→</div>
              <div style={{ flex:1, padding:'10px', borderRadius:9, background:'rgba(16,185,129,0.07)', textAlign:'center',
                border:'1px solid rgba(16,185,129,0.2)' }}>
                <div style={{ fontSize:10, color:'var(--text3)', fontWeight:700, marginBottom:3 }}>أول المدة الجديدة</div>
                <div style={{ fontFamily:'IBM Plex Mono', fontWeight:900, color:'var(--green)' }}>{fmtC(totals.closeVal)}</div>
              </div>
            </div>
            <div style={{ display:'flex', gap:10, justifyContent:'center' }}>
              <button onClick={handleClosePeriod}
                style={{ padding:'11px 28px', borderRadius:9, border:'none', cursor:'pointer',
                  background:'linear-gradient(135deg,#16a34a,#15803d)', color:'#fff',
                  fontFamily:'Cairo,sans-serif', fontWeight:800, fontSize:14,
                  boxShadow:'0 3px 14px rgba(22,163,74,0.35)' }}>
                🔒 إغلاق وترحيل
              </button>
              <button onClick={() => setConfirmDlg(null)}
                style={{ padding:'11px 20px', borderRadius:9, border:'1px solid var(--border2)',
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

const BalanceManagementSafe = withErrorBoundary(BalanceManagement, 'BalanceManagement');
export default BalanceManagementSafe;

import { useState, useEffect, useCallback, useMemo } from 'react';
import { fmt, fmtPct, fmtC , getBalanceRows } from '../utils/helpers';
import BranchSelector from '../components/BranchSelector';
import { COSTING_METHODS } from '../data/initialData';
import PrintPdfBtn from '../components/PrintPdfBtn';
import { withErrorBoundary } from '../components/ErrorBoundary';
import CatBadge from '../components/CatBadge';
import useCalcEngine from '../hooks/useCalcEngine';

// ── helpers ──
const firstOfMonth = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-01`;
};
const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

function ShortOverReport({ addLog, currentUser,
  calc: globalCalc,
  costingMethod, setCostingMethod,
  branches, branchFilter, setBranchFilter,
  balances, setBalances,
  items,
  purchases = [], sales = [], waste = [], transfers = [], recipes = [],
  onPrint, onBack,
}) {
  const [activeTab,   setActiveTab]   = useState("report");
  const [searchItem,  setSearchItem]  = useState("");
  const [startDate,   setStartDate]   = useState(firstOfMonth);
  const [endDate,     setEndDate]     = useState(todayStr);
  const [showConfirm, setShowConfirm] = useState(false);

  // ESC handler
  const handleEsc = useCallback((e) => {
    if (e.key === "Escape") {
      if (showConfirm) { setShowConfirm(false); return; }
      if (searchItem)  { setSearchItem(""); return; }
      if (onBack)      { onBack(); }
    }
  }, [searchItem, onBack, showConfirm]);
  useEffect(() => {
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, [handleEsc]);

  // ── Filter transactions by date range ──
  // التقرير يتأثر فقط بالعمليات المرحَّلة
  const filteredPurchases  = useMemo(() =>
    purchases.filter(p => {
      const st = p?.status;
      const inDate = (!startDate || p.date >= startDate) && (!endDate || p.date <= endDate);
      if (!inDate) return false;
      // مشتريات مباشرة من الموردين (بدون fromOutbound) = تدخل دائماً
      if (p.fromOutbound === undefined && !st) return true;
      // استلامات الفروع (fromOutbound موجود) = تدخل لما تكون temp أو final
      if (p.fromOutbound !== undefined) {
        return st === 'final_posted' || st === 'temp_posted' || p.transferred === true;
      }
      // مشتريات بـ status صريح
      return st === 'final_posted' || st === 'temp_posted' || p.transferred === true;
    }), [purchases, startDate, endDate]);

  const filteredSales      = useMemo(() =>
    sales.filter(s =>
      s.posted === true &&
      (!startDate || s.date >= startDate) && (!endDate || s.date <= endDate)
    ), [sales, startDate, endDate]);

  const filteredWaste      = useMemo(() =>
    waste.filter(w => {
      // دعم النظام الجديد (status) والقديم (transferred)
      const st = w?.status;
      const isPosted = st
        ? (st === 'temp_posted' || st === 'final_posted')
        : !!w?.transferred;
      return isPosted &&
        (!startDate || w.date >= startDate) && (!endDate || w.date <= endDate);
    }), [waste, startDate, endDate]);

  const filteredTransfers  = useMemo(() =>
    transfers.filter(t => {
      // فقط التحويلات المرحّلة (مؤقت أو نهائي) تدخل الحساب
      const st = t?.status;
      const isPosted = st
        ? (st === 'temp_posted' || st === 'final_posted')
        : !!(t?.confirmed || t?.transferred);
      return isPosted &&
        (!startDate || t.date >= startDate) && (!endDate || t.date <= endDate);
    }), [transfers, startDate, endDate]);

  // ── Local calc scoped to date range ──
  const calc = useCalcEngine(
    items, recipes,
    filteredPurchases, filteredSales, filteredWaste, filteredTransfers,
    balances, costingMethod, branchFilter
  );

  // ── فلترة الصفوف بالبحث ──
  const filteredRows = useMemo(() =>
    calc.reportRows.filter(r =>
      !searchItem || r.name.includes(searchItem) || (r.id || "").includes(searchItem)
    ),
    [calc.reportRows, searchItem]
  );

  const totals = useMemo(() => ({
    openVal:            filteredRows.reduce((s,r) => s + r.openVal,            0),
    purchVal:           filteredRows.reduce((s,r) => s + r.purchVal,           0),
    transInVal:         filteredRows.reduce((s,r) => s + r.transInVal,         0),
    transOutVal:        filteredRows.reduce((s,r) => s + r.transOutVal,        0),
    availableVal:       filteredRows.reduce((s,r) => s + r.availableVal,       0),
    theoConsumptionVal: filteredRows.reduce((s,r) => s + r.theoConsumptionVal, 0),
    wasteVal:           filteredRows.reduce((s,r) => s + r.wasteVal,           0),
    expectedEndingVal:  filteredRows.reduce((s,r) => s + r.expectedEndingVal,  0),
    actualEndingVal:    filteredRows.reduce((s,r) => s + r.actualEndingVal,    0),
    varianceVal:        filteredRows.reduce((s,r) => s + r.varianceVal,        0),
  }), [filteredRows]);

  const shortItems = filteredRows.filter(r => r.status === "قصور");
  const overItems  = filteredRows.filter(r => r.status === "زيادة");
  const branchName = branchFilter === "ALL" ? "جميع الفروع" : branches.find(b => b.id === branchFilter)?.name;

  // ── زر الترحيل ──
  const handleCarryForward = () => {
    // closeQty لكل صنف في كل فرع يصبح openQty للفترة الجديدة
    const newBalances = {};
    Object.keys(balances).forEach(brId => {
      newBalances[brId] = getBalanceRows(balances[brId]).map(row => {
        const item = items.find(i => i.id === row.itemId);
        const newOpenQty = row.closeQty ?? 0;
        const newOpenVal = newOpenQty * (item?.cost ?? 0);
        return {
          ...row,
          openQty:   newOpenQty,
          openValue: newOpenVal,
          closeQty:  0,
          closeValue: 0,
        };
      });
    });
    // حوّل newBalances للشكل الجديد مع الحفاظ على history
    const mergedBalances = {};
    Object.keys(newBalances).forEach(brId => {
      const existing = balances[brId];
      const hist = Array.isArray(existing) ? [] : (existing?.history || []);
      const oldPeriod = Array.isArray(existing) ? null : (existing?.currentPeriod || null);
      // أضف الفترة المغلقة للتاريخ
      if (oldPeriod && !Array.isArray(existing) && (existing?.rows||[]).length > 0) {
        hist.push({
          period: oldPeriod,
          periodLabel: oldPeriod,
          closedAt: new Date().toISOString(),
          closedBy: 'ShortOverReport',
          rows: existing.rows || [],
          isAudit: false,
        });
      }
      const nextM = (ym) => { if (!ym) return null; const [y,m]=ym.split('-').map(Number); return m===12?`${y+1}-01`:`${y}-${String(m+1).padStart(2,'0')}`; };
      mergedBalances[brId] = {
        currentPeriod: nextM(oldPeriod) || oldPeriod,
        status: 'open',
        rows: newBalances[brId],
        history: hist,
      };
    });
    setBalances(mergedBalances);
    // إعادة ضبط نطاق التاريخ للفترة الجديدة
    setStartDate(todayStr());
    setEndDate(todayStr());
    addLog?.({ userName: currentUser, action: 'finance', module: 'shortover', recordId: '—', description: `ترحيل فترة القصور والزيادة — رصيد آخر المدة أصبح رصيد أول المدة الجديد` });
    setShowConfirm(false);
  };

  // ── Format date for display ──
  const fmtDate = (d) => {
    if (!d) return "—";
    const [y,m,day] = d.split("-");
    const months = ["يناير","فبراير","مارس","أبريل","مايو","يونيو","يوليو","أغسطس","سبتمبر","أكتوبر","نوفمبر","ديسمبر"];
    return `${parseInt(day)} ${months[parseInt(m)-1]} ${y}`;
  };

  const periodLabel = startDate && endDate
    ? `${fmtDate(startDate)} ← ${fmtDate(endDate)}`
    : startDate ? `من ${fmtDate(startDate)}` : endDate ? `حتى ${fmtDate(endDate)}` : "كل الفترات";

  return (
    <div>
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <div className="page-title">تقرير القصور والزيادة</div>
          <div className="page-sub">
            تحليل الانحرافات ومطابقة المخزون — {branchName}
            {periodLabel && (
              <span style={{ marginRight:10, fontSize:11, color:'var(--accent)', fontFamily:'IBM Plex Mono',
                background:'rgba(212,130,10,0.08)', padding:'2px 8px', borderRadius:6,
                border:'1px solid rgba(212,130,10,0.2)' }}>
                📅 {periodLabel}
              </span>
            )}
            <span style={{ marginRight: 10, fontSize: 10, color: "var(--text3)", fontFamily: "IBM Plex Mono" }}>
              [ ESC للإغلاق ]
            </span>
          </div>
        </div>
        <div className="flex-gap">
          <div className="costing-toggle" style={{ marginBottom: 0 }}>
            {COSTING_METHODS.map(m =>
              <button key={m}
                className={`costing-btn ${costingMethod === m ? "active" : ""}`}
                onClick={() => {
                  if (m === costingMethod) return;
                  if (!confirm(`تغيير طريقة احتساب التكلفة إلى "${m}"\n\n⚠️ سيؤثر هذا على كل تقارير القصور والزيادة.\n\nهل أنت متأكد؟`)) return;
                  addLog?.({ userName:currentUser, action:'setting', module:'report',
                    recordId:'costingMethod',
                    description:`تغيير طريقة التكلفة: ${costingMethod} → ${m}` });
                  setCostingMethod(m);
                }}>{m}</button>
            )}
          </div>
          {/* زر الترحيل */}
          <button
            className="btn btn-warning"
            style={{
              background: "linear-gradient(135deg,#d4820a,#b8690a)",
              color: "#fff", fontWeight: 800, gap: 6, display: "flex",
              alignItems: "center", border: "none", borderRadius: 8,
              padding: "8px 16px", cursor: "pointer", fontSize: 13,
              boxShadow: "0 2px 8px rgba(212,130,10,0.3)"
            }}
            onClick={() => setShowConfirm(true)}
          >
            ⟳ ترحيل الفترة
          </button>
          {onBack && (
            <button className="btn btn-ghost btn-sm" onClick={onBack} title="إغلاق التقرير (ESC)">✕ إغلاق</button>
          )}
          <PrintPdfBtn
            title="تقرير القصور والزيادة"
            branch={branchName}
            periodLabel={periodLabel}
            onPrint={() => onPrint("shortover")}
            reportType="shortover"
            calc={calc} items={items} recipes={recipes}
            purchases={filteredPurchases} sales={filteredSales}
            waste={filteredWaste} transfers={filteredTransfers}
            balances={balances} branches={branches} suppliers={[]}
            branchFilter={branchFilter}
          />
        </div>
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      {/* ── نطاق التاريخ ── */}
      <div style={{
        display: "flex", gap: 10, alignItems: "center", marginBottom: 14,
        background: "var(--surface2)", borderRadius: 10, padding: "10px 14px",
        border: "1px solid var(--border)", flexWrap: "wrap"
      }}>
        <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text2)", marginLeft: 4 }}>📅 نطاق الفترة:</span>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <label style={{ fontSize: 11, color: "var(--text3)", fontWeight: 600 }}>من</label>
          <input
            type="date" value={startDate}
            onChange={e => setStartDate(e.target.value)}
            style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 6, padding: "5px 10px", color: "var(--text1)",
              fontFamily: "IBM Plex Mono", fontSize: 12, direction: "ltr"
            }}
          />
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <label style={{ fontSize: 11, color: "var(--text3)", fontWeight: 600 }}>إلى</label>
          <input
            type="date" value={endDate}
            onChange={e => setEndDate(e.target.value)}
            style={{
              background: "var(--surface)", border: "1px solid var(--border)",
              borderRadius: 6, padding: "5px 10px", color: "var(--text1)",
              fontFamily: "IBM Plex Mono", fontSize: 12, direction: "ltr"
            }}
          />
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => { setStartDate(firstOfMonth()); setEndDate(todayStr()); }}
          title="إعادة تعيين للشهر الحالي"
          style={{ fontSize: 11 }}
        >↺ الشهر الحالي</button>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => { setStartDate(""); setEndDate(""); }}
          style={{ fontSize: 11 }}
        >كل الفترات</button>
        <span style={{
          marginRight: "auto", fontSize: 11, fontFamily: "IBM Plex Mono",
          color: "var(--accent)", fontWeight: 700,
          background: "rgba(212,130,10,0.1)", padding: "3px 10px",
          borderRadius: 6, border: "1px solid rgba(212,130,10,0.2)"
        }}>
          {periodLabel}
        </span>
      </div>

      {/* ── بحث ── */}
      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexDirection: "row-reverse", alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 220px", maxWidth: 320 }}>
          <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text3)", fontSize: 14 }}>🔍</span>
          <input className="form-input" placeholder="ابحث باسم الصنف..." value={searchItem}
            onChange={e => setSearchItem(e.target.value)} style={{ paddingRight: 34 }} />
        </div>
        {searchItem && <button className="btn btn-ghost btn-sm" onClick={() => setSearchItem("")}>✕ مسح</button>}
        <span style={{ fontSize: 10, color: "var(--text3)", fontFamily: "IBM Plex Mono", marginRight: "auto" }}>
          {filteredRows.length} صنف · {filteredPurchases.length} فاتورة · {filteredSales.length} مبيعة
        </span>
      </div>

      {/* ── ملخص ── */}
      <div className="report-summary">
        <div className="summary-item"><div className="summary-label">إجمالي الإيرادات</div><div className="summary-value" style={{ color: "var(--blue)" }}>{fmtC(calc.totalRevenue)}</div></div>
        <div className="summary-item"><div className="summary-label">تكلفة الطعام النظرية</div><div className="summary-value" style={{ color: "var(--accent)" }}>{fmtC(calc.totalTheoConsumptionVal)}</div></div>
        <div className="summary-item"><div className="summary-label">% تكلفة الطعام</div><div className="summary-value" style={{ color: calc.foodCostPct > 35 ? "var(--red)" : "var(--accent)" }}>{fmtPct(calc.foodCostPct)}</div></div>
        <div className="summary-item"><div className="summary-label">إجمالي الربح</div><div className="summary-value" style={{ color: "var(--green)" }}>{fmtC(calc.grossProfit)}</div></div>
        <div className="summary-item"><div className="summary-label">تكلفة الهدر</div><div className="summary-value" style={{ color: "var(--red)" }}>{fmtC(calc.totalWasteCost)}</div></div>
        <div className="summary-item"><div className="summary-label">إجمالي الانحراف</div><div className="summary-value" style={{ color: totals.varianceVal < 0 ? "var(--red)" : "var(--green)" }}>{fmtC(totals.varianceVal)}</div></div>
        <div className="summary-item"><div className="summary-label">% الانحراف</div><div className="summary-value" style={{ color: "var(--red)" }}>{fmtPct(calc.variancePct)}</div></div>
      </div>

      {/* ── Tabs ── */}
      <div className="tabs">
        <div className={`tab ${activeTab === "report" ? "active" : ""}`} onClick={() => setActiveTab("report")}>التقرير الكامل</div>
        <div className={`tab ${activeTab === "formulas" ? "active" : ""}`} onClick={() => setActiveTab("formulas")}>المعادلات</div>
      </div>

      {/* ── التقرير ── */}
      {activeTab === "report" && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14, marginBottom: 16 }}>
            {/* قصور */}
            <div className="card">
              <div className="card-title">🔴 أصناف القصور ({shortItems.length})</div>
              {shortItems.length === 0
                ? <div style={{ color: "var(--green)", fontSize: 13 }}>✓ لا يوجد قصور في هذه الفترة</div>
                : shortItems.map(r => {
                  const pct = Math.max(r.theoConsumptionVal,r.availableVal)>0
                    ? (Math.abs(r.varianceVal)/Math.max(r.theoConsumptionVal,r.availableVal)*100).toFixed(1)+"%"
                    : "";
                  return (
                    <div key={r.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:"1px solid var(--border)",fontSize:13 }}>
                      <span className="td-main">{r.name}</span>
                      <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                        {pct && <span style={{ fontSize:11,fontFamily:"IBM Plex Mono",color:"var(--red)",fontWeight:800,background:"rgba(240,82,82,0.1)",padding:"1px 6px",borderRadius:4 }}>{pct}</span>}
                        <span className="short-neg">{fmtC(r.varianceVal)}</span>
                      </div>
                    </div>
                  );
                })
              }
            </div>
            {/* زيادة */}
            <div className="card">
              <div className="card-title">🟢 أصناف الزيادة ({overItems.length})</div>
              {overItems.length === 0
                ? <div style={{ color: "var(--text3)", fontSize: 13 }}>لا توجد زيادة في هذه الفترة</div>
                : overItems.map(r => {
                  const pct = Math.max(r.theoConsumptionVal,r.availableVal)>0
                    ? (Math.abs(r.varianceVal)/Math.max(r.theoConsumptionVal,r.availableVal)*100).toFixed(1)+"%"
                    : "";
                  return (
                    <div key={r.id} style={{ display:"flex",justifyContent:"space-between",alignItems:"center",padding:"7px 0",borderBottom:"1px solid var(--border)",fontSize:13 }}>
                      <span className="td-main">{r.name}</span>
                      <div style={{ display:"flex",gap:8,alignItems:"center" }}>
                        {pct && <span style={{ fontSize:11,fontFamily:"IBM Plex Mono",color:"var(--green)",fontWeight:800,background:"rgba(31,212,160,0.1)",padding:"1px 6px",borderRadius:4 }}>{pct}</span>}
                        <span className="short-pos">+{fmtC(r.varianceVal)}</span>
                      </div>
                    </div>
                  );
                })
              }
            </div>
          </div>

          {/* الجدول التفصيلي */}
          <div className="card">
            <div className="card-title">التقرير التفصيلي الكامل</div>
            <div className="table-wrap">
              <table>
                <thead><tr>
                  <th>الصنف</th><th>الفئة</th>
                  <th>رصيد أول المدة</th><th>المشتريات</th>
                  <th>تحويلات واردة</th><th>تحويلات صادرة</th>
                  <th>المتاح الصافي</th><th>الاستهلاك النظري</th>
                  <th>الهدر</th><th>الرصيد المتوقع</th>
                  <th>رصيد آخر المدة</th>
                  <th>الانحراف (ج.م)</th>
                  <th style={{ color:"var(--purple)" }}>نسبة الانحراف</th>
                  <th>الحالة</th>
                </tr></thead>
                <tbody>
                  {filteredRows.length === 0 && (
                    <tr><td colSpan={14} style={{ textAlign:"center",padding:24,color:"var(--text3)" }}>
                      لا توجد بيانات للفترة المحددة
                    </td></tr>
                  )}
                  {filteredRows.map(r => (
                    <tr key={r.id}>
                      <td className="td-main">{r.name}</td>
                      <td><CatBadge cat={r.category} /></td>
                      <td className="td-mono">{fmt(r.openQty)}</td>
                      <td className="td-mono">{fmt(r.purchQty)}</td>
                      <td className="td-mono" style={{ color: r.transInQty > 0 ? "var(--orange)" : "var(--text3)" }}>{r.transInQty > 0 ? `+${fmt(r.transInQty)}` : "—"}</td>
                      <td className="td-mono" style={{ color: r.transOutQty > 0 ? "var(--red)" : "var(--text3)" }}>{r.transOutQty > 0 ? `-${fmt(r.transOutQty)}` : "—"}</td>
                      <td className="td-mono" style={{ fontWeight:700 }}>{fmt(r.available)}</td>
                      <td className="td-mono">{fmt(r.theoConsumption, 3)}</td>
                      <td className="td-mono">{fmt(r.wasteQty)}</td>
                      <td className="td-mono">{fmt(r.expectedEnding, 3)}</td>
                      <td className="td-mono">{fmt(r.actualEnding, 2)}</td>
                      <td className={r.varianceVal < 0 ? "short-neg" : r.varianceVal > 0 ? "short-pos" : ""}>{fmtC(r.varianceVal)}</td>
                      <td style={{ fontWeight:800,fontFamily:"IBM Plex Mono",color:r.varianceVal<0?"var(--red)":r.varianceVal>0?"var(--green)":"var(--text3)" }}>
                        {(r.theoConsumptionVal||r.availableVal)>0 ? (Math.abs(r.varianceVal)/Math.max(r.theoConsumptionVal,r.availableVal)*100).toFixed(1)+"%" : "—"}
                      </td>
                      <td style={{ fontWeight:700,color:r.status==="قصور"?"var(--red)":r.status==="زيادة"?"var(--green)":"var(--text3)" }}>{r.status}</td>
                    </tr>
                  ))}
                  <tr className="totals-row">
                    <td colSpan={2} className="td-main">الإجماليات</td>
                    <td className="td-mono">{fmtC(totals.openVal)}</td>
                    <td className="td-mono">{fmtC(totals.purchVal)}</td>
                    <td className="td-mono">{fmtC(totals.transInVal)}</td>
                    <td className="td-mono">{fmtC(totals.transOutVal)}</td>
                    <td className="td-mono">{fmtC(totals.availableVal)}</td>
                    <td className="td-mono">{fmtC(totals.theoConsumptionVal)}</td>
                    <td className="td-mono">{fmtC(totals.wasteVal)}</td>
                    <td className="td-mono">{fmtC(totals.expectedEndingVal)}</td>
                    <td className="td-mono">{fmtC(totals.actualEndingVal)}</td>
                    <td className={totals.varianceVal < 0 ? "short-neg" : "short-pos"}>{fmtC(totals.varianceVal)}</td>
                    <td style={{ fontWeight:800,fontFamily:"IBM Plex Mono",color:totals.varianceVal<0?"var(--red)":"var(--green)" }}>
                      {totals.theoConsumptionVal>0 ? (Math.abs(totals.varianceVal)/totals.theoConsumptionVal*100).toFixed(1)+"%" : "—"}
                    </td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {activeTab === "formulas" && (
        <div className="card">
          <div className="card-title">المعادلات الحسابية المستخدمة</div>
          <div className="formula-box"><strong>١. معادلة حركة المخزون (مع التحويلات)</strong><br />المتاح الصافي = رصيد أول المدة + المشتريات + التحويلات الواردة − التحويلات الصادرة<br />الرصيد المتوقع = المتاح الصافي − الاستهلاك النظري − الهدر<br />الانحراف = رصيد آخر المدة (الجرد الفعلي) − الرصيد المتوقع</div>
          <div className="formula-box"><strong>٢. تأثير التحويلات بين الفروع</strong><br />الفرع المُصدِر: يُطرح من متاحه (تحويل صادر = صرف مستودع)<br />الفرع المُستقبِل: يُضاف إلى متاحه (تحويل وارد = استلام مستودع)<br />التكلفة الإجمالية للتحويل = الكمية × سعر الوحدة وقت التحويل</div>
          <div className="formula-box"><strong>٣. رصيد أول المدة وآخر المدة</strong><br />رصيد أول المدة = نتيجة جرد نهاية الفترة السابقة (أو الترحيل)<br />رصيد آخر المدة = الجرد الفعلي في نهاية الفترة الحالية<br />قيمة الرصيد = الكمية × متوسط التكلفة (WAC) أو تكلفة الوحدة (FIFO)</div>
          <div className="formula-box"><strong>٤. تفسير الانحرافات</strong><br />قصور (سالب): لدينا أقل من المتوقع — احتمال سرقة / هدر غير مسجل / خطأ في الوصفات<br />زيادة (موجب): لدينا أكثر من المتوقع — احتمال خطأ في الاستلام / تحويل غير مسجل / ربح في الحصص</div>
          <div className="formula-box"><strong>٥. الترحيل (Carry Forward)</strong><br />عند الضغط على زر الترحيل: رصيد آخر المدة الفعلي → رصيد أول المدة الجديد<br />تُصفَّر أرصدة آخر المدة · تبدأ الفترة الجديدة من تاريخ الترحيل<br />التحويلات والمشتريات السابقة تبقى في سجلاتها ولا تُمس</div>
        </div>
      )}

      {/* ── مودال تأكيد الترحيل ── */}
      {showConfirm && (
        <div style={{
          position: "fixed", inset: 0, background: "rgba(0,0,0,0.65)",
          display: "flex", alignItems: "center", justifyContent: "center",
          zIndex: 9999, backdropFilter: "blur(4px)"
        }}>
          <div style={{
            background: "var(--surface)", borderRadius: 16, padding: 32,
            maxWidth: 480, width: "90%",
            border: "2px solid var(--accent)",
            boxShadow: "0 20px 60px rgba(0,0,0,0.5)"
          }}>
            <div style={{ fontSize: 32, textAlign: "center", marginBottom: 12 }}>⟳</div>
            <div style={{ fontSize: 18, fontWeight: 900, textAlign: "center", marginBottom: 8, color: "var(--text1)" }}>
              تأكيد ترحيل الفترة
            </div>
            <div style={{ fontSize: 13, color: "var(--text2)", textAlign: "center", marginBottom: 20, lineHeight: 1.7 }}>
              سيتم تحويل <strong>رصيد آخر المدة (الجرد الفعلي)</strong> إلى <strong>رصيد أول المدة</strong> لكل الأصناف.
              <br />
              وستبدأ فترة جديدة نظيفة من اليوم.
            </div>

            {/* معاينة التأثير */}
            <div style={{
              background: "var(--surface2)", borderRadius: 10, padding: 14,
              marginBottom: 20, border: "1px solid var(--border)"
            }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: "var(--accent)", marginBottom: 10, textAlign: "center" }}>
                معاينة التأثير على الأرصدة
              </div>
              <div style={{ maxHeight: 160, overflowY: "auto" }}>
                {calc.reportRows.slice(0, 8).map(r => (
                  <div key={r.id} style={{
                    display: "flex", justifyContent: "space-between",
                    padding: "5px 0", borderBottom: "1px solid var(--border)",
                    fontSize: 12
                  }}>
                    <span style={{ color: "var(--text2)", fontWeight: 600 }}>{r.name}</span>
                    <span style={{ fontFamily: "IBM Plex Mono", color: "var(--text3)" }}>
                      {fmt(r.openQty)} → <strong style={{ color: "var(--accent)" }}>{fmt(r.actualEnding)}</strong>
                    </span>
                  </div>
                ))}
                {calc.reportRows.length > 8 && (
                  <div style={{ textAlign: "center", fontSize: 11, color: "var(--text3)", paddingTop: 6 }}>
                    + {calc.reportRows.length - 8} صنف آخر
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
              <button
                onClick={handleCarryForward}
                style={{
                  background: "linear-gradient(135deg,#d4820a,#b8690a)",
                  color: "#fff", fontWeight: 800, padding: "10px 28px",
                  border: "none", borderRadius: 8, cursor: "pointer",
                  fontSize: 14, boxShadow: "0 2px 12px rgba(212,130,10,0.4)"
                }}
              >
                ✓ تأكيد الترحيل
              </button>
              <button
                onClick={() => setShowConfirm(false)}
                className="btn btn-ghost"
                style={{ padding: "10px 20px", fontSize: 14 }}
              >
                ✕ إلغاء
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const ShortOverReportSafe = withErrorBoundary(ShortOverReport, 'ShortOverReport');
export default ShortOverReportSafe;

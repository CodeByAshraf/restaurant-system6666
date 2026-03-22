import { fmt, fmtPct, fmtC } from '../utils/helpers';
import { withErrorBoundary } from '../components/ErrorBoundary';
import BranchSelector from '../components/BranchSelector';
import PrintPdfBtn from '../components/PrintPdfBtn';

// ── Dashboard ──

function Dashboard({ calc, items, recipes, branches, branchFilter, setBranchFilter, onPrint, purchases = [], sales = [], waste = [], transfers = [], balances = {} }) {
  const topShorts = [...calc.reportRows].filter(r => r.status === "قصور").sort((a, b) => a.varianceVal - b.varianceVal).slice(0, 5);
  const branchName = branchFilter === "ALL" ? "جميع الفروع" : branches.find(b => b.id === branchFilter)?.name;

  return (
    <div>
      <div className="page-header">
        <div>
          <div className="page-title">لوحة التحكم الرئيسية</div>
          <div className="page-sub">// مراقبة التكاليف في الوقت الفعلي — {branchName}</div>
        </div>
        <PrintPdfBtn title="لوحة التحكم" branch={branchName} onPrint={() => onPrint("dashboard")} reportType="dashboard" calc={calc} items={items} recipes={recipes} purchases={purchases} sales={sales} waste={waste} transfers={transfers} balances={balances} branches={branches} suppliers={[]} branchFilter={branchFilter} />
      </div>

      <BranchSelector branches={branches} selected={branchFilter} onChange={setBranchFilter} />

      <div className="kpi-grid">
        <div className="kpi-card accent">
          <div className="kpi-label">% تكلفة الطعام</div>
          <div className="kpi-value">{fmtPct(calc.foodCostPct)}</div>
          <div className="kpi-sub">الهدف: أقل من 30%</div>
          <div className="progress-bar"><div className="progress-fill" style={{ width: Math.min(calc.foodCostPct, 100) + "%", background: calc.foodCostPct > 35 ? "var(--red)" : "var(--accent)" }} /></div>
        </div>
        <div className="kpi-card green">
          <div className="kpi-label">إجمالي الربح</div>
          <div className="kpi-value">{fmtC(calc.grossProfit)}</div>
          <div className="kpi-sub">نسبة الربح: {fmtPct(calc.grossProfitPct)}</div>
        </div>
        <div className="kpi-card blue">
          <div className="kpi-label">إجمالي الإيرادات</div>
          <div className="kpi-value">{fmtC(calc.totalRevenue)}</div>
          <div className="kpi-sub">{items.length} مادة خام</div>
        </div>
        <div className="kpi-card red">
          <div className="kpi-label">قيمة الانحراف</div>
          <div className="kpi-value">{fmtC(Math.abs(calc.totalVarianceVal))}</div>
          <div className="kpi-sub">نسبة: {fmtPct(calc.variancePct)}</div>
        </div>
        <div className="kpi-card purple">
          <div className="kpi-label">% الهدر</div>
          <div className="kpi-value">{fmtPct(calc.wasteValPct)}</div>
          <div className="kpi-sub">قيمة: {fmtC(calc.totalWasteCost)}</div>
        </div>
        <div className="kpi-card orange">
          <div className="kpi-label">دوران المخزون</div>
          <div className="kpi-value">{fmt(calc.inventoryTurnover, 1)}x</div>
          <div className="kpi-sub">كلما زاد كان أفضل</div>
        </div>
      </div>

      <div className="two-col">
        <div className="card">
          <div className="card-title">أداء قائمة الطعام</div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>الصنف</th><th>التكلفة المعيارية</th><th>سعر البيع</th><th>% التكلفة</th></tr></thead>
              <tbody>
                {recipes.map(r => {
                  const rc = calc.recipeCosts[r.id];
                  const pct = rc?.foodCostPct || 0;
                  return <tr key={r.id}>
                    <td className="td-main">{r.name}</td>
                    <td className="td-mono">{fmtC(rc?.stdCost || 0)}</td>
                    <td className="td-mono">{fmtC(r.sellingPrice)}</td>
                    <td><span style={{ color: pct > 35 ? "var(--red)" : pct > 30 ? "var(--accent)" : "var(--green)", fontWeight: 800 }}>{fmtPct(pct)}</span></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div className="card">
          <div className="card-title">🔴 أعلى حالات القصور</div>
          {topShorts.length === 0
            ? <div style={{ color: "var(--green)", fontSize: 14, textAlign: "center", padding: "20px 0" }}>✓ لا يوجد قصور في المخزون</div>
            : <div className="table-wrap">
              <table>
                <thead><tr><th>الصنف</th><th>كمية القصور</th><th>قيمة القصور</th></tr></thead>
                <tbody>
                  {topShorts.map(r => <tr key={r.id}>
                    <td className="td-main">{r.name}</td>
                    <td className="td-mono variance-neg">{fmt(r.varianceQty)} {r.uom}</td>
                    <td className="td-mono variance-neg">{fmtC(r.varianceVal)}</td>
                  </tr>)}
                </tbody>
              </table>
            </div>}
        </div>
      </div>

      <div className="card">
        <div className="card-title">الملخص المالي</div>
        <div className="report-summary">
          <div className="summary-item"><div className="summary-label">إجمالي الإيرادات</div><div className="summary-value" style={{ color: "var(--blue)" }}>{fmtC(calc.totalRevenue)}</div></div>
          <div className="summary-item"><div className="summary-label">تكلفة الطعام</div><div className="summary-value" style={{ color: "var(--accent)" }}>{fmtC(calc.totalTheoConsumptionVal)}</div></div>
          <div className="summary-item"><div className="summary-label">تكلفة الهدر</div><div className="summary-value" style={{ color: "var(--red)" }}>{fmtC(calc.totalWasteCost)}</div></div>
          <div className="summary-item"><div className="summary-label">إجمالي المشتريات</div><div className="summary-value" style={{ color: "var(--purple)" }}>{fmtC(calc.totalPurchaseCost)}</div></div>
          <div className="summary-item"><div className="summary-label">إجمالي الربح</div><div className="summary-value" style={{ color: "var(--green)" }}>{fmtC(calc.grossProfit)}</div></div>
        </div>
      </div>
    </div>
  );
}

// Wrap with ErrorBoundary — أخطاء هذا الموديول لا تؤثر على بقية النظام
const DashboardSafe = withErrorBoundary(Dashboard, 'Dashboard');
export default DashboardSafe;

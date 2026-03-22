import { useMemo } from 'react';

// ══════════════════════════════════════════════════════════════
// محرك الحسابات — O-Cash v5.0
// مغلّف بـ try/catch — أخطاؤه لا توقف التطبيق
// ══════════════════════════════════════════════════════════════

const EMPTY_RESULT = {
  recipeCosts: {}, reportRows: [],
  totalRevenue: 0, totalPurchaseCost: 0, totalTheoConsumptionVal: 0,
  totalWasteCost: 0, totalVarianceVal: 0, totalAvailVal: 0,
  foodCostPct: 0, wasteValPct: 0, variancePct: 0,
  grossProfit: 0, grossProfitPct: 0, inventoryTurnover: 0,
};

// safe number — يرجع 0 بدل NaN/undefined/null
const sn = (v) => (isFinite(+v) ? +v : 0);

function useCalcEngine(items, recipes, purchases, sales, waste, transfers, balances, costingMethod, branchFilter) {
  return useMemo(() => {
    // defensive — لو البيانات مش arrays ترجع empty result
    if (!Array.isArray(items) || !Array.isArray(recipes) ||
        !Array.isArray(purchases) || !Array.isArray(sales)) {
      return EMPTY_RESULT;
    }

    try {
      // ── item lookup map ─────────────────────────────────────
      const itemMap = {};
      items.forEach(i => { if (i?.id) itemMap[i.id] = i; });

      // ── recipe costs ────────────────────────────────────────
      const recipeCosts = {};
      recipes.forEach(r => {
        if (!r?.id) return;
        const stdCost = (r.ingredients || []).reduce((sum, ing) => {
          if (!ing?.itemId) return sum;
          const item = itemMap[ing.itemId];
          return sum + (item ? sn(item.cost) * sn(ing.qty) : 0);
        }, 0);
        recipeCosts[r.id] = {
          stdCost,
          foodCostPct: sn(r.sellingPrice) > 0 ? (stdCost / sn(r.sellingPrice)) * 100 : 0,
        };
      });

      // ── branch filter ────────────────────────────────────────
      const bf = branchFilter;
      const filteredSales     = bf === 'ALL' ? sales     : sales.filter(s => s?.branchId === bf);
      const filteredPurchases = bf === 'ALL' ? purchases : purchases.filter(p => p?.branchId === bf);
      // الهدر الفعّال = temp_posted + final_posted (كلاهما يدخل الحساب)
      // دعم الحقل القديم transferred=true كـ temp_posted للتوافق
      const allWaste = bf === 'ALL' ? (waste||[]) : (waste||[]).filter(w => w?.branchId === bf);
      const filteredWaste = allWaste.filter(w => {
        const st = w?.status;
        // دعم الحقل القديم
        if (!st) return !!w?.transferred;
        return st === 'temp_posted' || st === 'final_posted';
      });

      // ── current cycle sales ──────────────────────────────────
      const hasPosted   = filteredSales.some(s => s?.posted === true);
      const hasUnposted = filteredSales.some(s => !s?.posted && sn(s?.qty) > 0);
      const currentCycleSales = (hasPosted && !hasUnposted)
        ? filteredSales.filter(s => s?.posted && sn(s?.qty) > 0)
        : filteredSales.filter(s => !s?.posted && sn(s?.qty) > 0);

      // ── revenue ──────────────────────────────────────────────
      let totalRevenue = 0;
      currentCycleSales.forEach(s => {
        const r = recipes.find(r => r?.id === s?.recipeId);
        if (r) totalRevenue += sn(r.sellingPrice) * sn(s.qty);
      });

      // ── theoretical consumption ──────────────────────────────
      const theoreticalConsumption = {};
      recipes.forEach(r => {
        if (!r?.id) return;
        const soldQty = currentCycleSales
          .filter(s => s?.recipeId === r.id)
          .reduce((sum, s) => sum + sn(s.qty), 0);
        (r.ingredients || []).forEach(ing => {
          if (!ing?.itemId) return;
          theoreticalConsumption[ing.itemId] = (theoreticalConsumption[ing.itemId] || 0) + sn(ing.qty) * soldQty;
        });
      });

      // ── waste & purchases by item ────────────────────────────
      // uniqueWaste: نزيل التكرار بالـ id (لو نفس الحركة مرت من temp → final)
      const seenWasteIds = new Set();
      const uniqueWaste  = filteredWaste.filter(w => {
        if (!w?.id || seenWasteIds.has(w.id)) return false;
        seenWasteIds.add(w.id);
        return true;
      });
      const wasteByItem = {};
      uniqueWaste.forEach(w => {
        if (!w?.itemId) return;
        wasteByItem[w.itemId] = (wasteByItem[w.itemId] || 0) + sn(w.qty);
      });

      const purchByItem = {};
      let totalPurchaseCost = 0;
      filteredPurchases.forEach(p => {
        if (!p?.itemId) return;
        purchByItem[p.itemId] = (purchByItem[p.itemId] || 0) + sn(p.qty);
        totalPurchaseCost += sn(p.qty) * sn(p.unitCost);
      });

      // ── transfers ─────────────────────────────────────────────
      // فقط التحويلات المرحّلة (temp_posted أو final_posted) تدخل الحساب
      const transferOutByItem = {};
      const transferInByItem  = {};
      (transfers || []).forEach(t => {
        if (!t?.itemId) return;
        // فلتر الحالة: الشكل الجديد (status) أو القديم (confirmed/transferred)
        const st = t?.status;
        const isPosted = st
          ? (st === 'temp_posted' || st === 'final_posted')
          : !!(t?.confirmed || t?.transferred);
        if (!isPosted) return;
        if (bf === 'ALL' || t.fromBranch === bf)
          transferOutByItem[t.itemId] = (transferOutByItem[t.itemId] || 0) + sn(t.qty);
        if (bf === 'ALL' || t.toBranch === bf)
          transferInByItem[t.itemId]  = (transferInByItem[t.itemId]  || 0) + sn(t.qty);
      });

      // ── branch balance helper ─────────────────────────────────
      // يدعم الشكل القديم (array) والجديد ({ rows, history, currentPeriod, status })
      const getRows = (branchData) => {
        if (!branchData) return [];
        if (Array.isArray(branchData)) return branchData;          // شكل قديم
        if (Array.isArray(branchData.rows)) return branchData.rows; // شكل جديد
        return [];
      };

      const getBranchBalance = (itemId) => {
        if (!balances || typeof balances !== 'object') return { openQty:0, openValue:0, closeQty:0, closeValue:0 };
        if (bf === 'ALL') {
          let openQty=0, openValue=0, closeQty=0, closeValue=0;
          Object.keys(balances).forEach(brId => {
            const row = getRows(balances[brId]).find(b => b?.itemId === itemId);
            if (row) { openQty+=sn(row.openQty); openValue+=sn(row.openValue); closeQty+=sn(row.closeQty); closeValue+=sn(row.closeValue); }
          });
          return { openQty, openValue, closeQty, closeValue };
        }
        const row = getRows(balances[bf]).find(b => b?.itemId === itemId);
        return row ? { openQty:sn(row.openQty), openValue:sn(row.openValue), closeQty:sn(row.closeQty), closeValue:sn(row.closeValue) }
                   : { openQty:0, openValue:0, closeQty:0, closeValue:0 };
      };

      // ── report rows ──────────────────────────────────────────
      const reportRows = items.map(item => {
        if (!item?.id) return null;
        try {
          const bal         = getBranchBalance(item.id);
          const openQty     = bal.openQty;
          const openVal     = bal.openValue;
          const purchQty    = purchByItem[item.id] || 0;
          const purchVal    = filteredPurchases
            .filter(p => p?.itemId === item.id)
            .reduce((s, p) => s + sn(p.qty) * sn(p.unitCost), 0);
          const transInQty  = transferInByItem[item.id]  || 0;
          const transOutQty = transferOutByItem[item.id] || 0;
          const transInVal  = transInQty  * sn(item.cost);
          const transOutVal = transOutQty * sn(item.cost);

          const totalAvailQty = openQty + purchQty + transInQty;
          const totalAvailVal = openVal + purchVal + transInVal;
          const avgCost       = totalAvailQty > 0 ? totalAvailVal / totalAvailQty : sn(item.cost);
          const unitCost      = costingMethod === 'FIFO' ? sn(item.cost) : avgCost;

          const available         = totalAvailQty - transOutQty;
          const availableVal      = totalAvailVal - transOutVal;
          const theoConsumption   = theoreticalConsumption[item.id] || 0;
          const theoConsumptionVal= theoConsumption * unitCost;
          const wasteQty          = wasteByItem[item.id] || 0;
          const wasteVal          = wasteQty * unitCost;
          const expectedEnding    = available - theoConsumption - wasteQty;
          const expectedEndingVal = expectedEnding * unitCost;
          const actualEnding      = bal.closeQty;
          const actualEndingVal   = bal.closeValue;
          const varianceQty       = actualEnding - expectedEnding;
          const varianceVal       = varianceQty * unitCost;

          return {
            ...item, openQty, openVal, purchQty, purchVal,
            transInQty, transOutQty, transInVal, transOutVal,
            available, availableVal, theoConsumption, theoConsumptionVal,
            wasteQty, wasteVal, expectedEnding, expectedEndingVal,
            actualEnding, actualEndingVal, varianceQty, varianceVal, unitCost,
            status: Math.abs(varianceQty) < 0.01 ? 'مطابق' : varianceQty > 0 ? 'زيادة' : 'قصور',
          };
        } catch (rowErr) {
          console.error(`[CalcEngine] Error processing item ${item.id}:`, rowErr);
          return { ...item, status:'خطأ', varianceQty:0, varianceVal:0, theoConsumption:0 };
        }
      }).filter(Boolean);

      // ── totals ───────────────────────────────────────────────
      const totalTheoConsumptionVal = reportRows.reduce((s, r) => s + r.theoConsumptionVal, 0);
      const totalVarianceVal        = reportRows.reduce((s, r) => s + r.varianceVal, 0);
      const totalWasteCost          = reportRows.reduce((s, r) => s + r.wasteVal, 0);
      const totalAvailVal           = reportRows.reduce((s, r) => s + r.availableVal, 0);
      const foodCostPct    = totalRevenue > 0 ? (totalTheoConsumptionVal / totalRevenue) * 100 : 0;
      const wasteValPct    = totalTheoConsumptionVal > 0 ? (totalWasteCost / totalTheoConsumptionVal) * 100 : 0;
      const variancePct    = totalTheoConsumptionVal > 0 ? (Math.abs(totalVarianceVal) / totalTheoConsumptionVal) * 100 : 0;
      const grossProfit    = totalRevenue - totalTheoConsumptionVal;
      const grossProfitPct = totalRevenue > 0 ? (grossProfit / totalRevenue) * 100 : 0;
      const inventoryTurnover = totalAvailVal > 0 ? totalTheoConsumptionVal / (totalAvailVal / 2) : 0;

      return {
        recipeCosts, reportRows, totalRevenue, totalPurchaseCost, totalTheoConsumptionVal,
        totalWasteCost, totalVarianceVal, totalAvailVal, foodCostPct, wasteValPct, variancePct,
        grossProfit, grossProfitPct, inventoryTurnover,
      };

    } catch (err) {
      console.error('[useCalcEngine] Fatal error:', err);
      return EMPTY_RESULT;
    }
  }, [items, recipes, purchases, sales, waste, transfers, balances, costingMethod, branchFilter]);
}

export default useCalcEngine;

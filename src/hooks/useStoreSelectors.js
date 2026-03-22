// src/hooks/useStoreSelectors.js
// ══════════════════════════════════════════════════════════════════════════
//  Optimized Store Selectors — O-Cash v5.0
//
//  المشكلة الحالية:
//  const { items, recipes, suppliers } = useCatalogStore()
//  → Zustand بيعمل re-render لما أي حاجة في الـ store تتغير
//  → حتى لو الـ component بيستخدم items فقط
//
//  الحل:
//  useShallow selector → re-render فقط لما القيم المطلوبة تتغير فعلاً
//
//  الاستخدام:
//  const { items, setItems } = useCatalogSelectors.items();
//  → re-render فقط لما items تتغير — مش لما recipes تتغير
// ══════════════════════════════════════════════════════════════════════════

import { useShallow } from 'zustand/react/shallow';
import { useBranchStore }     from '../stores/useBranchStore';
import { useCatalogStore }    from '../stores/useCatalogStore';
import { useOperationsStore } from '../stores/useOperationsStore';
import { useWarehouseStore }  from '../stores/useWarehouseStore';
import { useFinanceStore }    from '../stores/useFinanceStore';
import { useHRStore }         from '../stores/useHRStore';

// ══════════════════════════════════════════════════════════════════════════
//  Branch Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useBranchSelectors = {
  all: () => useBranchStore(useShallow(s => ({
    branches:       s.branches,
    branchFilter:   s.branchFilter,
    setBranches:    s.setBranches,
    setBranchFilter:s.setBranchFilter,
  }))),
  branches:    () => useBranchStore(s => s.branches),
  branchFilter:() => useBranchStore(s => s.branchFilter),
};

// ══════════════════════════════════════════════════════════════════════════
//  Catalog Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useCatalogSelectors = {
  items: () => useCatalogStore(useShallow(s => ({
    items:    s.items,
    setItems: s.setItems,
  }))),
  recipes: () => useCatalogStore(useShallow(s => ({
    recipes:    s.recipes,
    setRecipes: s.setRecipes,
  }))),
  suppliers: () => useCatalogStore(useShallow(s => ({
    suppliers:    s.suppliers,
    setSuppliers: s.setSuppliers,
  }))),
  categories: () => useCatalogStore(useShallow(s => ({
    itemCategories:    s.itemCategories,
    setItemCategories: s.setItemCategories,
  }))),
  // للـ modules اللي محتاجة items + recipes معاً
  itemsAndRecipes: () => useCatalogStore(useShallow(s => ({
    items:      s.items,
    recipes:    s.recipes,
    setItems:   s.setItems,
    setRecipes: s.setRecipes,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Operations Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useOperationsSelectors = {
  sales: () => useOperationsStore(useShallow(s => ({
    sales:          s.sales,
    salesEntries:   s.salesEntries,
    setSales:       s.setSales,
    setSalesEntries:s.setSalesEntries,
    postSales:      s.postSales,
  }))),
  purchases: () => useOperationsStore(useShallow(s => ({
    purchases:    s.purchases,
    setPurchases: s.setPurchases,
  }))),
  waste: () => useOperationsStore(useShallow(s => ({
    waste:    s.waste,
    setWaste: s.setWaste,
    addWaste: s.addWaste,
  }))),
  transfers: () => useOperationsStore(useShallow(s => ({
    transfers:    s.transfers,
    setTransfers: s.setTransfers,
    addTransfer:  s.addTransfer,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Finance Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useFinanceSelectors = {
  expenses: () => useFinanceStore(useShallow(s => ({
    expenses:    s.expenses,
    setExpenses: s.setExpenses,
    addExpense:  s.addExpense,
  }))),
  cashSales: () => useFinanceStore(useShallow(s => ({
    cashSales:    s.cashSales,
    setCashSales: s.setCashSales,
  }))),
  vault: () => useFinanceStore(useShallow(s => ({
    vaultTx:             s.vaultTx,
    mainVaultTx:         s.mainVaultTx,
    setVaultTx:          s.setVaultTx,
    setMainVaultTx:      s.setMainVaultTx,
    addBranchVaultTx:    s.addBranchVaultTx,
    addMainVaultTx:      s.addMainVaultTx,
    getBranchVaultBalances: s.getBranchVaultBalances,
    getMainVaultBalance:    s.getMainVaultBalance,
  }))),
  supplierPayments: () => useFinanceStore(useShallow(s => ({
    supplierPayments:    s.supplierPayments,
    setSupplierPayments: s.setSupplierPayments,
    addSupplierPayment:  s.addSupplierPayment,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  HR Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useHRSelectors = {
  employees: () => useHRStore(useShallow(s => ({
    employees:      s.employees,
    setEmployees:   s.setEmployees,
    addEmployee:    s.addEmployee,
    updateEmployee: s.updateEmployee,
    deleteEmployee: s.deleteEmployee,
  }))),
  loans: () => useHRStore(useShallow(s => ({
    loans:      s.loans,
    setLoans:   s.setLoans,
    addLoan:    s.addLoan,
    updateLoan: s.updateLoan,
  }))),
  payroll: () => useHRStore(useShallow(s => ({
    payroll:            s.payroll,
    setPayroll:         s.setPayroll,
    addPayrollEntry:    s.addPayrollEntry,
    updatePayrollEntry: s.updatePayrollEntry,
  }))),
  // للـ payroll closing — محتاج الثلاثة
  all: () => useHRStore(useShallow(s => ({
    employees:          s.employees,
    loans:              s.loans,
    payroll:            s.payroll,
    setLoans:           s.setLoans,
    addPayrollEntry:    s.addPayrollEntry,
    updatePayrollEntry: s.updatePayrollEntry,
  }))),
};

// ══════════════════════════════════════════════════════════════════════════
//  Warehouse Selectors
// ══════════════════════════════════════════════════════════════════════════
export const useWarehouseSelectors = {
  inbound: () => useWarehouseStore(useShallow(s => ({
    inbound:      s.inbound,
    setInbound:   s.setInbound,
    addInbound:   s.addInbound,
    deleteInbound:s.deleteInbound,
  }))),
  outbound: () => useWarehouseStore(useShallow(s => ({
    outbound:      s.outbound,
    setOutbound:   s.setOutbound,
    addOutbound:   s.addOutbound,
  }))),
  balances: () => useWarehouseStore(useShallow(s => ({
    balances:             s.balances,
    setBalances:          s.setBalances,
    updateBranchBalances: s.updateBranchBalances,
  }))),
  stock: () => useWarehouseStore(useShallow(s => ({
    inbound:     s.inbound,
    outbound:    s.outbound,
    balances:    s.balances,
    getItemStock:s.getItemStock,
  }))),
};

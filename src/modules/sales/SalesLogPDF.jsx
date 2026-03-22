// src/modules/sales/SalesLogPDF.jsx
// ══════════════════════════════════════════════════════════════════════════
//  SalesLogPDF — صفحة Preview جاهزة للطباعة + حفظ PDF
//  تُستخدم window.print() مع @media print CSS
//  لا تحتاج مكتبة خارجية — تعمل في كل browser
// ══════════════════════════════════════════════════════════════════════════

import { useMemo, useEffect, useRef } from 'react';
import { fmtC }                       from '../../utils/helpers';

function formatDateAr(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      weekday:'long', year:'numeric', month:'long', day:'numeric',
    });
  } catch { return isoDate; }
}

function formatDateShort(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      year:'numeric', month:'short', day:'numeric',
    });
  } catch { return isoDate; }
}

// ══════════════════════════════════════════════════════════════════════════
export default function SalesLogPDF({ group, recipes = [], onClose }) {
  const printRef = useRef(null);

  if (!group) return null;

  // ── بناء صفوف التفاصيل ───────────────────────────────────────────────
  const rows = useMemo(() => {
    return (group.entries || [])
      .filter(e => e.qty > 0)
      .map((e, i) => {
        const recipe = recipes.find(r => r.id === e.recipeId);
        return {
          no:        i + 1,
          name:      recipe?.name || e.itemName || e.recipeId,
          category:  recipe?.category || '—',
          qty:       e.qty,
          unitPrice: e.unitPrice || recipe?.sellingPrice || 0,
          total:     e.total || e.qty * (e.unitPrice || recipe?.sellingPrice || 0),
          saleType:  e.saleType || 'صالة',
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
  }, [group.entries, recipes]);

  const grandTotal = rows.reduce((s, r) => s + r.total, 0);
  const totalQty   = rows.reduce((s, r) => s + r.qty, 0);
  const printedAt  = new Date().toLocaleString('ar-EG');

  // ── طباعة تلقائية عند الفتح ────────────────────────────────────────
  const handlePrint = () => {
    window.print();
  };

  return (
    <>
      {/* ── Print CSS ─────────────────────────────────────────────────── */}
      <style>{`
        @media print {
          body > * { display: none !important; }
          #sales-log-pdf-root { display: block !important; }
          #sales-log-pdf-root .no-print { display: none !important; }
          @page {
            size: A4;
            margin: 15mm 20mm;
          }
        }
        @media screen {
          #sales-log-pdf-root .print-only { display: none; }
        }
      `}</style>

      {/* ── Overlay (screen only) ─────────────────────────────────────── */}
      <div
        className="no-print"
        style={{
          position:'fixed', inset:0, background:'rgba(0,0,0,0.7)',
          zIndex:9950, display:'flex', alignItems:'flex-start',
          justifyContent:'center', padding:'20px', overflowY:'auto',
        }}
        onClick={e => e.target === e.currentTarget && onClose?.()}
      >
        {/* Action Bar */}
        <div style={{
          position:'fixed', top:16, left:'50%', transform:'translateX(-50%)',
          display:'flex', gap:10, zIndex:9960,
          background:'var(--surface)', padding:'10px 16px',
          borderRadius:12, border:'1px solid var(--border)',
          boxShadow:'0 8px 24px rgba(0,0,0,0.3)',
        }}>
          <button
            onClick={handlePrint}
            style={{
              display:'flex', alignItems:'center', gap:8,
              padding:'9px 20px', borderRadius:8, cursor:'pointer',
              background:'var(--red)', border:'none', color:'#fff',
              fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800,
            }}
          >
            🖨️ طباعة / حفظ PDF
          </button>
          <button
            onClick={onClose}
            style={{
              padding:'9px 16px', borderRadius:8, cursor:'pointer',
              background:'var(--surface2)', border:'1px solid var(--border)',
              color:'var(--text2)', fontFamily:"'Cairo',sans-serif",
              fontSize:12, fontWeight:700,
            }}
          >
            ✕ إغلاق
          </button>
        </div>

        {/* PDF Document */}
        <div style={{ marginTop:70, width:'100%', maxWidth:780 }}>
          <PDFDocument group={group} rows={rows} grandTotal={grandTotal} totalQty={totalQty} printedAt={printedAt} />
        </div>
      </div>

      {/* ── Print version (full screen when printing) ─────────────────── */}
      <div
        id="sales-log-pdf-root"
        className="print-only"
        style={{ display:'none' }}
      >
        <PDFDocument group={group} rows={rows} grandTotal={grandTotal} totalQty={totalQty} printedAt={printedAt} isPrint />
      </div>
    </>
  );
}

// ── PDF Document Layout ────────────────────────────────────────────────────
function PDFDocument({ group, rows, grandTotal, totalQty, printedAt, isPrint = false }) {
  const pageStyle = {
    background:   '#ffffff',
    color:        '#111111',
    fontFamily:   "'Cairo', 'Arial', sans-serif",
    direction:    'rtl',
    padding:      isPrint ? '0' : '32px 36px',
    borderRadius: isPrint ? 0 : 12,
    border:       isPrint ? 'none' : '1px solid #e0e0e0',
    boxShadow:    isPrint ? 'none' : '0 4px 24px rgba(0,0,0,0.15)',
  };

  return (
    <div style={pageStyle}>

      {/* ── رأس الصفحة ───────────────────────────────────────────────── */}
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'flex-start',
        marginBottom:24, paddingBottom:16,
        borderBottom:'2px solid #111',
      }}>
        <div>
          <div style={{ fontSize:22, fontWeight:900, color:'#111', marginBottom:4 }}>
            تقرير المبيعات المرحّلة
          </div>
          <div style={{ fontSize:12, color:'#555' }}>
            O-Cash v5.0 — نظام رقابة تكاليف المطاعم
          </div>
        </div>
        <div style={{ textAlign:'left' }}>
          <div style={{
            background:'#111', color:'#fff',
            padding:'6px 14px', borderRadius:6,
            fontSize:12, fontWeight:700, marginBottom:6,
          }}>
            مكتمل ✅
          </div>
          <div style={{ fontSize:11, color:'#666', textAlign:'right' }}>
            طُبع: {printedAt}
          </div>
        </div>
      </div>

      {/* ── بيانات الترحيلة ──────────────────────────────────────────── */}
      <div style={{
        display:'grid', gridTemplateColumns:'1fr 1fr 1fr',
        gap:16, marginBottom:24,
        padding:16, background:'#f8f8f8',
        borderRadius:8, border:'1px solid #e8e8e8',
      }}>
        <InfoBlock label="تاريخ الترحيل" value={formatDateAr(group.date)} />
        <InfoBlock label="الفرع"          value={group.branchName} />
        <InfoBlock label="عدد الأصناف"   value={`${rows.length} صنف`} />
      </div>

      {/* ── جدول التفاصيل ────────────────────────────────────────────── */}
      <table style={{
        width:'100%', borderCollapse:'collapse',
        marginBottom:20, fontSize:12,
      }}>
        <thead>
          <tr style={{ background:'#111', color:'#fff' }}>
            {['#','اسم الصنف','التصنيف','النوع','الكمية','سعر الوحدة','الإجمالي'].map(h => (
              <th key={h} style={{
                padding:'9px 12px', textAlign:'right', fontWeight:700,
                fontSize:11, whiteSpace:'nowrap',
              }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, idx) => (
            <tr key={idx} style={{
              background: idx % 2 === 0 ? '#ffffff' : '#f8f8f8',
              borderBottom:'1px solid #e8e8e8',
            }}>
              <td style={{ padding:'8px 12px', color:'#888', fontSize:11 }}>{row.no}</td>
              <td style={{ padding:'8px 12px', fontWeight:700 }}>{row.name}</td>
              <td style={{ padding:'8px 12px', color:'#666' }}>{row.category}</td>
              <td style={{ padding:'8px 12px', color:'#666' }}>{row.saleType}</td>
              <td style={{ padding:'8px 12px', fontWeight:800, textAlign:'center' }}>{row.qty}</td>
              <td style={{ padding:'8px 12px', fontFamily:'monospace', color:'#555' }}>
                {row.unitPrice.toLocaleString('ar-EG', { minimumFractionDigits:2 })} ج.م
              </td>
              <td style={{ padding:'8px 12px', fontFamily:'monospace', fontWeight:900, color:'#1a7a4a' }}>
                {row.total.toLocaleString('ar-EG', { minimumFractionDigits:2 })} ج.م
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr style={{ background:'#111', color:'#fff', borderTop:'2px solid #111' }}>
            <td colSpan={3} style={{ padding:'11px 12px', fontWeight:800, fontSize:13 }}>
              الإجمالي الكلي
            </td>
            <td style={{ padding:'11px 12px' }} />
            <td style={{ padding:'11px 12px', fontWeight:900, textAlign:'center', fontSize:14 }}>
              {totalQty}
            </td>
            <td style={{ padding:'11px 12px' }} />
            <td style={{ padding:'11px 12px', fontFamily:'monospace', fontWeight:900, fontSize:16 }}>
              {grandTotal.toLocaleString('ar-EG', { minimumFractionDigits:2 })} ج.م
            </td>
          </tr>
        </tfoot>
      </table>

      {/* ── ملخص سريع ────────────────────────────────────────────────── */}
      <div style={{
        display:'grid', gridTemplateColumns:'repeat(3,1fr)',
        gap:12, marginBottom:24,
      }}>
        <SummaryBox label="إجمالي الإيراد" value={fmtCAr(grandTotal)} highlight />
        <SummaryBox label="إجمالي الكمية"  value={`${totalQty} وحدة`} />
        <SummaryBox label="عدد الأصناف"    value={`${rows.length} صنف`} />
      </div>

      {/* ── تذييل الصفحة ─────────────────────────────────────────────── */}
      <div style={{
        borderTop:'1px solid #ddd', paddingTop:14,
        display:'flex', justifyContent:'space-between',
        fontSize:10, color:'#999',
      }}>
        <span>O-Cash v5.0 — تقرير المبيعات المرحّلة</span>
        <span>التاريخ: {formatDateShort(group.date)} | الفرع: {group.branchName}</span>
      </div>
    </div>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────
function InfoBlock({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:10, color:'#888', fontWeight:700, marginBottom:3, textTransform:'uppercase' }}>
        {label}
      </div>
      <div style={{ fontSize:14, fontWeight:800, color:'#111' }}>
        {value}
      </div>
    </div>
  );
}

function SummaryBox({ label, value, highlight = false }) {
  return (
    <div style={{
      padding:'12px 16px', borderRadius:8,
      background: highlight ? '#111' : '#f4f4f4',
      border:`1px solid ${highlight ? '#111' : '#e0e0e0'}`,
      textAlign:'center',
    }}>
      <div style={{ fontSize:10, color: highlight ? '#aaa' : '#888', marginBottom:4 }}>
        {label}
      </div>
      <div style={{
        fontSize:16, fontWeight:900, fontFamily:'monospace',
        color: highlight ? '#4ade80' : '#111',
      }}>
        {value}
      </div>
    </div>
  );
}

function fmtCAr(n) {
  return (isFinite(+n) ? +n : 0).toLocaleString('ar-EG', { minimumFractionDigits:2 }) + ' ج.م';
}

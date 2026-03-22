// src/modules/posting/PostingLogPDF.jsx
// ══════════════════════════════════════════════════════════════════════════
//  PostingLogPDF — صفحة Print-Friendly للهدر والتسويات
//  يستخدم window.print() — بدون مكتبة خارجية
//  يعمل مع waste و adjustment عبر نفس الـ component
// ══════════════════════════════════════════════════════════════════════════

import { useMemo } from 'react';
import { POSTING_TYPES, formatDateFull } from './postingHelpers';

function fmtCAr(n) {
  return (isFinite(+n) ? +n : 0).toLocaleString('ar-EG', { minimumFractionDigits:2 }) + ' ج.م';
}
function shortDate(isoDate) {
  if (!isoDate) return '—';
  try {
    return new Date(isoDate).toLocaleDateString('ar-EG', {
      year:'numeric', month:'short', day:'numeric',
    });
  } catch { return isoDate; }
}

// ══════════════════════════════════════════════════════════════════════════
export default function PostingLogPDF({ group, onClose }) {
  if (!group) return null;

  const typeCfg  = POSTING_TYPES[group.type] || POSTING_TYPES.waste;
  const entries  = group.entries || [];
  const totalValue = entries.reduce((s, e) => s + (e.value || 0), 0);
  const totalQty   = entries.reduce((s, e) => s + (e.qty  || 0), 0);
  const printedAt  = new Date().toLocaleString('ar-EG');

  return (
    <>
      <style>{`
        @media print {
          body > * { display: none !important; }
          #posting-pdf-root { display: block !important; }
          #posting-pdf-root .no-print { display: none !important; }
          @page { size: A4; margin: 15mm 20mm; }
        }
        @media screen {
          #posting-pdf-root .print-only { display: none; }
        }
      `}</style>

      {/* ── Screen overlay ────────────────────────────────────────────── */}
      <div className="no-print" style={{
        position:'fixed', inset:0, background:'rgba(0,0,0,0.72)',
        zIndex:9950, display:'flex', alignItems:'flex-start',
        justifyContent:'center', padding:20, overflowY:'auto',
      }}
        onClick={e => e.target === e.currentTarget && onClose?.()}
      >
        {/* Action bar */}
        <div style={{
          position:'fixed', top:16, left:'50%', transform:'translateX(-50%)',
          display:'flex', gap:10, zIndex:9960,
          background:'var(--surface)', padding:'10px 16px', borderRadius:12,
          border:'1px solid var(--border)', boxShadow:'0 8px 24px rgba(0,0,0,0.3)',
        }}>
          <button onClick={() => window.print()} style={{
            display:'flex', alignItems:'center', gap:8,
            padding:'9px 20px', borderRadius:8, cursor:'pointer',
            background:'var(--red)', border:'none', color:'#fff',
            fontFamily:"'Cairo',sans-serif", fontSize:13, fontWeight:800,
          }}>
            🖨️ طباعة / حفظ PDF
          </button>
          <button onClick={onClose} style={{
            padding:'9px 16px', borderRadius:8, cursor:'pointer',
            background:'var(--surface2)', border:'1px solid var(--border)',
            color:'var(--text2)', fontFamily:"'Cairo',sans-serif",
            fontSize:12, fontWeight:700,
          }}>
            ✕ إغلاق
          </button>
        </div>

        {/* Preview */}
        <div style={{ marginTop:70, width:'100%', maxWidth:760 }}>
          <Document
            group={group} typeCfg={typeCfg} entries={entries}
            totalValue={totalValue} totalQty={totalQty} printedAt={printedAt}
          />
        </div>
      </div>

      {/* ── Print version ─────────────────────────────────────────────── */}
      <div id="posting-pdf-root" className="print-only" style={{ display:'none' }}>
        <Document
          group={group} typeCfg={typeCfg} entries={entries}
          totalValue={totalValue} totalQty={totalQty} printedAt={printedAt}
          isPrint
        />
      </div>
    </>
  );
}

// ── Document ───────────────────────────────────────────────────────────────
function Document({ group, typeCfg, entries, totalValue, totalQty, printedAt, isPrint = false }) {
  const inEntries  = group.type === 'adjustment' ? entries.filter(e => e.direction === 'in')  : [];
  const outEntries = group.type === 'adjustment' ? entries.filter(e => e.direction === 'out') : [];

  return (
    <div style={{
      background:'#ffffff', color:'#111111',
      fontFamily:"'Cairo', 'Arial', sans-serif", direction:'rtl',
      padding: isPrint ? 0 : '32px 36px',
      borderRadius: isPrint ? 0 : 12,
      border: isPrint ? 'none' : '1px solid #e0e0e0',
      boxShadow: isPrint ? 'none' : '0 4px 24px rgba(0,0,0,0.15)',
    }}>

      {/* ── رأس الصفحة ───────────────────────────────────────────────── */}
      <div style={{
        display:'flex', justifyContent:'space-between', alignItems:'flex-start',
        marginBottom:24, paddingBottom:16, borderBottom:'2px solid #111',
      }}>
        <div>
          <div style={{ fontSize:22, fontWeight:900, color:'#111', marginBottom:4 }}>
            تقرير {typeCfg.labelFull}
          </div>
          <div style={{ fontSize:12, color:'#666' }}>
            O-Cash v5.0 — نظام رقابة تكاليف المطاعم
          </div>
        </div>
        <div style={{ textAlign:'left' }}>
          <div style={{
            padding:'5px 14px', borderRadius:6, fontSize:12, fontWeight:700, marginBottom:6,
            background: typeCfg.color, color:'#fff',
            display:'inline-block',
          }}>
            {typeCfg.icon} {typeCfg.label}
          </div>
          <div style={{ fontSize:11, color:'#888', textAlign:'right' }}>
            طُبع: {printedAt}
          </div>
        </div>
      </div>

      {/* ── بيانات الترحيلة ──────────────────────────────────────────── */}
      <div style={{
        display:'grid',
        gridTemplateColumns: group.type === 'transfer' ? '1fr 1fr 1fr 1fr' : '1fr 1fr 1fr',
        gap:16, marginBottom:24,
        padding:16, background:'#f8f8f8', borderRadius:8, border:'1px solid #e8e8e8',
      }}>
        <InfoBlock label="التاريخ"    value={formatDateFull(group.date)} />
        {group.type === 'transfer' ? (
          <>
            <InfoBlock label="من فرع"  value={group.fromBranchName || group.branchName} />
            <InfoBlock label="إلى فرع" value={group.toBranchName || '—'} />
          </>
        ) : (
          <InfoBlock label="الفرع"    value={group.branchName} />
        )}
        <InfoBlock label="عدد البنود" value={`${entries.length} بند`} />
      </div>

      {/* ── جدول التفاصيل ────────────────────────────────────────────── */}
      {group.type === 'waste'      && <WasteTablePDF entries={entries} typeCfg={typeCfg} totalQty={totalQty} totalValue={totalValue} />}
      {group.type === 'adjustment' && <AdjustmentTablePDF entries={entries} typeCfg={typeCfg} totalQty={totalQty} totalValue={totalValue} inEntries={inEntries} outEntries={outEntries} />}
      {group.type === 'transfer'   && <TransferTablePDF   entries={entries} typeCfg={typeCfg} totalQty={totalQty} totalValue={totalValue} />}

      {/* ── ملخص ─────────────────────────────────────────────────────── */}
      <div style={{ display:'grid', gridTemplateColumns:'repeat(3,1fr)', gap:12, marginBottom:24 }}>
        <SummaryBox label="إجمالي القيمة" value={fmtCAr(totalValue)} color={typeCfg.color} highlight />
        <SummaryBox label="إجمالي الكمية" value={`${totalQty} وحدة`} />
        <SummaryBox label="عدد البنود"    value={`${entries.length} بند`} />
      </div>

      {/* ── تذييل ────────────────────────────────────────────────────── */}
      <div style={{ borderTop:'1px solid #ddd', paddingTop:14,
        display:'flex', justifyContent:'space-between', fontSize:10, color:'#999' }}>
        <span>O-Cash v5.0 — تقرير {typeCfg.labelFull}</span>
        <span>{shortDate(group.date)} | {group.branchName}</span>
      </div>
    </div>
  );
}

// ── Waste PDF Table ────────────────────────────────────────────────────────
function WasteTablePDF({ entries, typeCfg, totalQty, totalValue }) {
  return (
    <table style={{ width:'100%', borderCollapse:'collapse', marginBottom:20, fontSize:12 }}>
      <thead>
        <tr style={{ background:'#111', color:'#fff' }}>
          {['#','الصنف','التصنيف','الكمية','سبب الهدر','التاريخ','القيمة'].map(h => (
            <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontWeight:700, fontSize:11 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e, i) => (
          <tr key={i} style={{ background: i%2===0?'#fff':'#f8f8f8', borderBottom:'1px solid #eee' }}>
            <td style={{ padding:'8px 12px', color:'#888' }}>{i+1}</td>
            <td style={{ padding:'8px 12px', fontWeight:700 }}>{e.itemName}</td>
            <td style={{ padding:'8px 12px', color:'#666' }}>{e.category}</td>
            <td style={{ padding:'8px 12px', fontWeight:800, color: typeCfg.color }}>{e.qty}</td>
            <td style={{ padding:'8px 12px', color:'#555' }}>{e.reason}</td>
            <td style={{ padding:'8px 12px', color:'#888', fontFamily:'monospace' }}>{e.date}</td>
            <td style={{ padding:'8px 12px', fontFamily:'monospace', fontWeight:700, color: typeCfg.color }}>
              {fmtCAr(e.value)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr style={{ background:'#111', color:'#fff' }}>
          <td colSpan={3} style={{ padding:'10px 12px', fontWeight:800 }}>الإجمالي</td>
          <td style={{ padding:'10px 12px', fontWeight:900, fontSize:14 }}>{totalQty}</td>
          <td colSpan={2} />
          <td style={{ padding:'10px 12px', fontFamily:'monospace', fontWeight:900, fontSize:14 }}>
            {fmtCAr(totalValue)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

// ── Adjustment PDF Table ───────────────────────────────────────────────────
function AdjustmentTablePDF({ entries, typeCfg, totalQty, totalValue, inEntries, outEntries }) {
  return (
    <table style={{ width:'100%', borderCollapse:'collapse', marginBottom:20, fontSize:12 }}>
      <thead>
        <tr style={{ background:'#111', color:'#fff' }}>
          {['#','الصنف','التصنيف','الاتجاه','الكمية','سبب التسوية','القيمة'].map(h => (
            <th key={h} style={{ padding:'9px 12px', textAlign:'right', fontWeight:700, fontSize:11 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e, i) => {
          const isIn = e.direction === 'in';
          return (
            <tr key={i} style={{ background: i%2===0?'#fff':'#f8f8f8', borderBottom:'1px solid #eee' }}>
              <td style={{ padding:'8px 12px', color:'#888' }}>{i+1}</td>
              <td style={{ padding:'8px 12px', fontWeight:700 }}>{e.itemName}</td>
              <td style={{ padding:'8px 12px', color:'#666' }}>{e.category}</td>
              <td style={{ padding:'8px 12px', fontWeight:700,
                color: isIn ? '#1a7a4a' : '#c0392b' }}>
                {isIn ? '▲ إضافة' : '▼ خصم'}
              </td>
              <td style={{ padding:'8px 12px', fontWeight:900, fontSize:13,
                color: isIn ? '#1a7a4a' : '#c0392b' }}>
                {isIn ? '+' : '-'}{e.qty}
              </td>
              <td style={{ padding:'8px 12px', color:'#555' }}>{e.reason}</td>
              <td style={{ padding:'8px 12px', fontFamily:'monospace', fontWeight:700, color: typeCfg.color }}>
                {fmtCAr(e.value)}
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr style={{ background:'#111', color:'#fff' }}>
          <td colSpan={3} style={{ padding:'10px 12px', fontWeight:800 }}>
            الإجمالي ({inEntries.length} إضافة · {outEntries.length} خصم)
          </td>
          <td colSpan={2} />
          <td />
          <td style={{ padding:'10px 12px', fontFamily:'monospace', fontWeight:900, fontSize:14 }}>
            {fmtCAr(totalValue)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

// ── Transfer PDF Table ────────────────────────────────────────────────────
function TransferTablePDF({ entries, typeCfg, totalQty, totalValue }) {
  return (
    <table style={{ width:'100%', borderCollapse:'collapse', marginBottom:20, fontSize:11 }}>
      <thead>
        <tr style={{ background:'#111', color:'#fff' }}>
          {['#','الصنف','التصنيف','من فرع','إلى فرع','الكمية','التكلفة','القيمة'].map(h => (
            <th key={h} style={{ padding:'8px 10px', textAlign:'right', fontWeight:700, fontSize:10 }}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entries.map((e, i) => (
          <tr key={i} style={{ background: i%2===0?'#fff':'#f8f8f8', borderBottom:'1px solid #eee' }}>
            <td style={{ padding:'7px 10px', color:'#888' }}>{i+1}</td>
            <td style={{ padding:'7px 10px', fontWeight:700 }}>{e.itemName}</td>
            <td style={{ padding:'7px 10px', color:'#666' }}>{e.category}</td>
            <td style={{ padding:'7px 10px', color:'#c0392b', fontWeight:700 }}>{e.fromBranchName}</td>
            <td style={{ padding:'7px 10px', color:'#1a7a4a', fontWeight:700 }}>{e.toBranchName}</td>
            <td style={{ padding:'7px 10px', fontWeight:900, color: typeCfg.color, fontFamily:'monospace' }}>{e.qty}</td>
            <td style={{ padding:'7px 10px', color:'#555', fontFamily:'monospace' }}>{fmtCAr(e.unitCost)}</td>
            <td style={{ padding:'7px 10px', fontFamily:'monospace', fontWeight:700, color: typeCfg.color }}>
              {fmtCAr(e.value)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr style={{ background:'#111', color:'#fff' }}>
          <td colSpan={5} style={{ padding:'9px 10px', fontWeight:800 }}>الإجمالي ({entries.length} بند)</td>
          <td style={{ padding:'9px 10px', fontWeight:900, fontFamily:'monospace', fontSize:13 }}>{totalQty}</td>
          <td />
          <td style={{ padding:'9px 10px', fontFamily:'monospace', fontWeight:900, fontSize:13 }}>
            {fmtCAr(totalValue)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────
function InfoBlock({ label, value }) {
  return (
    <div>
      <div style={{ fontSize:10, color:'#888', fontWeight:700, marginBottom:3 }}>{label}</div>
      <div style={{ fontSize:14, fontWeight:800 }}>{value}</div>
    </div>
  );
}

function SummaryBox({ label, value, color, highlight }) {
  return (
    <div style={{
      padding:'12px 16px', borderRadius:8, textAlign:'center',
      background: highlight ? '#111' : '#f4f4f4',
      border:`1px solid ${highlight ? '#111' : '#e0e0e0'}`,
    }}>
      <div style={{ fontSize:10, color: highlight ? '#aaa' : '#888', marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:15, fontWeight:900, fontFamily:'monospace',
        color: highlight ? (color || '#4ade80') : '#111' }}>{value}</div>
    </div>
  );
}

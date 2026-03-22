// ══════════════════════════════════════════════════════════════════
// البيانات التجريبية — مطعم "نور الشام"
// ══════════════════════════════════════════════════════════════════

// ── الفروع ───────────────────────────────────────────────────────
const INITIAL_BRANCHES = [
  { id:'BR001', name:'فرع المعادي',       city:'القاهرة',    manager:'أحمد السيد',    phone:'01001234567', address:'شارع ٩، المعادي' },
  { id:'BR002', name:'فرع مدينة نصر',    city:'القاهرة',    manager:'محمد عبدالله',   phone:'01101234567', address:'شارع عباس العقاد، نصر سيتي' },
  { id:'BR003', name:'فرع الإسكندرية',   city:'الإسكندرية', manager:'كريم مصطفى',    phone:'01201234567', address:'شارع النصر، سيدي بشر' },
];

// ── الموردين ──────────────────────────────────────────────────────
const INITIAL_SUPPLIERS = [
  { id:'SUP001', name:'مزرعة النيل للدواجن',     contact:'حسن محمود',   phone:'01012345678', category:'دواجن',     email:'nile@farm.com',    address:'العاشر من رمضان',    linkedItems:['RM001','RM002','RM003'] },
  { id:'SUP002', name:'شركة الأمل للحوم',         contact:'سامي عوض',    phone:'01123456789', category:'لحوم',      email:'amal@meat.com',    address:'مدينة نصر',          linkedItems:['RM004','RM005'] },
  { id:'SUP003', name:'مصنع الفرحان للزيوت',      contact:'طارق إبراهيم', phone:'01234567890', category:'بقالة',     email:'farhan@oils.com',  address:'العبور الصناعية',    linkedItems:['RM006','RM007'] },
  { id:'SUP004', name:'مزرعة الخير للخضروات',     contact:'إبراهيم سالم', phone:'01345678901', category:'خضروات',   email:'kheir@veg.com',    address:'الإسماعيلية',        linkedItems:['RM008','RM009','RM010'] },
  { id:'SUP005', name:'شركة بيتا للألبان',         contact:'وليد فؤاد',    phone:'01456789012', category:'ألبان',     email:'beta@dairy.com',   address:'أوسيم، الجيزة',      linkedItems:['RM011','RM012'] },
  { id:'SUP006', name:'مخبز الأصيل',               contact:'عمرو قاسم',    phone:'01567890123', category:'مخبوزات',  email:'aseel@bread.com',  address:'المعادي',            linkedItems:['RM013'] },
  { id:'SUP007', name:'شركة البحر للمأكولات البحرية', contact:'ياسر البحر', phone:'01678901234', category:'مأكولات بحرية', email:'bahr@sea.com', address:'السويس',           linkedItems:['RM014','RM015'] },
];

// ── أقسام الأصناف ─────────────────────────────────────────────────
const INITIAL_ITEM_CATEGORIES = [
  'دواجن','لحوم','زيوت وتوابل','خضروات','ألبان ومنتجاتها','مخبوزات','مأكولات بحرية','بهارات ونشويات'
];

// ── الأصناف (الخامات) ─────────────────────────────────────────────
const INITIAL_ITEMS = [
  // دواجن
  { id:'RM001', name:'دجاج كامل مجمد',       category:'دواجن',              uom:'كجم',   cost:52,   supplier:'مزرعة النيل للدواجن' },
  { id:'RM002', name:'صدور دجاج',             category:'دواجن',              uom:'كجم',   cost:78,   supplier:'مزرعة النيل للدواجن' },
  { id:'RM003', name:'أفخاذ دجاج',            category:'دواجن',              uom:'كجم',   cost:58,   supplier:'مزرعة النيل للدواجن' },
  // لحوم
  { id:'RM004', name:'لحم بقري مفروم',        category:'لحوم',               uom:'كجم',   cost:145,  supplier:'شركة الأمل للحوم' },
  { id:'RM005', name:'لحم ضأن',               category:'لحوم',               uom:'كجم',   cost:185,  supplier:'شركة الأمل للحوم' },
  // زيوت
  { id:'RM006', name:'زيت ذرة',               category:'زيوت وتوابل',        uom:'لتر',   cost:28,   supplier:'مصنع الفرحان للزيوت' },
  { id:'RM007', name:'سمنة بلدي',             category:'زيوت وتوابل',        uom:'كجم',   cost:65,   supplier:'مصنع الفرحان للزيوت' },
  // خضروات
  { id:'RM008', name:'طماطم طازجة',           category:'خضروات',             uom:'كجم',   cost:8,    supplier:'مزرعة الخير للخضروات' },
  { id:'RM009', name:'بصل بلدي',              category:'خضروات',             uom:'كجم',   cost:6,    supplier:'مزرعة الخير للخضروات' },
  { id:'RM010', name:'ثوم مقشر',              category:'خضروات',             uom:'كجم',   cost:45,   supplier:'مزرعة الخير للخضروات' },
  // ألبان
  { id:'RM011', name:'جبن أبيض طازج',         category:'ألبان ومنتجاتها',    uom:'كجم',   cost:55,   supplier:'شركة بيتا للألبان' },
  { id:'RM012', name:'كريمة طازجة',           category:'ألبان ومنتجاتها',    uom:'لتر',   cost:48,   supplier:'شركة بيتا للألبان' },
  // مخبوزات
  { id:'RM013', name:'خبز عيش بلدي',          category:'مخبوزات',            uom:'قطعة',  cost:1.5,  supplier:'مخبز الأصيل' },
  // مأكولات بحرية
  { id:'RM014', name:'جمبري كبير',            category:'مأكولات بحرية',      uom:'كجم',   cost:180,  supplier:'شركة البحر للمأكولات البحرية' },
  { id:'RM015', name:'فيليه سمك بلطي',        category:'مأكولات بحرية',      uom:'كجم',   cost:65,   supplier:'شركة البحر للمأكولات البحرية' },
  // بهارات ونشويات
  { id:'RM016', name:'أرز مصري',              category:'بهارات ونشويات',     uom:'كجم',   cost:18,   supplier:'' },
  { id:'RM017', name:'دقيق أبيض',             category:'بهارات ونشويات',     uom:'كجم',   cost:14,   supplier:'' },
  { id:'RM018', name:'بهارات مشكلة',          category:'بهارات ونشويات',     uom:'كجم',   cost:35,   supplier:'' },
  { id:'RM019', name:'ملح ناعم',              category:'بهارات ونشويات',     uom:'كجم',   cost:4,    supplier:'' },
  { id:'RM020', name:'طماطم معلبة (صلصة)',    category:'بهارات ونشويات',     uom:'علبة',  cost:12,   supplier:'' },
];

// ── الوصفات ───────────────────────────────────────────────────────
const INITIAL_RECIPES = [
  {
    id: 'RCP001', name: 'دجاج مشوي كامل', sellingPrice: 120,
    ingredients: [
      { itemId:'RM001', qty:0.9 },
      { itemId:'RM006', qty:0.05 },
      { itemId:'RM010', qty:0.02 },
      { itemId:'RM018', qty:0.015 },
      { itemId:'RM019', qty:0.005 },
    ],
  },
  {
    id: 'RCP002', name: 'صدر دجاج مشوي', sellingPrice: 95,
    ingredients: [
      { itemId:'RM002', qty:0.35 },
      { itemId:'RM006', qty:0.03 },
      { itemId:'RM010', qty:0.01 },
      { itemId:'RM018', qty:0.01 },
    ],
  },
  {
    id: 'RCP003', name: 'كفتة باللحم البقري', sellingPrice: 85,
    ingredients: [
      { itemId:'RM004', qty:0.25 },
      { itemId:'RM009', qty:0.05 },
      { itemId:'RM010', qty:0.01 },
      { itemId:'RM018', qty:0.01 },
      { itemId:'RM017', qty:0.02 },
    ],
  },
  {
    id: 'RCP004', name: 'أرز بالخضار', sellingPrice: 35,
    ingredients: [
      { itemId:'RM016', qty:0.15 },
      { itemId:'RM007', qty:0.02 },
      { itemId:'RM009', qty:0.03 },
      { itemId:'RM019', qty:0.003 },
    ],
  },
  {
    id: 'RCP005', name: 'جمبري مشوي', sellingPrice: 195,
    ingredients: [
      { itemId:'RM014', qty:0.35 },
      { itemId:'RM006', qty:0.04 },
      { itemId:'RM010', qty:0.015 },
      { itemId:'RM018', qty:0.01 },
      { itemId:'RM008', qty:0.1 },
    ],
  },
  {
    id: 'RCP006', name: 'سمك بلطي مشوي', sellingPrice: 85,
    ingredients: [
      { itemId:'RM015', qty:0.4 },
      { itemId:'RM006', qty:0.03 },
      { itemId:'RM010', qty:0.01 },
      { itemId:'RM018', qty:0.01 },
    ],
  },
  {
    id: 'RCP007', name: 'فتة دجاج', sellingPrice: 75,
    ingredients: [
      { itemId:'RM003', qty:0.3 },
      { itemId:'RM016', qty:0.1 },
      { itemId:'RM013', qty:2 },
      { itemId:'RM020', qty:0.5 },
      { itemId:'RM010', qty:0.01 },
      { itemId:'RM018', qty:0.01 },
    ],
  },
  {
    id: 'RCP008', name: 'ورق عنب باللحم', sellingPrice: 90,
    ingredients: [
      { itemId:'RM004', qty:0.2 },
      { itemId:'RM016', qty:0.1 },
      { itemId:'RM008', qty:0.15 },
      { itemId:'RM007', qty:0.02 },
      { itemId:'RM018', qty:0.01 },
    ],
  },
  {
    id: 'RCP009', name: 'شيش طاووق', sellingPrice: 88,
    ingredients: [
      { itemId:'RM002', qty:0.3 },
      { itemId:'RM012', qty:0.05 },
      { itemId:'RM010', qty:0.01 },
      { itemId:'RM018', qty:0.01 },
      { itemId:'RM006', qty:0.02 },
    ],
  },
  {
    id: 'RCP010', name: 'سلطة خضراء', sellingPrice: 28,
    ingredients: [
      { itemId:'RM008', qty:0.15 },
      { itemId:'RM009', qty:0.05 },
      { itemId:'RM006', qty:0.02 },
      { itemId:'RM019', qty:0.003 },
    ],
  },
];

// ── الموظفون ──────────────────────────────────────────────────────
const INITIAL_EMPLOYEES = [
  { id:'EMP001', name:'أحمد السيد علي',       job:'مدير الفرع',      branchId:'BR001', phone:'01001111111', salary:6500,  hireDate:'2021-03-01', status:'نشط' },
  { id:'EMP002', name:'محمد عبدالرحمن',        job:'طباخ',             branchId:'BR001', phone:'01002222222', salary:4200,  hireDate:'2021-05-15', status:'نشط' },
  { id:'EMP003', name:'سارة أحمد محمود',       job:'كاشير',            branchId:'BR001', phone:'01003333333', salary:3000,  hireDate:'2022-01-10', status:'نشط' },
  { id:'EMP004', name:'علي حسن إبراهيم',       job:'نادل',             branchId:'BR001', phone:'01004444444', salary:2500,  hireDate:'2022-06-20', status:'نشط' },
  { id:'EMP005', name:'فاطمة عمر خالد',        job:'محاسب',            branchId:'BR001', phone:'01005555555', salary:4800,  hireDate:'2021-09-01', status:'نشط' },
  { id:'EMP006', name:'محمد عبدالله كمال',     job:'مدير الفرع',      branchId:'BR002', phone:'01106666666', salary:6500,  hireDate:'2021-04-01', status:'نشط' },
  { id:'EMP007', name:'يوسف طارق نصر',         job:'طباخ',             branchId:'BR002', phone:'01107777777', salary:4200,  hireDate:'2021-07-01', status:'نشط' },
  { id:'EMP008', name:'نور محمد سعيد',          job:'مساعد طباخ',      branchId:'BR002', phone:'01108888888', salary:2800,  hireDate:'2022-03-15', status:'نشط' },
  { id:'EMP009', name:'كريم مصطفى فتحي',       job:'مدير الفرع',      branchId:'BR003', phone:'01209999999', salary:6500,  hireDate:'2022-01-01', status:'نشط' },
  { id:'EMP010', name:'ريم إبراهيم حسن',       job:'كاشير',            branchId:'BR003', phone:'01210000000', salary:3000,  hireDate:'2022-04-01', status:'نشط' },
  { id:'EMP011', name:'حسام الدين جمال',       job:'أمين مخزن',       branchId:'BR001', phone:'01011111112', salary:3500,  hireDate:'2021-08-01', status:'نشط' },
  { id:'EMP012', name:'مروان عصام زكي',        job:'عامل نظافة',      branchId:'BR001', phone:'01011111113', salary:1800,  hireDate:'2023-01-01', status:'نشط' },
];

// ── مشتريات/وارد مخزن تجريبية ────────────────────────────────────
const today = new Date();
const thisMonth = today.toISOString().slice(0,7);
const lastMonth = (() => { const d = new Date(today); d.setMonth(d.getMonth()-1); return d.toISOString().slice(0,7); })();

const INITIAL_PURCHASES = [];

const INITIAL_INBOUND_DATA = [
  { id:'IN001', date:`${thisMonth}-03`, supplierId:'SUP001', supplierName:'مزرعة النيل للدواجن', itemId:'RM001', itemName:'دجاج كامل مجمد',   uom:'كجم',   qty:80,  unitCost:52,  total:4160,  invoiceNo:'REC-INV-0001', paymentType:'credit', vaultBranchId:'' },
  { id:'IN002', date:`${thisMonth}-03`, supplierId:'SUP001', supplierName:'مزرعة النيل للدواجن', itemId:'RM002', itemName:'صدور دجاج',         uom:'كجم',   qty:40,  unitCost:78,  total:3120,  invoiceNo:'REC-INV-0002', paymentType:'credit', vaultBranchId:'' },
  { id:'IN003', date:`${thisMonth}-04`, supplierId:'SUP002', supplierName:'شركة الأمل للحوم',    itemId:'RM004', itemName:'لحم بقري مفروم',    uom:'كجم',   qty:30,  unitCost:145, total:4350,  invoiceNo:'REC-INV-0003', paymentType:'cash',   vaultBranchId:'BR001' },
  { id:'IN004', date:`${thisMonth}-05`, supplierId:'SUP003', supplierName:'مصنع الفرحان للزيوت', itemId:'RM006', itemName:'زيت ذرة',           uom:'لتر',   qty:60,  unitCost:28,  total:1680,  invoiceNo:'REC-INV-0004', paymentType:'credit', vaultBranchId:'' },
  { id:'IN005', date:`${thisMonth}-06`, supplierId:'SUP004', supplierName:'مزرعة الخير للخضروات', itemId:'RM008', itemName:'طماطم طازجة',     uom:'كجم',   qty:100, unitCost:8,   total:800,   invoiceNo:'REC-INV-0005', paymentType:'cash',   vaultBranchId:'BR001' },
  { id:'IN006', date:`${thisMonth}-07`, supplierId:'SUP004', supplierName:'مزرعة الخير للخضروات', itemId:'RM009', itemName:'بصل بلدي',        uom:'كجم',   qty:80,  unitCost:6,   total:480,   invoiceNo:'REC-INV-0006', paymentType:'cash',   vaultBranchId:'BR001' },
  { id:'IN007', date:`${thisMonth}-08`, supplierId:'SUP005', supplierName:'شركة بيتا للألبان',    itemId:'RM011', itemName:'جبن أبيض طازج',   uom:'كجم',   qty:25,  unitCost:55,  total:1375,  invoiceNo:'REC-INV-0007', paymentType:'credit', vaultBranchId:'' },
  { id:'IN008', date:`${thisMonth}-09`, supplierId:'SUP007', supplierName:'شركة البحر للمأكولات البحرية', itemId:'RM014', itemName:'جمبري كبير', uom:'كجم', qty:20, unitCost:180, total:3600, invoiceNo:'REC-INV-0008', paymentType:'cash', vaultBranchId:'BR001' },
  { id:'IN009', date:`${thisMonth}-10`, supplierId:'SUP001', supplierName:'مزرعة النيل للدواجن', itemId:'RM003', itemName:'أفخاذ دجاج',        uom:'كجم',   qty:50,  unitCost:58,  total:2900,  invoiceNo:'REC-INV-0009', paymentType:'credit', vaultBranchId:'' },
  { id:'IN010', date:`${thisMonth}-11`, supplierId:'SUP006', supplierName:'مخبز الأصيل',          itemId:'RM013', itemName:'خبز عيش بلدي',    uom:'قطعة', qty:500, unitCost:1.5, total:750,   invoiceNo:'REC-INV-0010', paymentType:'cash',   vaultBranchId:'BR001' },
];

// ── مبيعات تجريبية ────────────────────────────────────────────────
const INITIAL_SALES_DATA = [
  { id:'SL001', date:`${thisMonth}-03`, branchId:'BR001', recipeId:'RCP001', qty:12, posted:true  },
  { id:'SL002', date:`${thisMonth}-03`, branchId:'BR001', recipeId:'RCP004', qty:18, posted:true  },
  { id:'SL003', date:`${thisMonth}-03`, branchId:'BR002', recipeId:'RCP002', qty:8,  posted:true  },
  { id:'SL004', date:`${thisMonth}-04`, branchId:'BR001', recipeId:'RCP003', qty:10, posted:true  },
  { id:'SL005', date:`${thisMonth}-04`, branchId:'BR001', recipeId:'RCP007', qty:6,  posted:true  },
  { id:'SL006', date:`${thisMonth}-05`, branchId:'BR002', recipeId:'RCP005', qty:5,  posted:true  },
  { id:'SL007', date:`${thisMonth}-05`, branchId:'BR003', recipeId:'RCP001', qty:9,  posted:true  },
  { id:'SL008', date:`${thisMonth}-06`, branchId:'BR001', recipeId:'RCP009', qty:7,  posted:true  },
  { id:'SL009', date:`${thisMonth}-06`, branchId:'BR003', recipeId:'RCP010', qty:15, posted:true  },
  { id:'SL010', date:`${thisMonth}-07`, branchId:'BR001', recipeId:'RCP006', qty:8,  posted:true  },
  { id:'SL011', date:`${thisMonth}-07`, branchId:'BR002', recipeId:'RCP008', qty:6,  posted:true  },
  { id:'SL012', date:`${thisMonth}-08`, branchId:'BR001', recipeId:'RCP001', qty:14, posted:false },
  { id:'SL013', date:`${thisMonth}-08`, branchId:'BR001', recipeId:'RCP002', qty:10, posted:false },
  { id:'SL014', date:`${thisMonth}-08`, branchId:'BR002', recipeId:'RCP003', qty:8,  posted:false },
];

// ── مصروفات تجريبية ───────────────────────────────────────────────
const INITIAL_EXPENSES_DATA = [
  { id:'EX001', date:`${thisMonth}-01`, branchId:'BR001', category:'إيجار',          description:'إيجار شهر ' + thisMonth, amount:8500,  method:'تحويل بنكي', notes:'' },
  { id:'EX002', date:`${thisMonth}-01`, branchId:'BR002', category:'إيجار',          description:'إيجار شهر ' + thisMonth, amount:9000,  method:'تحويل بنكي', notes:'' },
  { id:'EX003', date:`${thisMonth}-01`, branchId:'BR003', category:'إيجار',          description:'إيجار شهر ' + thisMonth, amount:7500,  method:'تحويل بنكي', notes:'' },
  { id:'EX004', date:`${thisMonth}-03`, branchId:'BR001', category:'مرافق وخدمات',  description:'فاتورة كهرباء',          amount:1200,  method:'نقدي',       notes:'' },
  { id:'EX005', date:`${thisMonth}-03`, branchId:'BR002', category:'مرافق وخدمات',  description:'فاتورة كهرباء',          amount:1450,  method:'نقدي',       notes:'' },
  { id:'EX006', date:`${thisMonth}-05`, branchId:'BR001', category:'نظافة',          description:'مواد تنظيف',             amount:350,   method:'نقدي',       notes:'' },
  { id:'EX007', date:`${thisMonth}-07`, branchId:'BR001', category:'صيانة',          description:'صيانة الغاز',            amount:600,   method:'نقدي',       notes:'' },
  { id:'EX008', date:`${thisMonth}-10`, branchId:'BR002', category:'تسويق وإعلان',  description:'إعلانات سوشيال ميديا',   amount:2000,  method:'تحويل بنكي', notes:'' },
  { id:'EX009', date:`${thisMonth}-10`, branchId:'BR001', category:'مواصلات',        description:'وقود التوصيل',           amount:800,   method:'نقدي',       notes:'' },
  { id:'EX010', date:`${thisMonth}-12`, branchId:'BR003', category:'مرافق وخدمات',  description:'فاتورة مياه وغاز',       amount:680,   method:'نقدي',       notes:'' },
];

// ── هدر تجريبي ────────────────────────────────────────────────────
const INITIAL_WASTE_DATA = [
  { id:'WS001', date:`${thisMonth}-04`, branchId:'BR001', itemId:'RM001', qty:1.5, reason:'تلف',           notes:'تلف أثناء التخزين' },
  { id:'WS002', date:`${thisMonth}-05`, branchId:'BR001', itemId:'RM008', qty:5,   reason:'تلف',           notes:'خضار تالفة' },
  { id:'WS003', date:`${thisMonth}-06`, branchId:'BR002', itemId:'RM002', qty:0.5, reason:'وجبة موظفين',  notes:'' },
  { id:'WS004', date:`${thisMonth}-08`, branchId:'BR001', itemId:'RM013', qty:20,  reason:'إنتاج زائد',   notes:'خبز متبقي' },
  { id:'WS005', date:`${thisMonth}-10`, branchId:'BR003', itemId:'RM004', qty:0.3, reason:'تجربة',         notes:'وصفة جديدة' },
];

// ── مبيعات نقدية تجريبية ─────────────────────────────────────────
const INITIAL_CASH_SALES_DATA = [
  { id:'CS001', date:`${thisMonth}-03`, branchId:'BR001', description:'مبيعات يومية',    amount:4800, method:'نقدي',       notes:'' },
  { id:'CS002', date:`${thisMonth}-03`, branchId:'BR002', description:'مبيعات يومية',    amount:5200, method:'نقدي',       notes:'' },
  { id:'CS003', date:`${thisMonth}-04`, branchId:'BR001', description:'مبيعات يومية',    amount:3900, method:'نقدي',       notes:'' },
  { id:'CS004', date:`${thisMonth}-04`, branchId:'BR003', description:'مبيعات يومية',    amount:4100, method:'نقدي',       notes:'' },
  { id:'CS005', date:`${thisMonth}-05`, branchId:'BR001', description:'مبيعات يومية',    amount:5600, method:'نقدي',       notes:'' },
  { id:'CS006', date:`${thisMonth}-05`, branchId:'BR002', description:'حفلة تخرج',       amount:8500, method:'تحويل بنكي', notes:'مجموعة 12 شخص' },
  { id:'CS007', date:`${thisMonth}-06`, branchId:'BR001', description:'مبيعات يومية',    amount:4300, method:'نقدي',       notes:'' },
  { id:'CS008', date:`${thisMonth}-07`, branchId:'BR001', description:'مبيعات يومية',    amount:6100, method:'نقدي',       notes:'' },
  { id:'CS009', date:`${thisMonth}-07`, branchId:'BR003', description:'مبيعات يومية',    amount:3800, method:'نقدي',       notes:'' },
  { id:'CS010', date:`${thisMonth}-08`, branchId:'BR002', description:'مبيعات يومية',    amount:5100, method:'نقدي',       notes:'' },
];

// ── مرتبات تجريبية (الشهر الحالي) ────────────────────────────────
const INITIAL_PAYROLL_DATA = INITIAL_EMPLOYEES.map(emp => ({
  id:         `PAY-${emp.id}-${thisMonth}`,
  employeeId:  emp.id,
  month:       thisMonth,
  basic:        emp.salary,
  bonus:        0,
  deductions:   0,
  net:          emp.salary,
  paid:         true,
  paidDate:    `${thisMonth}-01`,
}));

// ── أرصدة أول المدة ───────────────────────────────────────────────
const INITIAL_BALANCES = {
  BR001: [
    { itemId:'RM001', openQty:20,  openValue:1040  },
    { itemId:'RM002', openQty:10,  openValue:780   },
    { itemId:'RM003', openQty:15,  openValue:870   },
    { itemId:'RM004', openQty:8,   openValue:1160  },
    { itemId:'RM005', openQty:5,   openValue:925   },
    { itemId:'RM006', openQty:15,  openValue:420   },
    { itemId:'RM007', openQty:6,   openValue:390   },
    { itemId:'RM008', openQty:25,  openValue:200   },
    { itemId:'RM009', openQty:20,  openValue:120   },
    { itemId:'RM010', openQty:4,   openValue:180   },
    { itemId:'RM011', openQty:5,   openValue:275   },
    { itemId:'RM012', openQty:4,   openValue:192   },
    { itemId:'RM013', openQty:100, openValue:150   },
    { itemId:'RM014', openQty:5,   openValue:900   },
    { itemId:'RM015', openQty:8,   openValue:520   },
    { itemId:'RM016', openQty:30,  openValue:540   },
    { itemId:'RM017', openQty:20,  openValue:280   },
    { itemId:'RM018', openQty:5,   openValue:175   },
    { itemId:'RM019', openQty:10,  openValue:40    },
    { itemId:'RM020', openQty:24,  openValue:288   },
  ],
};

// ── تحويلات تجريبية ───────────────────────────────────────────────
const INITIAL_TRANSFERS_DATA = [
  { id:'TR001', date:`${thisMonth}-05`, fromBranchId:'BR001', toBranchId:'BR002', itemId:'RM001', itemName:'دجاج كامل مجمد',  qty:5,  unitCost:52,  total:260,  notes:'دعم للفرع', status:'completed' },
  { id:'TR002', date:`${thisMonth}-07`, fromBranchId:'BR001', toBranchId:'BR003', itemId:'RM006', itemName:'زيت ذرة',          qty:10, unitCost:28,  total:280,  notes:'',         status:'completed' },
];

// ── المتغيرات الثابتة ─────────────────────────────────────────────
const EXPENSE_CATEGORIES = ["خامات","مرافق وخدمات","ضيافة","نظافة","صيانة","إيجار","تسويق وإعلان","مواصلات","قرطاسية ومستلزمات","رواتب وأجور","تأمينات","أخرى"];
const PAYMENT_METHODS    = ["نقدي","تحويل بنكي","محافظ إلكترونية"];
const JOB_TITLES         = ["مدير الفرع","محاسب","أمين مخزن","كاشير","طباخ","مساعد طباخ","نادل","عامل نظافة","حارس أمن","سائق"];
const INITIAL_FIN_SALES  = [];
const INITIAL_ADVANCES   = [];
const CATEGORIES         = ["لحوم","دواجن","ألبان","بقالة","خضروات","مخبوزات","مشروبات","مأكولات بحرية"];
const UOM_OPTIONS        = ["كجم","جرام","لتر","قطعة","زجاجة","علبة"];
const WASTE_REASONS      = ["تلف","وجبة موظفين","تجربة","إنتاج زائد","تلف ميكانيكي","سرقة"];
const COSTING_METHODS    = ["المتوسط المرجح","FIFO"];
const ROLES              = ["مدير النظام","مدير الفرع","محاسب","أمين المخزن"];
const INITIAL_OUTBOUND   = [];
const INITIAL_PERIODS    = [];

// الأسماء النهائية للـ export
const INITIAL_SALES      = INITIAL_SALES_DATA;
const INITIAL_WASTE      = INITIAL_WASTE_DATA;
const INITIAL_EXPENSES   = INITIAL_EXPENSES_DATA;
const INITIAL_CASH_SALES = INITIAL_CASH_SALES_DATA;
const INITIAL_PAYROLL    = INITIAL_PAYROLL_DATA;
const INITIAL_LOANS      = [];
const INITIAL_TRANSFERS  = INITIAL_TRANSFERS_DATA;

export {
  INITIAL_BRANCHES,
  INITIAL_SUPPLIERS,
  INITIAL_ITEMS,
  INITIAL_BALANCES,
  INITIAL_RECIPES,
  INITIAL_PURCHASES,
  INITIAL_SALES,
  INITIAL_WASTE,
  INITIAL_TRANSFERS,
  INITIAL_EMPLOYEES,
  INITIAL_LOANS,
  INITIAL_PAYROLL,
  INITIAL_CASH_SALES,
  INITIAL_EXPENSES,
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  JOB_TITLES,
  INITIAL_FIN_SALES,
  INITIAL_ADVANCES,
  CATEGORIES,
  INITIAL_ITEM_CATEGORIES,
  UOM_OPTIONS,
  WASTE_REASONS,
  COSTING_METHODS,
  ROLES,
  INITIAL_OUTBOUND,
  INITIAL_PERIODS,
  INITIAL_INBOUND_DATA,
};

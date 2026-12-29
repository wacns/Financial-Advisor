import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { useColorScheme } from "react-native";
import { recordProblem, say } from "../sentences.ts";
export const lightColors = {
  ink: "#193b35",
  muted: "#5f6e68",
  accent: "#b87345",
  cream: "#f5f6f2",
  line: "#e2e7e1",
  soft: "#eef3ed",
  white: "#fff",
  danger: "#ad483f",
  primary: "#193b35",
  onPrimary: "#fff",
  /** Secondary text on a primary card. */
  onPrimaryMuted: "#dfeae3",
  income: "#38745a",
  /** The outline of a text box or list, which has to stand out more than a card's edge. */
  field: "#7b8c83",
};
export type Colors = typeof lightColors;
const darkColors: Colors = {
  ink: "#e5eee8",
  muted: "#aabeb4",
  accent: "#e2aa7f",
  cream: "#10241e",
  line: "#365247",
  soft: "#294237",
  white: "#193229",
  danger: "#ffb4a9",
  primary: "#386c54",
  onPrimary: "#fff",
  onPrimaryMuted: "#dfeae3",
  income: "#7dbb98",
  field: "#6f8f81",
};
const ar: Record<string, string> = {
  Overview: "نظرة عامة",
  Accounts: "الحسابات",
  Transactions: "الحركات",
  Budgets: "الميزانيات",
  Goals: "الأهداف",
  "Bills & salary": "الفواتير والراتب",
  Calendar: "التقويم",
  "Debts & loans": "الديون والقروض",
  Projects: "المشاريع",
  Insights: "التحليلات",
  Settings: "الإعدادات",
  "Cycle budgets": "ميزانيات الدورات",
  Salary: "الراتب",
  "Commitment forecast": "توقع الالتزامات",
  "Receipt scanner": "مسح الإيصالات",
  Warranties: "الضمانات",
  Categories: "التصنيفات",
  Templates: "القوالب",
  "Import & restore": "الاستيراد والاستعادة",
  Home: "الرئيسية",
  Activity: "النشاط",
  More: "المزيد",
  "Workspace preferences": "تفضيلات مساحة العمل",
  "Language, appearance & reporting": "اللغة والمظهر والتقارير",
  Language: "اللغة",
  Theme: "المظهر",
  "Reporting currency": "عملة التقارير",
  "Reporting cycle starts on day": "يوم بداية دورة التقارير",
  Animations: "الحركة",
  English: "الإنجليزية",
  light: "فاتح",
  dark: "داكن",
  system: "تلقائي",
  yes: "نعم",
  no: "لا",
  Save: "حفظ",
  "Saving…": "جارٍ الحفظ…",
  Cancel: "إلغاء",
  Delete: "حذف",
  Edit: "تعديل",
  Copy: "نسخ",
  Template: "قالب",
  "Confirm deletion": "تأكيد الحذف",
  // Shown in place of a page, or of the whole app, that cannot be drawn.
  "This page could not be shown.": "تعذر عرض هذه الصفحة.",
  "Try again, or choose another page from the menu. This problem did not change your records.":
    "حاول مرة أخرى أو اختر صفحة أخرى من القائمة. لم تغير هذه المشكلة سجلاتك.",
  "FinancialAdvisor could not be shown.": "تعذر عرض FinancialAdvisor.",
  "Try again. This problem did not change your records.":
    "حاول مرة أخرى. لم تغير هذه المشكلة سجلاتك.",
  "Try again": "إعادة المحاولة",
  "Go to backup": "الانتقال إلى النسخ الاحتياطي",
  "Add transaction": "إضافة حركة",
  "Add account": "إضافة حساب",
  "Account name": "اسم الحساب",
  "Account type": "نوع الحساب",
  "Account currency": "عملة الحساب",
  Description: "الوصف",
  Category: "التصنيف",
  Date: "التاريخ",
  Account: "الحساب",
  Type: "النوع",
  Amount: "المبلغ",
  "Amount (BHD)": "المبلغ (د.ب.)",
  expense: "مصروف",
  income: "دخل",
  transfer: "تحويل",
  adjustment: "تسوية",
  "Time (optional)": "الوقت (اختياري)",
  "Labels (comma separated, optional)": "الوسوم (مفصولة بفواصل، اختياري)",
  "Note (optional)": "ملاحظة (اختياري)",
  "Salary month (optional)": "شهر الراتب (اختياري)",
  "Project (optional)": "المشروع (اختياري)",
  "No project": "بلا مشروع",
  "A new money moment": "حركة مالية جديدة",
  "Record transfer": "تسجيل تحويل",
  "From account": "من الحساب",
  "To account": "إلى الحساب",
  "Received amount (optional)": "المبلغ المستلم (اختياري)",
  "Give your money a new home": "تحويل بين حساباتك",
  "Edit account": "تعديل الحساب",
  "Reconcile balance": "تسوية الرصيد",
  "Reconcile account": "تسوية الحساب",
  "Delete account": "حذف الحساب",
  "Final signed account balance": "الرصيد النهائي بإشارته",
  "Final signed balance": "الرصيد النهائي بإشارته",
  "Adjustment date": "تاريخ التسوية",
  "Current balance (negative for debt)": "الرصيد الحالي (سالب للدين)",
  "Current account": "حساب جارٍ",
  Savings: "ادخار",
  Investment: "استثمار",
  Cash: "نقد",
  "Credit card": "بطاقة ائتمان",
  "Fixed deposit": "وديعة ثابتة",
  Loan: "قرض",
  "Money lent": "أموال أقرضتها",
  "Last four digits (optional)": "آخر أربعة أرقام (اختياري)",
  "Start date (optional)": "تاريخ البداية (اختياري)",
  "Maturity date (optional)": "تاريخ الاستحقاق (اختياري)",
  "Search transactions": "البحث في الحركات",
  "Transaction type": "نوع الحركة",
  "Transaction account": "حساب الحركة",
  "All types": "كل الأنواع",
  "All accounts": "كل الحسابات",
  "Export CSV": "تصدير CSV",
  "Show more transactions": "عرض المزيد من الحركات",
  "Edit transaction": "تعديل الحركة",
  "Save transaction template": "حفظ قالب حركة",
  "Template name": "اسم القالب",
  "Use template": "استخدام القالب",
  "Delete template": "حذف القالب",
  "No saved templates yet.": "لا توجد قوالب محفوظة بعد.",
  "New category": "تصنيف جديد",
  "Categories & subcategories": "التصنيفات والتصنيفات الفرعية",
  Rename: "إعادة تسمية",
  "Rename category": "إعادة تسمية التصنيف",
  "Category name": "اسم التصنيف",
  "Parent category (optional)": "التصنيف الرئيسي (اختياري)",
  "No parent": "بلا تصنيف رئيسي",
  "Manage categories": "إدارة التصنيفات",
  "Transaction templates": "قوالب الحركات",
  "Manual exchange rates": "أسعار الصرف اليدوية",
  "Exchange rates": "أسعار الصرف",
  "New cycle budget": "ميزانية دورة جديدة",
  "Edit cycle budget": "تعديل ميزانية الدورة",
  "Copy to another cycle": "نسخ إلى دورة أخرى",
  "Delete cycle budget": "حذف ميزانية الدورة",
  "Cycle budget": "ميزانية الدورة",
  "Category sub-budgets": "الميزانيات الفرعية",
  "New sub-budget": "ميزانية فرعية جديدة",
  "Budget name": "اسم الميزانية",
  "Cycle month": "شهر الدورة",
  "Budget currency": "عملة الميزانية",
  "Total limit": "الحد الإجمالي",
  "Category mode": "نمط التصنيف",
  all: "الكل",
  selected: "المحدد",
  "Included categories (comma separated, optional)":
    "التصنيفات المشمولة (مفصولة بفواصل)",
  "Excluded categories (comma separated, optional)":
    "التصنيفات المستثناة (مفصولة بفواصل)",
  "Four-week plan": "خطة أربعة أسابيع",
  "Cycle spending history": "سجل إنفاق الدورات",
  "Accumulated cycle savings": "مدخرات الدورات المتراكمة",
  SPENT: "المنفق",
  REMAINING: "المتبقي",
  "PROJECTED SPEND": "الإنفاق المتوقع",
  "Cycle budgets & weekly allocations": "ميزانيات الدورات والتوزيع الأسبوعي",
  "Set a budget": "تحديد ميزانية",
  "Budget period": "فترة الميزانية",
  Monthly: "شهري",
  Yearly: "سنوي",
  "Delete budget": "حذف الميزانية",
  "New goal": "هدف جديد",
  "Goal name": "اسم الهدف",
  "Edit goal": "تعديل الهدف",
  "Delete goal": "حذف الهدف",
  "Target amount": "المبلغ المستهدف",
  "Already saved": "المدخر حتى الآن",
  "Update progress": "تحديث التقدم",
  "What’s on your horizon?": "ما هدفك القادم؟",
  "New schedule": "جدول جديد",
  "Plan a bill or salary": "جدولة فاتورة أو راتب",
  "Schedule name": "اسم الجدول",
  Direction: "الاتجاه",
  Repeat: "التكرار",
  "Next due date": "تاريخ الاستحقاق القادم",
  "Salary schedule": "جدول راتب",
  "Edit schedule": "تعديل الجدول",
  "Delete schedule": "حذف الجدول",
  Pause: "إيقاف مؤقت",
  Resume: "استئناف",
  Paused: "متوقف مؤقتاً",
  Daily: "يومي",
  Weekly: "أسبوعي",
  daily: "يومي",
  weekly: "أسبوعي",
  monthly: "شهري",
  yearly: "سنوي",
  "Schedule filter": "تصفية الجداول",
  "All schedules": "كل الجداول",
  "Record income": "تسجيل دخل",
  "Record payment": "تسجيل دفعة",
  "Pay from account": "حساب الدفع",
  "Payment date": "تاريخ الدفع",
  "Salary month": "شهر الراتب",
  "RECEIVED FOR SALARY MONTH": "المستلم لشهر الراتب",
  "Plan salary": "جدولة راتب",
  "Record other income": "تسجيل دخل آخر",
  "Salary schedules": "جداول الرواتب",
  "Record salary": "تسجيل الراتب",
  "Salary history": "سجل الرواتب",
  "Assign recorded income": "تعيين الدخل المسجل",
  "Assign month": "تعيين الشهر",
  "Assign salary month": "تعيين شهر الراتب",
  "Not assigned to salary month": "غير معين لشهر راتب",
  "REGULAR INCOME": "الدخل المنتظم",
  COMMITMENTS: "الالتزامات",
  "LEFT AFTER COMMITMENTS": "المتبقي بعد الالتزامات",
  "MONTHLY SHORTFALL": "العجز الشهري",
  "Income committed": "نسبة الدخل الملتزم",
  "Add debt": "إضافة دين",
  "Edit debt": "تعديل الدين",
  "Delete debt": "حذف الدين",
  "Record repayment": "تسجيل سداد",
  "Repayment history": "سجل السداد",
  "Debt name": "اسم الدين",
  "Debt direction": "اتجاه الدين",
  "Debt currency": "عملة الدين",
  "Money borrowed": "أموال اقترضتها",
  "Planned monthly payment": "الدفعة الشهرية المخططة",
  "Person or lender (optional)": "الشخص أو المقرض (اختياري)",
  Repaid: "تم السداد",
  "Due today": "مستحق اليوم",
  Overdue: "متأخر",
  Upcoming: "قادم",
  Today: "اليوم",
  "Previous month": "الشهر السابق",
  "Next month": "الشهر القادم",
  Sun: "أحد",
  Mon: "اثنين",
  Tue: "ثلاثاء",
  Wed: "أربعاء",
  Thu: "خميس",
  Fri: "جمعة",
  Sat: "سبت",
  Recorded: "مسجل",
  Projected: "متوقع",
  Due: "مستحق",
  "New project": "مشروع جديد",
  "Project name": "اسم المشروع",
  "Project currency": "عملة المشروع",
  "In progress": "جارٍ التنفيذ",
  Archived: "مؤرشف",
  Archive: "أرشفة",
  Reopen: "إعادة فتح",
  "Add expense": "إضافة مصروف",
  "Export project": "تصدير المشروع",
  "Delete project": "حذف المشروع",
  "Agreements, milestones & documents": "الاتفاقيات والمراحل والمستندات",
  "Hide project details": "إخفاء تفاصيل المشروع",
  "Project allocation & forecast": "توزيع المشروع وتوقعاته",
  "Set contingency": "تحديد الاحتياطي",
  "Project contingency": "احتياطي المشروع",
  "Contingency reserve": "الاحتياطي",
  "New project category": "تصنيف مشروع جديد",
  "Project category allocation": "توزيع تصنيف المشروع",
  "Allocated budget": "الميزانية المخصصة",
  "Edit allocation": "تعديل التخصيص",
  "Delete allocation": "حذف التخصيص",
  "Vendor agreements": "اتفاقيات الموردين",
  "New agreement": "اتفاقية جديدة",
  "Vendor agreement": "اتفاقية مورد",
  "Agreement name": "اسم الاتفاقية",
  "Vendor (optional)": "المورد (اختياري)",
  "Project category": "تصنيف المشروع",
  "Original contract value": "قيمة العقد الأصلية",
  "End date (optional)": "تاريخ النهاية (اختياري)",
  "Notes (optional)": "ملاحظات (اختياري)",
  "Edit agreement": "تعديل الاتفاقية",
  "Delete agreement": "حذف الاتفاقية",
  "Add variation": "إضافة تغيير",
  "Contract variation": "تغيير العقد",
  "Variation name": "اسم التغيير",
  "Delete variation": "حذف التغيير",
  "Milestones & scheduled payments": "المراحل والدفعات المجدولة",
  "New milestone": "مرحلة جديدة",
  "Scheduled project payment": "دفعة مشروع مجدولة",
  "Milestone name": "اسم المرحلة",
  "Milestone amount": "قيمة المرحلة",
  "Due date": "تاريخ الاستحقاق",
  Agreement: "الاتفاقية",
  "Record milestone payment": "تسجيل دفعة مرحلة",
  "Edit milestone": "تعديل المرحلة",
  "Delete milestone": "حذف المرحلة",
  "Mark completed": "تحديد مكتمل",
  "Mark incomplete": "تحديد غير مكتمل",
  Paid: "مدفوع",
  "Completed · unpaid": "مكتمل · غير مدفوع",
  "Link existing expense": "ربط مصروف مسجل",
  "Existing expense": "مصروف مسجل",
  Milestone: "المرحلة",
  "Linked project payments": "دفعات المشروع المرتبطة",
  "Edit payment": "تعديل الدفعة",
  "Unlink payment": "إلغاء ربط الدفعة",
  "Project documents": "مستندات المشروع",
  "Attach document": "إرفاق مستند",
  "Attach project document": "إرفاق مستند للمشروع",
  "Document name": "اسم المستند",
  "Document file": "ملف المستند",
  "Agreement (optional)": "الاتفاقية (اختياري)",
  "Download document": "تنزيل المستند",
  "Delete document": "حذف المستند",
  "New warranty": "ضمان جديد",
  "Edit warranty": "تعديل الضمان",
  "Delete warranty": "حذف الضمان",
  "Search warranties": "البحث في الضمانات",
  "Warranty status": "حالة الضمان",
  Active: "ساري",
  "Expiring soon": "ينتهي قريباً",
  Expired: "منتهٍ",
  "Item name": "اسم المنتج",
  "Brand (optional)": "العلامة التجارية (اختياري)",
  "Serial number (optional)": "الرقم التسلسلي (اختياري)",
  "Retailer (optional)": "المتجر (اختياري)",
  "Purchase date": "تاريخ الشراء",
  "Warranty expiry": "انتهاء الضمان",
  "Receipt image (optional)": "صورة الإيصال (اختياري)",
  "Download receipt": "تنزيل الإيصال",
  "Scan a receipt": "مسح إيصال",
  "Choose receipt image": "اختيار صورة إيصال",
  "Take receipt photo": "تصوير إيصال",
  "Recognizing receipt…": "جارٍ قراءة الإيصال…",
  "Recognized receipt text": "نص الإيصال المقروء",
  "Review expense": "مراجعة المصروف",
  // Texts found by reading every page in Arabic, by the page they are on.
  // Pages, navigation and the sign-in screen
  "Shared accounts": "الحسابات المشتركة",
  Subscriptions: "الاشتراكات",
  Installments: "الأقساط",
  "Payees & payers": "المستفيدون والدافعون",
  Tags: "الوسوم",
  "Currency tools": "أدوات العملات",
  "Capture & assistant": "الالتقاط والمساعد",
  "Workspace navigation": "التنقل في مساحة العمل",
  "Toggle navigation": "إظهار القائمة أو إخفاؤها",
  "Bahrain · ": "البحرين · ",
  "SMALL STEPS. BRIGHTER HORIZONS.": "خطوات صغيرة. آفاق أوسع.",
  "Leave demo workspace": "مغادرة المساحة التجريبية",
  "Sign out of workspace": "تسجيل الخروج من مساحة العمل",
  "Your workspace is locked.": "مساحة عملك مقفلة.",
  "Unlock workspace": "فتح قفل مساحة العمل",
  "Unlock FinancialAdvisor": "فتح قفل FinancialAdvisor",
  "Use device passcode": "استخدام رمز دخول الجهاز",
  "Unlocking…": "جارٍ فتح القفل…",
  "Unlock with your device credentials to continue.":
    "افتح القفل بالطريقة التي تفتح بها جهازك للمتابعة.",
  "Device authentication is unavailable. Try unlocking again.":
    "تعذر التحقق من الهوية على هذا الجهاز. حاول فتح القفل مرة أخرى.",
  "Opening your FinancialAdvisor workspace…":
    "جارٍ فتح مساحة عملك في FinancialAdvisor…",
  "A little intention today. A brighter horizon tomorrow.　·　FinancialAdvisor":
    "تخطيط بسيط اليوم. أفق أوسع غداً.　·　FinancialAdvisor",
  "Nothing here yet. Add your first entry to get started.":
    "لا يوجد شيء هنا بعد. أضف أول إدخال للبدء.",
  "A LITTLE INTENTION. A BRIGHTER TOMORROW.": "تخطيط بسيط. غد أفضل.",
  "Your money,": "أموالك،",
  "at home.": "في مكانها.",
  "A calmer way to see your accounts, everyday spending, and the plans that matter to you.":
    "طريقة أهدأ لمتابعة حساباتك وإنفاقك اليومي والخطط التي تهمك.",
  "Made for your financial life in Bahrain · BHD":
    "مصمم لحياتك المالية في البحرين · BHD",
  "YOUR NEXT CHAPTER STARTS HERE": "خطوتك القادمة تبدأ هنا",
  "Welcome to FinancialAdvisor.": "مرحباً بك في FinancialAdvisor.",
  "Sign in to your personal financial workspace.":
    "سجل الدخول إلى مساحتك المالية الشخصية.",
  "Continue with Google": "المتابعة باستخدام Google",
  "Continue with ChatGPT": "المتابعة باستخدام ChatGPT",
  "ChatGPT sign-in is awaiting OpenAI approval and setup. Google and email are available.":
    "تسجيل الدخول عبر ChatGPT في انتظار موافقة OpenAI والإعداد. يمكنك استخدام Google أو البريد الإلكتروني.",
  "OR CONTINUE WITH EMAIL": "أو تابع باستخدام البريد الإلكتروني",
  "Email address": "البريد الإلكتروني",
  Password: "كلمة المرور",
  "Please wait…": "يرجى الانتظار…",
  "Sign in": "تسجيل الدخول",
  "Create an account": "إنشاء حساب",
  "Live sign-in is pending Supabase project setup. Explore the working demo below.":
    "تسجيل الدخول في انتظار إعداد مشروع Supabase. استكشف التجربة أدناه.",
  "Explore the demo ↗": "استكشف التجربة ↖",
  "Your space. Your pace. Your financial life.":
    "مساحتك. وتيرتك. حياتك المالية.",
  "Check your email to confirm your account. Open the confirmation link on this device.":
    "راجع بريدك الإلكتروني لتأكيد حسابك. افتح رابط التأكيد على هذا الجهاز.",
  // Overview and accounts
  "Across included tracked accounts": "عبر الحسابات المشمولة",
  "No spending baseline in the previous month.":
    "لا يوجد إنفاق في الشهر السابق للمقارنة.",
  "Your everyday plans, in view.": "خططك اليومية أمامك.",
  "No payments scheduled yet.": "لا توجد دفعات مجدولة بعد.",
  "A little closer to your goals": "أقرب إلى أهدافك",
  "Explore goals": "استكشف الأهداف",
  "Your last six months": "آخر ستة أشهر",
  "Income and spending from recorded transactions. Transfers are excluded.":
    "الدخل والإنفاق من الحركات المسجلة. لا تُحتسب التحويلات.",
  " · Default": " · الافتراضي",
  " · Excluded from total": " · مستثنى من الإجمالي",
  "Add your first account to start tracking your money.":
    "أضف حسابك الأول لبدء متابعة أموالك.",
  "Choose default account": "اختيار الحساب الافتراضي",
  "Simple interest, actual/365. Estimate only; balances are unchanged.":
    "فائدة بسيطة على أساس الأيام الفعلية/365. هذا تقدير فقط ولا يغير الأرصدة.",
  // Transactions
  Unpin: "إلغاء التثبيت",
  Pin: "تثبيت",
  Pinned: "المثبتة",
  "Advanced filters": "تصفية متقدمة",
  "Hide advanced filters": "إخفاء التصفية المتقدمة",
  "Use selected month": "استخدام الشهر المحدد",
  "Search all dates": "البحث في كل التواريخ",
  "Clear filters": "مسح التصفية",
  "Search accounts": "الحسابات المشمولة في البحث",
  "Included accounts": "الحسابات المشمولة",
  "Filter from date": "التصفية من تاريخ",
  "Filter to date": "التصفية إلى تاريخ",
  "Minimum amount": "الحد الأدنى للمبلغ",
  "Maximum amount": "الحد الأقصى للمبلغ",
  "Filter contact": "تصفية حسب الجهة",
  "All contacts": "كل الجهات",
  "Filter tag": "تصفية حسب الوسم",
  "All tags": "كل الوسوم",
  "Show pinned and unpinned": "عرض المثبتة وغير المثبتة",
  "Show pinned only": "عرض المثبتة فقط",
  // Budgets, goals, debts and schedules
  " · Yearly": " · سنوي",
  " · Budget limit reached": " · تم بلوغ حد الميزانية",
  " · Approaching the budget limit": " · اقتراب من حد الميزانية",
  "Set a monthly budget for a category to keep spending in view.":
    "حدد ميزانية شهرية لتصنيف حتى تتابع إنفاقك.",
  "Give your next goal a name and a target.":
    "حدد اسماً ومبلغاً مستهدفاً لهدفك القادم.",
  "Plan your regular bills and income. Schedules never create transactions automatically.":
    "خطط لفواتيرك ودخلك المنتظم. لا تنشئ الجداول حركات تلقائياً أبداً.",
  paused: "متوقف مؤقتاً",
  "Money lent · ": "أموال أقرضتها · ",
  "Money borrowed · ": "أموال اقترضتها · ",
  "DEBT TRACKER": "متتبع الديون",
  "Add a debt to track its outstanding principal and repayment history.":
    "أضف ديناً لمتابعة المتبقي من أصله وسجل سداده.",
  "Create a project budget for the plans that matter to you.":
    "أنشئ ميزانية مشروع للخطط التي تهمك.",
  "No start date": "بلا تاريخ بداية",
  "No end date": "بلا تاريخ نهاية",
  Advance: "دفعة مقدمة",
  Retention: "مبلغ محتجز",
  All: "الكل",
  None: "لا يوجد",
  "Add recurring income to calculate": "أضف دخلاً متكرراً لحساب النسبة",
  "Monthly amounts count once. Daily × 365 ÷ 12; weekly × 52 ÷ 12; yearly ÷ 12. Transfers count as outgoing commitments without counting the destination as income. Actual transactions are excluded.":
    "تُحتسب المبالغ الشهرية مرة واحدة. اليومي × 365 ÷ 12، والأسبوعي × 52 ÷ 12، والسنوي ÷ 12. تُحتسب التحويلات كالتزامات صادرة دون احتساب الحساب المستلم كدخل. لا تُحتسب الحركات الفعلية.",
  // Reports
  Quarter: "ربع سنة",
  Year: "سنة",
  "Last 7 days": "آخر 7 أيام",
  "Last 30 days": "آخر 30 يوماً",
  "Last 3 months": "آخر 3 أشهر",
  "Custom dates": "تواريخ مخصصة",
  "Chart accounts": "حسابات الرسم البياني",
  payee: "مستفيد",
  "No contact": "بلا جهة",
  Unlabeled: "بلا وسم",
  "No previous-month baseline": "لا يوجد شهر سابق للمقارنة",
  "Record an expense to see your spending breakdown.":
    "سجل مصروفاً لعرض توزيع إنفاقك.",
  "No expenses recorded this month.": "لا توجد مصروفات مسجلة هذا الشهر.",
  // Payees, payers and tags
  "New payee or payer": "مستفيد أو دافع جديد",
  "Search contacts": "البحث في الجهات",
  "Contact direction": "نوع الجهة",
  Payees: "المستفيدون",
  Payers: "الدافعون",
  payer: "دافع",
  both: "كلاهما",
  "Edit contact": "تعديل الجهة",
  "View contact transactions": "عرض حركات الجهة",
  "Delete contact": "حذف الجهة",
  "Add the people or businesses you pay and receive money from. Link them when reviewing a transaction.":
    "أضف الأشخاص أو الشركات التي تدفع لها أو تستلم منها. اربطها عند مراجعة الحركة.",
  "New tag": "وسم جديد",
  "Edit tag": "تعديل الوسم",
  "Delete tag": "حذف الوسم",
  "Customize tag": "تخصيص الوسم",
  "View tagged transactions": "عرض الحركات بهذا الوسم",
  "Use up to five tags per transaction. Existing free-text labels appear here too.":
    "استخدم حتى خمسة وسوم لكل حركة. تظهر هنا أيضاً الوسوم التي كتبتها من قبل.",
  "Create tags for trips, households, work or any purpose that matters to you.":
    "أنشئ وسوماً للرحلات أو المنزل أو العمل أو أي غرض يهمك.",
  // Subscriptions and installments
  "REMAINING INSTALLMENTS": "الأقساط المتبقية",
  "MONTHLY SUBSCRIPTION EQUIVALENT": "ما يعادل الاشتراكات شهرياً",
  "ACTIVE PLANS": "الخطط النشطة",
  "Scheduled principal still unpaid; no new debt is posted.":
    "المبلغ المجدول غير المسدد؛ لا يُسجل دين جديد.",
  "Annualized active plans, converted to reporting currency.":
    "الخطط النشطة موزعة على السنة ومحولة إلى عملة التقارير.",
  "New installment": "خطة أقساط جديدة",
  "New subscription": "اشتراك جديد",
  "Edit installment": "تعديل خطة الأقساط",
  "Edit subscription": "تعديل الاشتراك",
  "Search installments": "البحث في الأقساط",
  "Search subscriptions": "البحث في الاشتراكات",
  "Plan status": "حالة الخطة",
  active: "نشط",
  cancelled: "ملغى",
  "Plan view": "طريقة العرض",
  list: "قائمة",
  calendar: "تقويم",
  "Installment calendar": "تقويم الأقساط",
  "Subscription calendar": "تقويم الاشتراكات",
  "Plan calendar month": "شهر التقويم",
  recorded: "مسجل",
  due: "مستحق",
  projected: "متوقع",
  "No payments in this month.": "لا توجد دفعات في هذا الشهر.",
  "Projected occurrences never change balances.":
    "الاستحقاقات المتوقعة لا تغير الأرصدة أبداً.",
  "PERSONAL PLAN": "خطة شخصية",
  "All installments paid": "سُددت كل الأقساط",
  "Record installment payment": "تسجيل دفعة قسط",
  "Record subscription payment": "تسجيل دفعة اشتراك",
  "Edit plan": "تعديل الخطة",
  "Cancel renewal": "إلغاء التجديد",
  "Schedule & payment history": "الجدول وسجل الدفعات",
  "Delete plan": "حذف الخطة",
  "Payment history": "سجل الدفعات",
  "Marked paid — no transaction": "محدد كمدفوع دون حركة",
  "Expense recorded": "سُجل كمصروف",
  "Reverse payment": "عكس الدفعة",
  "No payments yet.": "لا توجد دفعات بعد.",
  "Upcoming installments": "الأقساط القادمة",
  "Showing the next 12 payments.": "تظهر الدفعات الاثنتا عشرة القادمة.",
  "No installments match this view. Create a plan to track its next payment and history.":
    "لا توجد أقساط تطابق هذا العرض. أنشئ خطة لمتابعة دفعتها القادمة وسجلها.",
  "No subscriptions match this view. Create a plan to track its next payment and history.":
    "لا توجد اشتراكات تطابق هذا العرض. أنشئ خطة لمتابعة دفعتها القادمة وسجلها.",
  // Currency tools
  "Find an ATM": "البحث عن صراف آلي",
  "ATM search area": "منطقة البحث",
  "Open ATM map": "فتح خريطة الصرافات",
  "Opens Google Maps with the area you enter. No account or transaction data is shared. Check the bank's fees and opening hours in Maps.":
    "تُفتح خرائط Google على المنطقة التي تدخلها. لا تُشارك أي بيانات عن حساباتك أو حركاتك. راجع رسوم البنك وساعات العمل في الخرائط.",
  "Currency calculator": "حاسبة العملات",
  "Convert amount": "المبلغ المراد تحويله",
  "From currency": "من عملة",
  "To currency": "إلى عملة",
  "Uses your saved BHD-per-unit rates. Calculations do not post transactions.":
    "تستخدم أسعارك المحفوظة بالدينار البحريني لكل وحدة. لا تسجل الحسابات أي حركات.",
  "Exchange rate tracker": "متابعة أسعار الصرف",
  "Your saved rates are manual or illustrative defaults.":
    "أسعارك المحفوظة يدوية أو افتراضية توضيحية.",
  "Loading quotes…": "جارٍ تحميل الأسعار…",
  "Fetch latest quotes": "جلب أحدث الأسعار",
  "Edit manual rates": "تعديل الأسعار اليدوية",
  "Rates by ExchangeRate-API": "الأسعار من ExchangeRate-API",
  "Quotes from ExchangeRate-API (open.er-api.com) are reference rates, usually updated daily. Fetching sends no account, transaction or balance data. Review the date before applying; your bank's actual rate may differ.":
    "أسعار ExchangeRate-API (open.er-api.com) أسعار مرجعية تُحدّث يومياً عادةً. لا يرسل جلبها أي بيانات عن الحسابات أو الحركات أو الأرصدة. راجع التاريخ قبل التطبيق؛ قد يختلف سعر بنكك الفعلي.",
  "Review exchange quotes": "مراجعة أسعار الصرف",
  " · Earlier quote date": " · تاريخ السعر أقدم من اليوم",
  "Applying updates reporting conversions and future transfer estimates. Stored transaction amounts and account currencies are preserved.":
    "يحدّث التطبيق تحويلات التقارير وتقديرات التحويلات القادمة. تبقى مبالغ الحركات وعملات الحسابات المحفوظة كما هي.",
  "Apply reviewed rates": "تطبيق الأسعار",
  "Discard quotes": "تجاهل الأسعار",
  "Saved quote history": "سجل الأسعار المحفوظة",
  "Reviewed provider quotes appear here after you apply them.":
    "تظهر هنا الأسعار التي راجعتها بعد تطبيقها.",
  // Capture and assistant
  "Smart capture": "الالتقاط الذكي",
  "Paste a bank message or describe a payment, one per line. For example: “Paid BHD 4.250 at Pearl Cafe on 2026-10-20”. Messages are parsed on your device. Nothing is saved until you review an entry and press Save.":
    "الصق رسالة من البنك أو صف دفعة، كل واحدة في سطر. مثال: «دفعت 4.250 دينار في مقهى اللؤلؤ \u20662026-10-20\u2069». تُقرأ الرسائل على جهازك، ولا يُحفظ شيء حتى تراجع الإدخال وتضغط حفظ.",
  "Payment messages or spoken text": "رسائل الدفع أو النص المنطوق",
  "Default capture currency": "العملة الافتراضية للالتقاط",
  "Speech language": "لغة الكلام",
  "Prepare drafts": "تجهيز المسودات",
  "Use microphone": "استخدام الميكروفون",
  "Finish speaking": "إنهاء التحدث",
  "Clear capture": "مسح النص",
  "Listening… stop when you have finished. ":
    "جارٍ الاستماع… أوقفه عندما تنتهي. ",
  "Voice uses your device's speech service, which may process audio online. Microphone access is requested only when you choose it. Speech availability depends on the device and language.":
    "يستخدم الصوت خدمة الكلام في جهازك، وقد تعالج الصوت عبر الإنترنت. لا يُطلب إذن الميكروفون إلا عندما تختاره. يعتمد توفر الخدمة على الجهاز واللغة.",
  "Review captured entries": "مراجعة الإدخالات الملتقطة",
  "Ambiguous amounts and dates are left for you to enter. Text-message drafts are checked for duplicate saves. Review Transactions before intentionally recording a separate payment.":
    "تُترك لك المبالغ والتواريخ غير الواضحة لإدخالها. يتم التحقق من عدم حفظ مسودات الرسائل مرتين. راجع الحركات قبل تسجيل دفعة أخرى مماثلة عمداً.",
  "Amount needed": "المبلغ مطلوب",
  "Date needed": "التاريخ مطلوب",
  Shortcut: "اختصار",
  "Cloud assistant": "المساعد السحابي",
  "Review the amount, direction, date and account before saving.":
    "راجع المبلغ والاتجاه والتاريخ والحساب قبل الحفظ.",
  "AI suggestion: check every field. This has not been saved.":
    "اقتراح من الذكاء الاصطناعي: راجع كل الحقول. لم يُحفظ هذا بعد.",
  "Check the amount precision.": "تحقق من عدد الخانات العشرية في المبلغ.",
  "Several amounts were found; enter the payment amount.":
    "عُثر على عدة مبالغ؛ أدخل مبلغ الدفعة.",
  "No explicit currency amount was found; enter it before saving.":
    "لم يُعثر على مبلغ بعملة واضحة؛ أدخله قبل الحفظ.",
  "The written date is invalid.": "التاريخ المكتوب غير صالح.",
  "Check the written date and enter it explicitly.":
    "تحقق من التاريخ المكتوب وأدخله بوضوح.",
  "Date defaults to today; check it.": "التاريخ الافتراضي هو اليوم؛ تحقق منه.",
  "Both income and expense wording appear; choose the direction.":
    "يحتوي النص على دخل ومصروف معاً؛ اختر الاتجاه.",
  "Money assistant": "المساعد المالي",
  "Assistant mode": "وضع المساعد",
  "Local insights": "تحليلات محلية",
  "My ChatGPT subscription (setup pending)":
    "اشتراكي في ChatGPT (في انتظار الإعداد)",
  "FinancialAdvisor AI · prepaid credits":
    "ذكاء FinancialAdvisor الاصطناعي · رصيد مدفوع مسبقاً",
  "My own API key · provider charges": "مفتاح API الخاص بي · رسوم المزود",
  "Cloud AI sends your question to the selected service with permission. It can suggest entries for review and cannot save or change records. Funding options are separate and never switch automatically.":
    "يرسل الذكاء الاصطناعي السحابي سؤالك إلى الخدمة المحددة بعد إذنك. يمكنه اقتراح إدخالات للمراجعة ولا يمكنه حفظ السجلات أو تغييرها. خيارات الدفع منفصلة ولا تتبدل تلقائياً أبداً.",
  "Include this month's aggregate summary": "تضمين ملخص إجمالي لهذا الشهر",
  "No financial summary": "دون ملخص مالي",
  "Include totals and category totals": "تضمين الإجماليات وإجماليات التصنيفات",
  "Summary includes the month, reporting currency, included account total, income/spending/net totals, top category totals and subscription/installment totals. Account names, transaction descriptions, attachments and contacts are excluded.":
    "يشمل الملخص الشهر وعملة التقارير وإجمالي الحسابات المشمولة وإجماليات الدخل والإنفاق والصافي وأكبر التصنيفات والاشتراكات والأقساط. لا يشمل أسماء الحسابات أو أوصاف الحركات أو المرفقات أو الجهات.",
  "Permission for cloud processing": "إذن المعالجة السحابية",
  "Do not send": "عدم الإرسال",
  "Allow my question and chosen summary": "السماح بإرسال سؤالي والملخص المختار",
  "Ask the money assistant": "اسأل المساعد المالي",
  "Thinking…": "جارٍ التفكير…",
  "Ask assistant": "اسأل المساعد",
  "Clear conversation": "مسح المحادثة",
  "Your API key": "مفتاح API الخاص بك",
  "Hosted AI credits": "رصيد الذكاء الاصطناعي",
  "Conversation is kept only while this screen is open. Each cloud question is independent. Suggestions use tracked data and require your judgment.":
    "تبقى المحادثة ما دامت هذه الشاشة مفتوحة فقط. كل سؤال سحابي مستقل. تعتمد الاقتراحات على بياناتك المسجلة وتحتاج إلى تقديرك.",
  "Shortcuts & quick entry": "الاختصارات والإدخال السريع",
  "On iOS, choose FinancialAdvisor → Review payment in Shortcuts. You can pass text from a personal automation, or pass an amount, description and currency. The app opens a draft for review. FinancialAdvisor does not read your SMS inbox or Apple Pay history.":
    "على iOS، اختر FinancialAdvisor ثم \u2066Review payment\u2069 في تطبيق الاختصارات. يمكنك تمرير نص من أتمتة شخصية، أو تمرير مبلغ ووصف وعملة. يفتح التطبيق مسودة للمراجعة. لا يقرأ FinancialAdvisor رسائلك النصية أو سجل Apple Pay.",
  "URL example: com.wacns.financialadvisor://capture?amount=4.250&currency=BHD&name=Coffee":
    "مثال على الرابط: \u2066com.wacns.financialadvisor://capture?amount=4.250&currency=BHD&name=Coffee\u2069",
  "Android also supports this URL and the existing home-screen quick-entry and template widgets. A newer native build is required for microphone capture and iOS Shortcuts.":
    "يدعم Android أيضاً هذا الرابط وأدوات الإدخال السريع والقوالب على الشاشة الرئيسية. يتطلب الالتقاط بالميكروفون واختصارات iOS إصداراً أحدث من التطبيق.",
  "ChatGPT sign-in and permission to use a subscription are separate. The subscription connection is awaiting OpenAI approval and setup. Your plan limits would apply; hosted credits and API keys are not used as a fallback.":
    "تسجيل الدخول عبر ChatGPT منفصل عن إذن استخدام الاشتراك. ربط الاشتراك في انتظار موافقة OpenAI والإعداد. ستنطبق حدود خطتك؛ ولا يُستخدم الرصيد المدفوع مسبقاً أو مفاتيح API كبديل.",
  "About ChatGPT plan usage ↗": "عن استخدام خطة ChatGPT ↖",
  "Hosted AI is awaiting pricing and service setup. No credit price has been chosen and purchases are disabled.":
    "خدمة الذكاء الاصطناعي في انتظار التسعير والإعداد. لم يُحدد سعر للرصيد بعد، والشراء معطل.",
  "Hosted credits pay for FinancialAdvisor's API service. They are separate from your financial accounts, ChatGPT subscription and provider API balance. Credit purchases are not available yet.":
    "يدفع هذا الرصيد مقابل خدمة API في FinancialAdvisor. وهو منفصل عن حساباتك المالية واشتراكك في ChatGPT ورصيدك لدى مزود API. شراء الرصيد غير متاح بعد.",
  "Refresh AI balance": "تحديث الرصيد",
  reserved: "محجوز",
  completed: "مكتمل",
  refunded: "مُعاد",
  "Your AI provider": "مزود الذكاء الاصطناعي",
  "Your API key (this session only)": "مفتاح API (لهذه الجلسة فقط)",
  "Your model ID": "معرّف النموذج",
  "Use an exact Responses API model ID available to your OpenAI API account.":
    "استخدم معرّف نموذج دقيقاً متاحاً لحسابك في OpenAI API ويدعم Responses API.",
  "Use a provider/model ID available to your Gateway account.":
    "استخدم معرّفاً بصيغة provider/model متاحاً لحسابك في Gateway.",
  "Your provider bills your API account at its own rates. A ChatGPT subscription does not cover ordinary API-key requests. FinancialAdvisor credits are not charged.":
    "يحاسبك المزود على حساب API بأسعاره. لا يغطي اشتراك ChatGPT الطلبات العادية بمفتاح API. لا يُخصم شيء من رصيد FinancialAdvisor.",
  "The key is held only in this screen's memory, sent over HTTPS to the assistant function and your selected provider, and cleared when you leave or change funding options. It is not saved in browser storage, financial records or backups.":
    "يبقى المفتاح في ذاكرة هذه الشاشة فقط، ويُرسل عبر HTTPS إلى خدمة المساعد والمزود المحدد، ويُمسح عند المغادرة أو تغيير خيار الدفع. لا يُحفظ في المتصفح أو السجلات المالية أو النسخ الاحتياطية.",
  "Check provider pricing ↗": "مراجعة أسعار المزود ↖",
  "Clear API key": "مسح مفتاح API",
  "Accept AI usage charges": "قبول رسوم استخدام الذكاء الاصطناعي",
  "Do not accept charges": "عدم قبول الرسوم",
  "Accept the displayed credit price": "قبول سعر الرصيد المعروض",
  "Accept my provider's API charges": "قبول رسوم API لدى مزودي",
  // Shared accounts
  "Share an account, keep your personal finances private":
    "شارك حساباً واحتفظ بخصوصية أموالك الشخصية",
  "Create a household, trip or team ledger with owner, editor and viewer access. Invitations are one-use codes; only the account you create is shared. Sign in to create or join a real shared account. Demo mode never contacts the collaboration service.":
    "أنشئ سجلاً مشتركاً للمنزل أو رحلة أو فريق بصلاحيات المالك والمحرر والمشاهد. الدعوات رموز تُستخدم مرة واحدة، ولا يُشارك إلا الحساب الذي تنشئه. سجل الدخول لإنشاء حساب مشترك حقيقي أو الانضمام إليه. لا يتصل الوضع التجريبي بخدمة المشاركة أبداً.",
  "Leave demo to sign in": "مغادرة التجربة لتسجيل الدخول",
  "Shared ledgers sync separately from your personal workspace. Viewers can read; editors can record and edit; only the owner manages access. Refreshes and live account events keep this view current.":
    "تتم مزامنة السجلات المشتركة بشكل منفصل عن مساحة عملك الشخصية. المشاهد يقرأ، والمحرر يسجل ويعدل، والمالك وحده يدير الصلاحيات. يبقى هذا العرض محدثاً تلقائياً.",
  "New shared account": "حساب مشترك جديد",
  "Join with a code": "الانضمام برمز",
  "Refresh shared accounts": "تحديث الحسابات المشتركة",
  "Shared account": "الحساب المشترك",
  "Select an account": "اختر حساباً",
  owner: "مالك",
  editor: "محرر",
  viewer: "مشاهد",
  " · Archived": " · مؤرشف",
  "No shared accounts yet. Create a new ledger or accept an invitation code.":
    "لا توجد حسابات مشتركة بعد. أنشئ سجلاً جديداً أو استخدم رمز دعوة.",
  "Add shared transaction": "إضافة حركة مشتركة",
  "Export shared transactions": "تصدير الحركات المشتركة",
  "Invite member": "دعوة عضو",
  "Rename shared account": "إعادة تسمية الحساب المشترك",
  "Leave shared account": "مغادرة الحساب المشترك",
  "One-use invitation": "دعوة لاستخدام واحد",
  "Save invitation code": "حفظ رمز الدعوة",
  "Hide invitation code": "إخفاء رمز الدعوة",
  "Shared transactions": "الحركات المشتركة",
  "Latest records, up to 5,000. Exports contain these loaded records.":
    "أحدث السجلات حتى 5,000 سجل. يشمل التصدير السجلات المحملة هنا.",
  "Edit shared transaction": "تعديل حركة مشتركة",
  "Record shared transaction": "تسجيل حركة مشتركة",
  "Delete shared transaction": "حذف حركة مشتركة",
  "No shared transactions yet.": "لا توجد حركات مشتركة بعد.",
  "Show more shared transactions": "عرض المزيد من الحركات المشتركة",
  "Members & access": "الأعضاء والصلاحيات",
  " · You": " · أنت",
  "Change access": "تغيير الصلاحية",
  "Remove member": "إزالة العضو",
  Invitations: "الدعوات",
  Used: "مستخدمة",
  Available: "متاحة",
  "Revoke invitation": "إلغاء الدعوة",
  "Recent shared activity": "أحدث النشاط المشترك",
  "Former member": "عضو سابق",
  "account created": "أنشأ الحساب",
  "account renamed": "أعاد تسمية الحساب",
  "archive changed": "غيّر حالة الأرشفة",
  "member joined": "انضم إلى الحساب",
  "invitation revoked": "ألغى دعوة",
  "set role": "غيّر صلاحية عضو",
  "remove member": "أزال عضواً",
  leave: "غادر الحساب",
  "transaction created": "أضاف حركة",
  "transaction edited": "عدّل حركة",
  "transaction deleted": "حذف حركة",
  "Shared account name": "اسم الحساب المشترك",
  "Opening balance": "الرصيد الافتتاحي",
  "Shared account currency": "عملة الحساب المشترك",
  "Your display name": "الاسم الذي يظهر للأعضاء",
  "This creates a separate shared ledger. Your personal accounts and transactions are not shared or copied.":
    "ينشئ هذا سجلاً مشتركاً منفصلاً. لا تُشارك حساباتك وحركاتك الشخصية ولا تُنسخ.",
  "Join a shared account": "الانضمام إلى حساب مشترك",
  "One-use invitation code": "رمز الدعوة لاستخدام واحد",
  "Only accept a code from someone you trust. Your personal workspace remains private.":
    "لا تقبل رمزاً إلا من شخص تثق به. تبقى مساحة عملك الشخصية خاصة.",
  "Invite a member": "دعوة عضو",
  "Member access": "صلاحية العضو",
  "Viewer — read only": "مشاهد — قراءة فقط",
  "Editor — record and edit transactions": "محرر — تسجيل الحركات وتعديلها",
  "The code expires after seven days and can be used once. Share it yourself; no email or message is sent automatically.":
    "تنتهي صلاحية الرمز بعد سبعة أيام ويُستخدم مرة واحدة. شاركه بنفسك؛ لا تُرسل أي رسالة أو بريد تلقائياً.",
  "Shared description": "وصف الحركة المشتركة",
  "Shared direction": "اتجاه الحركة المشتركة",
  "Shared transaction date": "تاريخ الحركة المشتركة",
  "Shared category": "تصنيف الحركة المشتركة",
  "Shared payee / payer (optional)": "المستفيد أو الدافع (اختياري)",
  "Shared labels (comma separated)": "وسوم الحركة المشتركة (مفصولة بفواصل)",
  "Shared note (optional)": "ملاحظة مشتركة (اختياري)",
  "Only this shared account is updated. Other members with access will see this transaction.":
    "يُحدّث هذا الحساب المشترك فقط. سيرى الأعضاء الآخرون هذه الحركة.",
  "Reopen shared account": "إعادة فتح الحساب المشترك",
  "Archive shared account": "أرشفة الحساب المشترك",
  "This removes the expense or income and recalculates the shared balance. Other members will see the change.":
    "يحذف هذا المصروف أو الدخل ويعيد حساب الرصيد المشترك. سيرى الأعضاء الآخرون التغيير.",
  "Review this change before confirming. Personal accounts are unaffected.":
    "راجع هذا التغيير قبل التأكيد. لا تتأثر الحسابات الشخصية.",
  Confirm: "تأكيد",
  "Shared account updated.": "تم تحديث الحساب المشترك.",
  // Entry forms
  "Edit project": "تعديل المشروع",
  "A plan for your next chapter": "خطة لخطوتك القادمة",
  "Project budget (BHD)": "ميزانية المشروع (د.ب.)",
  "Target date (optional)": "الموعد المستهدف (اختياري)",
  "Record a transfer you have already made. This updates both account balances and stays out of income, spending and budgets. FinancialAdvisor does not move real money.":
    "سجل تحويلاً أجريته بالفعل. يحدّث هذا رصيدي الحسابين ولا يدخل في الدخل أو الإنفاق أو الميزانيات. لا ينقل FinancialAdvisor أموالاً حقيقية.",
  "Give your money a home": "أضف مكاناً لأموالك",
  "APR (%) (optional)": "معدل الفائدة السنوي (٪) (اختياري)",
  "APR (%)": "معدل الفائدة السنوي (٪)",
  "Credit limit (optional)": "حد الائتمان (اختياري)",
  "Credit limit": "حد الائتمان",
  "Cost basis (optional)": "تكلفة الاستثمار (اختياري)",
  "Investment cost basis": "تكلفة الاستثمار",
  "Balances are tracked manually in the selected account currency. Never enter bank credentials.":
    "تُتابع الأرصدة يدوياً بعملة الحساب المحددة. لا تدخل بيانات الدخول إلى البنك أبداً.",
  "Make a little plan": "ضع خطة بسيطة",
  "Monthly spending limit (BHD)": "حد الإنفاق الشهري (د.ب.)",
  "Budgets repeat each month. Saving an existing category updates its limit.":
    "تتكرر الميزانيات كل شهر. حفظ تصنيف له ميزانية يحدّث حدها.",
  "Target amount (BHD)": "المبلغ المستهدف (د.ب.)",
  "Already saved (BHD)": "المدخر حتى الآن (د.ب.)",
  "Total saved so far (BHD)": "إجمالي المدخر حتى الآن (د.ب.)",
  "Transfer destination (optional)": "حساب التحويل المستلم (اختياري)",
  "Actual amount (BHD)": "المبلغ الفعلي (د.ب.)",
  "Total payment (BHD)": "إجمالي الدفعة (د.ب.)",
  "Principal portion (BHD)": "الجزء المسدد من الأصل (د.ب.)",
  "Keep your repayments in view": "تابع أقساط سدادك",
  "Lender (optional)": "المقرض (اختياري)",
  "Outstanding principal (BHD)": "المتبقي من الأصل (د.ب.)",
  "Planned monthly payment (BHD)": "الدفعة الشهرية المخططة (د.ب.)",
  "Tracking a debt does not change an account balance. Record repayments to update both your account and outstanding principal.":
    "لا تغير متابعة الدين رصيد أي حساب. سجل السداد لتحديث حسابك والمتبقي من الأصل معاً.",
  "This reverses the expense from the account balance and reopens the linked installment or subscription payment.":
    "يعكس هذا أثر المصروف على رصيد الحساب ويعيد فتح دفعة القسط أو الاشتراك المرتبطة.",
  "This reverses the transaction from account balances. Bill and salary schedule due dates remain unchanged.":
    "يعكس هذا أثر الحركة على أرصدة الحسابات. تبقى مواعيد جداول الفواتير والرواتب كما هي.",
  "Renaming updates linked transactions, plans, templates and budget rules. Only unused categories can be deleted.":
    "تحدّث إعادة التسمية الحركات والخطط والقوالب وقواعد الميزانية المرتبطة. يمكن حذف التصنيفات غير المستخدمة فقط.",
  "Copy budget to another cycle": "نسخ الميزانية إلى دورة أخرى",
  "Destination cycle month": "شهر الدورة الجديدة",
  "Change in value (negative for reduction)":
    "التغيير في القيمة (سالب للتخفيض)",
  "Payment kind": "نوع الدفعة",
  "Record project payment": "تسجيل دفعة مشروع",
  "Amount in payment account currency": "المبلغ بعملة حساب الدفع",
  "Account color": "لون الحساب",
  "Account icon": "رمز الحساب",
  "Category color": "لون التصنيف",
  "Category icon": "رمز التصنيف",
  "Include in total balance": "احتسابه في الرصيد الإجمالي",
  "Reward points per currency unit (optional)":
    "نقاط المكافأة لكل وحدة عملة (اختياري)",
  "Payee / payer (optional)": "المستفيد أو الدافع (اختياري)",
  "Location (optional)": "الموقع (اختياري)",
  "Reward points (blank uses account rate)":
    "نقاط المكافأة (اتركه فارغاً لاستخدام معدل الحساب)",
  "Receipt attachment (optional)": "مرفق الإيصال (اختياري)",
  "Choose file": "اختيار ملف",
  "Reading…": "جارٍ القراءة…",
  "Replace attachment": "استبدال المرفق",
  "Remove attachment": "إزالة المرفق",
  "Contact name": "اسم الجهة",
  "Contact role": "دور الجهة",
  "Payee — payments to": "مستفيد — تدفع له",
  "Payer — income from": "دافع — تستلم منه",
  Both: "كلاهما",
  "Contact note (optional)": "ملاحظة عن الجهة (اختياري)",
  "Tag name": "اسم الوسم",
  "Tag color": "لون الوسم",
  "Renaming a tag updates its linked transactions and templates without changing any amounts.":
    "تحدّث إعادة تسمية الوسم الحركات والقوالب المرتبطة به دون تغيير أي مبالغ.",
  "Default account": "الحساب الافتراضي",
  "Default entry account": "الحساب الافتراضي للإدخال",
  "First available account": "أول حساب متاح",
  "Date display": "عرض التاريخ",
  "Date format": "صيغة التاريخ",
  "Day / month / year": "يوم / شهر / سنة",
  "Month / day / year": "شهر / يوم / سنة",
  "Year / month / day": "سنة / شهر / يوم",
  "Subscription name": "اسم الاشتراك",
  "Installment plan name": "اسم خطة الأقساط",
  "Provider / merchant (optional)": "المزود أو المتجر (اختياري)",
  "Payment account": "حساب الدفع",
  "Payee (optional)": "المستفيد (اختياري)",
  "Payment amount": "مبلغ الدفعة",
  "Total purchase amount": "إجمالي مبلغ الشراء",
  "Number of installments": "عدد الأقساط",
  "First due date": "تاريخ أول استحقاق",
  "Payment frequency": "تكرار الدفع",
  "Repeat every (frequency units)": "التكرار كل (عدد مرات وحدة التكرار)",
  "Trial end date (optional)": "تاريخ انتهاء الفترة التجريبية (اختياري)",
  "Provider website (HTTPS, optional)": "موقع المزود (HTTPS، اختياري)",
  "Plan note (optional)": "ملاحظة عن الخطة (اختياري)",
  "The total is divided into exact installments, with any rounding in the last payment. Creating this tracker does not create debt or spend money.":
    "يُقسم الإجمالي على أقساط متساوية، ويُضاف أي فرق تقريب إلى الدفعة الأخيرة. إنشاء هذا المتتبع لا ينشئ ديناً ولا ينفق أموالاً.",
  "Track renewals and trials. No payment is posted until you confirm it. The frequency and interval support plans such as every 3 or 6 months.":
    "تابع التجديدات والفترات التجريبية. لا تُسجل أي دفعة حتى تؤكدها. يمكنك ضبط التكرار لخطط مثل كل 3 أو 6 أشهر.",
  "How to record payment": "طريقة تسجيل الدفعة",
  "Create an expense transaction": "إنشاء حركة مصروف",
  "Mark paid only — no transaction": "تحديد كمدفوع فقط دون حركة",
  "Actual cash amount": "المبلغ المدفوع فعلياً",
  "Payment note (optional)": "ملاحظة عن الدفعة (اختياري)",
  // Settings, data and updates
  "Entry and date preferences": "تفضيلات الإدخال والتاريخ",
  "Currency:": "العملة:",
  "Bahraini dinar (BHD)": "دينار بحريني (BHD)",
  "Amounts use three decimal places. Dates follow Asia/Bahrain, including when you travel.":
    "تُعرض المبالغ بثلاث خانات عشرية. تتبع التواريخ توقيت البحرين حتى أثناء سفرك.",
  "Open the installed mobile app and sign in to enable payment reminders.":
    "افتح تطبيق الهاتف المثبت وسجل الدخول لتفعيل تذكيرات الدفع.",
  "Sign in to the mobile app to enable notifications. Demo mode never registers your device.":
    "سجل الدخول في تطبيق الهاتف لتفعيل الإشعارات. لا يسجل الوضع التجريبي جهازك أبداً.",
  "Payment reminders are enabled.": "تذكيرات الدفع مفعلة.",
  "Choose whether to receive payment reminders.":
    "اختر ما إذا كنت تريد استلام تذكيرات الدفع.",
  "Notifications contain general reminders without account names, balances, or amounts.":
    "تحتوي الإشعارات على تذكيرات عامة دون أسماء حسابات أو أرصدة أو مبالغ.",
  "Demo changes are saved on this device.":
    "تُحفظ تغييرات التجربة على هذا الجهاز.",
  "Your signed-in workspace is stored privately in Supabase and shared across your devices.":
    "تُحفظ مساحة عملك بشكل خاص في Supabase وتتوفر على كل أجهزتك.",
  "Test notification sent.": "تم إرسال الإشعار التجريبي.",
  "A FinancialAdvisor notification arrived.": "وصل إشعار من FinancialAdvisor.",
  accounts: "الحسابات",
  transactions: "الحركات",
  budgets: "الميزانيات",
  goals: "الأهداف",
  recurring: "الجداول المتكررة",
  debts: "الديون",
  projects: "المشاريع",
  warranties: "الضمانات",
  cycleBudgets: "ميزانيات الدورات",
  templates: "القوالب",
  "App updates": "تحديثات التطبيق",
  "Reading update status…": "جارٍ قراءة حالة التحديث…",
  "Could not read update status.": "تعذرت قراءة حالة التحديث.",
  "Checking for updates…": "جارٍ البحث عن تحديثات…",
  "Check for updates": "البحث عن تحديثات",
  "Could not check for updates. Try again later.":
    "تعذر البحث عن تحديثات. حاول مرة أخرى لاحقاً.",
  "Restart and install update": "إعادة التشغيل وتثبيت التحديث",
  "Could not restart for the update. Try again later.":
    "تعذرت إعادة التشغيل للتحديث. حاول مرة أخرى لاحقاً.",
  "The web app receives the latest version when you reload it.":
    "يحصل تطبيق الويب على أحدث إصدار عند إعادة تحميله.",
  "Compatible updates download on launch and apply the next time you open the app.":
    "تُنزّل التحديثات المتوافقة عند التشغيل وتُطبق عند فتح التطبيق في المرة القادمة.",
  "Automatic updates are not connected in this build. Install newer app versions from your distribution provider.":
    "التحديثات التلقائية غير متاحة في هذا الإصدار. ثبت الإصدارات الأحدث من الجهة التي حصلت منها على التطبيق.",
  "You have the latest compatible update.": "لديك أحدث تحديث متوافق.",
  "Update downloaded. Save your work before restarting.":
    "تم تنزيل التحديث. احفظ عملك قبل إعادة التشغيل.",
  "Automatic updates need a configured download feed. Install newer versions from GitHub Releases.":
    "التحديثات التلقائية غير معدة في هذا الإصدار. ثبت الإصدارات الأحدث من GitHub Releases.",
  "Install a newer DEB with your package manager, or use AppImage for automatic updates.":
    "ثبت ملف DEB أحدث عبر مدير الحزم، أو استخدم AppImage للتحديثات التلقائية.",
  "Automatic macOS updates require a signed app. Install newer versions from Releases.":
    "تتطلب التحديثات التلقائية على macOS تطبيقاً موقعاً. ثبت الإصدارات الأحدث من GitHub Releases.",
  "You have the latest version.": "لديك أحدث إصدار.",
  "Downloading an update. You can keep working.":
    "جارٍ تنزيل تحديث. يمكنك متابعة العمل.",
  "Could not download the update. Try again later.":
    "تعذر تنزيل التحديث. حاول مرة أخرى لاحقاً.",
  "Updates download automatically. Restart when you are ready to install.":
    "تُنزّل التحديثات تلقائياً. أعد التشغيل عندما تكون جاهزاً للتثبيت.",
  "Saved. A little step forward.": "تم الحفظ. خطوة صغيرة إلى الأمام.",
  "Plan updated. Your transaction history is preserved.":
    "تم تحديث الخطة. سجل حركاتك محفوظ.",
  "Workspace restored. Check your balances.":
    "تمت استعادة مساحة العمل. راجع أرصدتك.",
  "Sample data restored.": "تمت استعادة البيانات التجريبية.",
  "This widget belongs to another account or is disabled.":
    "هذه الأداة تخص حساباً آخر أو أنها معطلة.",
  // Messages when an entry cannot be saved
  "Enter an amount.": "أدخل مبلغاً.",
  "Enter an amount with no more than three decimal places.":
    "أدخل مبلغاً بثلاث خانات عشرية كحد أقصى.",
  "Use at most three decimal places": "استخدم ثلاث خانات عشرية كحد أقصى",
  "Enter a valid positive amount.": "أدخل مبلغاً صحيحاً أكبر من صفر.",
  "Enter a valid amount received.": "أدخل مبلغاً مستلماً صحيحاً.",
  "Amount must be greater than zero.": "يجب أن يكون المبلغ أكبر من صفر.",
  "Received amount must be greater than zero.":
    "يجب أن يكون المبلغ المستلم أكبر من صفر.",
  "Spending limit must be greater than zero.":
    "يجب أن يكون حد الإنفاق أكبر من صفر.",
  "Target must be greater than zero.":
    "يجب أن يكون المبلغ المستهدف أكبر من صفر.",
  "Budget must be greater than zero.": "يجب أن تكون الميزانية أكبر من صفر.",
  "Payment must be greater than zero.": "يجب أن تكون الدفعة أكبر من صفر.",
  "Planned payment must be greater than zero.":
    "يجب أن تكون الدفعة المخططة أكبر من صفر.",
  "Outstanding principal must be greater than zero.":
    "يجب أن يكون المتبقي من الأصل أكبر من صفر.",
  "Principal portion must be greater than zero.":
    "يجب أن يكون الجزء المسدد من الأصل أكبر من صفر.",
  "Transactions must have positive amounts.":
    "يجب أن تكون مبالغ الحركات أكبر من صفر.",
  "Exchange rates must be positive.": "يجب أن تكون أسعار الصرف أكبر من صفر.",
  "Set a positive exchange rate for both currencies.":
    "حدد سعر صرف أكبر من صفر للعملتين.",
  "Amounts cannot be negative.": "لا يمكن أن تكون المبالغ سالبة.",
  "Saved amounts cannot be negative.": "لا يمكن أن تكون المبالغ المدخرة سالبة.",
  "Interest cannot be negative.": "لا يمكن أن تكون الفائدة سالبة.",
  "Enter a name between 1 and 80 characters.":
    "أدخل اسماً لا يزيد طوله على 80 حرفاً.",
  "Enter a description between 1 and 80 characters.":
    "أدخل وصفاً لا يزيد طوله على 80 حرفاً.",
  "Name must contain 1–80 characters.": "أدخل اسماً لا يزيد طوله على 80 حرفاً.",
  "Description must contain 1–80 characters.":
    "أدخل وصفاً لا يزيد طوله على 80 حرفاً.",
  "Category must contain 1–500 characters.":
    "أدخل تصنيفاً لا يزيد طوله على 500 حرف.",
  "Tag must contain 1–40 characters.": "أدخل وسماً لا يزيد طوله على 40 حرفاً.",
  "Enter the name without / separators.": "أدخل الاسم دون علامة /.",
  "Enter a display name": "أدخل الاسم الذي يظهر للأعضاء",
  "Enter exactly four digits or leave the last four digits blank.":
    "أدخل أربعة أرقام بالضبط أو اترك آخر أربعة أرقام فارغة.",
  "Last four digits must contain four digits.":
    "يجب أن تتكون آخر أربعة أرقام من أربعة أرقام.",
  "Use up to five labels of 40 characters each.":
    "استخدم حتى خمسة وسوم، لا يزيد كل منها على 40 حرفاً.",
  "Time must be HH:mm or HH:mm:ss.":
    "يجب أن يكون الوقت بصيغة HH:mm أو HH:mm:ss.",
  "Choose a valid date.": "اختر تاريخاً صحيحاً.",
  "Choose a valid month.": "اختر شهراً صحيحاً.",
  "Choose a date format.": "اختر صيغة التاريخ.",
  "Choose a valid ordered date range.":
    "اختر نطاق تواريخ صحيحاً يبدأ قبل نهايته.",
  "Choose an ordered, valid date range.":
    "اختر نطاق تواريخ صحيحاً يبدأ قبل نهايته.",
  "Check the amount range in reporting currency.":
    "تحقق من نطاق المبلغ بعملة التقارير.",
  "Choose a valid entry type.": "اختر نوع إدخال صحيحاً.",
  "Choose an entry type.": "اختر نوع الإدخال.",
  "Select a transaction type.": "اختر نوع الحركة.",
  "Choose a valid transaction type.": "اختر نوع حركة صحيحاً.",
  "Choose income or expense.": "اختر دخلاً أو مصروفاً.",
  "Choose a category.": "اختر تصنيفاً.",
  "Choose a repeat frequency.": "اختر تكرار الدفع.",
  "Choose an account first.": "اختر حساباً أولاً.",
  "Choose an existing account.": "اختر حساباً موجوداً.",
  "Choose an existing default account.": "اختر حساباً افتراضياً موجوداً.",
  "Choose two existing accounts.": "اختر حسابين موجودين.",
  "Choose different accounts for your transfer.":
    "اختر حسابين مختلفين للتحويل.",
  "Choose different accounts for the recurring transfer.":
    "اختر حسابين مختلفين للتحويل المتكرر.",
  "Choose a payment account.": "اختر حساب دفع.",
  "Add a payment account first.": "أضف حساب دفع أولاً.",
  "Choose an existing transaction.": "اختر حركة موجودة.",
  "Transaction not found.": "لم يُعثر على الحركة.",
  "This record no longer exists.": "لم يعد هذا السجل موجوداً.",
  "This template no longer exists.": "لم يعد هذا القالب موجوداً.",
  "This goal no longer exists.": "لم يعد هذا الهدف موجوداً.",
  "This plan no longer exists.": "لم تعد هذه الخطة موجودة.",
  "This schedule no longer exists.": "لم يعد هذا الجدول موجوداً.",
  "This schedule is no longer active.": "لم يعد هذا الجدول نشطاً.",
  "This captured message was already recorded. Check your transactions before adding another copy.":
    "سُجلت هذه الرسالة من قبل. راجع حركاتك قبل إضافة نسخة أخرى.",
  "Linked repayments cannot be edited. Delete the repayment and record its replacement to preserve principal.":
    "لا يمكن تعديل السداد المرتبط. احذفه وسجل بديله للحفاظ على أصل الدين.",
  "Choose a valid account color and icon.": "اختر لوناً ورمزاً صحيحين للحساب.",
  "Reward rate must be between 0 and 100,000.":
    "يجب أن يكون معدل المكافأة بين 0 و100,000.",
  "An account with transactions cannot change currency.":
    "لا يمكن تغيير عملة حساب له حركات.",
  "Check the account term dates and non-negative amounts.":
    "تحقق من تواريخ مدة الحساب ومن أن المبالغ غير سالبة.",
  "Tenure must be 1–1200 whole months, or blank.":
    "يجب أن تكون المدة عدداً صحيحاً من 1 إلى 1200 شهر، أو اتركها فارغة.",
  "Enter a start date to calculate maturity.":
    "أدخل تاريخ البداية لحساب تاريخ الاستحقاق.",
  "Maturity must be after the start date.":
    "يجب أن يكون تاريخ الاستحقاق بعد تاريخ البداية.",
  "Maturity must follow the start date.":
    "يجب أن يكون تاريخ الاستحقاق بعد تاريخ البداية.",
  "An account linked to records or schedules cannot be deleted.":
    "لا يمكن حذف حساب مرتبط بسجلات أو جداول.",
  "This account has linked commitments.": "هذا الحساب مرتبط بالتزامات.",
  "Choose a loan and payment account in the same currency.":
    "اختر قرضاً وحساب دفع بالعملة نفسها.",
  "Loan installments require accounts in the same currency.":
    "يتطلب قسط القرض حسابين بالعملة نفسها.",
  "A linked installment requires a loan with a positive installment.":
    "يتطلب القسط المرتبط قرضاً بقسط أكبر من صفر.",
  "Principal exceeds the remaining loan balance.":
    "يتجاوز المبلغ رصيد القرض المتبقي.",
  "Use the linked loan installment form to change this plan.":
    "استخدم نموذج قسط القرض المرتبط لتغيير هذه الخطة.",
  "This payment has already been recorded or the schedule changed. Refresh and check the next due date.":
    "سُجلت هذه الدفعة من قبل أو تغير الجدول. حدّث الصفحة وراجع الاستحقاق التالي.",
  "This debt has already been repaid.": "تم سداد هذا الدين بالفعل.",
  "This repayment schedule changed. Refresh before recording another payment.":
    "تغير جدول السداد. حدّث الصفحة قبل تسجيل دفعة أخرى.",
  "The principal portion cannot exceed the total payment.":
    "لا يمكن أن يتجاوز الجزء المسدد من الأصل إجمالي الدفعة.",
  "The principal portion cannot exceed the outstanding debt.":
    "لا يمكن أن يتجاوز الجزء المسدد من الأصل الدين المتبقي.",
  "Keep debts with payment history; mark them settled through repayments instead.":
    "احتفظ بالديون التي لها سجل سداد، وسددها بالكامل عبر الدفعات بدلاً من حذفها.",
  "Choose supported preferences.": "اختر تفضيلات مدعومة.",
  "Choose a reminder hour (0–23) and frequency.":
    "اختر ساعة التذكير من 0 إلى 23 وتكراره.",
  "Cycle day must be 1–31.": "يجب أن يكون يوم الدورة من 1 إلى 31.",
  "This category already exists.": "هذا التصنيف موجود بالفعل.",
  "Other is the reserved fallback.": "«أخرى» تصنيف أساسي لا يمكن تغييره.",
  "Choose a main cycle budget.": "اختر ميزانية دورة رئيسية.",
  "Budget not found.": "لم يُعثر على الميزانية.",
  "A budget already exists for this cycle.": "توجد ميزانية لهذه الدورة بالفعل.",
  "Budget dates must match the stored cycle day.":
    "يجب أن تتوافق تواريخ الميزانية مع يوم الدورة المحفوظ.",
  "Budget cycles cannot overlap.": "لا يمكن أن تتداخل دورات الميزانية.",
  "Four weekly allocations must not exceed the budget.":
    "يجب ألا يتجاوز مجموع التخصيصات الأسبوعية الأربعة الميزانية.",
  "Select at least one category.": "اختر تصنيفاً واحداً على الأقل.",
  "Sub-budgets exceed the main budget.":
    "تتجاوز الميزانيات الفرعية الميزانية الرئيسية.",
  "Sub-budget weekly allocations exceed the main week.":
    "تتجاوز تخصيصات الميزانيات الفرعية الأسبوعية تخصيص الأسبوع الرئيسي.",
  "Sub-budget categories overlap. Exclude shared categories first.":
    "تتداخل تصنيفات الميزانيات الفرعية. استثن التصنيفات المشتركة أولاً.",
  "Only recorded income can be assigned to a salary month.":
    "يمكن تعيين الدخل المسجل فقط لشهر راتب.",
  "Only income can have a valid salary month.":
    "يمكن تعيين الدخل فقط لشهر راتب.",
  "Choose a valid salary month.": "اختر شهر راتب صحيحاً.",
  "Expiry must be after the purchase date.":
    "يجب أن يكون تاريخ الانتهاء بعد تاريخ الشراء.",
  "Warranty expiry must follow purchase.":
    "يجب أن يكون تاريخ انتهاء الضمان بعد تاريخ الشراء.",
  "Choose a receipt image.": "اختر صورة إيصال.",
  "Attachment must be at most 1 MB.": "يجب ألا يتجاوز حجم المرفق 1 ميغابايت.",
  "Document must be at most 1 MB.": "يجب ألا يتجاوز حجم المستند 1 ميغابايت.",
  "Choose a PDF, text document or receipt image.":
    "اختر ملف PDF أو مستنداً نصياً أو صورة إيصال.",
  "File must be smaller than 16 MB.":
    "يجب أن يكون حجم الملف أقل من 16 ميغابايت.",
  "Allow camera access to scan a receipt.":
    "اسمح باستخدام الكاميرا لمسح إيصال.",
  "Sharing is unavailable on this device.":
    "المشاركة غير متاحة على هذا الجهاز.",
  // Messages about subscriptions, installments, payees and tags
  "Keep a paid plan's currency and schedule; create a new plan for different terms.":
    "لا يمكن تغيير عملة خطة مدفوعة أو جدولها؛ أنشئ خطة جديدة لشروط مختلفة.",
  "Keep paid installment terms; create a new plan for changed amounts.":
    "لا يمكن تغيير شروط أقساط مدفوعة؛ أنشئ خطة جديدة للمبالغ المختلفة.",
  "Plans with payment history must be kept. Pause or cancel the plan instead.":
    "لا يمكن حذف خطة لها سجل دفعات. أوقفها مؤقتاً أو ألغها بدلاً من ذلك.",
  "Resume the plan before recording a payment.": "استأنف الخطة قبل تسجيل دفعة.",
  "This occurrence was already paid or the schedule changed. Refresh before recording.":
    "سُددت هذه الدفعة من قبل أو تغير الجدول. حدّث الصفحة قبل التسجيل.",
  "Use an actual payment date, no later than today.":
    "استخدم تاريخ الدفع الفعلي على ألا يتجاوز اليوم.",
  "Choose how to record this payment.": "اختر طريقة تسجيل هذه الدفعة.",
  "Payment date is outside the supported calendar.":
    "تاريخ الدفع خارج نطاق التقويم المدعوم.",
  "All installments are already paid.": "سُددت كل الأقساط بالفعل.",
  "Choose payee, payer or both.": "اختر مستفيداً أو دافعاً أو كليهما.",
  "That contact already exists.": "هذه الجهة موجودة بالفعل.",
  "This contact is linked to records. Edit its name instead.":
    "هذه الجهة مرتبطة بسجلات. عدّل اسمها بدلاً من حذفها.",
  "Choose a six-digit tag color.": "اختر لون وسم من ستة رموز.",
  "That tag already exists.": "هذا الوسم موجود بالفعل.",
  "This tag is in use. Rename it instead.":
    "هذا الوسم مستخدم. أعد تسميته بدلاً من حذفه.",
  // Messages about projects
  "Choose an active project.": "اختر مشروعاً نشطاً.",
  "Project not found.": "لم يُعثر على المشروع.",
  "Project budgets track expenses only.":
    "تتابع ميزانيات المشاريع المصروفات فقط.",
  "Project target must follow its start.":
    "يجب أن يكون الموعد المستهدف للمشروع بعد بدايته.",
  "Category allocations plus contingency exceed the project budget.":
    "تتجاوز تخصيصات التصنيفات مع الاحتياطي ميزانية المشروع.",
  "Choose a project category.": "اختر تصنيف مشروع.",
  "Contract value must remain positive.": "يجب أن تبقى قيمة العقد أكبر من صفر.",
  "Contract values exceed their category allocation.":
    "تتجاوز قيم العقود تخصيص تصنيفها.",
  "Contract dates must fit the project period.":
    "يجب أن تقع تواريخ العقد ضمن فترة المشروع.",
  "Contract not found.": "لم يُعثر على العقد.",
  "Agreement not found.": "لم يُعثر على الاتفاقية.",
  "Choose an existing agreement.": "اختر اتفاقية موجودة.",
  "Variation must change the contract value.":
    "يجب أن يغيّر التعديل قيمة العقد.",
  "Scheduled milestones exceed the contract value.":
    "تتجاوز المراحل المجدولة قيمة العقد.",
  "Milestone dates must fit the agreement period.":
    "يجب أن تقع تواريخ المراحل ضمن فترة الاتفاقية.",
  "Milestone dates must fit the project period.":
    "يجب أن تقع تواريخ المراحل ضمن فترة المشروع.",
  "Milestone amount cannot be less than payments already recorded.":
    "لا يمكن أن يقل مبلغ المرحلة عن الدفعات المسجلة.",
  "Milestone not found.": "لم يُعثر على المرحلة.",
  "Choose a milestone.": "اختر مرحلة.",
  "Payments exceed this milestone amount.": "تتجاوز الدفعات مبلغ هذه المرحلة.",
  "Payment exceeds the remaining milestone amount.":
    "تتجاوز الدفعة المتبقي من مبلغ المرحلة.",
  "Project payments must remain expenses.":
    "يجب أن تبقى دفعات المشروع مصروفات.",
  "Payment must link to a valid milestone and agreement.":
    "يجب ربط الدفعة بمرحلة واتفاقية صحيحتين.",
  "Reopen the project before adding payments.":
    "أعد فتح المشروع قبل إضافة دفعات.",
  "Choose an unlinked expense and an existing milestone.":
    "اختر مصروفاً غير مرتبط ومرحلة موجودة.",
  "Linking this expense would exceed the milestone.":
    "سيتجاوز ربط هذا المصروف مبلغ المرحلة.",
  "Payment not found.": "لم يُعثر على الدفعة.",
  "Choose an item.": "اختر عنصراً.",
  "Unlink or remove child records before deleting this item.":
    "ألغ ربط السجلات التابعة أو احذفها قبل حذف هذا العنصر.",
  // Messages about backups and imports
  "Backup must be smaller than 16 MB.":
    "يجب أن يكون حجم النسخة الاحتياطية أقل من 16 ميغابايت.",
  "Unsupported backup format.": "صيغة النسخة الاحتياطية غير مدعومة.",
  "Unsupported backup version.": "إصدار النسخة الاحتياطية غير مدعوم.",
  "Unsupported reference backup version.":
    "إصدار النسخة الاحتياطية المرجعية غير مدعوم.",
  "Invalid backup. Nothing was changed.":
    "النسخة الاحتياطية غير صالحة. لم يتغير شيء.",
  "Reference transaction account is missing.":
    "حساب إحدى الحركات غير موجود في النسخة الاحتياطية.",
  "Transfer destination missing.":
    "الحساب المستلم لأحد التحويلات غير موجود في النسخة الاحتياطية.",
  // Checks of a record that say more than the sentence the others share, recordProblem
  "Invalid workspace settings.": "إعدادات مساحة العمل غير صالحة. لم يتغير شيء.",
  "Unsupported account currency.": "عملة أحد الحسابات غير مدعومة.",
  "Invalid budget currency.": "عملة إحدى الميزانيات غير مدعومة.",
  "Invalid goal currency.": "عملة أحد الأهداف غير مدعومة.",
  "Invalid project currency.": "عملة أحد المشاريع غير مدعومة.",
  "Invalid transaction account/type.": "حساب إحدى الحركات أو نوعها غير صحيح.",
  "Transaction currency must match its account.":
    "يجب أن تطابق عملة الحركة عملة حسابها.",
  "Invalid transfer destination.": "الحساب المستلم لأحد التحويلات غير صحيح.",
  "Invalid repayment principal or debt.":
    "أصل إحدى دفعات السداد أو الدين المرتبط بها غير صحيح.",
  "Invalid linked loan installment.":
    "قسط أحد القروض غير صحيح. راجع حساب القرض وحساب الدفع وعملتهما.",
  "Project payment refers to a missing project.":
    "إحدى الدفعات مرتبطة بمشروع غير موجود.",
  "Invalid project document or link.":
    "أحد مستندات المشروع غير صالح أو مرتبط بسجل غير موجود.",
  "Invalid transaction attachment.":
    "مرفق إحدى الحركات غير صالح. اختر صورة أو ملف PDF.",
  "Invalid warranty receipt.": "صورة إيصال أحد الضمانات غير صالحة.",
  "Default account no longer exists.": "الحساب الافتراضي لم يعد موجوداً.",
  "Transaction contact no longer exists.":
    "الجهة المرتبطة بأحد السجلات لم تعد موجودة.",
  "Manual payment must not post a transaction.":
    "يجب ألا ترتبط الدفعة اليدوية بحركة.",
  "Installment history must match its exact allocation.":
    "يجب أن تطابق دفعات الأقساط المسجلة مبالغ الخطة.",
  "This workspace uses another currency. Import it with explicit account currencies before opening it.":
    "تستخدم مساحة العمل هذه عملة أخرى. استوردها مع تحديد عملات الحسابات قبل فتحها.",
  "This workspace uses another currency. Its records have been preserved; currency conversion is required before opening it in FinancialAdvisor.":
    "تستخدم مساحة العمل هذه عملة أخرى. سجلاتها محفوظة، ويلزم تحويل العملة قبل فتحها في FinancialAdvisor.",
  "CSV must be smaller than 16 MB.":
    "يجب أن يكون حجم ملف CSV أقل من 16 ميغابايت.",
  "CSV contains an unclosed quoted field.":
    "يحتوي ملف CSV على حقل بين علامتي اقتباس غير مغلق.",
  "CSV requires date,type,amount columns; category,name/note,time are optional.":
    "يتطلب ملف CSV الأعمدة \u2066date,type,amount\u2069؛ والأعمدة \u2066category,name/note,time\u2069 اختيارية.",
  "Import between 1 and 5,000 rows.": "استورد من صف واحد إلى 5,000 صف.",
  "A CSV row has the wrong number of columns.":
    "يحتوي أحد صفوف ملف CSV على عدد أعمدة غير صحيح.",
  "CSV currency must match the destination account. Choose a matching account or convert the amounts explicitly.":
    "يجب أن تطابق عملة ملف CSV عملة الحساب المستلم. اختر حساباً مطابقاً أو حوّل المبالغ بنفسك.",
  "CSV imports support income and expenses only.":
    "يدعم استيراد CSV الدخل والمصروفات فقط.",
  // Messages about rates, capture and the assistant
  "The exchange provider returned an invalid quote.":
    "أرسل مزود أسعار الصرف سعراً غير صالح.",
  "Unable to open the rate provider website.": "تعذر فتح موقع مزود الأسعار.",
  "Unable to open maps on this device.": "تعذر فتح الخرائط على هذا الجهاز.",
  "Check the provider and quote date before applying rates.":
    "تحقق من المزود وتاريخ السعر قبل تطبيق الأسعار.",
  "Invalid reviewed exchange rate.": "أحد أسعار الصرف غير صالح.",
  "Use at most 20,000 characters.": "استخدم 20,000 حرف كحد أقصى.",
  "Review at most 25 messages at a time.":
    "راجع 25 رسالة كحد أقصى في المرة الواحدة.",
  "Microphone permission was not granted. Text entry remains available.":
    "لم يُمنح إذن الميكروفون. يبقى الإدخال النصي متاحاً.",
  "Speech capture is not supported in this browser. Use text entry or your keyboard's dictation.":
    "التقاط الكلام غير مدعوم في هذا المتصفح. استخدم الإدخال النصي أو الإملاء في لوحة المفاتيح.",
  "A speech capture is already running.":
    "يوجد التقاط كلام قيد التشغيل بالفعل.",
  "Speech capture timed out. Try again or enter text.":
    "انتهت مهلة التقاط الكلام. حاول مرة أخرى أو أدخل النص.",
  "Sign in before using cloud AI.":
    "سجل الدخول قبل استخدام الذكاء الاصطناعي السحابي.",
  "Sign in to use the cloud assistant. Local insights work in the demo.":
    "سجل الدخول لاستخدام المساعد السحابي. تعمل التحليلات المحلية في التجربة.",
  "AI connection status could not be loaded. Try refreshing.":
    "تعذر تحميل حالة اتصال الذكاء الاصطناعي. حاول التحديث.",
  "AI connection status could not be loaded. No question was sent by this check.":
    "تعذر تحميل حالة اتصال الذكاء الاصطناعي. لم يُرسل أي سؤال.",
  "Choose permission to send this question before using cloud AI.":
    "اختر السماح بإرسال هذا السؤال قبل استخدام الذكاء الاصطناعي السحابي.",
  "Accept the selected AI usage charges before sending.":
    "اقبل رسوم استخدام الذكاء الاصطناعي المحددة قبل الإرسال.",
  "The assistant returned an invalid response.": "أرسل المساعد رداً غير صالح.",
  // Messages about signing in, saving and notifications
  "Live sign-in is pending Supabase setup.":
    "تسجيل الدخول في انتظار إعداد Supabase.",
  "Enter your email and a password of at least 8 characters.":
    "أدخل بريدك الإلكتروني وكلمة مرور من 8 أحرف على الأقل.",
  "Invalid login credentials": "البريد الإلكتروني أو كلمة المرور غير صحيحة",
  "Email not confirmed": "لم يتم تأكيد البريد الإلكتروني",
  "User already registered": "يوجد حساب بهذا البريد الإلكتروني بالفعل",
  "Failed to fetch": "تعذر الاتصال. تحقق من الإنترنت.",
  "Request rate limit reached":
    "محاولات كثيرة خلال وقت قصير. انتظر قليلاً ثم حاول مرة أخرى.",
  "email rate limit exceeded":
    "تعذر إرسال رسالة التأكيد بسبب كثرة الرسائل. حاول مرة أخرى لاحقاً.",
  "Password is known to be weak and easy to guess, please choose a different one.":
    "كلمة المرور ضعيفة أو سهلة التخمين. اختر كلمة أطول تجمع بين أحرف إنجليزية كبيرة وصغيرة وأرقام ورموز.",
  "Unable to validate email address: invalid format":
    "البريد الإلكتروني غير صحيح أو غير مقبول. تحقق منه أو استخدم بريداً آخر.",
  "Signups not allowed for this instance":
    "إنشاء الحسابات الجديدة غير متاح حالياً.",
  "Email logins are disabled":
    "تسجيل الدخول بالبريد الإلكتروني غير متاح حالياً.",
  "User is banned": "هذا الحساب موقوف.",
  "Auth session missing!": "انتهت جلستك. سجل الدخول مرة أخرى.",
  "The request could not be completed. Please try again.":
    "تعذر إكمال الطلب. حاول مرة أخرى.",
  "Continue with ChatGPT is awaiting OpenAI approval and provider setup.":
    "المتابعة باستخدام ChatGPT في انتظار موافقة OpenAI والإعداد.",
  "Could not open sign-in. Please try again.":
    "تعذر فتح تسجيل الدخول. حاول مرة أخرى.",
  "This sign-in link is not for FinancialAdvisor.":
    "رابط تسجيل الدخول هذا لا يخص FinancialAdvisor.",
  "This sign-in link has expired. Start sign-in again from this device.":
    "انتهت صلاحية رابط تسجيل الدخول. ابدأ تسجيل الدخول مرة أخرى من هذا الجهاز.",
  "This sign-in link has expired or could not be verified. Start sign-in again in this browser.":
    "انتهت صلاحية رابط تسجيل الدخول أو تعذر التحقق منه. ابدأ تسجيل الدخول مرة أخرى في هذا المتصفح.",
  "Start sign-in again from this device.":
    "ابدأ تسجيل الدخول مرة أخرى من هذا الجهاز.",
  "Sign-in requires a secure connection.": "يتطلب تسجيل الدخول اتصالاً آمناً.",
  "Please wait for the current save.": "يرجى انتظار انتهاء الحفظ الحالي.",
  "Sign in before saving.": "سجل الدخول قبل الحفظ.",
  "Open the installed mobile app to enable notifications.":
    "افتح تطبيق الهاتف المثبت لتفعيل الإشعارات.",
  "Open the mobile app and sign in to enable notifications.":
    "افتح تطبيق الهاتف وسجل الدخول لتفعيل الإشعارات.",
  "Sign in to enable notifications.": "سجل الدخول لتفعيل الإشعارات.",
  "Enable notifications on this device first.":
    "فعّل الإشعارات على هذا الجهاز أولاً.",
  "Notifications are blocked. Allow them in your device settings.":
    "الإشعارات محظورة. اسمح بها في إعدادات جهازك.",
  "Notifications are not available yet. Please try again later.":
    "الإشعارات غير متاحة بعد. حاول مرة أخرى لاحقاً.",
  "Notifications could not be saved. Please try again.":
    "تعذر حفظ الإشعارات. حاول مرة أخرى.",
  "Open Notifications and try enabling again to reconnect this device.":
    "افتح الإشعارات وحاول تفعيلها مرة أخرى لإعادة ربط هذا الجهاز.",
  "A test notification could not be sent. Please try again later.":
    "تعذر إرسال الإشعار التجريبي. حاول مرة أخرى لاحقاً.",
  "Could not disconnect notifications. Please try again.":
    "تعذر إيقاف الإشعارات. حاول مرة أخرى.",
  "Your account changed. Please try again.": "تغير حسابك. حاول مرة أخرى.",
  // Messages about shared accounts
  "Unable to update the shared account.": "تعذر تحديث الحساب المشترك.",
  "Sign in to use shared accounts.": "سجل الدخول لاستخدام الحسابات المشتركة.",
  "Sign in to use shared accounts": "سجل الدخول لاستخدام الحسابات المشتركة",
  "You do not have access to this shared account":
    "ليست لديك صلاحية على هذا الحساب المشترك",
  "You already own this account": "أنت مالك هذا الحساب بالفعل",
  "Invalid or expired invitation": "الدعوة غير صالحة أو منتهية الصلاحية",
  "Revoke an unused invitation first": "ألغ دعوة غير مستخدمة أولاً",
  "Shared account is unavailable": "الحساب المشترك غير متاح",
  "Shared account limit reached": "بلغت الحد الأقصى للحسابات المشتركة",
  "Invalid labels": "استخدم حتى خمسة وسوم، لا يزيد كل منها على 40 حرفاً.",
  "Transaction belongs to another account": "هذه الحركة تخص حساباً آخر",
  "Account request conflicts with an existing account":
    "يتعارض هذا الطلب مع حساب موجود",
  "Transaction ID is required": "تعذر إكمال الطلب. حاول مرة أخرى.",
  "Invalid request": "تعذر إكمال الطلب. حاول مرة أخرى.",
  "Unknown shared account action": "تعذر إكمال الطلب. حاول مرة أخرى.",
  "An active account editor role is required":
    "يلزم أن تكون محرراً في حساب نشط",
  "Choose editor or viewer": "اختر محرراً أو مشاهداً",
  "Only the active account owner can invite members":
    "يمكن لمالك الحساب النشط فقط دعوة الأعضاء",
  "Only the owner can archive an account": "يمكن للمالك فقط أرشفة الحساب",
  "Only the owner can manage members": "يمكن للمالك فقط إدارة الأعضاء",
  "Only the owner can rename an account": "يمكن للمالك فقط إعادة تسمية الحساب",
  "Only the owner can revoke invitations": "يمكن للمالك فقط إلغاء الدعوات",
  "The owner must keep access; archive the account instead":
    "يجب أن يحتفظ المالك بصلاحيته؛ أرشف الحساب بدلاً من ذلك",
  "This transaction changed. Refresh before deleting":
    "تغيرت هذه الحركة. حدّث الصفحة قبل الحذف",
  "This transaction changed. Refresh before editing":
    "تغيرت هذه الحركة. حدّث الصفحة قبل التعديل",
  "This transaction was removed. Refresh before editing":
    "حُذفت هذه الحركة. حدّث الصفحة قبل التعديل",
  "Someone changed this record. Refresh and review it before trying again.":
    "غيّر شخص آخر هذا السجل. حدّث الصفحة وراجعه قبل المحاولة مرة أخرى.",
  // More messages for signing in, forms and the cloud assistant
  "Sign-in was cancelled. You can try again.":
    "أُلغي تسجيل الدخول. يمكنك المحاولة مرة أخرى.",
  "Sign-in was cancelled. You can try Google again or use email and password.":
    "أُلغي تسجيل الدخول. يمكنك المحاولة مرة أخرى عبر Google أو استخدام البريد الإلكتروني وكلمة المرور.",
  "Sign-in could not be completed. Please try again.":
    "تعذر إكمال تسجيل الدخول. حاول مرة أخرى.",
  "Add an account before recording payments.": "أضف حساباً قبل تسجيل الدفعات.",
  "Add at least two accounts before recording a transfer.":
    "أضف حسابين على الأقل قبل تسجيل تحويل.",
  "Location must be at most 200 characters.":
    "يجب ألا يزيد الموقع على 200 حرف.",
  "Invalid reward points.": "نقاط المكافأة غير صحيحة.",
  "Plan amounts must be positive.": "يجب أن تكون مبالغ الخطة أكبر من صفر.",
  "Choose a valid plan date.": "اختر تاريخاً صحيحاً للخطة.",
  "Choose a valid plan category.": "اختر تصنيفاً صحيحاً للخطة.",
  "Choose a valid payment frequency and interval.":
    "اختر تكراراً صحيحاً للدفع.",
  "Installments need 1–1200 positive payments.":
    "يجب أن يكون عدد الأقساط من 1 إلى 1200 وأن يكون مبلغ كل قسط أكبر من صفر.",
  "Use an HTTPS subscription website.": "استخدم موقعاً يبدأ بـ HTTPS للاشتراك.",
  "Commitment account and currency must match.":
    "يجب أن تطابق عملة الخطة عملة حسابها.",
  "The AI service is unavailable. No other funding option was used.":
    "خدمة الذكاء الاصطناعي غير متاحة. لم يُستخدم أي خيار دفع آخر.",
  "AI credit status is unavailable. No request was sent.":
    "حالة رصيد الذكاء الاصطناعي غير متاحة. لم يُرسل أي طلب.",
  "Allow cloud processing and enter a question of at most 4,000 characters.":
    "اسمح بالمعالجة السحابية وأدخل سؤالاً لا يزيد على 4,000 حرف.",
  "Sign in to use the cloud assistant.": "سجل الدخول لاستخدام المساعد السحابي.",
  "Cloud assistant limit reached. Wait at least five seconds between questions; the daily limit is 20.":
    "بلغت حد المساعد السحابي. انتظر خمس ثوانٍ على الأقل بين الأسئلة؛ الحد اليومي 20 سؤالاً.",
  "Insufficient prepaid AI credits. Purchases are not available yet.":
    "رصيد الذكاء الاصطناعي غير كافٍ. الشراء غير متاح بعد.",
  "This request was already submitted. Check its status before starting another question.":
    "أُرسل هذا الطلب من قبل. راجع حالته قبل بدء سؤال آخر.",
  "ChatGPT plan usage is awaiting OpenAI approval and connection setup. No paid fallback was used.":
    "استخدام خطة ChatGPT في انتظار موافقة OpenAI وإعداد الربط. لم يُستخدم أي بديل مدفوع.",
  "Choose a supported provider and enter its API key and model ID.":
    "اختر مزوداً مدعوماً وأدخل مفتاح API ومعرّف النموذج.",
  "Accept your provider's API usage charges before sending a request.":
    "اقبل رسوم استخدام API لدى مزودك قبل إرسال الطلب.",
  "Choose an assistant funding option.": "اختر طريقة الدفع للمساعد.",
  "Hosted AI pricing and service are not configured. Purchases are disabled. Use local insights or your own key.":
    "لم تُعد خدمة الذكاء الاصطناعي وتسعيرها بعد، والشراء معطل. استخدم التحليلات المحلية أو مفتاحك الخاص.",
  "Review the current hosted price and accept the credit charge before sending.":
    "راجع السعر الحالي واقبل خصم الرصيد قبل الإرسال.",
  "The AI service could not complete this question. Hosted reservations are refunded when possible; check your credit balance before retrying. Your own provider may charge failed requests. No other funding option was used.":
    "تعذر على خدمة الذكاء الاصطناعي إكمال هذا السؤال. يُعاد الرصيد المحجوز عند الإمكان؛ راجع رصيدك قبل المحاولة مرة أخرى. قد يحاسبك مزودك على الطلبات الفاشلة. لم يُستخدم أي خيار دفع آخر.",
  "Backup & restore": "النسخ الاحتياطي والاستعادة",
  "Export full backup": "تصدير نسخة احتياطية كاملة",
  "Choose JSON or CSV file": "اختيار ملف JSON أو CSV",
  "Review backup before replacing records": "مراجعة النسخة قبل استبدال السجلات",
  "Replace workspace with this backup": "استبدال مساحة العمل بهذه النسخة",
  "Cancel restore": "إلغاء الاستعادة",
  "Import income & expense CSV": "استيراد الدخل والمصروفات من CSV",
  "Import into account": "الاستيراد إلى الحساب",
  "CSV data": "بيانات CSV",
  "Validate and import CSV": "التحقق والاستيراد",
  "Flexible reports & drill-down": "تقارير مرنة وتفصيلية",
  "Report period": "فترة التقرير",
  "Report direction": "اتجاه التقرير",
  "Group by": "التجميع حسب",
  "Flexible report account": "حساب التقرير المرن",
  month: "شهر",
  quarter: "ربع سنة",
  year: "سنة",
  custom: "مخصص",
  category: "التصنيف",
  parent: "التصنيف الرئيسي",
  description: "الوصف",
  account: "الحساب",
  label: "الوسم",
  "From date": "من تاريخ",
  "To date": "إلى تاريخ",
  "Report account": "حساب التقرير",
  "Quick entry & Android widgets": "الإدخال السريع وأدوات أندرويد",
  "Quick expense": "مصروف سريع",
  "Quick income": "دخل سريع",
  "Enable Android widget": "تفعيل أداة أندرويد",
  "Disable widgets": "تعطيل الأدوات",
  Notifications: "الإشعارات",
  "Enable notifications": "تفعيل الإشعارات",
  "Disable notifications": "تعطيل الإشعارات",
  "Send test notification": "إرسال إشعار تجريبي",
  "Mobile app feature": "ميزة تطبيق الهاتف",
  "Download backup": "تنزيل نسخة احتياطية",
  "Reset demo data": "إعادة بيانات التجربة",
  "Personal account": "الحساب الشخصي",
  "Demo workspace": "مساحة تجريبية",
  "Leave demo": "مغادرة التجربة",
  "Sign out": "تسجيل الخروج",
  "Selected month": "الشهر المحدد",
  "TOTAL BALANCE": "الرصيد الإجمالي",
  "MONEY IN": "الدخل",
  "MONEY OUT": "المصروفات",
  "SAVINGS RATE": "معدل الادخار",
  "Recent transactions": "الحركات الأخيرة",
  "Your accounts": "حساباتك",
  "View all": "عرض الكل",
  "View plans": "عرض الخطط",
  "Coming up": "قريباً",
  "Where your money went": "أين أنفقت أموالك",
  "Your largest spending descriptions": "أكبر بنود الإنفاق",
  INCOME: "الدخل",
  SPENDING: "الإنفاق",
  "NET THIS MONTH": "صافي الشهر",
  "A clearer picture.": "صورة أوضح.",
  "A clearer picture, Fatima.": "صورة أوضح، فاطمة.",
  "A home for your money.": "مكان لأموالك.",
  "Every little money moment.": "كل حركة مالية.",
  "A little intention goes a long way.": "التخطيط البسيط يصنع فرقاً.",
  "Good things on your horizon.": "أهدافك في الأفق.",
  "A rhythm for your money.": "إيقاع منظم لأموالك.",
  "Your money, on the calendar.": "أموالك على التقويم.",
  "One step closer to lighter days.": "خطوة نحو أعباء أقل.",
  "A budget for your next chapter.": "ميزانية لخطوتك القادمة.",
  "A little perspective.": "رؤية أوضح.",
  "Make yourself at home.": "إعدادات تناسبك.",
};
Object.assign(ar, {
  "Bahrain workspace": "مساحة عمل البحرين",
  "My workspace": "مساحة عملي",
  "● Demo mode": "● الوضع التجريبي",
  "● Cloud workspace": "● مساحة سحابية",
  "YOUR MONEY, WITH A LITTLE MORE CLARITY": "رؤية أوضح لأموالك",
  "SMALL STEPS, FORWARD": "خطوات صغيرة إلى الأمام",
  "YOUR FINANCIAL PULSE": "مؤشراتك المالية",
  "A little perspective goes a long way.": "رؤية أوضح تساعدك في التخطيط.",
  "TOTAL ACROSS YOUR ACCOUNTS": "إجمالي حساباتك",
  "ON YOUR HORIZON": "نحو أهدافك",
  "Your data, in your hands": "بياناتك بين يديك",
  "At home in Bahrain": "إعدادات البحرين",
  "Region: Bahrain": "المنطقة: البحرين",
  "Currency: ": "العملة: ",
  "Small steps toward a financial life that feels more like you.":
    "خطوات صغيرة نحو حياة مالية تناسبك.",
  "A fresh perspective on where you are, and where you’re going.":
    "رؤية جديدة لوضعك المالي وأهدافك القادمة.",
  "Across all your accounts": "عبر جميع حساباتك",
  "Recorded this month": "المسجل في هذه الدورة",
  "Income left after spending": "الدخل المتبقي بعد الإنفاق",
  "A clear view of where your money lives.": "رؤية واضحة لأماكن أموالك.",
  "Manually tracked account": "حساب يتم تتبعه يدوياً",
  "No transactions match this view.": "لا توجد حركات تطابق هذا العرض.",
  "No warranties match this view.": "لا توجد ضمانات تطابق هذا العرض.",
  "Parent category totals include their subcategories. Renaming updates linked records.":
    "تشمل إجماليات التصنيف الرئيسي تصنيفاته الفرعية. تعيد التسمية تحديث السجلات المرتبطة.",
  "Only unused categories without subcategories can be deleted.":
    "يمكن حذف التصنيفات غير المستخدمة التي لا تحتوي على تصنيفات فرعية فقط.",
  "Category sub-budget": "ميزانية تصنيف فرعي",
  "Save a transaction as a template from its actions. Reusing a template opens a draft for review and never posts automatically.":
    "احفظ الحركة كقالب من إجراءاتها. يفتح استخدام القالب مسودة للمراجعة ولا يسجلها تلقائياً.",
  "Create a salary-aligned cycle budget, then divide its categories and weekly allocations.":
    "أنشئ ميزانية دورة تتوافق مع الراتب ثم وزعها على التصنيفات والأسابيع.",
  "Projection follows recorded spending pace. Future transactions are excluded.":
    "يتبع التوقع وتيرة الإنفاق المسجل ويستبعد الحركات المستقبلية.",
  "Completed cycles contribute their remaining budget; overspending reduces the total. This is a tracker, not a transfer.":
    "تضيف الدورات المكتملة رصيد ميزانياتها المتبقي ويخفض التجاوز الإجمالي. هذا تتبع للمدخرات ولا يحول أموالاً.",
  "Add a recurring income schedule and mark it as salary.":
    "أضف جدول دخل متكرر وحدده كراتب.",
  "Printed English receipt recognition runs on your device. Check the total, merchant, date, currency and account before saving. Scanning never posts a transaction.":
    "تتم قراءة الإيصالات الإنجليزية المطبوعة على جهازك. راجع الإجمالي والمتجر والتاريخ والعملة والحساب قبل الحفظ. المسح لا يسجل حركة تلقائياً.",
  "Backups contain private financial data and attachments in plain JSON. Keep them private. Restoring replaces this workspace only after you review and confirm.":
    "تتضمن النسخ الاحتياطية بياناتك المالية ومرفقاتك في ملف JSON غير مشفر. احتفظ بها بشكل خاص. تستبدل الاستعادة مساحة العمل بعد المراجعة والتأكيد فقط.",
  "Required columns: date,type,amount. Optional: category,name,note,time. Date format YYYY-MM-DD. Exact duplicates are skipped. All rows are checked before anything is saved.":
    "الأعمدة المطلوبة: date,type,amount. الاختيارية: category,name,note,time. صيغة التاريخ YYYY-MM-DD. يتم تخطي النسخ المطابقة والتحقق من جميع الصفوف قبل الحفظ.",
  "Account currencies and historical amounts stay unchanged. Reports use your saved manual exchange rates.":
    "تبقى عملات الحسابات والمبالغ التاريخية كما هي. تستخدم التقارير أسعار الصرف اليدوية المحفوظة.",
  "Illustrative defaults are not live quotes. Enter your own rates; changing rates changes converted reports, never account balances.":
    "الأسعار الافتراضية توضيحية وليست أسعار السوق الحالية. أدخل أسعارك؛ يؤثر تغييرها على التقارير المحولة دون أرصدة الحسابات.",
  "Changing the balance creates one visible adjustment. Currency cannot change after transactions exist.":
    "ينشئ تعديل الرصيد حركة تسوية ظاهرة. لا يمكن تغيير العملة بعد وجود حركات.",
  "The difference is recorded once as an adjustment. A negative value represents debt.":
    "يسجل الفرق مرة واحدة كتسوية. القيمة السالبة تمثل ديناً.",
  "Balances are reversed and recalculated atomically. For transfers, enter the actual destination amount.":
    "يتم عكس الأرصدة وإعادة حسابها معاً. أدخل المبلغ المستلم الفعلي للتحويلات.",
  "This reverses the transaction from account balances. Schedule due dates remain unchanged.":
    "يعكس هذا أثر الحركة على أرصدة الحسابات. تبقى مواعيد الجداول كما هي.",
  "Delete this record? Linked records may prevent deletion. This action is saved only when you press Delete.":
    "هل تريد حذف هذا السجل؟ قد تمنع السجلات المرتبطة حذفه. ينفذ الحذف عند الضغط على حذف فقط.",
  "This labels recorded income without creating another transaction or changing balances.":
    "يعين هذا الدخل المسجل لشهر راتب دون إنشاء حركة جديدة أو تعديل الأرصدة.",
  "Schedules are reminders. Record each payment after it happens; future payments do not change your balance.":
    "الجداول تذكيرات. سجل كل دفعة بعد حدوثها؛ الدفعات المستقبلية لا تغير رصيدك.",
  "Only record a payment that has already happened. This creates a transaction and advances the next due date.":
    "سجل الدفعة بعد حدوثها فقط. ينشئ التسجيل حركة وينقل الاستحقاق إلى الموعد التالي.",
  "This updates your goal tracker only; no money is moved.":
    "يحدث هذا متتبع الهدف فقط ولا يحول أموالاً.",
  "FinancialAdvisor tracks balances manually. Recording a transfer does not move real money.":
    "يتتبع FinancialAdvisor الأرصدة يدوياً. تسجيل التحويل لا ينقل أموالاً حقيقية.",
  "Record payments only after they happen. Pausing a schedule preserves its transaction history.":
    "سجل الدفعات بعد حدوثها فقط. يحافظ إيقاف الجدول على سجل حركاته.",
  "Future occurrences are projections. Balances change only when you record a payment.":
    "الاستحقاقات المستقبلية توقعات. تتغير الأرصدة عند تسجيل دفعة فقط.",
  "No payments on this day.": "لا توجد دفعات في هذا اليوم.",
  "PDF, text and receipt images up to 1 MB. Documents are included in your private workspace backup.":
    "ملفات PDF والنصوص وصور الإيصالات حتى 1 ميغابايت. تتضمن النسخة الاحتياطية الخاصة مستنداتك.",
  "Linking or unlinking an existing payment changes project totals only. Account balances are unchanged.":
    "يغير ربط الدفعة أو إلغاء ربطها إجماليات المشروع فقط دون أرصدة الحسابات.",
  "Reminder preferences": "تفضيلات التذكير",
  "Reminder hour in Bahrain (0–23)": "ساعة التذكير بتوقيت البحرين (0–23)",
  "Reminder frequency": "تكرار التذكير",
  "Payment reminders": "تذكيرات الدفع",
  "Salary reminders": "تذكيرات الراتب",
  "Educational check-ins": "تذكيرات تعليمية",
  "Choose what reminders to receive. Delivery also requires notification permission on your installed mobile app.":
    "اختر التذكيرات التي تريدها. يتطلب التوصيل إذن الإشعارات في تطبيق الهاتف المثبت.",
  "Schedule installment": "جدولة قسط",
  "Schedule loan installment": "جدولة قسط قرض",
  "Principal transfer amount": "مبلغ أصل القسط",
  "Interest and fees (separate expense)": "الفوائد والرسوم (مصروف مستقل)",
  "Tenure in months (optional)": "المدة بالأشهر (اختياري)",
  "Original loan amount (optional)": "مبلغ القرض الأصلي (اختياري)",
  "Monthly loan installment (optional)": "قسط القرض الشهري (اختياري)",
  "Recording pays principal into the loan account and records interest as a separate expense. No real money is sent.":
    "يسجل الأصل كتحويل إلى حساب القرض والفائدة كمصروف مستقل. لا ترسل أموال حقيقية.",
  "Widgets show quick-entry buttons and up to four saved template names. Balances and amounts stay inside the app. Widget actions open a draft after verifying your account.":
    "تعرض الأدوات أزرار الإدخال السريع وأسماء أربعة قوالب كحد أقصى. تبقى الأرصدة والمبالغ داخل التطبيق. تفتح الأداة مسودة بعد التحقق من حسابك.",
});
Object.assign(ar, {
  "Monthly plan": "الخطة الشهرية",
  "Start with what comes in": "ابدأ بما يدخل إليك",
  "Add your salary as the first planned line. Then add deductions, what you pay by card, and what you pay in cash or by transfer. This month’s card lines become next month’s card bill.":
    "أضف راتبك كأول بند في الخطة. ثم أضف الاستقطاعات وما تدفعه بالبطاقة وما تدفعه نقداً أو بالتحويل. تصبح بنود البطاقة لهذا الشهر فاتورة البطاقة في الشهر القادم.",
  "Plans are in Bahraini dinars (BHD) and never change your accounts or transactions.":
    "الخطط بالدينار البحريني (د.ب.) ولا تغير حساباتك أو حركاتك أبداً.",
  "Add planned line": "إضافة بند",
  "Plan settings": "إعدادات الخطة",
  From: "من",
  To: "إلى",
  "Choose a range of 120 months or less.": "اختر فترة لا تتجاوز 120 شهراً.",
  "Months before the plan’s start month have no expected card bill.":
    "لا توجد فاتورة بطاقة متوقعة للأشهر التي تسبق بداية الخطة.",
  "NET INCOME": "صافي الدخل",
  "Income after deductions": "الدخل بعد الاستقطاعات",
  "GOING OUT": "المبالغ الخارجة",
  "Card bill and cash lines": "فاتورة البطاقة والبنود النقدية",
  "LEFT OVER": "المتبقي",
  "Left over": "المتبقي",
  "More is going out than coming in": "المبالغ الخارجة أكثر من الداخلة",
  "Net income after everything going out": "صافي الدخل بعد كل المبالغ الخارجة",
  EACH: "نصيب كل شخص",
  "The plan is for one person": "الخطة لشخص واحد",
  "LEFT OVER IF THE CARD RUNS OVER": "المتبقي إذا زادت فاتورة البطاقة",
  "Usual card extra": "الزيادة المعتادة في البطاقة",
  "STILL TO PAY": "المتبقي للدفع",
  "Bills and cash lines not marked paid":
    "الفواتير والبنود النقدية غير المحددة كمدفوعة",
  "To pay": "المطلوب دفعه",
  "Choose a single month to mark payments.": "اختر شهراً واحداً لتحديد المدفوعات.",
  "Card bill": "فاتورة البطاقة",
  "From your statement": "من كشف حسابك",
  "Expected from last month’s card lines": "متوقعة من بنود البطاقة للشهر الماضي",
  "Add your first card bill. Enter 0 if there is nothing to pay.":
    "أضف أول فاتورة بطاقة. أدخل 0 إذا لم يكن هناك ما تدفعه.",
  "Mark paid": "تحديد كمدفوع",
  "Mark unpaid": "تحديد كغير مدفوع",
  "Not paid": "غير مدفوع",
  "Enter bill": "إدخال الفاتورة",
  "Edit bill": "تعديل الفاتورة",
  "On the card this month": "على البطاقة هذا الشهر",
  "On the card in these months": "على البطاقة في هذه الأشهر",
  "No card lines planned here.": "لا توجد بنود بطاقة هنا.",
  "Next month’s bill": "فاتورة الشهر القادم",
  "Total on the card": "الإجمالي على البطاقة",
  "Each month’s charges become the bill for the month after.":
    "تصبح مصروفات كل شهر فاتورة الشهر الذي يليه.",
  Month: "الشهر",
  Months: "الأشهر",
  "Expected bill": "الفاتورة المتوقعة",
  "Actual bill": "الفاتورة الفعلية",
  "Extra above plan": "الزيادة عن الخطة",
  Unknown: "غير معروفة",
  "Not entered": "لم تُدخل",
  "All planned lines": "كل بنود الخطة",
  "Amounts are for the months chosen above.": "المبالغ للأشهر المختارة أعلاه.",
  Ongoing: "مستمر",
  Income: "الدخل",
  "Deduction from income": "استقطاع من الدخل",
  "Paid by card": "يُدفع بالبطاقة",
  "Paid in cash or by transfer": "يُدفع نقداً أو بالتحويل",
  "Change amount": "تغيير المبلغ",
  "Edit line": "تعديل البند",
  "End line": "إنهاء البند",
  "Delete line": "حذف البند",
  "New planned line": "بند جديد في الخطة",
  "Edit planned line": "تعديل بند الخطة",
  "Line name": "اسم البند",
  "Kind of line": "نوع البند",
  "Monthly amount (BHD)": "المبلغ الشهري (د.ب.)",
  "First month": "أول شهر",
  "Last month (optional)": "آخر شهر (اختياري)",
  "Changes here apply to every month of this line. Use Change amount for a new price.":
    "تنطبق التعديلات هنا على كل أشهر هذا البند. استخدم «تغيير المبلغ» لإدخال سعر جديد.",
  "Plan something paid partly by card and partly in cash as two lines. For a single month, use the same first and last month.":
    "إذا كان الدفع جزئياً بالبطاقة وجزئياً نقداً فأضف بندين. لشهر واحد فقط، اختر الشهر نفسه كأول وآخر شهر.",
  "Actual card bill (BHD)": "فاتورة البطاقة الفعلية (د.ب.)",
  "Enter the total of all your card statements for this month. Leave it blank until they arrive, and enter 0 if there is nothing to pay.":
    "أدخل مجموع كشوف كل بطاقاتك لهذا الشهر. اتركه فارغاً حتى تصل، وأدخل 0 إذا لم يكن هناك ما تدفعه.",
  "Plan start month": "شهر بداية الخطة",
  "Number of people": "عدد الأشخاص",
  "The start month has no earlier card charges, so enter its card bill yourself. What is left over is divided equally between the people.":
    "لا توجد مصروفات بطاقة سابقة لشهر البداية، لذا أدخل فاتورته بنفسك. يُقسم المتبقي بالتساوي على الأشخاص.",
  "Month to change": "الشهر المراد تغييره",
  "Planned amount (BHD)": "المبلغ المخطط (د.ب.)",
  "Applies to": "ينطبق على",
  "From this month on": "من هذا الشهر فصاعداً",
  "This month only": "هذا الشهر فقط",
  "Go back to the regular amount": "العودة إلى المبلغ المعتاد",
  "Earlier months keep their amounts. A change you already planned for a later month still applies from that month.":
    "تبقى مبالغ الأشهر السابقة كما هي. أي تغيير خططت له لشهر لاحق يظل سارياً من ذلك الشهر.",
  "Last month included": "آخر شهر مشمول",
  "The line stops after this month and earlier months stay as they are. Leave it blank to keep the line going.":
    "يتوقف البند بعد هذا الشهر وتبقى الأشهر السابقة كما هي. اتركه فارغاً ليستمر البند.",
  "This removes the line from every month, including past ones. To keep earlier months, end the line instead.":
    "يحذف هذا البند من كل الأشهر بما فيها السابقة. للإبقاء على الأشهر السابقة، أنهِ البند بدلاً من ذلك.",
  "Choose a valid plan month.": "اختر شهراً صحيحاً للخطة.",
  "Planned amounts cannot be negative.": "لا يمكن أن تكون المبالغ المخططة سالبة.",
  "Choose a valid start month and 1–20 people.":
    "اختر شهر بداية صحيحاً وعدد أشخاص من 1 إلى 20.",
  "Choose a valid kind of planned line.": "اختر نوعاً صحيحاً للبند.",
  "Planned lines need one valid amount for each month.":
    "تحتاج بنود الخطة إلى مبلغ واحد صحيح لكل شهر.",
  "A planned line cannot end before its first month.":
    "لا يمكن أن ينتهي البند قبل أول شهر له.",
  "Invalid planned line note.": "ملاحظة البند غير صحيحة.",
  "Invalid or duplicate plan month.": "شهر خطة غير صحيح أو مكرر.",
  "Card bills cannot be negative.": "لا يمكن أن تكون فاتورة البطاقة سالبة.",
  "Invalid card bill status.": "حالة فاتورة البطاقة غير صحيحة.",
  "Paid marks must belong to existing cash lines.":
    "يجب أن ترتبط علامات الدفع ببنود نقدية موجودة.",
  "This planned line no longer exists.": "لم يعد هذا البند موجوداً.",
  "Notes can have up to 500 characters.": "يمكن أن تحتوي الملاحظة على 500 حرف كحد أقصى.",
  "Choose which months this amount applies to.": "اختر الأشهر التي ينطبق عليها المبلغ.",
  "This line has ended by that month. Change its last month first.":
    "ينتهي هذا البند قبل ذلك الشهر. غيّر آخر شهر له أولاً.",
  "This line starts after that month.": "يبدأ هذا البند بعد ذلك الشهر.",
  "Only cash lines and the card bill can be marked paid.":
    "يمكن تحديد البنود النقدية وفاتورة البطاقة فقط كمدفوعة.",
});
/** Monthly plan labels that end with a line's name, a month or an amount. */
const planLabel =
  /^(Mark paid|Mark unpaid|Enter bill|Edit bill|Card bill|Change amount|Edit line|End line|Delete line|Usual card extra): (.+)$/;
export function translate(value: string, language?: string): string;
export function translate<T>(value: T, language?: string): T | string;
export function translate(value: unknown, language = "en"): unknown {
  if (language !== "ar" || typeof value !== "string") return value;
  const known = ar[value] ?? recordProblem(value);
  if (known) return known;
  // A form writes the account's currency in place of BHD.
  const amount = value.match(/^(.+) \(([A-Z]{3})\)$/),
    dinars = amount && ar[`${amount[1]} (BHD)`];
  if (dinars) return dinars.replace("د.ب.", String(amount[2]));
  const payment = value.match(/^Occurrence (\d+), due (\S+)\. Mark paid only updates/);
  if (payment)
    return say(
      "Occurrence {number}, due {date}. Mark paid only updates this tracker, without changing balances or creating an expense. Use it for payments already recorded elsewhere.",
      { number: Number(payment[1]), date: String(payment[2]) },
    );
  if (value.startsWith("My workspace / "))
    return `مساحة عملي / ${translate(value.slice(15), language)}`;
  const week = value.match(/^Week (\d+) allocation \(optional\)$/);
  if (week) return `تخصيص الأسبوع ${week[1]} (اختياري)`;
  const rate = value.match(/^BHD per 1 ([A-Z]{3})$/);
  if (rate) return `دينار بحريني لكل 1 ${rate[1]}`;
  const [, action, subject] = value.match(planLabel) ?? [];
  if (action && subject) return `${ar[action]}: ${subject}`;
  const number = (digits: string | undefined) =>
    Number(digits).toLocaleString("ar-BH");
  const progress = value.match(/^(\d+) of (\d+) paid$/);
  if (progress)
    return `دُفع ${number(progress[1])} من ${number(progress[2])}`;
  const people = value.match(/^Split between (\d+) people$/);
  if (people) return `مقسوم على عدد الأشخاص: ${number(people[1])}`;
  return value;
}
/** Translates interface text; values that are not strings pass through unchanged. */
export interface Translate {
  (value: string): string;
  <T>(value: T): T | string;
}
export type AppearancePreferences = {
  theme?: string;
  language?: string;
  motion?: boolean;
};
export type Appearance = {
  colors: Colors;
  language: string;
  motion: boolean;
  t: Translate;
  setPreferences: Dispatch<SetStateAction<AppearancePreferences>>;
};
const Context = createContext<Appearance>({
  colors: lightColors,
  language: "en",
  motion: true,
  t: <T,>(value: T) => value,
  setPreferences: () => {},
});
export function useAppearance(): Appearance {
  return useContext(Context);
}
export function AppearanceProvider({
  language = "en",
  children,
}: {
  /** The language until a workspace sets its own. */
  language?: string;
  children?: ReactNode;
}) {
  const [preferences, setPreferences] = useState<AppearancePreferences>({ language }),
    system = useColorScheme();
  const dark =
    preferences.theme === "dark" ||
    (preferences.theme === "system" && system === "dark");
  const value = useMemo(
    (): Appearance => ({
      colors: dark ? darkColors : lightColors,
      language: preferences.language || "en",
      motion: preferences.motion !== false,
      t: <T,>(value: T) => translate(value, preferences.language),
      setPreferences,
    }),
    [dark, preferences.language, preferences.motion],
  );
  useEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dir = value.language === "ar" ? "rtl" : "ltr";
    document.documentElement.lang = value.language;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.dataset.motion = String(value.motion);
  }, [value, dark]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function translatedChildren(children: ReactNode, t: Translate) {
  return React.Children.map(children, (child) =>
    typeof child === "string" ? t(child) : child,
  );
}

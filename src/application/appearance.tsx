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
import { darkColors, lightColors } from "./theme.ts";
import type { Colors } from "./theme.ts";
export { darkColors, lightColors } from "./theme.ts";
export type { Colors } from "./theme.ts";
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
  "Appearance and language": "المظهر واللغة",
  "Money and dates": "المال والتواريخ",
  Light: "فاتح",
  Dark: "داكن",
  "Same as device": "مثل الجهاز",
  "First day of the month": "أول يوم في الشهر",
  "Day (1–31)": "اليوم (1–31)",
  "Reports, budgets and salary months run from this day. Choose your payday to follow your salary.":
    "تبدأ التقارير والميزانيات وأشهر الراتب من هذا اليوم. اختر يوم راتبك لتتبعه.",
  Security: "الأمان",
  "Screen lock": "قفل الشاشة",
  "If your phone has a screen lock, the app asks for it when it opens and after a minute away. Screenshots are blocked.":
    "إذا كان لهاتفك قفل شاشة، يطلبه التطبيق عند فتحه وبعد دقيقة من مغادرته. لقطات الشاشة ممنوعة.",
  Data: "البيانات",
  About: "حول التطبيق",
  "Home screen": "الشاشة الرئيسية",
  "Quick entry widget": "أداة الإدخال السريع",
  "The widget has buttons for new entries and up to four of your template names. Balances and amounts stay inside the app.":
    "في الأداة أزرار لإضافة الحركات وأسماء أربعة من قوالبك كحد أقصى. تبقى الأرصدة والمبالغ داخل التطبيق.",
  "Your records are private to you and the same on all your devices.":
    "سجلاتك خاصة بك، وهي نفسها على كل أجهزتك.",
  "Bahraini dinar": "دينار بحريني",
  "US dollar": "دولار أمريكي",
  Euro: "يورو",
  "British pound": "جنيه إسترليني",
  "Saudi riyal": "ريال سعودي",
  "UAE dirham": "درهم إماراتي",
  "Kuwaiti dinar": "دينار كويتي",
  "Omani rial": "ريال عماني",
  "Qatari riyal": "ريال قطري",
  "Indian rupee": "روبية هندية",
  "Workspace preferences": "تفضيلات مساحة العمل",
  Language: "اللغة",
  Theme: "المظهر",
  "Reporting currency": "عملة التقارير",
  "Reporting cycle starts on day": "يوم بداية دورة التقارير",
  Animations: "تأثيرات الحركة",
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
  "Tags (separated by commas, optional)":
    "الوسوم (مفصولة بفواصل، اختياري)",
  "Note (optional)": "ملاحظة (اختياري)",
  "Salary month (optional)": "شهر الراتب (اختياري)",
  "Project (optional)": "المشروع (اختياري)",
  "No project": "بلا مشروع",
  "Record transfer": "تسجيل تحويل",
  "From account": "من الحساب",
  "To account": "إلى الحساب",
  "Received amount (optional)": "المبلغ المستلم (اختياري)",
  "Edit account": "تعديل الحساب",
  "Reconcile balance": "تسوية الرصيد",
  "Delete account": "حذف الحساب",
  "Keep it": "الإبقاء عليه",
  "Its details and its balance go. Nothing else uses this account.":
    "ستُحذف تفاصيله ورصيده. لا يوجد ما يستخدم هذا الحساب.",
  "Its budget, agreements and documents go. Its payments stay in your transactions.":
    "ستُحذف ميزانيته واتفاقياته ومستنداته. تبقى دفعاته ضمن حركاتك.",
  "It has records, so it cannot be deleted. Edit the account to leave it out of your total.":
    "لهذا الحساب سجلات، لذلك لا يمكن حذفه. عدّل الحساب لاستثنائه من الإجمالي.",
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
  "Edit transaction": "تعديل الحركة",
  "Template name": "اسم القالب",
  "Use template": "استخدام القالب",
  "Delete template": "حذف القالب",
  Spending: "الإنفاق",
  "Add subcategory": "إضافة تصنيف فرعي",
  "A category also counts what is in its subcategories. You can delete one that no record uses.":
    "يشمل عدد كل تصنيف ما في تصنيفاته الفرعية. يمكنك حذف التصنيف الذي لا يستخدمه أي سجل.",
  "No templates yet": "لا توجد قوالب بعد",
  "Go to transactions": "الانتقال إلى الحركات",
  "For something you pay often, open the menu of a transaction and choose Save as template.":
    "لما تدفعه كثيراً، افتح قائمة إحدى الحركات واختر «حفظ كقالب».",
  "Pressing one opens a new transaction to check. Nothing is recorded until you save it.":
    "الضغط على قالب يفتح حركة جديدة لمراجعتها. لا يُسجل شيء حتى تحفظها.",
  "No warranties yet": "لا توجد ضمانات بعد",
  "Keep the receipt and the end date of what you buy, and see here what expires next.":
    "احفظ إيصال ما تشتريه وتاريخ انتهاء ضمانه، واعرف هنا ما ينتهي قريباً.",
  "Next to expire": "أقرب ضمان ينتهي",
  "Covered now": "المشمولة الآن",
  "Within 30 days": "خلال ثلاثين يوماً",
  "Last day": "اليوم الأخير",
  "Try another word, such as the brand or the shop.":
    "جرّب كلمة أخرى، مثل العلامة التجارية أو المتجر.",
  Brand: "العلامة التجارية",
  "Serial number": "الرقم التسلسلي",
  Shop: "المتجر",
  "This can take a minute the first time.": "قد يستغرق هذا دقيقة في المرة الأولى.",
  "The total, the shop and the date are read on this device, and you check them before anything is saved. Printed receipts in English work best.":
    "يُقرأ المجموع والمتجر والتاريخ على هذا الجهاز، وتراجعها قبل حفظ أي شيء. تعمل الإيصالات المطبوعة بالإنجليزية بشكل أفضل.",
  "No text was found in this picture. Try again closer and in better light.":
    "لم يُعثر على نص في هذه الصورة. حاول من مسافة أقرب وفي إضاءة أفضل.",
  "This picture could not be read. Try another one.": "تعذرت قراءة هذه الصورة. جرّب صورة أخرى.",
  "Total on the receipt": "المجموع في الإيصال",
  "No clear total was found. You can enter it in the next step.":
    "لم يُعثر على مجموع واضح. يمكنك إدخاله في الخطوة التالية.",
  "Not found, so today": "غير موجود، لذا تاريخ اليوم",
  "Show text": "إظهار النص",
  "Hide text": "إخفاء النص",
  "New category": "تصنيف جديد",
  "Add category": "إضافة تصنيف",
  "Edit category": "تعديل التصنيف",
  "Category name": "اسم التصنيف",
  "Parent category (optional)": "التصنيف الرئيسي (اختياري)",
  "No parent": "بلا تصنيف رئيسي",
  "Manual exchange rates": "أسعار الصرف اليدوية",
  "Exchange rates": "أسعار الصرف",
  "New cycle budget": "ميزانية دورة جديدة",
  "Edit cycle budget": "تعديل ميزانية الدورة",
  "Copy to another cycle": "نسخ إلى دورة أخرى",
  "Delete cycle budget": "حذف ميزانية الدورة",
  "New sub-budget": "ميزانية فرعية جديدة",
  "Edit sub-budget": "تعديل الميزانية الفرعية",
  "Add personal money": "إضافة مال شخصي",
  "Personal money": "المال الشخصي",
  "No cycle budget yet": "لا توجد ميزانية دورة بعد",
  "Set one limit from salary to salary, give each person their own money, and see what you can spend a day.":
    "حدد مبلغاً واحداً من راتب إلى راتب، وأعطِ كل شخص ماله، واعرف ما يمكنك إنفاقه في اليوم.",
  "This cycle has no budget yet": "لا توجد ميزانية لهذه الدورة بعد",
  "Start it with a copy of this one.": "ابدأها بنسخة من هذه الميزانية.",
  "Give someone an amount in cash and on the card, and see what is left of each.":
    "أعطِ شخصاً مبلغاً نقدياً ومبلغاً على البطاقة، واعرف المتبقي من كل منهما.",
  "Cash left": "المتبقي نقداً",
  "Cash over by": "تجاوز النقد بمقدار",
  "Card left": "المتبقي على البطاقة",
  "Card over by": "تجاوز البطاقة بمقدار",
  "Everything else": "كل ما عدا ذلك",
  "Keep part of this budget for a category, such as food or fuel.":
    "خصص جزءاً من هذه الميزانية لتصنيف مثل الطعام أو الوقود.",
  "Left out": "المستثنى",
  Cycle: "الدورة",
  "Per day": "في اليوم",
  "At this pace": "بهذه الوتيرة",
  "This week": "هذا الأسبوع",
  "Week by week": "أسبوعاً بأسبوع",
  "What each of the four weeks took": "ما أُنفق في كل من الأسابيع الأربعة",
  "The last week also has the days that are left of the cycle.":
    "يشمل الأسبوع الأخير أيضاً الأيام الباقية من الدورة.",
  "Past cycles": "الدورات السابقة",
  "Saved in all of them": "المتوفر منها جميعاً",
  "Over in all of them": "التجاوز فيها جميعاً",
  "What was left, minus what went over. No money is moved.":
    "ما تبقى ناقص ما زاد عن الحد. لا تُنقل أي أموال.",
  "No budget": "بلا ميزانية",
  Add: "إضافة",
  left: "متبقٍ",
  over: "تجاوز",
  spent: "منفق",
  "Person's name": "اسم الشخص",
  "Cash amount": "المبلغ النقدي",
  "Credit card amount": "مبلغ بطاقة الائتمان",
  "Of this, on the credit card (optional)":
    "منها على بطاقة الائتمان (اختياري)",
  "Add spending": "إضافة إنفاق",
  "Budget name": "اسم الميزانية",
  "Cycle month": "شهر الدورة",
  "Budget currency": "عملة الميزانية",
  "Total limit": "الحد الإجمالي",
  all: "الكل",
  selected: "المحدد",
  "Included categories": "التصنيفات المشمولة",
  "Excluded categories (optional)": "التصنيفات المستثناة (اختياري)",
  "Leave all weeks empty for equal parts. Week 4 includes the remaining days.":
    "اترك كل الأسابيع فارغة لتقسيم متساوٍ. يشمل الأسبوع 4 الأيام المتبقية.",
  "It must fit in the main budget, and no two sub-budgets can share a category. Leave all weeks empty for equal parts.":
    "يجب ألا تتجاوز الميزانية الرئيسية، ولا يمكن لميزانيتين فرعيتين أن تتشاركا تصنيفاً. اترك كل الأسابيع فارغة لتقسيم متساوٍ.",
  // Colors and icons, for a screen reader.
  Green: "أخضر",
  Blue: "أزرق",
  Purple: "بنفسجي",
  Orange: "برتقالي",
  Olive: "زيتوني",
  Indigo: "نيلي",
  Automatic: "تلقائي",
  Card: "بطاقة",
  Bank: "بنك",
  Growth: "نمو",
  Banknotes: "أوراق نقدية",
  House: "منزل",
  Star: "نجمة",
  "As it is now": "كما هو الآن",
  SPENT: "المنفق",
  REMAINING: "المتبقي",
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
  "New schedule": "جدول جديد",
  "Schedule name": "اسم الجدول",
  "Next due date": "تاريخ الاستحقاق القادم",
  "Salary schedule": "جدول راتب",
  "Edit schedule": "تعديل الجدول",
  "Delete schedule": "حذف الجدول",
  "No schedules yet": "لا توجد جداول بعد",
  Bills: "الفواتير",
  Income: "الدخل",
  Transfers: "التحويلات",
  "Next 7 days": "خلال أسبوع",
  Later: "لاحقاً",
  Details: "التفاصيل",
  "Due in the next 30 days": "المستحق خلال ثلاثين يوماً",
  "Income expected": "الدخل المتوقع",
  "Interest and fees": "الفوائد والرسوم",
  Pause: "إيقاف مؤقت",
  Resume: "استئناف",
  Paused: "متوقف مؤقتاً",
  Daily: "يومي",
  Weekly: "أسبوعي",
  daily: "يومي",
  weekly: "أسبوعي",
  monthly: "شهري",
  yearly: "سنوي",
  "Record income": "تسجيل دخل",
  "Record payment": "تسجيل دفعة",
  "Pay from account": "حساب الدفع",
  "Receive into account": "حساب الاستلام",
  "Date received": "تاريخ الاستلام",
  "Only record money that has already arrived. This creates a transaction and advances the next due date.":
    "سجّل المال بعد وصوله فقط. ينشئ ذلك حركة وينقل الاستحقاق إلى الموعد التالي.",
  "Payment date": "تاريخ الدفع",
  "Salary month": "شهر الراتب",
  "Plan salary": "جدولة راتب",
  "Left each month after commitments": "المتبقي شهرياً بعد الالتزامات",
  "Short each month by": "النقص الشهري",
  Commitments: "الالتزامات",
  "Nothing planned yet": "لا توجد خطط بعد",
  "Add your salary and your regular bills, and see what is left of a month before it starts.":
    "أضف راتبك وفواتيرك المعتادة، واعرف ما يتبقى من الشهر قبل أن يبدأ.",
  "Add your salary": "إضافة راتبك",
  "Then you see how much of it is already committed.": "تعرف عندها كم منه ملتزم به مسبقاً.",
  "Amounts are what each one comes to in a month. Transfers between your accounts count as commitments. Payments you already recorded are not part of this.":
    "كل مبلغ هو ما يعادله في الشهر. تُحسب التحويلات بين حساباتك ضمن الالتزامات، ولا تدخل فيها الدفعات المسجلة سابقاً.",
  "Next salary": "الراتب القادم",
  "Due on": "تاريخ الاستحقاق",
  "Change salary month": "تغيير شهر الراتب",
  "Nothing received for this month yet": "لم يُستلم شيء لهذا الشهر بعد",
  "Record your salary below when it arrives.": "سجّل راتبك من الأسفل عند وصوله.",
  "Plan your salary, and record it here each time it arrives.":
    "أضف جدولاً لراتبك، ثم سجّله هنا كلما وصل.",
  "Its amount and day are then ready each time you record it.":
    "يكون مبلغه وموعده جاهزين كلما سجلته.",
  History: "السجل",
  "Other income": "دخل آخر",
  "Press one to count it as the salary of a month. Balances stay the same.":
    "اضغط على أحدها لاحتسابه راتباً لشهر معين. تبقى الأرصدة كما هي.",
  "Record salary": "تسجيل الراتب",
  "Assign month": "تعيين الشهر",
  "Assign salary month": "تعيين شهر الراتب",
  COMMITMENTS: "الالتزامات",
  "Income committed": "نسبة الدخل الملتزم",
  "Add debt": "إضافة دين",
  "Edit debt": "تعديل الدين",
  "Delete debt": "حذف الدين",
  "No debts yet": "لا توجد ديون بعد",
  "Planned each month": "المخطط شهرياً",
  "Total I owe": "إجمالي الديون عليّ",
  "I owe": "ديون عليّ",
  "Owed to me": "ديون لي",
  Repayments: "الدفعات المسددة",
  "Delete repayment": "حذف السداد",
  "Still owed to me": "المتبقي لي",
  "Still to repay": "المتبقي للسداد",
  "Repaid so far": "المسدد حتى الآن",
  "Original amount": "المبلغ الأصلي",
  "Lent to": "المقترض",
  "Borrowed from": "المقرض",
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
  "Due this month": "المستحق هذا الشهر",
  "Already paid": "المدفوع حتى الآن",
  "To pay": "للدفع",
  Bill: "فاتورة",
  Transfer: "تحويل",
  Debt: "دين",
  Subscription: "اشتراك",
  Installment: "قسط",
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
  "No projects yet": "لا توجد مشاريع بعد",
  "Give a plan such as a renovation or a trip its own budget, and see what is left of it.":
    "خصص ميزانية مستقلة لخطة مثل تجديد المنزل أو رحلة، وتابع المتبقي منها.",
  "Left across active projects": "المتبقي في المشاريع الجارية",
  "Over budget across active projects": "تجاوز الميزانية في المشاريع الجارية",
  "Left in the project budget": "المتبقي من ميزانية المشروع",
  "Over the project budget": "تجاوز ميزانية المشروع",
  "Over budget": "تجاوز الميزانية",
  "Budget spent": "المصروف من الميزانية",
  Budget: "الميزانية",
  "Agreements in total": "إجمالي الاتفاقيات",
  "Left to pay on agreements": "المتبقي من الاتفاقيات",
  "Target date": "التاريخ المستهدف",
  "Archive project": "أرشفة المشروع",
  "Divide the budget into categories, such as paint and furniture. Then you can add agreements with vendors.":
    "قسّم الميزانية إلى تصنيفات مثل الدهان والأثاث، ثم أضف اتفاقيات الموردين.",
  Contingency: "الاحتياطي",
  "Set aside for surprises": "مبلغ للمصاريف غير المتوقعة",
  Agreements: "الاتفاقيات",
  "Add what you agreed with a vendor, and split it into payments.":
    "أضف ما اتفقت عليه مع المورد وقسّمه إلى دفعات.",
  "Original value": "القيمة الأصلية",
  Starts: "تاريخ البدء",
  Ends: "تاريخ الانتهاء",
  Notes: "ملاحظات",
  Variations: "التغييرات",
  Milestones: "المراحل",
  "Add each payment an agreement asks for, and see here what is due next.":
    "أضف كل دفعة تتطلبها الاتفاقية لترى هنا ما يستحق لاحقاً.",
  Payments: "الدفعات",
  "Expenses you add to this project show here.": "تظهر هنا المصروفات التي تضيفها إلى هذا المشروع.",
  Documents: "المستندات",
  "Keep contracts, quotes and receipts with the project.":
    "احفظ العقود وعروض الأسعار والإيصالات مع المشروع.",
  "Set contingency": "تحديد الاحتياطي",
  "Contingency reserve": "الاحتياطي",
  "New project category": "تصنيف مشروع جديد",
  "Allocated budget": "الميزانية المخصصة",
  "Edit allocation": "تعديل التخصيص",
  "Delete allocation": "حذف التخصيص",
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
  "Variation name": "اسم التغيير",
  "Delete variation": "حذف التغيير",
  "New milestone": "مرحلة جديدة",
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
  "Edit payment": "تعديل الدفعة",
  "Unlink payment": "إلغاء ربط الدفعة",
  "Attach document": "إرفاق مستند",
  "Document name": "اسم المستند",
  "Document file": "ملف المستند",
  "Agreement (optional)": "الاتفاقية (اختياري)",
  "Download document": "تنزيل المستند",
  "Delete document": "حذف المستند",
  "New warranty": "ضمان جديد",
  "Edit warranty": "تعديل الضمان",
  "Delete warranty": "حذف الضمان",
  "Search warranties": "البحث في الضمانات",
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
  "Bahrain · ": "البحرين · ",
  "Leave demo workspace": "مغادرة المساحة التجريبية",
  "Sign out of workspace": "تسجيل الخروج من مساحة العمل",
  "Your workspace is locked.": "مساحة عملك مقفلة.",
  "Unlock workspace": "فتح قفل مساحة العمل",
  "Unlock FinancialAdvisor": "فتح قفل FinancialAdvisor",
  "Use device passcode": "استخدام رمز دخول الجهاز",
  "Unlock with your device credentials to continue.":
    "افتح القفل بالطريقة التي تفتح بها جهازك للمتابعة.",
  "Device authentication is unavailable. Try unlocking again.":
    "تعذر التحقق من الهوية على هذا الجهاز. حاول فتح القفل مرة أخرى.",
  "Opening your FinancialAdvisor workspace…":
    "جارٍ فتح مساحة عملك في FinancialAdvisor…",
  "Nothing here yet. Add your first entry to get started.":
    "لا يوجد شيء هنا بعد. أضف أول إدخال للبدء.",
  "Your money,": "أموالك،",
  "Welcome to FinancialAdvisor.": "مرحباً بك في FinancialAdvisor.",
  "Your accounts, spending, bills and plans in one place.":
    "حساباتك وإنفاقك وفواتيرك وخططك في مكان واحد.",
  "or with email": "أو بالبريد الإلكتروني",
  "Explore the demo": "استكشف التجربة",
  "Not ready to sign in? Look around with sample records.":
    "لست مستعداً لتسجيل الدخول؟ جرّب التطبيق بسجلات تجريبية.",
  "Continue with Google": "المتابعة باستخدام Google",
  "Continue with ChatGPT": "المتابعة باستخدام ChatGPT",
  "ChatGPT sign-in is awaiting OpenAI approval and setup. Google and email are available.":
    "تسجيل الدخول عبر ChatGPT في انتظار موافقة OpenAI والإعداد. يمكنك استخدام Google أو البريد الإلكتروني.",
  "Email address": "البريد الإلكتروني",
  Password: "كلمة المرور",
  "Please wait…": "يرجى الانتظار…",
  "Sign in": "تسجيل الدخول",
  "Create an account": "إنشاء حساب",
  "Live sign-in is pending Supabase project setup. Explore the working demo below.":
    "تسجيل الدخول في انتظار إعداد مشروع Supabase. استكشف التجربة أدناه.",
  "Check your email to confirm your account. Open the confirmation link on this device.":
    "راجع بريدك الإلكتروني لتأكيد حسابك. افتح رابط التأكيد على هذا الجهاز.",
  // Overview and accounts
  "In all your accounts": "في كل حساباتك",
  "Nothing was spent last month":
    "لا يوجد إنفاق في الشهر السابق للمقارنة.",
  "Explore goals": "استكشف الأهداف",
  "Net this month": "صافي هذا الشهر",
  Net: "الصافي",
  "Compared with the month before": "مقارنة بالشهر السابق",
  "No change": "دون تغيير",
  "Spending by category": "المصروفات حسب التصنيف",
  "Show less": "عرض أقل",
  "Show all categories": "عرض كل التصنيفات",
  "Show fewer categories": "عرض تصنيفات أقل",
  "Largest expenses": "أكبر المصروفات",
  "Last six months": "آخر ستة أشهر",
  "Nothing to show yet": "لا يوجد ما يُعرض بعد",
  "Record what you spend and earn, and see here where your money goes.":
    "سجّل ما تنفقه وما يدخل إليك، وسترى هنا أين تذهب أموالك.",
  "Custom report": "تقرير مخصص",
  "Show more": "عرض المزيد",
  "By category": "حسب التصنيف",
  "By main category": "حسب التصنيف الرئيسي",
  "By description": "حسب الوصف",
  "By account": "حسب الحساب",
  "By tag": "حسب الوسم",
  "By payee or payer": "حسب المستفيد أو الدافع",
  "Nothing was recorded here. Choose another period or more accounts.":
    "لا توجد حركات هنا. اختر فترة أخرى أو حسابات أكثر.",
  "Under 1%": "أقل من ١٪",
  "Choose default account": "اختيار الحساب الافتراضي",
  // Transactions
  Unpin: "إلغاء التثبيت",
  Pin: "تثبيت",
  Pinned: "المثبتة",
  "Search all dates": "البحث في كل التواريخ",
  "Clear filters": "مسح التصفية",
  "Included accounts": "الحسابات المشمولة",
  "Minimum amount": "الحد الأدنى للمبلغ",
  "Maximum amount": "الحد الأقصى للمبلغ",
  "All contacts": "كل الجهات",
  "All tags": "كل الوسوم",
  "Show pinned only": "عرض المثبتة فقط",
  // Budgets, goals, debts and schedules
  "Give your next goal a name and a target.":
    "حدد اسماً ومبلغاً مستهدفاً لهدفك القادم.",
  "Plan your regular bills and income. Schedules never create transactions automatically.":
    "خطط لفواتيرك ودخلك المنتظم. لا تنشئ الجداول حركات تلقائياً أبداً.",
  paused: "متوقف مؤقتاً",
  "Add a debt to track its outstanding principal and repayment history.":
    "أضف ديناً لمتابعة المتبقي من أصله وسجل سداده.",
  Advance: "دفعة مقدمة",
  Retention: "مبلغ محتجز",
  All: "الكل",
  None: "لا يوجد",
  // Reports
  Quarter: "ربع سنة",
  Year: "سنة",
  "Last 7 days": "آخر 7 أيام",
  "Last 30 days": "آخر 30 يوماً",
  "Last 3 months": "آخر 3 أشهر",
  "Custom dates": "تواريخ مخصصة",
  payee: "مستفيد",
  "No contact": "بلا جهة",
  "No tag": "بلا وسم",
  "Record an expense to see your spending breakdown.":
    "سجل مصروفاً لعرض توزيع إنفاقك.",
  // Payees, payers and tags
  "New payee or payer": "مستفيد أو دافع جديد",
  "Search contacts": "البحث في الجهات",
  "Contact direction": "نوع الجهة",
  Payees: "المستفيدون",
  Payers: "الدافعون",
  payer: "دافع",
  both: "كلاهما",
  "No payees or payers yet": "لا توجد جهات بعد",
  Payer: "دافع",
  "Payee and payer": "مستفيد ودافع",
  Received: "المستلم",
  "Last used": "آخر استخدام",
  "1 transaction": "حركة واحدة",
  "Not used yet": "لم تُستخدم بعد",
  "Check the spelling, or look at all contacts.": "تحقق من الكتابة، أو اعرض كل الجهات.",
  "No tags yet": "لا توجد وسوم بعد",
  "Search tags": "البحث في الوسوم",
  "Use up to five tags per transaction.": "يمكنك استخدام خمسة وسوم كحد أقصى لكل حركة.",
  "Check the spelling, or look at all tags.": "تحقق من الكتابة، أو اعرض كل الوسوم.",
  "Edit contact": "تعديل الجهة",
  "Delete contact": "حذف الجهة",
  "Add the people or businesses you pay and receive money from. Link them when reviewing a transaction.":
    "أضف الأشخاص أو الشركات التي تدفع لها أو تستلم منها. اربطها عند مراجعة الحركة.",
  "New tag": "وسم جديد",
  "Edit tag": "تعديل الوسم",
  "Delete tag": "حذف الوسم",
  "Create tags for trips, households, work or any purpose that matters to you.":
    "أنشئ وسوماً للرحلات أو المنزل أو العمل أو أي غرض يهمك.",
  // Subscriptions and installments
  "ACTIVE PLANS": "الخطط النشطة",
  "New installment": "خطة أقساط جديدة",
  "New subscription": "اشتراك جديد",
  "Edit installment": "تعديل خطة الأقساط",
  "Edit subscription": "تعديل الاشتراك",
  "Search installments": "البحث في الأقساط",
  "Search subscriptions": "البحث في الاشتراكات",
  active: "نشط",
  cancelled: "ملغى",
  list: "قائمة",
  calendar: "تقويم",
  recorded: "مسجل",
  due: "مستحق",
  projected: "متوقع",
  "All installments paid": "سُددت كل الأقساط",
  "Every day": "كل يوم",
  "Every week": "كل أسبوع",
  "Every month": "كل شهر",
  "Every year": "كل سنة",
  "Due soon": "مستحقة قريباً",
  "Due tomorrow": "مستحق غداً",
  Finished: "مكتملة",
  Cancelled: "ملغى",
  "Per month on average": "المتوسط الشهري",
  "1 active subscription": "اشتراك واحد سارٍ",
  "1 active plan": "خطة واحدة سارية",
  "No subscriptions yet": "لا توجد اشتراكات بعد",
  "Add what you pay for regularly, such as films or storage, to see what it costs and when it is due.":
    "أضف ما تدفع مقابله بانتظام، مثل الأفلام أو التخزين، لترى تكلفته الشهرية وموعد استحقاقه.",
  "No installments yet": "لا توجد أقساط بعد",
  "Add something you pay for in parts to see what is left and when the next part is due.":
    "أضف شيئاً تدفع ثمنه على دفعات لترى المتبقي وموعد الدفعة التالية.",
  "Subscription paused.": "أُوقف الاشتراك مؤقتاً.",
  "Subscription resumed.": "استُؤنف الاشتراك.",
  "Cancel subscription": "إلغاء الاشتراك",
  "Keep subscription": "الإبقاء على الاشتراك",
  "This stops tracking it here and keeps its payment history. To stop being charged, cancel it with the provider as well.":
    "يوقف هذا متابعته هنا ويحتفظ بسجل دفعاته. ولإيقاف الخصم، ألغِه لدى مقدم الخدمة أيضاً.",
  "Subscription cancelled. You can resume it at any time.":
    "أُلغي الاشتراك. يمكنك استئنافه في أي وقت.",
  "Delete subscription": "حذف الاشتراك",
  "Delete installment": "حذف خطة الأقساط",
  "Next payment": "الدفعة القادمة",
  "Trial ends": "نهاية الفترة التجريبية",
  Provider: "مقدم الخدمة",
  Payee: "المستفيد",
  Note: "ملاحظة",
  "Paid so far": "المدفوع حتى الآن",
  "Left to pay": "المتبقي للدفع",
  "Upcoming payments": "الدفعات القادمة",
  "Paid, without an expense": "مدفوعة، دون مصروف مسجل",
  "Undo payment": "التراجع عن الدفعة",
  "Keep payment": "الإبقاء على الدفعة",
  "Undo this payment?": "هل تريد التراجع عن هذه الدفعة؟",
  "There is no expense for this payment, so no account balance changes. Its due date becomes the next payment again.":
    "لا يوجد مصروف مسجل لهذه الدفعة، لذلك لا يتغير رصيد أي حساب. ويعود موعدها ليكون الدفعة القادمة.",
  "Payment undone.": "تم التراجع عن الدفعة.",
  "Show in calendar": "عرض في التقويم",
  "Open website": "فتح الموقع",
  "The website could not be opened.": "تعذر فتح الموقع.",
  "No matches": "لا توجد نتائج",
  "Clear search": "مسح البحث",
  "Check the spelling, or search for the provider.":
    "تحقق من الكتابة، أو ابحث باسم مقدم الخدمة.",
  "Payment history": "سجل الدفعات",
  "Expense recorded": "سُجل كمصروف",
  // Currency tools
  "Find an ATM": "البحث عن صراف آلي",
  "ATM search area": "منطقة البحث",
  "Open ATM map": "فتح خريطة الصرافات",
  "Opens Google Maps with the area you enter. No account or transaction data is shared. Check the bank's fees and opening hours in Maps.":
    "تُفتح خرائط Google على المنطقة التي تدخلها. لا تُشارك أي بيانات عن حساباتك أو حركاتك. راجع رسوم البنك وساعات العمل في الخرائط.",
  "Convert amount": "المبلغ المراد تحويله",
  "Your saved rates are manual or illustrative defaults.":
    "أسعارك المحفوظة يدوية أو افتراضية توضيحية.",
  "Loading quotes…": "جارٍ تحميل الأسعار…",
  "Edit manual rates": "تعديل الأسعار اليدوية",
  "Rates by ExchangeRate-API": "الأسعار من ExchangeRate-API",
  "Converted amount": "المبلغ بعد التحويل",
  Convert: "تحويل العملة",
  Swap: "تبديل",
  "Swap currencies": "تبديل العملتين",
  "Update rates": "تحديث الأسعار",
  "Uses your saved rates. Nothing is recorded.": "يستخدم أسعارك المحفوظة ولا يسجل أي حركة.",
  "Could not get the rates. Check your connection and try again.":
    "تعذر جلب الأسعار. تحقق من اتصالك وحاول مرة أخرى.",
  "These quotes are from an earlier day.": "هذه الأسعار من يوم سابق.",
  "Quotes are reference rates, usually updated daily. Your bank's own rate may differ. Updating sends nothing about your accounts.":
    "الأسعار مرجعية وتُحدّث يومياً عادةً، وقد يختلف سعر بنكك. لا يرسل التحديث أي شيء عن حساباتك.",
  From: "من",
  To: "إلى",
  "Review exchange quotes": "مراجعة أسعار الصرف",
  "Applying updates reporting conversions and future transfer estimates. Stored transaction amounts and account currencies are preserved.":
    "يحدّث التطبيق تحويلات التقارير وتقديرات التحويلات القادمة. تبقى مبالغ الحركات وعملات الحسابات المحفوظة كما هي.",
  "Apply reviewed rates": "تطبيق الأسعار",
  "Discard quotes": "تجاهل الأسعار",
  "Saved quote history": "سجل الأسعار المحفوظة",
  // Capture and assistant
  "What did you pay or receive?": "ماذا دفعت أو استلمت؟",
  "For example: Coffee 1.200, taxi 3. You can also paste messages from your bank, one per line.":
    "مثال: قهوة 1.200، تاكسي 3. يمكنك أيضاً لصق رسائل البنك، كل رسالة في سطر.",
  "Messages are read on your device. Nothing is saved until you review an entry and press Save.":
    "تُقرأ الرسائل على جهازك، ولا يُحفظ شيء حتى تراجع الإدخال وتضغط حفظ.",
  "Suggested entries": "إدخالات مقترحة",
  "Assistant settings": "إعدادات المساعد",
  "Finish the settings": "أكمل الإعدادات",
  "Your question is sent to FinancialAdvisor AI and uses prepaid credits.":
    "يُرسل سؤالك إلى ذكاء FinancialAdvisor الاصطناعي ويستخدم الرصيد المدفوع مسبقاً.",
  "Your question is sent to your own AI provider, which charges you for it.":
    "يُرسل سؤالك إلى مزود الذكاء الاصطناعي الخاص بك، وهو يحتسب عليك تكلفته.",
  "The ChatGPT connection is not ready yet, so nothing is sent.":
    "الربط مع ChatGPT ليس جاهزاً بعد، لذلك لا يُرسل شيء.",
  "The summary of the chosen month is sent with it.": "يُرسل معه ملخص الشهر المختار.",
  "No financial summary is sent with it.": "لا يُرسل معه أي ملخص مالي.",
  "About ChatGPT plan usage": "عن استخدام خطة ChatGPT",
  "Check provider pricing": "الاطلاع على أسعار المزود",
  "Default capture currency": "العملة الافتراضية للالتقاط",
  "Speech language": "لغة الكلام",
  "Prepare drafts": "تجهيز المسودات",
  Dictate: "إملاء صوتي",
  "Listening. Stop when you have finished.": "جارٍ الاستماع. أوقفه عندما تنتهي.",
  "Finish speaking": "إنهاء التحدث",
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
  "Ask assistant": "اسأل المساعد",
  "Clear conversation": "مسح المحادثة",
  "Your API key": "مفتاح API الخاص بك",
  "Hosted AI credits": "رصيد الذكاء الاصطناعي",
  "Conversation is kept only while this screen is open. Each cloud question is independent. Suggestions use tracked data and require your judgment.":
    "تبقى المحادثة ما دامت هذه الشاشة مفتوحة فقط. كل سؤال سحابي مستقل. تعتمد الاقتراحات على بياناتك المسجلة وتحتاج إلى تقديرك.",
  "Shortcuts & quick entry": "الاختصارات والإدخال السريع",
  "On iOS, choose FinancialAdvisor → Review payment in Shortcuts. You can pass text from a personal automation, or pass an amount, description and currency. The app opens a draft for review. FinancialAdvisor does not read your SMS inbox or Apple Pay history.":
    "على iOS، اختر FinancialAdvisor ثم \u2066Review payment\u2069 في تطبيق الاختصارات. يمكنك تمرير نص من أتمتة شخصية، أو تمرير مبلغ ووصف وعملة. يفتح التطبيق مسودة للمراجعة. لا يقرأ FinancialAdvisor رسائلك النصية أو سجل Apple Pay.",
  "Android also supports this URL and the existing home-screen quick-entry and template widgets. A newer native build is required for microphone capture and iOS Shortcuts.":
    "يدعم Android أيضاً هذا الرابط وأدوات الإدخال السريع والقوالب على الشاشة الرئيسية. يتطلب الالتقاط بالميكروفون واختصارات iOS إصداراً أحدث من التطبيق.",
  "ChatGPT sign-in and permission to use a subscription are separate. The subscription connection is awaiting OpenAI approval and setup. Your plan limits would apply; hosted credits and API keys are not used as a fallback.":
    "تسجيل الدخول عبر ChatGPT منفصل عن إذن استخدام الاشتراك. ربط الاشتراك في انتظار موافقة OpenAI والإعداد. ستنطبق حدود خطتك؛ ولا يُستخدم الرصيد المدفوع مسبقاً أو مفاتيح API كبديل.",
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
  "Clear API key": "مسح مفتاح API",
  "Accept AI usage charges": "قبول رسوم استخدام الذكاء الاصطناعي",
  "Do not accept charges": "عدم قبول الرسوم",
  "Accept the displayed credit price": "قبول سعر الرصيد المعروض",
  "Accept my provider's API charges": "قبول رسوم API لدى مزودي",
  // Shared accounts
  "Share an account, keep your personal finances private":
    "شارك حساباً واحتفظ بخصوصية أموالك الشخصية",
  "Leave demo to sign in": "مغادرة التجربة لتسجيل الدخول",
  Members: "الأعضاء",
  You: "أنت",
  "No shared accounts yet": "لا توجد حسابات مشتركة بعد",
  "Keep a household, trip or team account together with others. Your personal records stay private.":
    "أدر مع غيرك حساب البيت أو الرحلة أو الفريق. تبقى سجلاتك الشخصية خاصة بك.",
  "Keep a household, trip or team account together with others. Sign in to create one, or join with a code.":
    "أدر مع غيرك حساب البيت أو الرحلة أو الفريق. سجل الدخول لإنشاء حساب أو الانضمام برمز.",
  "Someone sent you an invitation": "وصلتك دعوة من شخص",
  "Could not load your shared accounts": "تعذر تحميل حساباتك المشتركة",
  "Could not refresh. What you see may be out of date.": "تعذر التحديث. قد لا يكون ما تراه حديثاً.",
  "Loading shared accounts…": "جارٍ تحميل الحسابات المشتركة…",
  "Show all activity": "عرض كل النشاط",
  "Show less activity": "عرض نشاط أقل",
  "Check your connection and try again.": "تحقق من اتصالك وحاول مرة أخرى.",
  "New shared account": "حساب مشترك جديد",
  "Join with a code": "الانضمام برمز",
  "Refresh shared accounts": "تحديث الحسابات المشتركة",
  "Shared account": "الحساب المشترك",
  owner: "مالك",
  editor: "محرر",
  viewer: "مشاهد",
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
  "Change access": "تغيير الصلاحية",
  "Remove member": "إزالة العضو",
  Invitations: "الدعوات",
  Used: "مستخدمة",
  Available: "متاحة",
  "Revoke invitation": "إلغاء الدعوة",
  "Former member": "عضو سابق",
  "account created": "أنشأ الحساب",
  "account renamed": "أعاد تسمية الحساب",
  "archive changed": "غيّر حالة الأرشفة",
  "member joined": "انضم إلى الحساب",
  invite: "أنشأ دعوة",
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
  "Shared tags (separated by commas)": "وسوم الحركة المشتركة (مفصولة بفواصل)",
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
  "Project budget (BHD)": "ميزانية المشروع (د.ب.)",
  "Target date (optional)": "الموعد المستهدف (اختياري)",
  "Record a transfer you have already made. This updates both account balances and stays out of income, spending and budgets. FinancialAdvisor does not move real money.":
    "سجل تحويلاً أجريته بالفعل. يحدّث هذا رصيدي الحسابين ولا يدخل في الدخل أو الإنفاق أو الميزانيات. لا ينقل FinancialAdvisor أموالاً حقيقية.",
  "APR (%) (optional)": "معدل الفائدة السنوي (٪) (اختياري)",
  "APR (%)": "معدل الفائدة السنوي (٪)",
  "Credit limit (optional)": "حد الائتمان (اختياري)",
  "Credit limit": "حد الائتمان",
  "Cost basis (optional)": "تكلفة الاستثمار (اختياري)",
  "Investment cost basis": "تكلفة الاستثمار",
  "Balances are tracked manually in the selected account currency. Never enter bank credentials.":
    "تُتابع الأرصدة يدوياً بعملة الحساب المحددة. لا تدخل بيانات الدخول إلى البنك أبداً.",
  "Spending limit (BHD)": "حد الإنفاق (د.ب.)",
  "A budget starts again each month, or each year. Saving a category that has a budget changes its limit.":
    "تبدأ الميزانية من جديد كل شهر أو كل سنة. حفظ تصنيف له ميزانية يغيّر حدها.",
  "Target amount (BHD)": "المبلغ المستهدف (د.ب.)",
  "Already saved (BHD)": "المدخر حتى الآن (د.ب.)",
  "Total saved so far (BHD)": "إجمالي المدخر حتى الآن (د.ب.)",
  "Transfer destination (optional)": "حساب التحويل المستلم (اختياري)",
  "Actual amount (BHD)": "المبلغ الفعلي (د.ب.)",
  "Total payment (BHD)": "إجمالي الدفعة (د.ب.)",
  "Principal portion (BHD)": "الجزء المسدد من الأصل (د.ب.)",
  "Lender (optional)": "المقرض (اختياري)",
  "Outstanding principal (BHD)": "المتبقي من الأصل (د.ب.)",
  "Planned monthly payment (BHD)": "الدفعة الشهرية المخططة (د.ب.)",
  "Tracking a debt does not change an account balance. Record repayments to update both your account and outstanding principal.":
    "لا تغير متابعة الدين رصيد أي حساب. سجل السداد لتحديث حسابك والمتبقي من الأصل معاً.",
  "Renaming updates linked transactions, plans, templates and budget rules. Only unused categories can be deleted.":
    "تحدّث إعادة التسمية الحركات والخطط والقوالب وقواعد الميزانية المرتبطة. يمكن حذف التصنيفات غير المستخدمة فقط.",
  "Destination cycle month": "شهر الدورة الجديدة",
  "Change in value (negative for reduction)":
    "التغيير في القيمة (سالب للتخفيض)",
  "Payment kind": "نوع الدفعة",
  "Amount in payment account currency": "المبلغ بعملة حساب الدفع",
  "Account color": "لون الحساب",
  "Account icon": "رمز الحساب",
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
  "Repeat every (3 = every third time)": "التكرار كل (3 = كل ثالث مرة)",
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
  "Currency:": "العملة:",
  "Bahraini dinar (BHD)": "دينار بحريني (BHD)",
  "Amounts use three decimal places. Dates follow Asia/Bahrain, including when you travel.":
    "تُعرض المبالغ بثلاث خانات عشرية. تتبع التواريخ توقيت البحرين حتى أثناء سفرك.",
  "Open the installed mobile app and sign in to enable payment reminders.":
    "افتح تطبيق الهاتف المثبت وسجل الدخول لتفعيل تذكيرات الدفع.",
  "Sign in to the mobile app to enable notifications. Demo mode never registers your device.":
    "سجل الدخول في تطبيق الهاتف لتفعيل الإشعارات. لا يسجل الوضع التجريبي جهازك أبداً.",
  "Notifications contain general reminders without account names, balances, or amounts.":
    "تحتوي الإشعارات على تذكيرات عامة دون أسماء حسابات أو أرصدة أو مبالغ.",
  "Demo changes are saved on this device.":
    "تُحفظ تغييرات التجربة على هذا الجهاز.",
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
  "Saved.": "تم الحفظ.",
  "Deleted.": "تم الحذف.",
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
  "Enter the name without commas.": "أدخل الاسم دون فواصل.",
  "Enter an amount other than zero.": "أدخل مبلغاً غير الصفر.",
  "This loan is already repaid. Pause or delete its schedule.":
    "تم سداد هذا القرض بالكامل. أوقف جدولته مؤقتاً أو احذفها.",
  "Enter a display name": "أدخل الاسم الذي يظهر للأعضاء",
  "Enter exactly four digits or leave the last four digits blank.":
    "أدخل أربعة أرقام بالضبط أو اترك آخر أربعة أرقام فارغة.",
  "Last four digits must contain four digits.":
    "يجب أن تتكون آخر أربعة أرقام من أربعة أرقام.",
  "Use up to five tags of 40 characters each.":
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
  "Budget amounts cannot be negative.":
    "لا يمكن أن تكون مبالغ الميزانية سالبة.",
  "The credit card part cannot be more than the total limit.":
    "لا يمكن أن يتجاوز جزء بطاقة الائتمان الحد الإجمالي.",
  "Enter a cash amount, a card amount or both.":
    "أدخل مبلغاً نقدياً أو مبلغاً للبطاقة أو كليهما.",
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
  "Backup must be smaller than 64 MB.":
    "يجب أن يكون حجم النسخة الاحتياطية أقل من 64 ميغابايت.",
  "This backup would be larger than 64 MB and could not be restored. Remove some receipts or documents first.":
    "ستكون هذه النسخة الاحتياطية أكبر من 64 ميغابايت ولن يمكن استعادتها. احذف بعض الإيصالات أو المستندات أولاً.",
  "This amount is too large.": "هذا المبلغ كبير جداً.",
  "Enter a name.": "أدخل اسماً.",
  "Enter a description.": "أدخل وصفاً.",
  "Enter a category.": "أدخل تصنيفاً.",
  "Enter a tag.": "أدخل وسماً.",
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
  "The first row must name the columns date, type and amount. Category, name, note and time are optional.":
    "يجب أن يسمّي الصف الأول الأعمدة \u2066date\u2069 و\u2066type\u2069 و\u2066amount\u2069. الأعمدة \u2066category\u2069 و\u2066name\u2069 و\u2066note\u2069 و\u2066time\u2069 اختيارية.",
  "Import between 1 and 5,000 rows.": "استورد من صف واحد إلى 5,000 صف.",
  "It does not have as many columns as the first row.":
    "عدد أعمدته لا يساوي عدد أعمدة الصف الأول.",
  "Its currency is not the one of the account. Choose an account in that currency, or convert the amounts first.":
    "عملته تختلف عن عملة الحساب. اختر حساباً بهذه العملة أو حوّل المبالغ أولاً.",
  "Its type must be expense or income.":
    "يجب أن يكون نوعه \u2066expense\u2069 أو \u2066income\u2069.",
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
  "Add another account in the loan's currency to pay it from.":
    "أضف حساباً آخر بعملة القرض للسداد منه.",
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
  "Export full backup": "تصدير نسخة احتياطية كاملة",
  "Start fresh": "البدء من جديد",
  "Remove your history, or everything": "حذف سجلك أو كل شيء",
  "What to remove": "ما الذي يُحذف",
  "New start": "بداية جديدة",
  "Clear all": "مسح الكل",
  "Removes your transactions and payment history. Accounts keep their balances, and your budgets, bills, categories and settings stay.":
    "تُحذف حركاتك وسجل دفعاتك. تحتفظ الحسابات بأرصدتها، وتبقى ميزانياتك وفواتيرك وتصنيفاتك وإعداداتك.",
  "Removes all your own records, accounts and budgets included. Only your sign-in, language, theme and animations stay.":
    "تُحذف كل سجلاتك الخاصة، ومنها الحسابات والميزانيات. لا يبقى إلا تسجيل دخولك واللغة والمظهر وتأثيرات الحركة.",
  "There is nothing to remove.": "لا يوجد ما يُحذف.",
  "Now and afterwards": "الآن وبعد ذلك",
  "Payments of subscriptions": "دفعات الاشتراكات",
  "Debts and installments that are paid off go as well.": "تُحذف أيضاً الديون والأقساط المسددة بالكامل.",
  "Your budgets count what you spend from zero again, this month as well.":
    "تبدأ ميزانياتك حساب ما تنفقه من الصفر، ويشمل ذلك هذا الشهر.",
  "What you spent on projects counts from zero again. Paid milestones stay paid.":
    "يبدأ حساب ما أنفقته على المشاريع من الصفر. تبقى المراحل المدفوعة مدفوعة.",
  "Installments remember what you paid, so what is left stays right.":
    "تحتفظ الأقساط بما دفعته، فيبقى المتبقي صحيحاً.",
  "Your currency, the first day of the month, categories and the times and kinds of reminders go back to how they were at the start. Reminders stay on where you turned them on.":
    "تعود العملة وأول يوم في الشهر والتصنيفات ومواعيد التذكيرات وأنواعها إلى ما كانت عليه في البداية. وتبقى التذكيرات مفعّلة حيث فعّلتها.",
  "It applies on all your devices. Shared accounts stay as they are.":
    "يسري ذلك على كل أجهزتك. تبقى الحسابات المشتركة كما هي.",
  "Remove your history?": "هل تريد حذف سجلك؟",
  "Your transactions and payment history go. You can undo this for a few seconds, and later only with a backup.":
    "ستُحذف حركاتك وسجل دفعاتك. يمكنك التراجع خلال ثوانٍ، وبعدها بنسخة احتياطية فقط.",
  "Remove history": "حذف السجل",
  "Clear everything?": "هل تريد مسح كل شيء؟",
  "All your own records go. You can undo this for a few seconds, and later only with a backup.":
    "ستُحذف كل سجلاتك الخاصة. يمكنك التراجع خلال ثوانٍ، وبعدها بنسخة احتياطية فقط.",
  "Clear everything": "مسح كل شيء",
  "Keep everything": "الإبقاء على كل شيء",
  "Your history is gone. Your balances are as they were.": "حُذف سجلك، وبقيت أرصدتك كما كانت.",
  "Everything is cleared.": "تم مسح كل شيء.",
  "Your records changed on another device. Look at what goes now, and confirm again.":
    "تغيرت سجلاتك على جهاز آخر. راجع ما سيُحذف الآن ثم أكّد من جديد.",
  "There is no connection, so nothing was changed. Try again when there is one.":
    "لا يوجد اتصال، فلم يتغير شيء. حاول مرة أخرى عند توفر الاتصال.",
  "Your last changes are not saved yet. Try again once they are.":
    "لم تُحفظ تغييراتك الأخيرة بعد. حاول مرة أخرى بعد حفظها.",
  "The connection was lost, so it is not known whether this was done. Look at your records when there is a connection.":
    "انقطع الاتصال، فلا يُعرف هل تم ذلك. راجع سجلاتك عند توفر الاتصال.",
  "Bringing your records back…": "جارٍ استعادة سجلاتك…",
  "A fresh start removed this transaction.": "حُذفت هذه الحركة عند البدء من جديد.",
  "Review backup before replacing records": "مراجعة النسخة قبل استبدال السجلات",
  "Replace workspace with this backup": "استبدال مساحة العمل بهذه النسخة",
  "Cancel restore": "إلغاء الاستعادة",
  "Import into account": "الاستيراد إلى الحساب",
  "Back up": "النسخ الاحتياطي",
  "The file is not locked. Keep it somewhere private.":
    "الملف غير محمي بكلمة مرور. احفظه في مكان خاص.",
  "Your records, settings and attachments in one file. Export it now and then, and before a big change.":
    "سجلاتك وإعداداتك ومرفقاتك في ملف واحد. صدّره من حين إلى آخر وقبل أي تغيير كبير.",
  Restore: "الاستعادة",
  "Choose backup file": "اختيار ملف نسخة احتياطية",
  "You see what changes before anything is replaced.": "ترى ما سيتغير قبل استبدال أي شيء.",
  "Import CSV": "استيراد CSV",
  "Choose CSV file": "اختيار ملف CSV",
  "Paste the text instead": "لصق النص بدلاً من ذلك",
  "Check and import": "التحقق والاستيراد",
  "Leave them out": "استبعادها",
  "Import all rows": "استيراد كل الصفوف",
  "This is from the day of your new start or before, so your balance may already include it.":
    "هذه الحركة من يوم بدايتك الجديدة أو قبله، فقد يكون رصيدك شاملاً لها.",
  "This milestone was paid before your new start, so it stays.":
    "دُفعت هذه المرحلة قبل بدايتك الجديدة، لذلك تبقى.",
  "Add an account first. The records go into it.": "أضف حساباً أولاً لتُحفظ السجلات فيه.",
  "There is no text in this file. Choose a CSV file.": "لا يوجد نص في هذا الملف. اختر ملف CSV.",
  "The file needs the columns date, type and amount, and can have category, name, note and time. Write dates as YYYY-MM-DD. Rows you already have are skipped, and nothing is saved until every row is checked.":
    "يحتاج الملف إلى الأعمدة date,type,amount، ويمكن أن يضم category,name,note,time. اكتب التواريخ بصيغة YYYY-MM-DD. تُتجاوز الصفوف الموجودة لديك، ولا يُحفظ شيء قبل التحقق من كل صف.",
  Schedules: "الجداول",
  "Every record you have now is also in this backup.":
    "كل سجل لديك الآن موجود أيضاً في هذه النسخة.",
  "How many you have now, and how many after restoring:": "عدد ما لديك الآن وعدده بعد الاستعادة:",
  "Changes made since the backup are lost too. Export a backup first if you may want them.":
    "تضيع أيضاً التغييرات التي أُجريت بعد هذه النسخة. صدّر نسخة احتياطية أولاً إن كنت قد تحتاج إليها.",
  "CSV data": "بيانات CSV",
  "Report period": "فترة التقرير",
  "Report direction": "اتجاه التقرير",
  "Group by": "التجميع حسب",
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
  Notifications: "الإشعارات",
  "Enable notifications": "تفعيل الإشعارات",
  "Send test notification": "إرسال إشعار تجريبي",
  "Mobile app feature": "ميزة تطبيق الهاتف",
  "Reset demo data": "إعادة بيانات التجربة",
  "Personal account": "الحساب الشخصي",
  "Demo workspace": "مساحة تجريبية",
  "Leave demo": "مغادرة التجربة",
  "Sign out": "تسجيل الخروج",
  "Signing out…": "جارٍ تسجيل الخروج…",
  "URL example: com.wacns.financialadvisor://capture?amount=4.250&currency=BHD&name=Coffee":
    "مثال على الرابط: \u2066com.wacns.financialadvisor://capture?amount=4.250&currency=BHD&name=Coffee\u2069",
  "Category color": "لون التصنيف",
  "Category icon": "رمز التصنيف",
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
  INCOME: "الدخل",
  SPENDING: "الإنفاق",
  "NET THIS MONTH": "صافي الشهر",
  "More actions": "إجراءات أخرى",
  Demo: "تجريبي",
  "More pages": "صفحات أخرى",
  "Something went wrong. Nothing was saved.": "حدث خطأ ما. لم يُحفظ شيء.",
  "Picked up where you left off.": "تابع من حيث توقفت.",
  "Start over": "البدء من جديد",
  "More details": "المزيد من التفاصيل",
  "Start with an account": "ابدأ بحساب",
  "Add your bank account, card or cash. Then every payment you record shows up here.":
    "أضف حسابك البنكي أو بطاقتك أو نقدك، ثم تظهر هنا كل دفعة تسجلها.",
  "Total balance": "الرصيد الإجمالي",
  "Money in": "الداخل",
  "Money out": "الخارج",
  "Plan a bill or your salary, and see here what is due next.":
    "أضف موعد فاتورة أو راتبك لترى هنا ما يستحق قريباً.",
  "This month": "هذا الشهر",
  "Left after spending": "المتبقي بعد الإنفاق",
  "Left in budgets": "المتبقي في الميزانيات",
  "All budgets are on track.": "جميع الميزانيات ضمن الحد.",
  "Still to pay": "المتبقي للدفع",
  "Bills due this month": "فواتير مستحقة هذا الشهر",
  "Change limit": "تغيير الحد",
  "View all transactions": "عرض كل الحركات",
  "Nothing recorded this month yet.": "لا توجد حركات مسجلة هذا الشهر بعد.",
  "View all accounts": "عرض كل الحسابات",
  "Cash and bank": "النقد والبنك",
  Cards: "البطاقات",
  "Savings and investments": "الادخار والاستثمار",
  Loans: "القروض",
  "No accounts yet": "لا توجد حسابات بعد",
  "Add your bank account, card or cash to start tracking your money.":
    "أضف حسابك البنكي أو بطاقتك أو نقدك لتبدأ بمتابعة أموالك.",
  Default: "الافتراضي",
  "Not in total": "غير محسوب في الإجمالي",
  "Credit used": "المستخدم من الحد",
  "Credit left": "المتبقي من الحد",
  "Term completed": "المنقضي من المدة",
  "Loan repaid": "المسدد من القرض",
  "Yearly interest rate": "نسبة الفائدة السنوية",
  "Estimated yearly interest": "الفائدة السنوية المقدرة",
  "Cost basis": "تكلفة الشراء",
  Gain: "الربح",
  Matures: "تاريخ الاستحقاق",
  "Days left": "الأيام المتبقية",
  "Estimated at maturity": "المقدر عند الاستحقاق",
  "Original loan": "أصل القرض",
  "Payments left (estimate)": "الدفعات المتبقية (تقدير)",
  "Reward points": "نقاط المكافآت",
  "Points per unit spent": "النقاط لكل وحدة إنفاق",
  "Latest transactions": "أحدث الحركات",
  "All dates": "كل التواريخ",
  "More filters": "المزيد من عوامل التصفية",
  "Try another word, or clear the filters.": "جرّب كلمة أخرى أو امسح عوامل التصفية.",
  "This looks only at the month above. It may be in another one.":
    "يشمل البحث الشهر المعروض أعلاه فقط. قد تكون الحركة في شهر آخر.",
  "Record what you spend and earn, and your balances follow.":
    "سجّل ما تنفقه وما تكسبه، وتتحدث أرصدتك تلقائياً.",
  "Over the limit": "تجاوزت الحد",
  "Near the limit": "قريبة من الحد",
  "On track": "ضمن الحد",
  "No budgets yet": "لا توجد ميزانيات بعد",
  "Set a monthly limit for a category, such as food, and see what is left at a glance.":
    "حدد مبلغاً شهرياً لفئة مثل الطعام، واعرف المتبقي بنظرة واحدة.",
  "Over all budgets": "تجاوز كل الميزانيات",
  Spent: "المصروف",
  Budgeted: "المخصص",
  "Over this budget": "تجاوز هذه الميزانية",
  "Left in this budget": "المتبقي في هذه الميزانية",
  Limit: "الحد",
  Repeats: "التكرار",
  "Per day until then": "في اليوم حتى ذلك الحين",
  "No goals yet": "لا توجد أهداف بعد",
  "Saved in total": "إجمالي المدخر",
  Reached: "مكتملة",
  "Still to save": "المتبقي للادخار",
  "Save as template": "حفظ كقالب",
  "Search pages": "البحث في الصفحات",
  "No page has that name.": "لا توجد صفحة بهذا الاسم.",
  Close: "إغلاق",
  "Hold for more actions": "اضغط مطولاً لإجراءات أخرى",
  "More for": "المزيد لـ",
  "Bills and income": "الفواتير والدخل",
  Plan: "التخطيط",
  Money: "الأموال",
  "Add quickly": "إضافة سريعة",
  Organize: "التنظيم",
  "Projects and belongings": "المشاريع والممتلكات",
  App: "التطبيق",
  "Plan a bill": "إضافة موعد فاتورة",
  "Enter a number, such as 12.500.": "أدخل رقماً، مثل 12.500.",
  "Choose a date": "اختر تاريخاً",
  Clear: "مسح",
  Done: "تم",
  "Leave the description empty to use the category's name.":
    "اترك الوصف فارغاً لاستخدام اسم التصنيف.",
  "This could not be undone because the records have changed since.":
    "تعذر التراجع لأن السجلات تغيرت منذ ذلك الحين.",
  Filters: "عوامل التصفية",
  "Payee or payer": "الجهة",
  Tag: "الوسم",
  "Check the year. It should have four digits, such as 2026.":
    "تحقق من السنة. يجب أن تكون من أربعة أرقام، مثل 2026.",
  "Skip to the page": "انتقل إلى الصفحة",
  Undo: "تراجع",
  "All your changes are saved.": "تم حفظ كل تغييراتك.",
  "Your last changes are not saved:": "لم تُحفظ آخر تغييراتك:",
  "Not on the server yet. Your changes are kept on this device and sent when there is a connection.":
    "لم تصل إلى الخادم بعد. تغييراتك محفوظة على هذا الجهاز وستُرسل عند توفر الاتصال.",
  "Not on the server yet. Keep the app open: your changes are sent when there is a connection.":
    "لم تصل إلى الخادم بعد. أبقِ التطبيق مفتوحاً: ستُرسل تغييراتك عند توفر الاتصال.",
  "The app closed before this was saved. Enter it again:":
    "أُغلق التطبيق قبل حفظ ما يلي. أدخله مرة أخرى:",
  "Your workspace changed on another device, so this was not saved:":
    "تغيرت مساحة عملك على جهاز آخر، لذلك لم يُحفظ ما يلي:",
  "Signing out now loses what is not saved yet:": "تسجيل الخروج الآن يفقدك ما لم يُحفظ بعد:",
  "Not known yet whether this was saved. Wait for a connection before you enter it again:":
    "لم يُعرف بعد إن كان ما يلي قد حُفظ. انتظر عودة الاتصال قبل إدخاله مرة أخرى:",
  "Imported records": "السجلات المستوردة",
  "Restored workspace": "مساحة العمل المستعادة",
  "A change": "تغيير",
  "Some changes are not saved yet. Close again to leave without them.":
    "بعض التغييرات لم تُحفظ بعد. أغلق مرة أخرى للخروج من دونها.",
  "You were signed out before your last changes were saved. Sign in again to save them.":
    "سُجّل خروجك قبل حفظ آخر تغييراتك. سجّل الدخول مرة أخرى لحفظها.",
  "Another account was opened before the last changes of the one before it were saved.":
    "فُتح حساب آخر قبل حفظ آخر تغييرات الحساب السابق.",
  "Restored.": "تمت الاستعادة.",
  "Sign out anyway": "تسجيل الخروج على أي حال",
  "Your saved workspace could not be found. Sign in again.":
    "تعذر العثور على مساحة عملك المحفوظة. سجّل الدخول مرة أخرى.",
  "Your session has ended. Sign in again.": "انتهت جلستك. سجّل الدخول مرة أخرى.",
  Dismiss: "إغلاق",
  "Not synced yet": "لم تتم المزامنة بعد",
  Next: "التالي",
  Previous: "السابق",
  "Edit template": "تعديل القالب",
  "Photo of the receipt": "صورة الإيصال",
};
Object.assign(ar, {
  "Currency: ": "العملة: ",
  "Recorded this month": "المسجل في هذه الدورة",
  "No transactions match this view.": "لا توجد حركات تطابق هذا العرض.",
  "No warranties match this view.": "لا توجد ضمانات تطابق هذا العرض.",
  "Only unused categories without subcategories can be deleted.":
    "يمكن حذف التصنيفات غير المستخدمة التي لا تحتوي على تصنيفات فرعية فقط.",
  "Account currencies and historical amounts stay unchanged. Reports use your saved manual exchange rates.":
    "تبقى عملات الحسابات والمبالغ التاريخية كما هي. تستخدم التقارير أسعار الصرف اليدوية المحفوظة.",
  "Illustrative defaults are not live quotes. Enter your own rates; changing rates changes converted reports, never account balances.":
    "الأسعار الافتراضية توضيحية وليست أسعار السوق الحالية. أدخل أسعارك؛ يؤثر تغييرها على التقارير المحولة دون أرصدة الحسابات.",
  "Changing the balance creates one visible adjustment. Currency cannot change after transactions exist.":
    "ينشئ تعديل الرصيد حركة تسوية ظاهرة. لا يمكن تغيير العملة بعد وجود حركات.",
  "The difference is recorded once as an adjustment. A negative value represents debt.":
    "يسجل الفرق مرة واحدة كتسوية. القيمة السالبة تمثل ديناً.",
  "Your balances are updated to match. For a transfer between currencies, enter the amount that arrived.":
    "تُحدَّث أرصدتك تلقائياً. وللتحويل بين عملتين أدخل المبلغ الذي وصل.",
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
  Reminders: "التذكيرات",
  "How often": "التكرار",
  "Time in Bahrain": "الوقت في البحرين",
  "Payments due": "الدفعات المستحقة",
  "Salary due": "الراتب المستحق",
  "Money tips": "نصائح مالية",
  "Schedule installment": "جدولة قسط",
  "Principal transfer amount": "مبلغ أصل القسط",
  "Interest and fees (separate expense)": "الفوائد والرسوم (مصروف مستقل)",
  "Tenure in months (optional)": "المدة بالأشهر (اختياري)",
  "Original loan amount (optional)": "مبلغ القرض الأصلي (اختياري)",
  "Monthly loan installment (optional)": "قسط القرض الشهري (اختياري)",
  "Recording pays principal into the loan account and records interest as a separate expense. No real money is sent.":
    "يسجل الأصل كتحويل إلى حساب القرض والفائدة كمصروف مستقل. لا ترسل أموال حقيقية.",
});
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
  const row = value.match(/^Row (\d+): (.+)$/s);
  if (row) return `الصف ${row[1]}: ${translate(String(row[2]), language)}`;
  if (value.startsWith("My workspace / "))
    return `مساحة عملي / ${translate(value.slice(15), language)}`;
  const week = value.match(/^Week (\d+) allocation \(optional\)$/);
  if (week) return `تخصيص الأسبوع ${week[1]} (اختياري)`;
  const rate = value.match(/^BHD per 1 ([A-Z]{3})$/);
  if (rate) return `دينار بحريني لكل 1 ${rate[1]}`;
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
  /** light, dark, or system to follow the device. */
  theme: string;
  motion: boolean;
  t: Translate;
  setPreferences: Dispatch<SetStateAction<AppearancePreferences>>;
};
const Context = createContext<Appearance>({
  colors: lightColors,
  language: "en",
  theme: "system",
  motion: true,
  t: <T,>(value: T) => value,
  setPreferences: () => {},
});
export function useAppearance(): Appearance {
  return useContext(Context);
}
export function AppearanceProvider({
  language = "en",
  theme,
  children,
}: {
  /** The language and the theme until a workspace sets its own. */
  language?: string;
  theme?: string;
  children?: ReactNode;
}) {
  const [preferences, setPreferences] = useState<AppearancePreferences>({ language, theme }),
    system = useColorScheme();
  const dark =
    preferences.theme === "dark" ||
    (preferences.theme === "system" && system === "dark");
  const value = useMemo(
    (): Appearance => ({
      colors: dark ? darkColors : lightColors,
      language: preferences.language || "en",
      theme: preferences.theme || "system",
      motion: preferences.motion !== false,
      t: <T,>(value: T) => translate(value, preferences.language),
      setPreferences,
    }),
    [dark, preferences.language, preferences.theme, preferences.motion],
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

import { displayLanguage } from "./locale.ts";

/** The Arabic for each count, by the CLDR plural categories. A form left out uses `many`. */
type Counted = Partial<Record<PluralForm, string>> & { many: string };
type PluralForm = "zero" | "one" | "two" | "few" | "many" | "other";

const everyDay: Counted = {
  one: "كل يوم",
  two: "كل يومين",
  few: "كل {count} أيام",
  many: "كل {count} يوماً",
  other: "كل {count} يوم",
};
const everyWeek: Counted = {
  one: "كل أسبوع",
  two: "كل أسبوعين",
  few: "كل {count} أسابيع",
  many: "كل {count} أسبوعاً",
  other: "كل {count} أسبوع",
};
const everyMonth: Counted = {
  one: "كل شهر",
  two: "كل شهرين",
  few: "كل {count} أشهر",
  many: "كل {count} شهراً",
  other: "كل {count} شهر",
};
const everyYear: Counted = {
  one: "كل سنة",
  two: "كل سنتين",
  few: "كل {count} سنوات",
  many: "كل {count} سنة",
};
/**
 * Whole sentences with a value inside, by their English. Writing each one out in Arabic keeps its
 * words in the right order, and {count} chooses the form of the noun. Texts without a value inside
 * are in the dictionary in appearance.tsx, apart from the few that are written into a form.
 */
export const sentences = {
  // Rows and lists
  "Pin {name}": "تثبيت {name}",
  "Unpin {name}": "إلغاء تثبيت {name}",
  "Edit {name}": "تعديل {name}",
  "Copy {name}": "نسخ {name}",
  "Template {name}": "حفظ {name} كقالب",
  "Delete {name}": "حذف {name}",
  "Rename {name}": "إعادة تسمية {name}",
  "Update {name} progress": "تحديث تقدم {name}",
  "Pause {name}": "إيقاف {name} مؤقتاً",
  "Resume {name}": "استئناف {name}",
  "Archive {name}": "أرشفة {name}",
  "Reopen {name}": "إعادة فتح {name}",
  "Receipt for {name}": "إيصال {name}",
  "{count} transactions": {
    one: "حركة واحدة",
    two: "حركتان",
    few: "{count} حركات",
    many: "{count} حركة",
  },
  "{count} transactions · {currency}": {
    one: "حركة واحدة · {currency}",
    two: "حركتان · {currency}",
    few: "{count} حركات · {currency}",
    many: "{count} حركة · {currency}",
  },
  "{count} recorded transactions": {
    one: "حركة مسجلة واحدة",
    two: "حركتان مسجلتان",
    few: "{count} حركات مسجلة",
    many: "{count} حركة مسجلة",
  },
  "{count} linked transactions": {
    one: "حركة مرتبطة واحدة",
    two: "حركتان مرتبطتان",
    few: "{count} حركات مرتبطة",
    many: "{count} حركة مرتبطة",
  },
  "{count} reward points": {
    one: "نقطة مكافأة واحدة",
    two: "نقطتا مكافأة",
    few: "{count} نقاط مكافأة",
    many: "{count} نقطة مكافأة",
  },
  // Nothing but a number, so a mark tells the page that it is Arabic.
  "{percent}%": "\u200f{percent}٪",
  "{label} · none selected means all accounts":
    "{label} · عدم الاختيار يعني كل الحسابات",

  // Overview and reports
  "Net this month: {amount}": "صافي الشهر: {amount}",
  "Budget remaining: {amount}": "المتبقي من الميزانية: {amount}",
  "{percent}% less spending than the previous month.":
    "إنفاق أقل بنسبة {percent}٪ من الشهر السابق.",
  "{percent}% more spending than the previous month.":
    "إنفاق أكثر بنسبة {percent}٪ من الشهر السابق.",
  "{percent}% less than the previous month": "أقل بنسبة {percent}٪ من الشهر السابق",
  "{percent}% more than the previous month": "أكثر بنسبة {percent}٪ من الشهر السابق",
  "{amount} in next scheduled payments this month":
    "{amount} للدفعات المجدولة القادمة هذا الشهر",
  "{count} category is over budget.": "تجاوز تصنيف واحد ميزانيته.",
  "{count} categories are over budget.": {
    two: "تجاوز تصنيفان ميزانيتهما.",
    few: "تجاوزت {count} تصنيفات ميزانياتها.",
    many: "تجاوز {count} تصنيفاً ميزانياتها.",
    other: "تجاوز {count} تصنيف ميزانياتها.",
  },
  "In {income} · Out {expenses}": "الدخل {income} · المصروفات {expenses}",
  "Income {income} · Expenses {expenses} · Net {net}":
    "الدخل {income} · المصروفات {expenses} · الصافي {net}",
  "{range} (end exclusive)": "{range} (لا يشمل يوم النهاية)",
  "Reporting currency: {currency}": "عملة التقارير: {currency}",
  "Reporting cycle starts on day {day}": "تبدأ دورة التقارير في اليوم {day}",

  // Accounts
  "{rate} reward points per currency unit · {points} earned points":
    "{rate} نقطة مكافأة لكل وحدة عملة · النقاط المكتسبة: {points}",
  "APR: {rate}% · Estimated annual interest: {amount}":
    "معدل الفائدة السنوي: {rate}٪ · الفائدة السنوية المقدرة: {amount}",
  "Credit utilization: {percent}% of {amount}":
    "المستخدم من حد الائتمان: {percent}٪ من {amount}",
  "Cost basis: {cost} · Gain: {gain}": "تكلفة الاستثمار: {cost} · الربح: {gain}",
  "Maturity: {date} · {count} days": {
    one: "الاستحقاق: {date} · يوم واحد",
    two: "الاستحقاق: {date} · يومان",
    few: "الاستحقاق: {date} · {count} أيام",
    many: "الاستحقاق: {date} · {count} يوماً",
    other: "الاستحقاق: {date} · {count} يوم",
  },
  "Term completed: {percent}% · Estimated maturity: {amount}":
    "المنقضي من المدة: {percent}٪ · المبلغ المقدر عند الاستحقاق: {amount}",
  "Original loan: {amount} · {count} estimated payments remaining": {
    one: "القرض الأصلي: {amount} · المتبقي تقريباً: دفعة واحدة",
    two: "القرض الأصلي: {amount} · المتبقي تقريباً: دفعتان",
    few: "القرض الأصلي: {amount} · المتبقي تقريباً: {count} دفعات",
    many: "القرض الأصلي: {amount} · المتبقي تقريباً: {count} دفعة",
  },
  "Choose Search all dates to search outside the selected reporting month. Amount limits use {currency}.":
    "اختر «البحث في كل التواريخ» للبحث خارج شهر التقرير المحدد. حدود المبلغ بعملة {currency}.",

  // Budgets, goals, debts and projects
  "{count} days left · {amount} per day available": {
    zero: "لم يتبق أي يوم · المتاح يومياً {amount}",
    one: "بقي يوم واحد · المتاح يومياً {amount}",
    two: "بقي يومان · المتاح يومياً {amount}",
    few: "بقيت {count} أيام · المتاح يومياً {amount}",
    many: "بقي {count} يوماً · المتاح يومياً {amount}",
    other: "بقي {count} يوم · المتاح يومياً {amount}",
  },
  "{amount} remaining · {percent}% used":
    "المتبقي {amount} · المستخدم {percent}٪",
  "of {amount} · {percent}%": "من {amount} · {percent}٪",
  "Progress: {name}": "التقدم: {name}",
  "outstanding · {amount} planned monthly":
    "الأصل المتبقي · الدفعة الشهرية المخططة {amount}",
  "{name}: {amount} principal · {date}": "{name}: {amount} من الأصل · {date}",
  "of {budget} · {amount} remaining": "من {budget} · المتبقي {amount}",
  "Target: {date}": "الموعد المستهدف: {date}",
  "Contracted: {contracted} · Paid: {paid}":
    "قيمة العقود: {contracted} · المدفوع: {paid}",
  "Contract balance: {owed} · Forecast: {forecast}":
    "المتبقي من العقود: {owed} · المتوقع: {forecast}",
  "Contingency: {reserve} · Unallocated: {unallocated}":
    "الاحتياطي: {reserve} · غير الموزع: {unallocated}",
  "Original {original} · Current {current}":
    "القيمة الأصلية {original} · الحالية {current}",
  "Daily room: {amount}": "المتاح يومياً: {amount}",
  "Week {number} · {date}": "الأسبوع {number} · {date}",
  "Included: {included} · Excluded: {excluded}":
    "المشمول: {included} · المستثنى: {excluded}",
  "{amount} left": "المتبقي {amount}",
  "Over by {amount}": "تجاوز بمقدار {amount}",
  "Cash: {amount} left of {limit}": "نقداً: المتبقي {amount} من {limit}",
  "Cash: over by {amount} (limit {limit})":
    "نقداً: تجاوز بمقدار {amount} (الحد {limit})",
  "Credit card: {amount} left of {limit}":
    "بطاقة الائتمان: المتبقي {amount} من {limit}",
  "Credit card: over by {amount} (limit {limit})":
    "بطاقة الائتمان: تجاوز بمقدار {amount} (الحد {limit})",
  "Spent in cash: {cash} · On the credit card: {card}":
    "المنفق نقداً: {cash} · ببطاقة الائتمان: {card}",
  "Add spending for {name}": "إضافة إنفاق: {name}",
  "{amount} of this budget is free. Choose the person's name as the category when you record their spending. A credit card account uses the card amount; every other account uses the cash amount.":
    "المتاح من هذه الميزانية {amount}. اختر اسم الشخص كتصنيف عند تسجيل إنفاقه. يُخصم الإنفاق من حساب بطاقة الائتمان من مبلغ البطاقة، ومن أي حساب آخر من المبلغ النقدي.",
  "Only {amount} of this budget is free. Raise its total limit first, under Edit cycle budget.":
    "المتاح من هذه الميزانية {amount} فقط. ارفع حدها الإجمالي أولاً من «تعديل ميزانية الدورة».",
  "This budget leaves out {category}. Remove it from the excluded categories first.":
    "هذه الميزانية تستثني {category}. أزله من التصنيفات المستثناة أولاً.",
  "{name} already covers {category}. Edit that sub-budget instead.":
    "{name} تشمل {category} بالفعل. عدّل تلك الميزانية الفرعية بدلاً من ذلك.",
  "Allocated: {amount}": "الموزع: {amount}",
  "Covered recorded spending: {amount}": "الإنفاق المسجل المشمول: {amount}",
  "Unallocated budget: {amount}": "الميزانية غير الموزعة: {amount}",
  "Leave all weekly fields empty to distribute evenly. Week 4 includes the remaining days. Category paths: {paths}. Sub-budgets must fit their parent and cannot overlap categories.":
    "اترك كل حقول الأسابيع فارغة للتوزيع بالتساوي. يشمل الأسبوع 4 الأيام المتبقية. اكتب التصنيفات بهذه الأسماء: {paths}. يجب ألا تتجاوز الميزانيات الفرعية الميزانية الرئيسية وألا تتداخل تصنيفاتها.",

  // Schedules, subscriptions and installments
  "{date}, {count} payment": "{date}، دفعة واحدة",
  "{date}, {count} payments": {
    two: "{date}، دفعتان",
    few: "{date}، {count} دفعات",
    many: "{date}، {count} دفعة",
  },
  "Next due: {date}": "الاستحقاق القادم: {date}",
  "Every {count} daily": everyDay,
  "Every {count} weekly": everyWeek,
  "Every {count} monthly": everyMonth,
  "Every {count} yearly": everyYear,
  "every {count} daily": everyDay,
  "every {count} weekly": everyWeek,
  "every {count} monthly": everyMonth,
  "every {count} yearly": everyYear,
  "{repeat} · {amount} / month equivalent": "{repeat} · ما يعادل {amount} شهرياً",
  "{number} / {count} paid · {paid} paid · {remaining} remaining": {
    one: "سُددت {number} من دفعة واحدة · المدفوع {paid} · المتبقي {remaining}",
    two: "سُددت {number} من دفعتين · المدفوع {paid} · المتبقي {remaining}",
    few: "سُددت {number} من {count} دفعات · المدفوع {paid} · المتبقي {remaining}",
    many: "سُددت {number} من {count} دفعة · المدفوع {paid} · المتبقي {remaining}",
  },
  "Overdue: {date} · {amount}": "متأخر: {date} · {amount}",
  "Next payment: {date} · {amount}": "الدفعة القادمة: {date} · {amount}",
  "Trial ends: {date}": "تنتهي الفترة التجريبية: {date}",
  "Record {name}": "تسجيل دفعة {name}",
  "Occurrence {number}, due {date}. Mark paid only updates this tracker, without changing balances or creating an expense. Use it for payments already recorded elsewhere.":
    "الدفعة رقم {number}، تستحق في {date}. التحديد كمدفوع يحدّث هذا المتتبع فقط دون تغيير الأرصدة أو إنشاء مصروف. استخدمه للدفعات المسجلة في مكان آخر.",
  "Paid: {amount}": "المدفوع: {amount}",
  "Received: {amount}": "المستلم: {amount}",
  "Serial: {serial}": "الرقم التسلسلي: {serial}",

  // Currency tools
  "{source} · Quote date {date}": "{source} · تاريخ السعر {date}",
  "Quote date: {date}": "تاريخ السعر: {date}",
  // An equation keeps its direction from left to right.
  "1 {code} = {rate} BHD": "\u2066١ {code} = {rate} BHD\u2069",
  "{date} · {source} · 1 USD = {rate} BHD":
    "{date} · {source} · \u2066١ USD = {rate} BHD\u2069",

  // Capture and assistant
  "Review entry {number}": "مراجعة الإدخال {number}",
  "Add a {currency} account before reviewing this entry.":
    "أضف حساباً بعملة {currency} قبل مراجعة هذا الإدخال.",
  "Local insights use your saved records for {month} without sending them to an AI provider. Ask about spending, income, balances, categories, subscriptions or installments.":
    "تستخدم التحليلات المحلية سجلاتك المحفوظة لشهر {month} دون إرسالها إلى أي مزود ذكاء اصطناعي. اسأل عن الإنفاق أو الدخل أو الرصيد أو التصنيفات أو الاشتراكات أو الأقساط.",
  "{count} active subscriptions cost about {amount} per month after annualizing their billing intervals. Paused and cancelled plans are excluded.":
    {
      zero: "ليس لديك اشتراكات نشطة، والتكلفة الشهرية {amount}. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
      one: "لديك اشتراك نشط واحد يكلف نحو {amount} شهرياً بعد توزيع التكلفة على السنة. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
      two: "لديك اشتراكان نشطان يكلفان نحو {amount} شهرياً بعد توزيع التكلفة على السنة. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
      few: "لديك {count} اشتراكات نشطة تكلف نحو {amount} شهرياً بعد توزيع التكلفة على السنة. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
      many: "لديك {count} اشتراكاً نشطاً تكلف نحو {amount} شهرياً بعد توزيع التكلفة على السنة. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
      other: "لديك {count} اشتراك نشط تكلف نحو {amount} شهرياً بعد توزيع التكلفة على السنة. لا تُحتسب الاشتراكات المتوقفة والملغاة.",
    },
  "Active installment trackers have {amount} scheduled principal remaining. Amounts marked paid without a transaction update the tracker without creating spending.":
    "المتبقي في خطط الأقساط النشطة {amount}. المبالغ المحددة كمدفوعة دون حركة تحدّث المتتبع دون تسجيل إنفاق.",
  "Your included tracked accounts total {amount}. This uses saved account balances and exchange rates; excluded accounts are left out.":
    "إجمالي حساباتك المشمولة {amount}. يعتمد هذا على أرصدة الحسابات وأسعار الصرف المحفوظة، ولا يشمل الحسابات المستثناة.",
  "Recorded income for {month} is {income}, spending is {expenses}, and net cash flow is {net}. Transfers and balance adjustments are excluded.":
    "الدخل المسجل لشهر {month} هو {income}، والإنفاق {expenses}، وصافي التدفق النقدي {net}. لا تُحتسب التحويلات وتسويات الأرصدة.",
  "Your largest spending category in {month} is {category}: {amount} out of {expenses} recorded spending.":
    "أكبر تصنيف إنفاق لديك في شهر {month} هو {category}: {amount} من أصل {expenses} من الإنفاق المسجل.",
  "There are no expenses to categorize for {month}.":
    "لا توجد مصروفات لتصنيفها في شهر {month}.",
  "You recorded {expenses} in expenses for {month}. Net cash flow is {net}. Use Insights to choose more accounts, dates and groupings.":
    "سجلت مصروفات بقيمة {expenses} لشهر {month}. صافي التدفق النقدي {net}. استخدم «التحليلات» لاختيار حسابات وتواريخ وتجميعات أخرى.",
  "For {month}, recorded income is {income}, expenses are {expenses}, and net cash flow is {net}. Ask about spending, income, balances, categories, subscriptions or installments.":
    "لشهر {month}: الدخل المسجل {income}، والمصروفات {expenses}، وصافي التدفق النقدي {net}. اسأل عن الإنفاق أو الدخل أو الرصيد أو التصنيفات أو الاشتراكات أو الأقساط.",
  "Prepaid AI credits: {credits}": "رصيد الذكاء الاصطناعي المدفوع مسبقاً: {credits}",
  "Each successfully completed question costs {credits} credits (price {version}). Credits are reserved before processing; failed requests are refunded when possible. Check recent requests if a response is interrupted.":
    "تكلفة كل سؤال مكتمل من الرصيد: {credits} (السعر {version}). يُحجز الرصيد قبل المعالجة، وتُعاد قيمة الطلبات الفاشلة عند الإمكان. راجع الطلبات الأخيرة إذا انقطعت الإجابة.",
  "{status} · {credits} credits · {id}": "{status} · الرصيد: {credits} · {id}",

  // Shared accounts
  "Shared amount ({currency})": "المبلغ المشترك ({currency})",
  "Change access: {name}": "تغيير الصلاحية: {name}",
  "Remove {name}": "إزالة {name}",
  "{role} access · Expires {date}. Keep this code private. Revoking it prevents further use.":
    "الصلاحية: {role} · تنتهي في {date}. احتفظ بهذا الرمز لنفسك. إلغاؤه يمنع استخدامه بعد ذلك.",

  // Data, updates and problems
  "{added} records imported; {skipped} duplicates skipped.":
    "السجلات المستوردة: {added}، والمكررة التي تم تخطيها: {skipped}.",
  "Version {version}": "الإصدار {version}",
  "Unable to load your workspace: {problem}": "تعذر تحميل مساحة عملك: {problem}",

  "Enter a name between 1 and {limit} characters.":
    "أدخل اسماً لا يزيد طوله على {limit} حرفاً.",
  "Missing exchange quote: {code}": "سعر الصرف غير متوفر: {code}",
  "The service is unavailable (HTTP {status}). Try again later.":
    "الخدمة غير متاحة (HTTP {status}). حاول مرة أخرى لاحقاً.",
  "For security purposes, you can only request this after {count} seconds.": {
    one: "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ثانية واحدة.",
    two: "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد ثانيتين.",
    few: "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد {count} ثوانٍ.",
    many: "لحماية حسابك، يمكنك المحاولة مرة أخرى بعد {count} ثانية.",
  },
  "Speech capture failed ({problem}). Use text entry if permission is unavailable.":
    "تعذر التقاط الكلام ({problem}). استخدم الإدخال النصي إذا لم يتوفر الإذن.",

  // Written into a record or a form, or shown by the device and not by a page
  "Repayment · {name}": "سداد · {name}",
  "Interest · {name}": "فائدة · {name}",
  "{name} installment": "قسط {name}",
  "Imported entry": "إدخال مستورد",
  "Account transfer": "تحويل بين الحسابات",
  "Manama, Bahrain": "المنامة، البحرين",
  "Review captured transaction": "راجع الحركة الملتقطة",
  "Captured expense": "مصروف ملتقط",
  "Reset demo?": "إعادة بيانات التجربة؟",
  "Restore the sample workspace and remove your demo changes.":
    "استعادة مساحة العمل التجريبية وحذف تغييراتك.",
  "Reset all demo changes and restore the sample workspace?":
    "هل تريد حذف كل تغييرات التجربة واستعادة مساحة العمل التجريبية؟",
  Cancel: "إلغاء",
  Reset: "إعادة",
} satisfies Record<string, string | Counted>;

/** The categories every workspace starts with. A category someone added is shown as they typed it. */
const categoryNames: Record<string, string> = {
  Shopping: "التسوق",
  "Food & drink": "الطعام والشراب",
  Transport: "المواصلات",
  Home: "المنزل",
  Health: "الصحة",
  Entertainment: "الترفيه",
  Utilities: "فواتير الخدمات",
  "Debts & loans": "الديون والقروض",
  Income: "الدخل",
  Other: "أخرى",
  Transfer: "تحويل",
  Adjustment: "تسوية",
};

type Sentences = typeof sentences;
/** The names of the values in a sentence, from the {name} parts of its English. */
type ValueNames<Text extends string> =
  Text extends `${string}{${infer Name}}${infer Rest}` ? Name | ValueNames<Rest> : never;
/** Text, a number, or a number with a fixed count of decimals. */
type SentenceValue = string | number | { number: number; decimals: number };

const inArabic = () => displayLanguage() === "ar";
/** Keeps a name or value in its own direction, so it cannot reorder the Arabic around it. */
const isolate = (text: string) => `\u2068${text}\u2069`;
/** A number with a fixed count of decimals, for `say`. */
export const fixed = (number: number, decimals: number) => ({ number, decimals });

/** Which Arabic form a count takes, without Intl.PluralRules, which not every phone has. */
export function arabicForm(count: number): PluralForm {
  const lastTwo = Math.abs(count) % 100;
  if (!Number.isInteger(count)) return "other";
  if (count === 0) return "zero";
  if (count === 1) return "one";
  if (count === 2) return "two";
  if (lastTwo >= 3 && lastTwo <= 10) return "few";
  return lastTwo >= 11 ? "many" : "other";
}
function valueText(value: SentenceValue): string {
  if (typeof value === "string") return inArabic() && value ? isolate(value) : value;
  const { number, decimals } =
    typeof value === "number" ? { number: value, decimals: undefined } : value;
  if (!inArabic())
    return decimals === undefined ? String(number) : number.toFixed(decimals);
  return number.toLocaleString("ar-BH", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals ?? 3,
  });
}
/**
 * A sentence in the language on screen, with its values filled in. The English is the text itself,
 * so it reads exactly as written here.
 */
export function say<Text extends keyof Sentences>(
  text: Text,
  ...values: [ValueNames<Text>] extends [never]
    ? []
    : [Record<ValueNames<Text>, SentenceValue>]
): string {
  const given = new Map(Object.entries<SentenceValue>(values[0] ?? {})),
    arabic: string | Counted = sentences[text],
    count = given.get("count");
  let template: string = text;
  if (inArabic())
    template =
      typeof arabic === "string"
        ? arabic
        : (arabic[arabicForm(typeof count === "number" ? count : NaN)] ?? arabic.many);
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    valueText(given.get(name) ?? ""),
  );
}
/** A name someone typed. In Arabic it is marked, so it is never taken for a text of the app. */
export const asTyped = (name: string) => (inArabic() && name ? isolate(name) : name);
/** A category as shown: the ones every workspace has are translated, added ones stay as typed. */
export function categoryName(path: string): string {
  if (!inArabic()) return path;
  const [first = "", ...rest] = path.split(" / ");
  return [categoryNames[first] ?? asTyped(first), ...rest.map(asTyped)].join(" / ");
}
/** The stored path of a category typed by the name categoryName shows. */
export function storedCategory(name: string, paths: readonly string[]): string {
  if (!inArabic() || paths.includes(name)) return name;
  const [first = "", ...rest] = name.split(" / "),
    known = Object.keys(categoryNames).find((path) => categoryNames[path] === first);
  return [known ?? first, ...rest].join(" / ");
}
/** The choices of a category list: the stored path, shown by its name. */
export const categoryChoices = (paths: readonly string[]) =>
  paths.map((path) => (inArabic() ? { value: path, label: categoryName(path) } : path));
/**
 * The Arabic that most checks of a record share, such as "Invalid tag." or "Invalid tags collection."
 * People meet these when a backup is damaged. A check that can say more is in the dictionary.
 */
export const recordProblem = (message: string) =>
  /^(Invalid|Missing|Unsupported) [a-z/ -]+\.$/i.test(message)
    ? "أحد السجلات غير صالح أو ناقص. لم يتغير شيء."
    : undefined;
/** Text for a record or an input, without the marks that only matter on screen. */
export const unmarked = (text: string) => text.replace(/[\u2066-\u2069]/g, "");
/** The names typed into one field, such as tags. An Arabic keyboard types its own comma. */
export const typedList = (value: unknown): string[] =>
  String(value || "")
    .split(inArabic() ? /[,،]/ : ",")
    .map((name) => name.trim())
    .filter(Boolean);
/** Several names in a row. */
export const listed = (names: readonly string[]) => names.join(inArabic() ? "، " : ", ");

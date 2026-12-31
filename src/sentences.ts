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
  "Edit {name}": "تعديل {name}",
  "Update {name} progress": "تحديث تقدم {name}",
  "Reopen {name}": "إعادة فتح {name}",
  "Receipt for {name}": "إيصال {name}",
  "{count} transactions": {
    one: "حركة واحدة",
    two: "حركتان",
    few: "{count} حركات",
    many: "{count} حركة",
  },
  "In {some} of {all} accounts": "في {some} من {all} حسابات",
  "All {count} transactions": {
    one: "الحركة الوحيدة",
    two: "الحركتان",
    few: "كل الحركات وعددها {count}",
    many: "كل الحركات وعددها {count}",
    other: "كل الحركات وعددها {count}",
  },
  "{count} accounts": {
    one: "حساب واحد",
    two: "حسابان",
    few: "{count} حسابات",
    many: "{count} حساباً",
    other: "{count} حساب",
  },
  "Savings rate: {percent}%": "معدل الادخار: {percent}٪",
  "{spent} of {limit}": "{spent} من {limit}",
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
  "{percent}% less spent than last month": "إنفاق أقل بنسبة {percent}٪ من الشهر الماضي",
  "{percent}% more spent than last month": "إنفاق أكثر بنسبة {percent}٪ من الشهر الماضي",
  "Was {amount}": "كان {amount}",
  "{percent}% less": "أقل بنسبة {percent}٪",
  "{percent}% more": "أكثر بنسبة {percent}٪",
  "{percent}% of spending": "{percent}٪ من المصروفات",
  "{percent}% of income": "{percent}٪ من الدخل",
  "{amount}K": "{amount} ألف",
  "{amount}M": "{amount} مليون",
  "{count} category is over budget.": "تجاوز تصنيف واحد ميزانيته.",
  "{count} categories are over budget.": {
    two: "تجاوز تصنيفان ميزانيتهما.",
    few: "تجاوزت {count} تصنيفات ميزانياتها.",
    many: "تجاوز {count} تصنيفاً ميزانياتها.",
    other: "تجاوز {count} تصنيف ميزانياتها.",
  },
  "In {income} · Out {expenses}": "الدخل {income} · المصروفات {expenses}",
  "Day {day}": "اليوم {day}",

  // Accounts
  "Credit utilization: {percent}% of {amount}":
    "المستخدم من حد الائتمان: {percent}٪ من {amount}",
  "Maturity: {date} · {count} days": {
    one: "الاستحقاق: {date} · يوم واحد",
    two: "الاستحقاق: {date} · يومان",
    few: "الاستحقاق: {date} · {count} أيام",
    many: "الاستحقاق: {date} · {count} يوماً",
    other: "الاستحقاق: {date} · {count} يوم",
  },
  "Original loan: {amount} · {count} estimated payments remaining": {
    one: "القرض الأصلي: {amount} · المتبقي تقريباً: دفعة واحدة",
    two: "القرض الأصلي: {amount} · المتبقي تقريباً: دفعتان",
    few: "القرض الأصلي: {amount} · المتبقي تقريباً: {count} دفعات",
    many: "القرض الأصلي: {amount} · المتبقي تقريباً: {count} دفعة",
  },

  // Budgets, goals, debts and projects
  "{count} days left · {amount} per day available": {
    zero: "لم يتبق أي يوم · المتاح يومياً {amount}",
    one: "بقي يوم واحد · المتاح يومياً {amount}",
    two: "بقي يومان · المتاح يومياً {amount}",
    few: "بقيت {count} أيام · المتاح يومياً {amount}",
    many: "بقي {count} يوماً · المتاح يومياً {amount}",
    other: "بقي {count} يوم · المتاح يومياً {amount}",
  },
  "of {amount} · {percent}%": "من {amount} · {percent}٪",
  "{amount} · {percent}%": "{amount} · {percent}٪",
  "Converted to {currency} at your saved exchange rates":
    "محوّل إلى {currency} بأسعارك المحفوظة",
  "{amount} is not in a category yet.": "{amount} غير موزعة على التصنيفات بعد.",
  "Progress: {name}": "التقدم: {name}",
  "{amount} left": "المتبقي {amount}",
  "Over by {amount}": "تجاوز بمقدار {amount}",
  "Cash: {amount} left of {limit}": "نقداً: المتبقي {amount} من {limit}",
  "Cash: over by {amount} (limit {limit})":
    "نقداً: تجاوز بمقدار {amount} (الحد {limit})",
  "Credit card: {amount} left of {limit}":
    "بطاقة الائتمان: المتبقي {amount} من {limit}",
  "Credit card: over by {amount} (limit {limit})":
    "بطاقة الائتمان: تجاوز بمقدار {amount} (الحد {limit})",
  "Add spending for {name}": "إضافة إنفاق: {name}",
  "From {date}": "من {date}",
  "Until {date}": "حتى {date}",
  "One day left": "بقي يوم واحد",
  "{count} days left": {
    one: "بقي يوم واحد",
    two: "بقي يومان",
    few: "بقيت {count} أيام",
    many: "بقي {count} يوماً",
    other: "بقي {count} يوم",
  },
  "Expired on {date}": "انتهى في {date}",
  "Covered until {date}": "مشمول حتى {date}",
  "Received for {month}": "المستلم لشهر {month}",
  "{now} → {after}": "{now} إلى {after}",
  "Exported on {date}": "صُدّرت في {date}",
  "One record you have now is not in this backup. Restoring removes it.":
    "سجل واحد لديك الآن غير موجود في هذه النسخة. الاستعادة تحذفه.",
  "{count} records you have now are not in this backup. Restoring removes them.": {
    one: "سجل واحد لديك الآن غير موجود في هذه النسخة. الاستعادة تحذفه.",
    two: "سجلان لديك الآن غير موجودين في هذه النسخة. الاستعادة تحذفهما.",
    few: "{count} سجلات لديك الآن غير موجودة في هذه النسخة. الاستعادة تحذفها.",
    many: "{count} سجلاً لديك الآن غير موجود في هذه النسخة. الاستعادة تحذفها.",
    other: "{count} سجل لديك الآن غير موجود في هذه النسخة. الاستعادة تحذفها.",
  },
  "Left in {name}": "المتبقي في {name}",
  "{name} is over by": "تجاوزت {name} بمقدار",
  "of {amount}": "من {amount}",
  "Week {number}": "الأسبوع {number}",
  "{amount} spent": "المنفق {amount}",
  "{amount} left of {limit}": "المتبقي {amount} من {limit}",
  "{amount} over {limit}": "تجاوز بمقدار {amount} للحد {limit}",
  "{amount} of this budget is free. Choose the person's name as the category when you record their spending. A credit card account uses the card amount; every other account uses the cash amount.":
    "المتاح من هذه الميزانية {amount}. اختر اسم الشخص كتصنيف عند تسجيل إنفاقه. يُخصم الإنفاق من حساب بطاقة الائتمان من مبلغ البطاقة، ومن أي حساب آخر من المبلغ النقدي.",
  "Only {amount} of this budget is free. Raise its total limit first, under Edit cycle budget.":
    "المتاح من هذه الميزانية {amount} فقط. ارفع حدها الإجمالي أولاً من «تعديل ميزانية الدورة».",
  "This budget leaves out {category}. Remove it from the excluded categories first.":
    "هذه الميزانية تستثني {category}. أزله من التصنيفات المستثناة أولاً.",
  "{name} already covers {category}. Edit that sub-budget instead.":
    "{name} تشمل {category} بالفعل. عدّل تلك الميزانية الفرعية بدلاً من ذلك.",
  "{name} already covers {from} to {to}. Choose another month, or edit that budget instead.":
    "{name} تغطي الفترة من {from} إلى {to} بالفعل. اختر شهراً آخر، أو عدّل تلك الميزانية بدلاً من ذلك.",

  // Schedules, subscriptions and installments
  "{date}, {count} payment": "{date}، دفعة واحدة",
  "{date}, {count} payments": {
    two: "{date}، دفعتان",
    few: "{date}، {count} دفعات",
    many: "{date}، {count} دفعة",
  },
  "Today, {day}": "اليوم، {day}",
  "Next due: {date}": "الاستحقاق القادم: {date}",
  "Including {amount} overdue": "منها {amount} متأخرة",
  "Every {count} days": everyDay,
  "Every {count} weeks": everyWeek,
  "Every {count} months": everyMonth,
  "Every {count} years": everyYear,
  "Due in {count} days": {
    one: "مستحق خلال يوم",
    two: "مستحق خلال يومين",
    few: "مستحق خلال {count} أيام",
    many: "مستحق خلال {count} يوماً",
    other: "مستحق خلال {count} يوم",
  },
  "{count} active subscriptions": {
    zero: "لا توجد اشتراكات سارية",
    one: "اشتراك واحد سارٍ",
    two: "اشتراكان ساريان",
    few: "{count} اشتراكات سارية",
    many: "{count} اشتراكاً سارياً",
    other: "{count} اشتراك سارٍ",
  },
  "{count} active plans": {
    zero: "لا توجد خطط سارية",
    one: "خطة واحدة سارية",
    two: "خطتان ساريتان",
    few: "{count} خطط سارية",
    many: "{count} خطة سارية",
  },
  "{number} of {count} paid": {
    one: "سُددت {number} من دفعة واحدة",
    two: "سُددت {number} من دفعتين",
    few: "سُددت {number} من {count} دفعات",
    many: "سُددت {number} من {count} دفعة",
  },
  "Cancel {name}?": "هل تريد إلغاء {name}؟",
  "Delete {name}?": "هل تريد حذف {name}؟",
  "left of {amount}": "المتبقي من {amount}",
  "Payment {number}": "الدفعة {number}",
  "{number} / {count} paid · {paid} paid · {remaining} remaining": {
    one: "سُددت {number} من دفعة واحدة · المدفوع {paid} · المتبقي {remaining}",
    two: "سُددت {number} من دفعتين · المدفوع {paid} · المتبقي {remaining}",
    few: "سُددت {number} من {count} دفعات · المدفوع {paid} · المتبقي {remaining}",
    many: "سُددت {number} من {count} دفعة · المدفوع {paid} · المتبقي {remaining}",
  },
  "Trial ends: {date}": "تنتهي الفترة التجريبية: {date}",
  "Payment {number}, due {date}. Choose Mark paid only for a payment that is already recorded somewhere else: it changes no balance and adds no expense.":
    "الدفعة رقم {number}، تستحق في {date}. اختر «تحديد كمدفوع فقط» لدفعة مسجلة في مكان آخر: لا يتغير أي رصيد ولا يُضاف مصروف.",
  "Paid: {amount}": "المدفوع: {amount}",

  // Currency tools
  "{source} · Quote date {date}": "\u200f{source} · تاريخ السعر {date}",
  "{name} · {date}": "\u200f{name} · {date}",
  "Quote date: {date}": "تاريخ السعر: {date}",
  // An equation keeps its direction from left to right.
  // An equation reads from the left in Arabic too.
  "1 {from} = {rate} {to}": "\u20661 {from} = {rate} {to}\u2069",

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
  "Ended on {date}": "انتهت في {date}",
  "Can be used until {date}": "صالحة حتى {date}",
  "{role} access · Expires {date}. Keep this code private. Revoking it prevents further use.":
    "الصلاحية: {role} · تنتهي في {date}. احتفظ بهذا الرمز لنفسك. إلغاؤه يمنع استخدامه بعد ذلك.",

  // Data, updates and problems
  "{added} records imported; {skipped} duplicates skipped.":
    "السجلات المستوردة: {added}، والمكررة التي تم تخطيها: {skipped}.",
  "{transfers} transfers were left out: record them between your accounts.":
    "لم تُستورد التحويلات وعددها {transfers}، فسجّلها بين حساباتك.",
  "{rows} rows of other accounts were left out: choose their account to import them.":
    "لم تُستورد صفوف الحسابات الأخرى وعددها {rows}، فاختر حسابها لاستيرادها.",
  "{rows} rows are from {date}, the day of your new start, or earlier. Your balance may already include them.":
    "عدد الصفوف من {date}، يوم بدايتك الجديدة، أو قبله: {rows}. قد يكون رصيدك شاملاً لها.",
  "{rows} earlier rows were left out.": "لم تُستورد الصفوف الأقدم وعددها {rows}.",
  "Use at most {max} characters.": "استخدم {max} حرفاً كحد أقصى.",
  "Deleted. The next due date is still {date}.": "تم الحذف. ما زال تاريخ الاستحقاق التالي {date}.",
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
  "Balance reconciliation": "مطابقة الرصيد",
  "Opening balance correction": "تصحيح الرصيد الافتتاحي",
  "Manama, Bahrain": "المنامة، البحرين",
  "Review captured transaction": "راجع الحركة الملتقطة",
  "Captured expense": "مصروف ملتقط",
  // Names a form starts with
  "Bank account": "الحساب البنكي",
  Cash: "نقد",
  "Credit card": "بطاقة ائتمان",
  Salary: "الراتب",
  Rent: "الإيجار",
  "Electricity & water": "الكهرباء والماء",
  Internet: "الإنترنت",
  "Emergency fund": "صندوق الطوارئ",
  Holiday: "إجازة",
  "New car": "سيارة جديدة",
  // Questions of the phone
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
    return (decimals === undefined ? String(number) : number.toFixed(decimals)).replace("-", "−");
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
/** A number on its own, in the digits of the language on screen. */
export const numeral = (number: number | ReturnType<typeof fixed>) => valueText(number);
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
/**
 * The names typed into one field, such as tags. An Arabic keyboard types its own comma. A known name
 * that has a comma of its own stays whole.
 */
export function typedList(value: unknown, known: readonly string[] = []): string[] {
  const comma = inArabic() ? /[,،]/ : ",",
    parts = (text: string) => text.split(comma).map((part) => part.trim()),
    typed = parts(String(value || "")),
    whole = known
      .map((name) => ({ name, is: parts(name) }))
      .filter(({ is }) => is.length > 1)
      .sort((a, b) => b.is.length - a.is.length),
    names: string[] = [];
  for (let at = 0; at < typed.length; ) {
    const found = whole.find(({ is }) => is.every((part, i) => part === typed[at + i]));
    names.push(found?.name ?? typed[at] ?? "");
    at += found?.is.length ?? 1;
  }
  return names.filter(Boolean);
}
/** Several names in a row. */
export const listed = (names: readonly string[]) => names.join(inArabic() ? "، " : ", ");

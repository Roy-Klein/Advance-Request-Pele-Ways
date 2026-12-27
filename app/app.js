/* ============================================================
   ווידג'ט בקשות מקדמה - צד הכספים (finance)
   ============================================================
   API: Zoho Creator Widget SDK v2 (ZOHO.CREATOR.DATA / FILE / UTIL)

   מבנה מסך (עודכן ב-28/9): מסך ראשי מציג טבלה בנויה-ידנית (לא iframe
   של דוח Zoho) עם כל הרשומות מהדוח FINANCE_REPORT, ניתנת למיון/סינון.
   לחיצה על רשומה פותחת פופאפ (מודאל) עם תצוגת הקובץ בצד אחד (חצי
   מסך) והטופס + תגובות בצד השני (החצי השני), עם ניווט "הקודמת/הבאה"
   בין הרשומות שנטענו לרשימה. "בקשה חדשה" פותחת את אותו פופאפ ריק.

   רעיון כללי (1/10 - עודכן לזרימת הסנכרון המלאה, ראו README לפירוט מלא):
   - כל בקשת מקדמה מתקיימת כרשומה כפולה: אחת באפליקציית הכספים
     (finance / Advance_Requests) ואחת במשאבי אנוש
     (hr / Advance_Requests), עם לוקאפ מצולב בין השתיים
     (Advance_Request_HR בכספים <-> Advance_Request ב-HR).
   - יצירת בקשה חדשה **בכספים** יוצרת רשומה רק בכספים - רשומת ה-HR המקבילה
     נוצרת **אוטומטית בצד השרת** (טריגר Deluge קיים על טופס הכספים, לא קוד
     הווידג'ט), בסטטוס "ממתin לכספים". ראו createInBoth.
   - יצירת בקשה חדשה **ב-HR** לא יוצרת שום רשומה בכספים, עד שלוחצים על הכפתור
     "שליחה לכספים" (בווידג'ט השני) - זה הכיוון היחיד שבאמת נוצר מה-JS.
   - ברגע שיש קישור (hrId/financeId משני הצדדים): שמירה/מחיקה/העלאת קובץ על
     רשומה קיימת מסתנכרנות לשתי המערכות (updateInBoth/onDelete/uploadPendingFileIfAny).
   - "שליחה למשאבי אנוש" (היה "שליחה לכוח אדם") שומרת כמו שמירה רגילה, ובנוסף
     דוחפת את הסטטוס ב-HR מ"ממתin לכספים" ל"לטיپול" - פעילה רק באותו מצב
     ספציפי (ראו refreshUIState/onSendToHR).
   - אישור/דחייה/ביטול אישור אפשריים **רק בכספים** - הסטטוס המתורגם מתעדכן
     אוטומטית גם ב-HR (ראו translateStatusForHr/updateInBoth). ב-HR, "אזור
     החלטה" הוא תצוגה-בלבד.
   - פאנל "תגובות" משותף בין שני הווידג'טים (Related_Records עם שני ה-IDs).
   ============================================================ */

/* ---------- קונפיגורציה ----------
   קבועים קשיחים לפי קובץ המיפוי שסופק - אין יותר תלות בפרמטרים
   שממופים ב-Page Builder, כדי לא להישבר אם מישהו שוכח למפות שדה
   (זה מה שגרם לשגיאת "Invalid Configuration" בבדיקה בפועל).
   אם אי פעם ה-Link Name של אחת האפליקציות/הטפסים/הדוחות משתנה
   אצלכם ב-Zoho, זה המקום היחיד שצריך לעדכן - ואז לארוז מחדש עם
   zet pack ולהעלות גרסה חדשה לווידג'ט הקיים (Settings → Widgets →
   עריכה → העלאת ה-ZIP החדש). ---------- */

/* ============================================================
   24/11: ווידג'ט מאוחד - כספים + משאבי אנוש
   אותו קוד מועלה לשתי האפליקציות. מקור הנתונים היחיד הוא אפליקציית הכספים
   (Advance_Requests / Advances / Returns); אין יותר עותק ב-HR ואין סנכרון.
   הצד נקבע ב-resolveSide: פרמטר הווידג'ט "side" (hr / finance) בעמוד, ואם לא
   הוגדר - לפי האפליקציה שבה הווידג'ט רץ (getInitParams().appLinkName).
   זרימת סטטוסים:
     "לטיפול"        - טיוטה אצל משאבי אנוש (נוצרת מ-HR, או הוחזרה מכספים)
     "ממתין לאישור"  - נשלחה לכספים (או נוצרה ישירות בכספים)
     "אושר" / "נדחה" - החלטת כספים
   משאבי אנוש: יצירה (בודדת / כמה במקביל), עריכה ומחיקה רק ב"לטיפול", שליחה
   לכספים, צפייה בתוצאה, בקיזוזים וביתרה, ייצוא לאקסל. בלי אישור / דחייה.
   ההגבלות האלה נאכפות גם בשרת ע"י תפקיד (Role) של משאבי אנוש באפליקציית הכספים.
   ============================================================ */
var SIDE_FINANCE = "finance";
var SIDE_HR = "hr";
var SIDE = SIDE_FINANCE; // נקבע בפועל ב-resolveSide לפני טעינת הנתונים
function isHrSide() { return SIDE === SIDE_HR; }

// מספר הגרסה, מוצג בכותרת. מעדכנים בכל גרסה, יחד עם ?v= בקישורים שב-widget.html
// (בלעדיו הדפדפן ממשיך להשתמש ב-app.js וב-style.css ישנים מהמטמון).
var WIDGET_VERSION = "99";
var FINANCE_APP    = "finance";
var FINANCE_FORM    = "Advance_Requests";
// 21/10: מיילים של משתמשים שמוגדרים "אדמין" בווידג'ט (השוואה ללא תלות באותיות
// גדולות/קטנות מול getInitParams().loginUser). כרגע משמש רק להסתרה/הצגה של עמודת
// "מזהה" ברשימה: אדמין רואה כפתור ובוחר (נשמר בדפדפן שלו בלבד), כל השאר - העמודה
// מוסתרת תמיד. להוספת אדמין: מוסיפים את המייל שלו לרשימה ומעלים את הווידג'ט מחדש.
var ADMIN_EMAILS = [
  "crm@pele-ways.com"
];
var ID_COL_STORAGE_KEY = "advance-finance-show-id-col";

var FINANCE_REPORT  = "Advance_Requests_API"; // שונה ב-28/9: דוח ייעודי חדש שנוצר במיוחד לשימוש ה-API של הווידג'ט.
                                                // היסטוריה: הוגדר בהתחלה כ-"Open_Advance_Requests", "אומת" ב-27/9
                                                // (בטעות) ושונה ל-"All_Advances" - התברר כדוח שגוי (רשומה שנטענה
                                                // משם הכילה שדה "Advance_Request" שמצביע על ID אחר עם
                                                // "Amount_to_Approve" משלו, כלומר דוח של קיזוזים/מקדמות ששולמו
                                                // בפועל ולא של בקשות המקדמה עצמן) - תוקן חזרה ב-28/9 ל-
                                                // "Open_Advance_Requests", ואז הוחלף שוב באותו יום ל-
                                                // "Advance_Requests_API" לאחר שנוצר דוח ייעודי חדש.

// לוח קיזוזים (החזרי מקדמה מהשכר) - נוצר אוטומטית באישור בקשה, ראו generateReturnSchedule()
var FINANCE_RETURNS_FORM    = "Returns";
var FINANCE_RETURNS_REPORT  = "All_Returns";

// רשומת תשלום בפועל (Advances) - נוצרת אוטומטית באישור בקשה, יחד עם לוח הקיזוזים
// למעלה - ראו createAdvancePayment(). Link Name "Advances" מגיע ישירות מקוד Deluge
// עובד שהלקוח סיפק (30/9, `insert into Advances [...]`) - לא ניחוש.
var FINANCE_ADVANCES_FORM   = "Advances";
// 1/10: אומת ע"י המשתמש (נדרש ל-onCancelApproval - ראו שם) - בדיוק כמו שההערה
// הישנה כאן ניחשה: "All_Advances" הוא אכן הדוח המקביל לטופס Advances.
var FINANCE_ADVANCES_REPORT = "All_Advances";

var HR_APP              = "hr";
var HR_FORM              = "Advance_Requests";
var HR_REPORT            = "All_Advance_Requests";
var HR_EMPLOYEES_REPORT  = "All_Employees_API"; // 1/10: הוחלף מ-All_Employees1 - דוח חדש ייעודי שהמשתמש הכין לטופס Employees (ראו README)

// 1/10: הופעל - הסנכרון המלא בשני הכיוונים נבנה (ראו README, "סנכרון דו-כיווני").
// עדכון/מחיקה/העלאת קובץ על רשומה מקושרת מסתנכרנים לשתי המערכות; יצירה
// (createInBoth) יוצרת רק בכספים ומסתמכת על הטריגר הקיים ב-Zoho ליצירת ה-HR
// המקבילה (ראו שם למה, חשוב לא להחזיר את זה ל-false בלי לקרוא שם קודם).
var SYNC_TO_HR = false; // 24/11: אין יותר עותק ב-HR - כל הנתונים בכספים בלבד. נשאר false לתמיד.

// תקרת שליפת רשומות למסך הרשימה. Zoho Creator API v2 מגביל עד 1000
// רשומות בקריאה אחת. אם אי פעם יהיו מעל 1000 בקשות מקדמה בדוח,
// יש להוסיף כאן דפדוף לפי record_cursor (ראו תיעוד Zoho ל-getRecords).
var LIST_MAX_RECORDS = 1000;

// תגובות (Comments) - נשמרות באפליקציה נפרדת לגמרי (projectmanagement), לא בכספים
// ולא ב-HR. מקושרות לרשומות בכל אפליקציה לפי שדה Multi Line יחיד (C.RELATED_RECORDS
// למטה) שמכיל רשימת IDs מופרדת בפסיקים ("ID,ID,..."), לא ע"י Lookup אמיתי - כדי
// לאפשר לאותה מערכת תגובות לשרת כמה אפליקציות בלי שדה ייעודי לכל אחת (30/9, במקור
// (29/9) זה היה שני שדות Single Line נפרדים - Related_Record_Finance/Hr - שהוחלפו
// חזרה לשדה משולב אחד ביוזמת הלקוח, ראו הערה ב-loadComments על סינון contains).
// ORIGIN_APP הוא הערך הקבוע שהווידג'ט הזה כותב לשדה Origin_App בכל תגובה חדשה - כדי
// שאם בעתיד גם לווידג'ט ה-HR יהיה פאנל תגובות, אפשר יהיה להבחין מאיפה כל תגובה
// נכתבה (כל האפליקציות יכולות לשתף את אותה שרשרת תגובות, לפי אותו ID ברשימה).
var COMMENT_APP    = "projectmanagement";
var COMMENT_FORM    = "Comment";
var COMMENT_REPORT  = "All_Comments";
var COMMENT_ORIGIN  = "Finance"; // 24/11: בצד HR מוחלף ל-COMMENT_ORIGIN_HR ב-applySide
// 30/9: הערך המקביל שווידג'ט ה-HR *יכתוב* כשיהיה לו פאנל תגובות משלו (עדיין לא
// קיים בפועל - לא אומת מול קוד אמיתי של אותו ווידג'ט, רק הנחה עקבית עם התבנית
// של COMMENT_ORIGIN למעלה). משמש רק לקריאה/צביעה כאן (ראו commentOriginClass),
// לא לכתיבה - הווידג'ט הזה (כספים) תמיד כותב COMMENT_ORIGIN ("Finance") בלבד.
var COMMENT_ORIGIN_HR = "HR";

// זיהוי "מי המשתמש המחובר לווידג'ט" - כדי לתייג תגובות חדשות ולאפשר עריכה/מחיקה
// רק על תגובה של עצמך. פותר דרך אפליקציית ה-CRM: getInitParams() (SDK) אמור להחזיר
// את המייל של המשתמש המחובר (loginUser), ולפיו מאתרים את רשומת ה-Pele_Users
// המתאימה (שדה User, סוג Users). ⚠️ לא אומת עדיין מול הסביבה האמיתית - גם שם השדה
// המדויק שמחזיר את המייל ב-getInitParams וגם הפורמט שבו שדה מסוג Users חוזר/מסונן
// ב-API הם הנחות שצריך לבדוק בפועל. ראו resolveCurrentPeleUser.
var CRM_APP            = "crm"; // הונח לפי כתובת ה-URL שניתנה (peleways/crm) - לא אומת ישירות
var PELE_USERS_REPORT  = "All_Pele_Users";

// Custom API של Deluge שקורא את שדה הקובץ המצורף ומחזיר אותו כמחרוזת Base64.
// למה זה נחוץ: אומת מול הקונסול (28/9) ש-ZOHO.CREATOR.FILE.readFile מחזיר את תוכן
// הקובץ אחרי שעבר פענוח (decode) שגוי כ-UTF-8 איפשהו בתוך ה-SDK - כל בית בינארי
// (0x80+) שלא הרכיב רצף UTF-8 תקין הלך לאיבוד באופן בלתי הפיך לפני שהמחרוזת בכלל
// הגיעה לקוד שלנו, כך שלא ניתן לתקן את זה בצד הלקוח (JavaScript) בשום אופן.
//
// נבנה ואומת מול הסביבה האמיתית ב-28/9: פונקציית Deluge (Dev.readAdvanceFileBase64,
// באפליקציית finance) שמורידה את הקובץ מחדש דרך ה-REST API של Zoho עצמו
// (invokeurl + Connection בשם "zoho_oauth_connection", מול הדוח Advance_Requests_API
// דווקא - לא הטופס Advance_Requests, זה מה שהיה שבור בהתחלה), ומחזירה אותו
// כ-Base64 תקין (אומת: מתחיל ב-iVBORw0KGgo, חתימת PNG תקינה). עטופה ב-Custom API
// בשם readAdvanceFileBase64, שנוצר תחת אפליקציית finance (Microservices → Custom API).
var FILE_PREVIEW_CUSTOM_API = {
  name: "readAdvanceFileBase64",
  publicKey: "1TwBOh29NmXnqh0hORnw5eEkx"
};

// זיהוי המשתמש המחובר מול Pele_Users (30/9) - אותה בעיה בדיוק כמו תצוגת הקבצים
// למעלה: ה-SDK של הווידג'ט (בצד הלקוח) יכול להחזיר רק *אימייל* (getInitParams().
// loginUser), בעוד ששדה User בטופס Pele_Users הוא מסוג Users ומאוחסן כ"שם משתמש"/
// Login ID (למשל "peleways", "roy_peleways" - אומת מול נתונים אמיתיים בקונסול),
// לא אימייל - ואין דרך אמינה לגזור אחד מהשני בצד הלקוח. הפתרון: Custom API של
// Deluge (בדיוק כמו readAdvanceFileBase64 למעלה) שרץ בצד השרת, שם Deluge תומך
// רשמית בהשוואת שדה Users מול zoho.loginuser ישירות. ה-Custom API הזה צריך
// להיווצר **תחת אפליקציית crm עצמה** (ליד Pele_Users) כדי שההשוואה תהיה קריאה
// פשוטה באותה אפליקציה (Pele_Users[User == zoho.loginuser]) בלי Connection בכלל.
// ה-Custom API נוצר ב-30/9 תחת אפליקציית crm (Namespace: API, Function:
// API.getCurrentPeleUser, Endpoint: creator/custom/peleways/getCurrentPeleUser).
// ⚠️ שני תיקונים בדרך לפתרון שהתגלו לא מספיקים (מתועדים ב-README): הסרת
// workspace_name (פתרה שגיאת "Improper Configuration"), הסרת payload ריק (פתרה
// המשך אותה שגיאה). **הבעיה האמיתית**: עם Authentication מסוג Public Key, הקריאה
// כן הצליחה - אבל zoho.loginuser בתוך הפונקציה חזר כמחרוזת "Public" (לא זיהוי
// אמיתי!), כי Public Key הוא במפורש מצב אנונימי לגמרי - "anyone can access and
// invoke the custom API" (מתועד ב-Zoho). **הפתרון הסופי**: שינוי ה-Custom API
// עצמו ל-Authentication מסוג **OAuth2** (User Scope: All users) - זה כן דורש
// שהקורא יהיה משתמש Zoho מחובר, בדיוק כמו שהווידג'ט תמיד כבר רץ בתוכו. במצב הזה
// אין יותר צורך במפתח (Public Key) בכלל - ההרשאה עוברת דרך הסשן המחובר של
// הווידג'ט עצמו, ולכן `public_key` הוסר מהקריאה ב-JS.
var CURRENT_PELE_USER_CUSTOM_API = {
  name: "getCurrentPeleUser" // Link Name שנוצר בפועל ב-Zoho (תואם)
};

// 1/10: שני Custom API חדשים (אפליקציית finance), לפי קוד Deluge שסופק ע"י
// הלקוח - למילוי אוטומטי של סקשן "מידע נוסף" ברגע שבוחרים עובד (ראו
// onEmployeeSelected/loadAdvanceRates/fetchOpenAdvanceValue למטה). שניהם נקראים
// cross-app גם מהווידג'ט הזה וגם מ-HR (בדיוק כמו CURRENT_PELE_USER_CUSTOM_API
// למעלה - אין צורך ב-app_name מפורש, רק api_name+public_key מספיקים), למרות
// שנוצרים בפועל רק פה, תחת finance - ה-Deluge שסופק קורא לטפסים Returns/
// Salry_Codes ששייכים לכספים בלבד.
//
// getAdvanceRequestRates(): בלי פרמטרים - תעריף שעה (Hour_Rate) ותעריך יום
// חופשה (Off_Day_Value), זהים לכל העובדים - נטען פעם אחת בטעינת הווידג'ט
// (ראו loadAdvanceRates) ולא בכל בחירת עובד.
// ⚠️ publicKey ריק בינתיים - יש ליצור את ה-Custom API בפועל ב-Zoho (ראו README,
// "הקמת שני ה-Custom API החדשים") ולמלא כאן את המפתח שייווצר, ואז לארוז מחדש.
var ADVANCE_RATES_CUSTOM_API = {
  name: "getAdvanceRequestRates",
  publicKey: "CN8jmzBfa2kRuRFE9MbbeTH9f"
};

// getOpenAdvancesByEmployeeId(empID): תלוי בעובד - סכום המקדמות הפתוחות
// (totalValue) שלו, לשדה Open_Advance_Value. נקרא מחדש בכל בחירת עובד (ראו
// fetchOpenAdvanceValue). ⚠️ publicKey ריק בינתיים - אותה הערה כמו למעלה.
var OPEN_ADVANCES_CUSTOM_API = {
  name: "getOpenAdvancesByEmployeeId",
  publicKey: "NVOhkjm7f28WQ239uyKG5t1Kz"
};

// 1/10 (תוספת שנייה): Custom API שלישי - "סך שעות משולמות" (Total_Paid_Hours),
// לפי קוד Deluge נוסף שסופק ע"י הלקוח (getAttendenceForEmpbyMonth). **בניגוד
// לשני ה-Custom API למעלה - זה נוצר תחת אפליקציה שלישית, "attendence"** (כך
// בדיוק, לא "attendance" - שם האפליקציה כפי שסופק), לא finance - כי הנתון
// (Net_Hours) מגיע מטופס Shift_Summary ששייך לה. עדיין נקרא cross-app מכאן
// ומ-HR, אותו עיקרון בדיוק כמו שני ה-Custom API האחרים.
// ⚠️ הבהרה חשובה (1/10): בקוד Deluge המקורי שהלקוח סיפק, חודש/שנה הגיעו משדות
// טופס (Request_Month_Name/Request_Year) שהלקוח הבהיר בדיעבד **שאינם רלוונטיים
// בפועל אצלנו** (טופס בקשות אחר, לא מקור הנתונים האמיתי) - **אין לנו שדה כזה
// בטופס הבקשה שלנו בכלל**. לכן monthNumber/year לפונקציה הזו מחושבים כאן
// מ-**החודש הקלנדרי הנוכחי** (`new Date()` בזמן בחירת העובד) - הוחלט במפורש
// ע"י הלקוח (לא ניחוש), ראו fetchTotalPaidHours למטה.
// ⚠️ publicKey ריק בינתיים - יש ליצור את ה-Custom API בפועל ב-Zoho, תחת
// אפליקציית attendence (ראו README) ולמלא כאן את המפתח שייווצר.
var ATTENDANCE_HOURS_CUSTOM_API = {
  name: "getAttendenceForEmpbyMonth",
  publicKey: "OtuFOWpj8dpBseEDB5Z64g0sy"
};

/* ---------- שמות שדות (Link Names), לפי קובץ המיפוי ---------- */
var F = { // שדות בטופס הכספים
  EMPLOYEE: "Employee",
  REQUEST_AMOUNT: "Request_Amount",
  REQUEST_DATE: "Request_Date",
  OFF_DAYS_LISTED: "Off_Days_Listed",
  TOTAL_PAID_HOURS: "Total_Paid_Hours",
  STATUS: "Status",
  AMOUNT_TO_APPROVE: "Amount_to_Approve",
  FILE: "Advance_Request_File",
  HR_LINK: "Advance_Request_HR",
  RETURN_COUNT: "Return_Count",
  FIRST_RETURN_DATE: "First_Return_Date",
  DESCRIPTION: "Request_Description",
  PAYMENT_METHOD: "Payment_Method",
  OPEN_ADVANCE_VALUE: "Open_Advance_Value",
  AVAILABLE_VALUE_ADVANCE: "Available_Value_Advance",
  DECISION_DESCRIPTION: "Decision_Description",
  OFF_DAY_VALUE: "Off_Day_Value",
  HOUR_RATE: "Hour_Rate"
};

var H = { // שדות בטופס משאבי אנוש (אותה משמעות, חלק בשמות שונים מעט)
  EMPLOYEE: "Employee",
  // 1/10: תוקן מ-"Request_Amount" ל-"Requested_Amount" - אותו תיקון בדיוק כמו
  // ב-advance-widget-hr (ראו ההערה שם) - אומת מול ה-Link Name האמיתי ב-Zoho.
  // משפיע כרגע רק אם SYNC_TO_HR=true (כרגע כבוי), אבל נשמר נכון מראש לקראת זה.
  REQUEST_AMOUNT: "Requested_Amount",
  REQUEST_DATE: "Request_Date",
  OFF_DAYS_LISTED: "Off_Days_Listed",
  TOTAL_PAID_HOURS: "Total_Paid_Hours",
  STATUS: "Status",
  AMOUNT_TO_APPROVE: "Amount_to_Approve",
  FILE: "Advance_Request_File",
  FINANCE_LINK: "Advance_Request",
  RETURN_COUNT: "Return_Count",
  DESCRIPTION: "Description", // "סיבת בקשה" - מקביל ל-Request_Description בכספים
  PAYMENT_METHOD: "Payment_Method",
  OPEN_ADVANCE_VALUE: "Open_Advance_Value",
  AVAILABLE_VALUE_ADVANCE: "Available_Value_Advance",
  DECISION_DESCRIPTION: "Decision_Description",
  OFF_DAY_VALUE: "Off_Day_Value",
  HOUR_RATE: "Hour_Rate",
  // 1/10: נוסף לקראת הסנכרון המלא - מאומת שקיים בפועל בטופס ה-HR (ראו H ב-
  // advance-widget-hr/app.js, הערה שם מ-30/9). עד עכשיו היה חסר כאן במיפוי,
  // עם הנחה שגויה (כבר לא נכונה) שהשדה לא קיים ב-HR בכלל.
  FIRST_RETURN_DATE: "First_Return_Date"
};

// 1/10: ערכי הסטטוס המקבילים ב-HR (ראו STATUS ב-advance-widget-hr/app.js) -
// משוכפלים כאן בכוונה: שני ווידג'טים נפרדים לגמרי, לא משתפים קוד בין
// האפליקציות. "לטיפול" נכתב ע"י onSendToHR (לא כאן). "ממתין לכספים" הוא
// הסטטוס ההתחלתי שהטריגר הקיים ב-Zoho כותב ל-HR כשנוצרת רשומה בכספים (ראו
// README - נדרש תיקון בסקריפט עצמו כדי לכתוב את זה נכון, במקום "ממתין לאישור"
// הגולמי שהוא כותב היום בטעות).
var HR_STATUS = {
  PENDING: "לטיפול",
  WAITING_FINANCE: "ממתין לכספים",
  APPROVED: "אושר",
  REJECTED: "נדחה"
};

// 1/10: מתרגם ערך סטטוס של כספים (STATUS.*) לערך המקביל ב-HR - **אסור** להעביר
// את המחרוזת הגולמית בין האפליקציות (זה בדיוק הבאג שתועד בסקריפט ה-Deluge
// הקיים - "ממתין לאישור" הוא ערך לא תקין בשדה הסטטוס של HR). אושר/נדחה זהים
// מילולית משני הצדדים - לא דורשים תרגום. "ממתין לאישור" (רק דרך
// performCancelApproval) -> "ממתין לכספים" ב-HR, לפי בקשה מפורשת של המשתמש
// (1/10): "ביטול אישור" חייב להחזיר את הסטטוס ב-HR ל"ממתין לכספים", לא ל"לטיפול".
function translateStatusForHr(financeStatus) {
  if (financeStatus === STATUS.APPROVED) { return HR_STATUS.APPROVED; }
  if (financeStatus === STATUS.REJECTED) { return HR_STATUS.REJECTED; }
  if (financeStatus === STATUS.PENDING) { return HR_STATUS.WAITING_FINANCE; }
  return financeStatus; // לא אמור לקרות בפועל - הגנה בלבד
}

var R = { // שדות בטופס הקיזוזים (Returns) - באפליקציית הכספים בלבד
  EMPLOYEE: "Employee",
  RETURN_AMOUNT: "Return_Amount",
  MONTH_NUMBER: "Month_Number",
  YEAR: "Year_field",
  STATUS: "Status",
  ADVANCE_REQUEST: "Advance_Request"
};

// שדות בטופס Advances (רשומת התשלום בפועל) - באפליקציית הכספים בלבד, לפי הסבר
// הלקוח (30/9). Check_Number לא כלול בכוונה - הווידג'ט לא כותב אליו בכלל בעת
// יצירת הרשומה (בדיוק כמו קוד ה-Deluge המקורי); הוא מתמלא ידנית ע"י הכספים
// כשהתשלום בפועל מבוצע. Employee הוא לוקאפ ל-hr/Employee_Tag_Finance (בדיוק כמו
// F.EMPLOYEE/R.EMPLOYEE למעלה) - Advance_Request הוא לוקאפ בחזרה לרשומת הבקשה
// עצמה (שממנו, בהגדרת השדה ב-Zoho, נשלף לתצוגה Amount_to_Approve).
var AD = {
  EMPLOYEE: "Employee",
  ADVANCE_AMOUNT: "Advance_Amount",
  ADVANCE_DATE: "Advance_Date",
  STATUS: "Status",
  ADVANCE_REQUEST: "Advance_Request"
};

var C = { // שדות בטופס Comment (אפליקציית projectmanagement) - ראו COMMENT_APP למעלה
  BODY: "Body",
  PELE_USER: "Pele_User", // Lookup -> crm/Pele_Users, מוגדר להציג את Pele_User_Name
  // 30/9: הוחלף מ-Related_Record_Finance + Related_Record_Hr (שני שדות Single Line
  // נפרדים) לשדה Multi Line יחיד עם רשימת IDs מופרדת בפסיקים ("ID,ID,..."), כדי
  // שאותה מערכת תגובות תהיה שימושית גם באפליקציות אחרות (לא רק כספים/HR) בלי להוסיף
  // עמודת ID ייעודית לכל אפליקציה חדשה. מסוננת/מתעדכנת לפי contains ולא == (ראו
  // loadComments/onAddComment למטה) - הוחלט ביודעין ע"י הלקוח, ראו הערה שם.
  // 30/9: ה-Link Name המקורי שנוצר ב-Zoho היה "Related_Recrods" (עם שגיאת הקלדה) -
  // זה מה שגרם לשגיאת {"code":2930,...}/404 בטעינת תגובות ב-v30/v31, עד שהתגלה
  // (צילום מסך Field Properties). הלקוח בחר לתקן את השם *בזוהו עצמו* ל-
  // "Related_Records" (במקום להשאיר את שגיאת ההקלדה ולהתאים את הקוד אליה) - אז
  // הקוד כאן חזר בהתאם לשם התקין. **אם אי פעם השדה נוצר/משוכפל מחדש ב-Zoho** -
  // לוודא שה-Link Name הוא בדיוק "Related_Records" (בלי שגיאת הקלדה), אחרת תחזור
  // אותה שגיאה בדיוק.
  RELATED_RECORDS: "Related_Records",
  ORIGIN_APP: "Origin_App"
};

var PU = { // השדות היחידים שאנחנו צריכים מדוח Pele_Users (אפליקציית crm)
  USER: "User",             // סוג Users של Zoho - מכיל את המשתמש המחובר בפועל
  NAME: "Pele_User_Name"    // שם תצוגה - גם הוגדר כשדה התצוגה של הלוקאפ Pele_User עצמו
};

var STATUS = {
  DRAFT: "לטיפול", // 24/11: טיוטה אצל משאבי אנוש - ערך חדש בדרופדאון Status בכספים
  PENDING: "ממתין לאישור",
  APPROVED: "אושר",
  REJECTED: "נדחה"
};

// 23/12: קבוצת הסטטוס של בקשה - מקור אחד לספירה, לצ'יפים ולסינון. סטטוס שאינו אחד
// מארבעת הערכים המוכרים נספר ומוצג תחת "ממתין לאישור" (קודם נספר שם אבל הסינון,
// שדרש התאמה מדויקת, הסתיר אותו - "ממתין לאישור 1" עם רשימה ריקה).
function isKnownStatus(status) {
  return Object.keys(STATUS).some(function (k) { return STATUS[k] === status; });
}
function statusGroup(status) {
  return isKnownStatus(status) ? status : STATUS.PENDING;
}

var RETURN_STATUS = {
  PENDING: "ממתין לקיזוז",
  DONE: "בוצע", // 28/10: נספר בעמודת "קיזוזים" ברשימה (בוצעו מתוך הקיים)
  CANCELLED: "בוטל"
};

// 24/11: לוגיקת מועד הקיזוז - קיזוז של חודש M מקוזז בפועל בחודש העוקב (M+1),
// ביום RETURN_DEDUCTION_DAY לחודש. לדוגמה: חודש קיזוז נובמבר 2026 -> מקוזז
// ב-09/12/2026. מאותו יום הסטטוס שלו "בוצע", לפניו "ממתין לקיזוז". אותו כלל
// בדיוק רץ בצד השרת (Deluge: AdvanceFlow.getReturnCutoff + התזמון היומי) - אם
// משנים את היום כאן, יש לשנות גם שם.
var RETURN_DEDUCTION_DAY = 9;

// 24/11: שיטת התשלום של מקדמה נקבעת לפי כרטיס העובד במשאבי אנוש - שדה בוליאני
// "צק במקום העברה" (hr / Employees / Check_No_Transfer_Pay). מסומן -> צק,
// לא מסומן -> העברה בנקאית. השדה חייב להופיע כעמודה בדוח HR_EMPLOYEES_REPORT
// (All_Employees_API), אחרת getRecords לא מחזיר אותו.
var EMP_CHECK_INSTEAD_OF_TRANSFER = "Check_No_Transfer_Pay";
var PAYMENT_METHOD = {
  CHECK: "צק",
  TRANSFER: "העברה בנקאית"
};

// 28/10: שדה מספר צ'ק בטופס Advances - מתמלא ידנית ע"י הכספים, מוצג (אם קיים)
// בפאנל "מקדמה וקיזוזים". הווידג'ט רק קורא אותו, לא כותב.
var AD_CHECK_NUMBER = "Check_Number";

// 24/11: "ממתין להעברה" כבר לא בשימוש - ברגע שבקשה מאושרת, מבחינת החברה המקדמה
// שולמה. הווידג'ט יוצר את רשומת Advances ישירות בסטטוס "הועבר". "ממתין להעברה"
// נשאר כאן רק כדי לצבוע נכון רשומות ישנות שעוד לא תוקנו (ראו Deluge
// AdvanceFlow.fixAdvancesAndReturns).
var ADVANCE_PAYMENT_STATUS = {
  PAID: "הועבר",
  CANCELLED: "בוטל",
  LEGACY_PENDING: "ממתין להעברה"
};

/* ---------- מצב הווידג'ט ---------- */
var state = {
  mode: "new",        // "new" | "existing"
  financeId: null,
  hrId: null,
  // 1/10: סטטוס הרשומה המקושרת ב-HR (לא הסטטוס שלנו!) - נטען ע"י
  // refreshLinkedHrStatus, משמש רק כדי להחליט מתי "שליחה למשאבי אנוש" פעיל
  // (ראו refreshUIState). null = אין רשומת HR מקושרת, או שעוד לא נטען.
  hrStatus: null,
  status: null,
  // 1/10: true בזמן שקריאת שרת אסינכרונית פעילה (setBusy, ראו שם) - נבדק
  // ב-closeModal כדי למנוע סגירת הפופאפ (ואז אולי פתיחת רשומה *אחרת*) בזמן
  // שפעולה על הרשומה הנוכחית עדיין רצה ברקע. ראו הערה מלאה ב-closeModal
  // למטה על הבאג הקונקרטי שזה מונע.
  busy: false,
  // 1/10: true מהרגע שהמשתמש הקליד ידנית ב"סכום לאישור" (או שהרשומה נטענה עם
  // ערך "סכום לאישור" שמור ששונה מ"סכום בקשה" - כלומר הפרדה מכוונת מהעבר), עד
  // שנטענת רשומה חדשה/אחרת. כשזה false, "סכום לאישור" עוקב אוטומטית אחרי
  // "סכום בקשה" (ראו ה-listener על f-amount). ראו populateForm/enterNewMode.
  amountApproveTouched: false,
  employeesById: {},   // id -> {name, tag}
  employeesByName: {}, // display name -> id (לרזולוציה מה-datalist)
  // 1/10: רשומת העובד המלאה (לא רק שם) - id -> רשומה גולמית מ-HR_EMPLOYEES_REPORT,
  // נבנית ע"י loadEmployees (שכבר שולפת field_config:"all" ממילא, ראו שם) - בלי
  // קריאת רשת נוספת. משמש למילוי "ימי חופש צבורים" מיידית מ-Acc_Vecation_Days
  // ברגע שבוחרים עובד (ראו onEmployeeSelected).
  employeesData: {},
  // 1/10: תעריפים גלובליים (לא תלויי-עובד) - תעריך יום חופשה ותעריף שעה, לפי
  // getAdvanceRequestRates (ראו שם). נטען פעם אחת בטעינת הווידג'ט (לא בכל בחירת
  // עובד) ונשמר כאן לקאש - ראו loadAdvanceRates.
  advanceRates: { offDayValue: 0, hourRate: 0 },
  // 1/10: שלושת הרכיבים של נוסחת "סכום אפשרי למקדמה" שמקורם מחוץ לטופס עצמו
  // (לא f-off-days/f-paid-hours, שהם קלט ישיר) - מתעדכנים ב-onEmployeeSelected
  // (בחירת עובד חדש) או ב-populateForm (טעינת רשומה קיימת, מהערכים השמורים בה -
  // ראו הערה שם למה לא מרעננים אותם חי במקרה הזה). ראו recomputeAvailableAdvance.
  offDayValue: 0,
  hourRate: 0,
  openAdvanceValue: 0,
  // ה-ID של העובד שמקושר כרגע לטופס - נקבע ישירות מה-ID של הרשומה (populateForm) או
  // מבחירה בפועל מהרשימה הנפתחת (בהאזנה ל-change על f-employee), לא משוחזר מחדש מתוך
  // הטקסט המוצג בשדה בכל שמירה. זה מונע מצב שבו טקסט התצוגה שחוזר מ-Zoho (display_value/
  // zc_display_value של שדה ה-Lookup) לא תואם מילה-במילה למחרוזת שחושבה מקומית
  // (formatEmployeeName) ולכן לא נמצא כמפתח ב-employeesByName - כפי שקרה בפועל ב-29/9.
  selectedEmployeeId: null,
  pendingFile: null,  // קובץ שנבחר מקומית ועדיין לא הועלה לשרת - מועלה בפועל רק ב-onSave
  // "תמונת מצב" (JSON) של הטופס מרגע שהוא תואם למה ששמור בפועל בשרת - נלקחת ע"י
  // captureFormSnapshot (ב-populateForm/enterNewMode/אחרי onSave מוצלח), ומושווית
  // ע"י isFormDirty כדי לחסום אישור/דחייה על עריכות שעוד לא נשמרו (29/9).
  savedSnapshot: null,

  // תגובות (29/9) - ראו COMMENT_APP/loadComments. comments הן התגובות שנטענו לרשומה
  // הפתוחה כרגע בפופאפ. currentPeleUserId/currentPeleUserName הם זיהוי המשתמש
  // המחובר לווידג'ט עצמו (לא לרשומה הספציפית) - נפתרים פעם אחת בטעינה הראשונית
  // (resolveCurrentPeleUser), ומשמשים לקבוע אילו תגובות "שלי" (מותר לערוך/למחוק).
  comments: [],
  currentPeleUserId: null,
  isAdmin: false, // 21/10: ראו resolveAdmin / ADMIN_EMAILS
  // 28/10: קיזוזים לפי מזהה בקשה (Advance_Request) - נטען פעם אחת עם הרשימה
  // (loadAllReturns) ומתעדכן לבקשה בודדת בכל פתיחה (loadLinkedPayments).
  returnsByRequest: {},
  returnsLoaded: false,
  paymentsReqId: null,
  currentPeleUserName: null,

  allRecords: [],      // כל הרשומות הגולמיות שנטענו מ-FINANCE_REPORT
  filtered: [],         // הרשומות המנורמלות, אחרי סינון+מיון - זו רשימת הניווט של הפופאפ
  currentIndex: -1,     // האינדקס בתוך filtered שפתוח כרגע בפופאפ (-1 = בקשה חדשה / לא רלוונטי)
  sortKey: "id",
  sortDir: "desc"
};

/* ============================================================
   אתחול
   ============================================================ */
document.addEventListener("DOMContentLoaded", function () {
  resolveSide().then(bootApp);
});

function bootApp() {
  applySide();
  bindEvents();
  // רץ ברקע, לא חוסם את טעינת האפליקציה הראשית - ראו resolveCurrentPeleUser. אם
  // רשומה נפתחת לפני שהזיהוי מסתיים, כפתורי עריכה/מחיקה על תגובות "שלי" עשויים
  // להופיע רק בפתיחה הבאה של אותה רשומה (לא קריטי, ראו הערה בפונקציה עצמה).
  resolveCurrentPeleUser();
  resolveAdmin();
  // 1/10: loadAdvanceRates (תעריפים גלובליים) - אם נכשל (למשל ה-Custom API
  // עדיין לא הוגדר/אין לו עדיין publicKey - ראו ההערה שם) זה לא חוסם את
  // טעינת שאר הווידג'ט, רק משאיר את התעריפים על 0.
  // 1/10 (תיקון): loadEmployees() הוסר מכאן לגמרי (רץ פעם בטעינה, לא יותר) -
  // עם 1034 עובדים בפועל (אומת ע"י המשתמש), טעינה מראש עם max_records:200
  // פספסה 834 מהם. הוחלף בחיפוש חי מול השרת תוך כדי הקלדה - ראו
  // scheduleEmployeeSearch/runEmployeeSearch, ליד bindEmployeeAutocomplete
  // (אותו תיקון בדיוק כמו ב-HR).
  loadAdvanceRates().then(function () {
    return loadAllRecords();
  }).then(function () {
    showApp();
    loadAllReturns(); // 28/10: ברקע, לא חוסם את הצגת הרשימה - ממלא את עמודת "קיזוזים"
    var urlId = getIdFromUrl();
    if (urlId) { openRecordById(urlId); }
  }).catch(function (err) {
    showApp();
    toast("שגיאה בטעינה הראשונית: " + errMsg(err), "error");
  });
}

/* ============================================================
   24/11: צד (כספים / משאבי אנוש)
   ============================================================ */
function withTimeoutNull(p, ms) {
  return Promise.race([
    Promise.resolve(p).catch(function () { return null; }),
    new Promise(function (resolve) { setTimeout(function () { resolve(null); }, ms); })
  ]);
}

function normalizeSide(v) {
  var t = String(v || "").trim().toLowerCase();
  if (t === "hr" || t === "משאבי אנוש") { return SIDE_HR; }
  if (t === "finance" || t === "כספים") { return SIDE_FINANCE; }
  return "";
}

// 27/12 (v98): באחסון חיצוני (GitHub Pages) ייתכן ש-Creator לא מציג פרמטרים לווידג'ט,
// ולכן המפתחות יכולים להגיע גם מהכתובת שב-Index File (?apiReadKey=...&apiActionKey=...).
// הכתובת נשמרת ב-Creator בלבד. לא כותבים את המפתחות בקוד, כי הריפו ציבורי.
// הפיצול גם לפי "?" מכסה מצב שבו פרמטרים נוספים מצורפים לכתובת עם "?" שני.
function urlKey(name) {
  var parts = (window.location.search + "&" + window.location.hash).split(/[?&#]/);
  for (var i = 0; i < parts.length; i++) {
    if (parts[i].indexOf(name + "=") === 0) {
      try { return decodeURIComponent(parts[i].slice(name.length + 1)).trim(); } catch (e) { return ""; }
    }
  }
  return "";
}

function resolveSide() {
  var fromUrl = "";
  try { fromUrl = normalizeSide(new URLSearchParams(window.location.search).get("side")); } catch (e) { fromUrl = ""; }
  try { INITIAL_VIEW = String(new URLSearchParams(window.location.search).get("tab") || "").toLowerCase(); } catch (e) { INITIAL_VIEW = ""; }
  var util = window.ZOHO && ZOHO.CREATOR && ZOHO.CREATOR.UTIL;
  if (!util) { if (fromUrl) { SIDE = fromUrl; } return Promise.resolve(); }
  var wp = typeof util.getWidgetParams === "function" ? withTimeoutNull(util.getWidgetParams(), 4000) : Promise.resolve(null);
  var qp = typeof util.getQueryParams === "function" ? withTimeoutNull(util.getQueryParams(), 4000) : Promise.resolve(null);
  var ip = typeof util.getInitParams === "function" ? withTimeoutNull(util.getInitParams(), 4000) : Promise.resolve(null);
  return Promise.all([wp, qp, ip]).then(function (res) {
    // 14/12: האפליקציה שבה הווידג'ט רץ בפועל (appLinkName) היא הקובעת. פרמטר side
    // (בהגדרות הווידג'ט או ב-URL) משמש רק כגיבוי כשאין appLinkName - אחרת ווידג'ט
    // בכספים שהוגדר בטעות side=hr רץ כ-HR ומעלה קבצים דרך טופס הביניים של HR.
    var appSide = "";
    if (res[2] && res[2].appLinkName) {
      var appLn = String(res[2].appLinkName).toLowerCase();
      if (appLn === HR_APP) { appSide = SIDE_HR; } else if (appLn === FINANCE_APP) { appSide = SIDE_FINANCE; }
    }
    var paramSide = normalizeSide(res[0] && res[0].side) || normalizeSide(res[1] && res[1].side);
    if (appSide && paramSide && appSide !== paramSide) {
      console.warn("[צד] פרמטר side=" + paramSide + " לא תואם לאפליקציה (" + appSide + ") - לפי האפליקציה");
    }
    var side = appSide || paramSide || fromUrl;
    SIDE = side || SIDE_FINANCE;
    // מפתחות ה-Custom APIs (Public Key) מוגדרים בפרמטרים של הווידג'ט בעמוד, לא בקוד
    var wp0 = res[0] || {};
    // v98: פרמטר בעמוד קודם, ואם אין - מהכתובת של הווידג'ט
    var readKey = String(wp0.apiReadKey || "").trim() || urlKey("apiReadKey");
    var actionKey = String(wp0.apiActionKey || "").trim() || urlKey("apiActionKey");
    if (readKey) { ADV_API[SIDE].read.publicKey = readKey; }
    if (actionKey) { ADV_API[SIDE].action.publicKey = actionKey; }
    // 25/11: טאב פתיחה - פרמטר הווידג'ט tab (requests / returns)
    INITIAL_VIEW = String(wp0.tab || (res[1] && res[1].tab) || "").trim().toLowerCase();
    console.info("[צד] הווידג'ט רץ כ:", SIDE, "| widgetParams:", res[0], "| appLinkName:", res[2] && res[2].appLinkName);
  });
}

// מתאים את הממשק לצד: כותרת, כפתורים שקיימים רק בצד אחד, סינון ברירת מחדל
function applySide() {
  document.body.classList.add(isHrSide() ? "side-hr" : "side-finance");
  if (isHrSide()) { COMMENT_ORIGIN = COMMENT_ORIGIN_HR; }
  var sub = document.getElementById("app-sub");
  if (sub) { sub.textContent = isHrSide() ? "משאבי אנוש · הגשה ומעקב אחר בקשות" : "מערכת כספים · ניהול ואישור בקשות"; sub.textContent += " · גרסה " + WIDGET_VERSION; }
  var bulkBtn = document.getElementById("btn-bulk-new");
  if (bulkBtn) { bulkBtn.style.display = isHrSide() ? "" : "none"; }
  ["btn-approve", "btn-reject", "btn-cancel-approval", "btn-delete"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el && isHrSide()) { el.style.display = "none"; }
  });
  var sendBtn = document.getElementById("btn-send-hr");
  if (sendBtn) { sendBtn.textContent = isHrSide() ? "שליחה לכספים" : "החזרה למשאבי אנוש"; }
  document.getElementById("filter-status").value = isHrSide() ? STATUS.DRAFT : STATUS.PENDING;
}

/* ============================================================
   21/10: אדמין + עמודת "מזהה"
   ============================================================ */
function resolveAdmin() {
  var util = window.ZOHO && ZOHO.CREATOR && ZOHO.CREATOR.UTIL;
  if (!util || typeof util.getInitParams !== "function") { applyIdColumn(); return; }
  var timeout = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 4000); });
  Promise.race([Promise.resolve(util.getInitParams()), timeout]).then(function (params) {
    var email = String((params && params.loginUser) || "").trim().toLowerCase();
    state.isAdmin = !!email && ADMIN_EMAILS.some(function (e) {
      return String(e).trim().toLowerCase() === email;
    });
    console.info("[אדמין] משתמש מחובר:", email || "(לא התקבל)", "| אדמין:", state.isAdmin);
  }).catch(function (err) {
    console.warn("[אדמין] getInitParams נכשל - ממשיכים כמשתמש רגיל:", err);
    state.isAdmin = false;
  }).then(applyIdColumn);
}

function readShowIdPref() {
  try { return localStorage.getItem(ID_COL_STORAGE_KEY) !== "0"; } catch (e) { return true; }
}

function writeShowIdPref(show) {
  try { localStorage.setItem(ID_COL_STORAGE_KEY, show ? "1" : "0"); } catch (e) { /* לא קריטי */ }
}

// אדמין: לפי ההעדפה השמורה (ברירת מחדל: מוצגת). כל השאר: מוסתרת תמיד.
function applyIdColumn() {
  var show = !!state.isAdmin && readShowIdPref();
  document.body.classList.toggle("hide-id-col", !show);
  var btn = document.getElementById("btn-toggle-id");
  btn.style.display = state.isAdmin ? "inline-flex" : "none";
  btn.setAttribute("aria-pressed", show ? "true" : "false");
  btn.querySelector("span").textContent = show ? "הסתרת מזהה" : "הצגת מזהה";
  // סינון לפי מזהה שהוקלד לא יכול להישאר פעיל כשהעמודה (ושדה הסינון שלה) מוסתרים
  var idFilter = document.getElementById("filter-id");
  if (!show && idFilter.value) { idFilter.value = ""; renderTable(); }
}

function showApp() {
  document.getElementById("loading").style.display = "none";
  document.getElementById("content").style.display = "block";
}

/* קריאת מזהה רשומה מפרמטרי ה-URL של העמוד (לדוגמה: כפתור "פתח בקשה"
   בדוח שמנווט לעמוד הווידג'ט עם ...?ID=12345). אם ה-Widget לא מקבל
   פרמטר כזה בסביבה שלכם, אפשר תמיד ללחוץ על השורה הרצויה בטבלה. */
function getIdFromUrl() {
  try {
    var qs = new URLSearchParams(window.location.search);
    return qs.get("ID") || qs.get("id") || qs.get("recordId") || "";
  } catch (e) {
    return "";
  }
}

/* ============================================================
   קשירת אירועים
   ============================================================ */
function bindEvents() {
  initExportDialog(); // 24/11: ייצוא לאקסל
  initReturnsView(); // 25/11: טאב קיזוזים
  bulkInit(); // 24/11: כמה בקשות במקביל (צד HR)
  // מסך רשימה
  document.getElementById("btn-new-list").addEventListener("click", openModalForNew);
  document.getElementById("btn-refresh-list").addEventListener("click", function () {
    loadAllRecords().then(loadAllReturns);
  });

  ["filter-id", "filter-employee", "filter-description", "filter-check"].forEach(function (id) {
    document.getElementById(id).addEventListener("input", renderTable);
  });
  ["filter-payment-method", "filter-status"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", function () {
      if (id === "filter-status") { syncApprovalWithStatus(); }
      renderTable();
    });
  });
  // 23/12: סנן תאריך אישור מקדמה
  document.getElementById("filter-approval").addEventListener("change", onApprovalFilterChange);
  ["filter-approval-from", "filter-approval-to"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", renderTable);
  });

  document.getElementById("btn-toggle-id").addEventListener("click", function () {
    if (!state.isAdmin) { return; }
    writeShowIdPref(!readShowIdPref());
    applyIdColumn();
  });

  // 21/10: צ'יפים של סטטוס מעל הטבלה (בסגנון ווידג'ט הנוכחות) - מסונכרנים עם
  // ה-select הקיים בשורת הסינון, כך ששני המקומות תמיד מראים אותו מצב.
  document.querySelectorAll("#status-chips .fchip[data-status]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      document.getElementById("filter-status").value = chip.getAttribute("data-status");
      syncApprovalWithStatus();
      renderTable();
    });
  });

  // 21/10: עיגול ל-2 ספרות אחרי הנקודה גם על הקלדה ידנית - ביציאה מהשדה.
  ["f-amount", "f-off-days", "f-paid-hours", "f-amount-approve", "confirm-amount-approve"].forEach(function (id) {
    var el = document.getElementById(id);
    el.addEventListener("blur", function () {
      var rounded = num2(el.value);
      if (rounded !== el.value) {
        el.value = rounded;
        el.dispatchEvent(new Event("input"));
      }
    });
  });

  document.querySelectorAll("#records-table thead .header-row th[data-sort]").forEach(function (th) {
    th.addEventListener("click", function () {
      var key = th.getAttribute("data-sort");
      if (state.sortKey === key) {
        state.sortDir = (state.sortDir === "asc") ? "desc" : "asc";
      } else {
        state.sortKey = key;
        state.sortDir = "asc";
      }
      renderTable();
    });
  });

  // פופאפ
  document.getElementById("modal-close").addEventListener("click", closeModal);
  document.getElementById("modal-prev").addEventListener("click", modalPrev);
  document.getElementById("modal-next").addEventListener("click", modalNext);
  document.getElementById("record-modal-overlay").addEventListener("click", function (evt) {
    if (evt.target === this) { closeModal(); }
  });
  document.addEventListener("keydown", function (evt) {
    if (evt.key !== "Escape") { return; }
    // הדיאלוג מעל הפופאפ (z-index גבוה יותר) - Escape סוגר קודם אותו, לא את שניהם ביחד
    if (isConfirmDialogOpen()) { hideConfirmDialog(); return; }
    if (typeof isBulkOpen === "function" && isBulkOpen()) { closeBulkDialog(); return; } // 24/11
    if (isModalOpen()) { closeModal(); }
  });

  document.getElementById("btn-save").addEventListener("click", onSave);
  document.getElementById("btn-delete").addEventListener("click", onDelete);
  document.getElementById("btn-approve").addEventListener("click", onApproveClick);
  // 1/10: דחייה עוברת דרך דיאלוג שואל-סיבה (onRejectClick), לא ישירות ל-runDecision
  document.getElementById("btn-reject").addEventListener("click", onRejectClick);
  document.getElementById("btn-cancel-approval").addEventListener("click", onCancelApproval);
  document.getElementById("btn-send-hr").addEventListener("click", onSendToHR);
  document.getElementById("btn-recalculate").addEventListener("click", onRecalculate);

  // 1/10: "סכום לאישור" עוקב אוטומטית אחרי "סכום בקשה" כל עוד המשתמש לא נגע בו
  // ידנית (state.amountApproveTouched, ראו populateForm/enterNewMode) - מתקן באג
  // אמיתי שהמשתמש דיווח עליו: ברגע ש"סכום לאישור" נשמר פעם אחת (וזה קורה בכל
  // שמירה רגילה - ראו buildFinanceData, F.AMOUNT_TO_APPROVE), הוא "ננעל" על הערך
  // ההוא לנצח ולא מתעדכן יותר כששמים סכום חדש ב"סכום בקשה" - כי הבדיקה
  // ב-runDecision (!data.amountToApprove) היא falsy-check, לא "זהה לערך הישן",
  // אז ערך תקוע כלשהו (למשל "1" מעריכה קודמת) תמיד "מנצח" ולא מתעדכן. כתוצאה
  // מכך, אישור בקשה היה יוצר רשומת תשלום/לוח קיזוזים עם הסכום **הישן**, לא עם
  // הסכום שבאמת מופיע עכשיו ב"סכום בקשה". ה-"input" (לא "change") מבטיח שזה
  // קורה תוך כדי הקלדה, ושה-listener על עצמו (למטה) לא "תופס" עדכון תוכנתי הזה
  // כאילו המשתמש הקליד ידנית (אירוע input לא נורה מ-.value= תוכנתי).
  document.getElementById("f-amount").addEventListener("input", function () {
    if (state.amountApproveTouched) { return; }
    document.getElementById("f-amount-approve").value = document.getElementById("f-amount").value;
  });
  document.getElementById("f-amount-approve").addEventListener("input", function () {
    state.amountApproveTouched = true;
  });

  // 1/10: "סכום אפשרי למקדמה" (ro-available) מתעדכן חי גם על עריכה ידנית של
  // "ימי חופש צבורים"/"סך שעות משולמות" - לא רק על בחירת עובד (ראו
  // onEmployeeSelected/recomputeAvailableAdvance).
  document.getElementById("f-off-days").addEventListener("input", recomputeAvailableAdvance);
  document.getElementById("f-paid-hours").addEventListener("input", recomputeAvailableAdvance);

  document.getElementById("btn-upload").addEventListener("click", function () {
    document.getElementById("file-input").click();
  });
  document.getElementById("file-input").addEventListener("change", onUploadFile);
  // 24/11: הסבר "מתי הקיזוז הראשון יתבצע" מתעדכן עם בחירת החודש
  document.getElementById("f-first-return-date").addEventListener("change", updateFirstReturnHint);

  document.getElementById("btn-add-comment").addEventListener("click", onAddComment);

  // דיאלוג אישור מותאם (showConfirmDialog/hideConfirmDialog) - כרגע משמש רק למחיקה
  document.getElementById("confirm-cancel").addEventListener("click", hideConfirmDialog);
  document.getElementById("confirm-overlay").addEventListener("click", function (evt) {
    if (evt.target === this) { hideConfirmDialog(); }
  });
  document.getElementById("confirm-ok").addEventListener("click", function () {
    var callback = confirmDialogCallback;
    if (confirmDialogNeedsInput) {
      var value = document.getElementById("confirm-input").value.trim();
      if (confirmDialogInputRequired && !value) {
        // שגיאה בתוך הדיאלוג עצמו, לא toast() - #modal-toast נמצא מתחת
        // ל-confirm-overlay (z-index נמוך יותר) ולא יוצג מעליו.
        document.getElementById("confirm-input-error").textContent = "יש למלא שדה זה";
        document.getElementById("confirm-input-error").style.display = "block";
        document.getElementById("confirm-input").focus();
        return;
      }
      hideConfirmDialog();
      if (typeof callback === "function") { callback(value); }
    } else if (confirmDialogApproveFields) {
      // 1/10: נלכדים *לפני* hideConfirmDialog (שמאפס את הדיאלוג) - מועברים
      // כפרמטרים ל-callback (ראו onApproveClick) שכותב אותם בחזרה לטופס הראשי.
      var amountApprove = num2(document.getElementById("confirm-amount-approve").value);
      var decisionDescription = document.getElementById("confirm-decision-description").value;
      hideConfirmDialog();
      if (typeof callback === "function") { callback(amountApprove, decisionDescription); }
    } else {
      hideConfirmDialog();
      if (typeof callback === "function") { callback(); }
    }
  });

  bindEmployeeAutocomplete();
}

/* ============================================================
   בחירת עובד - דרופדאון עם סינון חופשי (מוצא את השם בכל מקום בתוך המחרוזת, לא רק
   כקידומת). מבוסס על state.employeesByName שכבר נבנה ע"י loadEmployees. הבחירה
   בפועל קורית ב-mousedown על פריט (לא click) כי ה-blur של השדה קודם ל-click,
   ובלעדיו הרשימה הייתה נעלמת לפני שהקליק על הפריט מספיק להירשם.
   ============================================================ */
var employeeDropdownActiveIndex = -1;

// 1/10 (תיקון חיפוש עובדים): ראו הערה מלאה ב-HR (אותו תיקון בדיוק) - דיליי
// להקלדה (debounce) + מספר-רצף נגד תשובה ישנה שדורסת תוצאה חדשה יותר.
var employeeSearchDebounceTimer = null;
var employeeSearchSeq = 0;
var EMPLOYEE_SEARCH_MIN_CHARS = 2;

function bindEmployeeAutocomplete() {
  var input = document.getElementById("f-employee");

  input.addEventListener("focus", function () { scheduleEmployeeSearch(this.value); });

  input.addEventListener("input", function () {
    // הקלדה חופשית מבטלת בחירה קודמת - צריך לבחור מחדש מהרשימה (או להקליד התאמה
    // מדויקת ולצאת מהשדה - ראו ה-blur למטה) כדי ש-selectedEmployeeId יתעדכן שוב.
    state.selectedEmployeeId = null;
    scheduleEmployeeSearch(this.value);
  });

  input.addEventListener("blur", function () {
    var typedName = this.value.trim();
    // דיליי קצר: בלעדיו ה-blur מסתיר את הרשימה לפני שה-mousedown על פריט מספיק
    // להירשם - הבחירה בפועל קורית שם, לא כאן.
    setTimeout(function () {
      hideEmployeeDropdown();
      // נפילה חזרה: אם מה שהוקלד תואם *בדיוק* שם קיים ברשימה, פותרים אותו בכל
      // זאת גם בלי קליק מפורש - נוח למי שמכיר את השם המדויק ופשוט הקליד אותו.
      if (typedName && !state.selectedEmployeeId) {
        var id = state.employeesByName[typedName];
        if (id) {
          state.selectedEmployeeId = id;
          // 1/10: נפילה חזרה זו עוקפת את selectEmployee() (לא עוברת דרכה בכלל) -
          // בלי הקריאה המפורשת הזו, מילוי "מידע נוסף" לא היה מופעל כשהעובד נבחר
          // ככה (הקלדת שם מדויק + יציאה מהשדה, בלי קליק על פריט מהרשימה).
          onEmployeeSelected(id);
        } else {
          toast("יש לבחור עובד מתוך הרשימה", "error");
        }
      }
    }, 150);
  });

  input.addEventListener("keydown", function (evt) {
    if (evt.key === "Escape") { hideEmployeeDropdown(); return; }
    var items = document.querySelectorAll("#employee-dropdown .autocomplete-item");
    if (!items.length) { return; }
    if (evt.key === "ArrowDown") {
      evt.preventDefault();
      employeeDropdownActiveIndex = Math.min(employeeDropdownActiveIndex + 1, items.length - 1);
      highlightEmployeeDropdownItem(items);
    } else if (evt.key === "ArrowUp") {
      evt.preventDefault();
      employeeDropdownActiveIndex = Math.max(employeeDropdownActiveIndex - 1, 0);
      highlightEmployeeDropdownItem(items);
    } else if (evt.key === "Enter" && employeeDropdownActiveIndex >= 0 && items[employeeDropdownActiveIndex]) {
      evt.preventDefault();
      var picked = items[employeeDropdownActiveIndex];
      selectEmployee(picked.getAttribute("data-id"), picked.textContent);
    }
  });
}

// 1/10 (תיקון): נבנה מחדש - ראו הערה מלאה ב-HR (אותו תיקון בדיוק). במקום
// לסנן רשימה שנטענה מראש, כל הקלדה (אחרי דיליי קצר) שולחת חיפוש-שרת טרי.
function setEmployeeDropdownMessage(text) {
  var dropdown = document.getElementById("employee-dropdown");
  dropdown.innerHTML = "";
  employeeDropdownActiveIndex = -1;
  var empty = document.createElement("div");
  empty.className = "autocomplete-empty";
  empty.textContent = text;
  dropdown.appendChild(empty);
  dropdown.style.display = "block";
}

function scheduleEmployeeSearch(rawQuery) {
  clearTimeout(employeeSearchDebounceTimer);
  var q = rawQuery.trim();
  if (q.length < EMPLOYEE_SEARCH_MIN_CHARS) {
    employeeSearchSeq++;
    setEmployeeDropdownMessage("הקלד לפחות " + EMPLOYEE_SEARCH_MIN_CHARS + " תווים לחיפוש עובד");
    return;
  }
  setEmployeeDropdownMessage("מחפש...");
  employeeSearchDebounceTimer = setTimeout(function () {
    runEmployeeSearch(q);
  }, 300);
}

// 1/10 (תוקן שוב): עדיין 400, הפעם עם הודעה ספציפית - {"code":9250,
// "message":"Please enter a valid input for 'max_records' key..."}. אומת
// מול התיעוד הרשמי של Zoho: max_records מקבל רק 200 (ברירת מחדל)/500/1000 -
// לא כל מספר. 30 לא חוקי. שונה ל-200 (המינימום החוקי) - ראו הערה מלאה ב-HR.
var EMPLOYEE_SEARCH_DISPLAY_CAP = 40;

// 1/10: חיפוש "יזן אלנעאמי" (שם פרטי + רווח + שם משפחה) לא החזיר תוצאות -
// כי כל הביטוי (כולל הרווח) נבדק כמחרוזת אחת מול first_name/last_name/
// Employee_Tag_Finance בנפרד, ואף שדה לא מכיל את "יזן אלנעאמי" כמחרוזת
// רציפה אחת. תוקן ע"י פיצול השאילתה למילים (tokens) - כל מילה חייבת
// להתאים לפחות לאחד מהשדות (OR), וכל המילים ביחד חייבות להתקיים (AND).
// לדוגמה "יזן אלנעאמי" -> (first_name/last_name/tag מכיל "יזן") && (אותו
// דבר עבור "אלנעאמי") - "יזן" תואם first_name, "אלנעאמי" תואם last_name.
// סוגריים סביב כל קבוצת OR נחוצים כאן כדי לשלוט על סדר הפעולות בין && ל-||
// (מתועד רשמית ב-Zoho: "precedence... managed using parentheses") - זה שונה
// מהבאג הקודם (v64) שבו *כל* הביטוי (קבוצת OR יחידה, בלי AND) עטוף בסוגריים
// מיותרים; כאן הסוגריים חלק הכרחי מביטוי AND-of-OR אמיתי.
function buildEmployeeSearchCriteria(q) {
  var tokens = q.split(/\s+/).filter(function (t) { return t.length > 0; });
  // מילה בודדת: בלי סוגריים עוטפים - בדיוק כמו ב-v64/v65 (סוגריים מיותרים
  // סביב קבוצת OR יחידה, בלי AND אחריה, הם מה שגרם ל-400/2930 בעבר).
  if (tokens.length === 1) {
    var escapedSingle = tokens[0].replace(/"/g, '\\"');
    return 'Name.first_name.contains("' + escapedSingle + '") || ' +
      'Name.last_name.contains("' + escapedSingle + '") || ' +
      'Employee_Tag_Finance.contains("' + escapedSingle + '")';
  }
  // כמה מילים: AND בין קבוצות OR - כאן הסוגריים הכרחיים לשליטה בסדר
  // הפעולות (מתועד רשמית), לא עטיפה מיותרת.
  var groups = tokens.map(function (tok) {
    var escaped = tok.replace(/"/g, '\\"');
    return '(Name.first_name.contains("' + escaped + '") || ' +
      'Name.last_name.contains("' + escaped + '") || ' +
      'Employee_Tag_Finance.contains("' + escaped + '"))';
  });
  return groups.join(" && ");
}

function runEmployeeSearch(q) {
  var seq = ++employeeSearchSeq;
  var criteria = buildEmployeeSearchCriteria(q);
  return ZOHO.CREATOR.DATA.getRecords({
    app_name: HR_APP,
    report_name: HR_EMPLOYEES_REPORT,
    criteria: criteria,
    max_records: 200, // 1/10: היחיד מבין שלושת הערכים החוקיים (200/500/1000) שהגיוני כאן
    field_config: "all"
  }).then(function (response) {
    if (seq !== employeeSearchSeq) { return; }
    if (response.code === 3001) { renderEmployeeSearchResults([], q); return; }
    if (response.code !== 3000) { throw response; }
    var results = response.data || [];
    results.forEach(function (rec) {
      var name = formatEmployeeName(rec);
      state.employeesById[rec.ID] = name;
      state.employeesByName[name] = rec.ID;
      state.employeesData[rec.ID] = rec;
    });
    renderEmployeeSearchResults(results, q);
  }).catch(function (err) {
    if (seq !== employeeSearchSeq) { return; }
    console.warn("[חיפוש עובדים] נכשל עבור \"" + q + "\":", err);
    setEmployeeDropdownMessage("שגיאה בחיפוש עובדים");
  });
}

function renderEmployeeSearchResults(records, query) {
  var dropdown = document.getElementById("employee-dropdown");
  dropdown.innerHTML = "";
  employeeDropdownActiveIndex = -1;

  if (!records.length) {
    var empty = document.createElement("div");
    empty.className = "autocomplete-empty";
    empty.textContent = query ? "לא נמצאו עובדים תואמים" : "הקלד שם לחיפוש";
    dropdown.appendChild(empty);
  } else {
    var shown = records.slice(0, EMPLOYEE_SEARCH_DISPLAY_CAP);
    shown.forEach(function (rec) {
      var name = formatEmployeeName(rec);
      var item = document.createElement("div");
      item.className = "autocomplete-item";
      item.textContent = name;
      item.setAttribute("data-id", rec.ID);
      item.addEventListener("mousedown", function (evt) {
        evt.preventDefault(); // מונע מה-input לאבד פוקוס (blur) לפני שהבחירה נקלטת
        selectEmployee(rec.ID, name);
      });
      dropdown.appendChild(item);
    });
    if (records.length > shown.length) {
      var more = document.createElement("div");
      more.className = "autocomplete-empty";
      more.textContent = "יש עוד תוצאות (" + records.length + ") - הקלד תווים נוספים לצמצום";
      dropdown.appendChild(more);
    }
  }
  dropdown.style.display = "block";
}

function highlightEmployeeDropdownItem(items) {
  items.forEach(function (item, idx) {
    item.classList.toggle("active", idx === employeeDropdownActiveIndex);
  });
  if (items[employeeDropdownActiveIndex]) {
    items[employeeDropdownActiveIndex].scrollIntoView({ block: "nearest" });
  }
}

function selectEmployee(id, name) {
  document.getElementById("f-employee").value = name;
  state.selectedEmployeeId = id;
  hideEmployeeDropdown();
  onEmployeeSelected(id);
}

function hideEmployeeDropdown() {
  document.getElementById("employee-dropdown").style.display = "none";
}

/* ============================================================
   זיהוי המשתמש המחובר לווידג'ט (Pele_User, אפליקציית crm) - לתיוג תגובות חדשות
   ולאכיפת "עריכה/מחיקה רק על תגובה של עצמך". נפתר פעם אחת בטעינה הראשונית.

   30/9: אחרי כמה סבבי אבחון בפועל (ראו README) הסתבר שזה *לא* ניתן לפתרון בצד
   הלקוח בכלל: getInitParams() מחזיר רק אימייל, אבל שדה User (סוג Users) מאוחסן
   כ"שם משתמש"/Login ID (למשל "peleways" - אומת מול נתונים אמיתיים בקונסול) -
   שני ערכים בלי שום קשר נגזר ביניהם. הפתרון: Custom API של Deluge (בדיוק כמו
   FILE_PREVIEW_CUSTOM_API למעלה, לתצוגת קבצים) שרץ בצד השרת, שם Deluge כן תומך
   רשמית בהשוואת שדה Users מול zoho.loginuser ישירות. **קריטי**: ה-Custom API
   חייב Authentication מסוג **OAuth2** (לא Public Key!) - עם Public Key הקריאה
   כן מצליחה, אבל zoho.loginuser בתוך הפונקציה חוזר כמחרוזת "Public" (מצב אנונימי
   מכוון של Zoho), לא כזיהוי אמיתי. עם OAuth2 (User Scope: All users), הקריאה
   דורשת משתמש Zoho מחובר - בדיוק המצב שבו הווידג'ט תמיד רץ ממילא - כך שאין יותר
   צורך ב-public_key בקריאה מה-JS בכלל. אם הזיהוי נכשל בכל זאת (כל סיבה שהיא) -
   זה *לא* חוסם שום דבר: פשוט לא נדע לתייג תגובות חדשות בשם המשתמש, ולא נציג
   כפתורי עריכה/מחיקה על אף תגובה.
   ============================================================ */
function resolveCurrentPeleUser() {
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: CURRENT_PELE_USER_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json"
  }).then(function (response) {
    console.info("[זיהוי משתמש] תשובת ה-Custom API (getCurrentPeleUser):", response);
    var result = (response && response.result) || response;
    if (!result || !result.ID) {
      console.warn("[זיהוי משתמש] ה-Custom API לא החזיר רשומת Pele_User תואמת (ראו התשובה המלאה למעלה) - " +
        "יתכן שאין רשומה ב-Pele_Users עם User == המשתמש המחובר. תגובות חדשות יישמרו בלי מחבר מזוהה.");
      return;
    }
    state.currentPeleUserId = result.ID;
    state.currentPeleUserName = result[PU.NAME] || result.Pele_User_Name || "";
    console.info("[זיהוי משתמש] זוהה בהצלחה:", state.currentPeleUserName, "(ID " + state.currentPeleUserId + ")");
  }).catch(function (err) {
    console.warn("[זיהוי משתמש] קריאה ל-Custom API (getCurrentPeleUser) נכשלה - ראו את השגיאה המלאה כדי לבדוק אם " +
      "זו בעיית הרשאות (User Scope) או הגדרת ה-Custom API. תגובות חדשות יישמרו בינתיים בלי מחבר מזוהה:", err);
  });
}

/* ============================================================
   עובדים (לרשימת הבחירה בטופס)
   1/10 (תיקון): loadEmployees() הישנה (טעינת-הכל-מראש, max_records:200)
   הוסרה מכאן לגמרי - עם 1034 עובדים בפועל זה פספס 834 מהם. הוחלפה בחיפוש
   חי מול השרת תוך כדי הקלדה - ראו scheduleEmployeeSearch/runEmployeeSearch,
   ליד bindEmployeeAutocomplete.
   ============================================================ */

// 1/10: תעריפים גלובליים (לא תלויי-עובד) - תעריף שעה ותעריך יום חופשה, לפי
// הפונקציה שסופקה (API.getAdvanceRequestRates, אפליקציית finance): returnMap עם
// hourRate->Hour_Rate ו-dayRate->Off_Day_Value. נכשל בשקט (רק אזהרה בקונסול) אם
// ה-Custom API עדיין לא הוגדר/אין publicKey - שאר הווידג'ט ממשיך לעבוד, רק
// התעריפים יישארו 0 עד שימולאו ידנית/יתוקן ה-Custom API.
function loadAdvanceRates() {
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: ADVANCE_RATES_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    public_key: ADVANCE_RATES_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    state.advanceRates.hourRate = Number(result && result.hourRate) || 0;
    state.advanceRates.offDayValue = Number(result && result.dayRate) || 0;
  }).catch(function (err) {
    console.warn("[מידע נוסף] טעינת תעריפים גלובליים (getAdvanceRequestRates) נכשלה - " +
      "ראו את השגיאה המלאה. ייתכן שה-Custom API עדיין לא הוגדר או שה-publicKey " +
      "לא מולא ב-app.js (ADVANCE_RATES_CUSTOM_API). תעריף יום חופשה/שעה יישארו 0 בינתיים:", err);
  });
}

// 1/10: מקדמות פתוחות - תלוי בעובד הספציפי, לפי הפונקציה שסופקה
// (API.getOpenAdvancesByEmployeeId, אפליקציית finance): returnMap עם
// totalValue->Open_Advance_Value. נקרא מחדש בכל בחירת עובד (לא קאש גלובלי, כמו
// loadAdvanceRates למעלה) - ראו onEmployeeSelected. מעדכן גם את התצוגה (ro-open-
// advance) וגם את "סכום אפשרי למקדמה" (recomputeAvailableAdvance) כשהתשובה חוזרת.
// 1/10 (תיקון): empID נשלח כעת כ-String, לא Number - אותו באג דיוק שתועד כבר
// ב-getSortValue (Number() מאבד דיוק על מזהי Zoho עד 19 ספרות). אומת בפועל
// מול הקונסול בצד HR: Number("4535407000012979111") -> "...979000" (!) - כל
// קריאה עם Number(empId) שלחה מזהה עובד שגוי, שמעולם לא התאים לאף רשומה
// אמיתית (לא ב-getOpenAdvancesByEmployeeId ולא ב-getAttendenceForEmpbyMonth).
function fetchOpenAdvanceValue(empId) {
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: OPEN_ADVANCES_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    payload: { empID: String(empId) },
    public_key: OPEN_ADVANCES_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    state.openAdvanceValue = Number(result && result.totalValue) || 0;
  }).catch(function (err) {
    state.openAdvanceValue = 0;
    console.warn("[מידע נוסף] טעינת מקדמות פתוחות (getOpenAdvancesByEmployeeId) נכשלה " +
      "עבור עובד #" + empId + " - ראו את השגיאה המלאה. ייתכן שה-Custom API עדיין לא " +
      "הוגדר או שה-publicKey לא מולא ב-app.js (OPEN_ADVANCES_CUSTOM_API):", err);
  }).then(function () {
    // רק אם עדיין אותו עובד נבחר כרגע (לא השתנה בזמן שהקריאה הייתה "באוויר")
    if (String(state.selectedEmployeeId) === String(empId)) {
      document.getElementById("ro-open-advance").textContent = disp2(state.openAdvanceValue);
      recomputeAvailableAdvance();
    }
  });
}

// 1/10 (תוספת שנייה): סך שעות משולמות (f-paid-hours) - לפי הפונקציה שסופקה
// (API.getAttendenceForEmpbyMonth, אפליקציית attendence): סוכמת Net_Hours על
// פני Shift_Summary של העובד בטווח חודש קלנדרי אחד. monthNumber/year הם
// **החודש הנוכחי** (לא נגזרים מהרשומה/מהטופס בשום צורה) - הוחלט במפורש ע"י
// הלקוח (1/10), אחרי שהבהיר שהשדות ששימשו לכך בקוד המקורי (Request_Month_Name/
// Request_Year) לא רלוונטיים אצלנו בכלל. נקרא מחדש בכל בחירת עובד, באותו זמן
// בדיוק כמו fetchOpenAdvanceValue (לא תלוי בה, לא ממתין לה).
// 1/10 (תיקון): empID כ-String - ראו הערה מלאה ב-fetchOpenAdvanceValue למעלה.
function fetchTotalPaidHours(empId) {
  var today = new Date();
  var payload = {
    monthNumber: today.getMonth() + 1,
    year: today.getFullYear(),
    empID: String(empId)
  };
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: ATTENDANCE_HOURS_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    payload: payload,
    public_key: ATTENDANCE_HOURS_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    var hours = Number(result && result.workingHours) || 0;
    // 1/10: אבחון זמני לבאג "כולם מקבלים 0 שעות" - ראו הערה מלאה ב-HR (אותה
    // תוספת בדיוק). מדפיסים payload+תשובה גולמית+hours מחולץ, כדי להבדיל בין
    // כישלון קריאה, אי-התאמת empID מול attendence (shiftCount=0), או שם שדה שונה.
    console.log("[מידע נוסף] getAttendenceForEmpbyMonth - payload שנשלח:", payload,
      "תשובה גולמית:", response, "workingHours מחולץ:", hours);
    return hours;
  }).catch(function (err) {
    console.warn("[מידע נוסף] טעינת שעות משולמות החודש (getAttendenceForEmpbyMonth) נכשלה " +
      "עבור עובד #" + empId + " - ראו את השגיאה המלאה. ייתכן שה-Custom API עדיין לא " +
      "הוגדר או שה-publicKey לא מולא ב-app.js (ATTENDANCE_HOURS_CUSTOM_API):", err);
    return 0;
  }).then(function (hours) {
    // רק אם עדיין אותו עובד נבחר כרגע (לא השתנה בזמן שהקריאה הייתה "באוויר")
    if (String(state.selectedEmployeeId) === String(empId)) {
      document.getElementById("f-paid-hours").value = num2(hours);
      recomputeAvailableAdvance();
    }
  });
}

/* ============================================================
   מילוי אוטומטי של "מידע נוסף" ברגע שבוחרים עובד בטופס (1/10, "מאוד מאוד חשוב"
   לפי בקשת המשתמש) - ארבעה מקורות נתונים שונים, כל אחד מטופל בנפרד:
   1. ימי חופש צבורים (f-off-days) <- Acc_Vecation_Days מרשומת העובד, כבר בקאש
      (state.employeesData) - בלי קריאת רשת, מיידי.
   2. תעריך יום חופשה/תעריף שעה (ro-off-day-value/ro-hour-rate) <- תעריפים
      גלובליים, כבר בקאש (state.advanceRates, נטען פעם אחת בטעינת הווידג'ט) -
      בלי קריאת רשת, מיידי.
   3. מקדמות פתוחות (ro-open-advance) <- תלוי-עובד, קריאת שרת טרייה בכל בחירה
      (fetchOpenAdvanceValue) - לא מיידי, מתעדכן כשהתשובה חוזרת.
   4. סך שעות משולמות (f-paid-hours) <- שעות עבודה בחודש הנוכחי, קריאת שרת
      טרייה בכל בחירה (fetchTotalPaidHours, במקביל ל-3, לא תלויה בה) - לא
      מיידי, מתעדכן כשהתשובה חוזרת.
   "סכום אפשרי למקדמה" (ro-available) מחושב תמיד בצד הלקוח (recomputeAvailableAdvance),
   לא מגיע משרת - מופעל מיד אחרי (1)+(2) (עם ערכי 3+4 זמניים/0), ושוב בנפרד
   בכל פעם ש-3 או 4 מסיימות (לא מחכה ששתיהן יחד - מתעדכן בהדרגה).
   ============================================================ */
function onEmployeeSelected(id) {
  if (!id) { return; }

  var empRec = state.employeesData[id];
  var accVacationDays = empRec ? Number(empRec.Acc_Vecation_Days) : NaN;
  // 1/10: אבחון זמני לבאג "כולם מקבלים 0" - ראו הערה מלאה ב-HR (אותה תוספת
  // בדיוק). undefined (לא "0" אמיתי) מצביע על Linkname לא נכון בטופס Employees.
  if (isNaN(accVacationDays)) {
    console.warn("[מידע נוסף] ימי חופש צבורים: empRec.Acc_Vecation_Days =",
      empRec && empRec.Acc_Vecation_Days, "(עובד #" + id + "). מפתחות קיימים ברשומה:",
      empRec && Object.keys(empRec));
  }
  document.getElementById("f-off-days").value = isNaN(accVacationDays) ? 0 : num2(accVacationDays);
  // 24/11: שיטת תשלום לפי "צק במקום העברה" בכרטיס העובד (כבר בקאש מהחיפוש)
  document.getElementById("f-payment-method").value = ""; // עובד חדש - לא לגרור את הערך של הקודם
  applyPaymentMethodFromEmployee(empRec);

  state.offDayValue = state.advanceRates.offDayValue || 0;
  state.hourRate = state.advanceRates.hourRate || 0;
  document.getElementById("ro-off-day-value").textContent = disp2(state.offDayValue);
  document.getElementById("ro-hour-rate").textContent = disp2(state.hourRate);

  // מתאפסים זמנית (עד ששתי הקריאות הטריות למטה חוזרות) - כדי לא "לגרור" בטעות
  // את הערכים של העובד הקודם שהיה בטופס.
  state.openAdvanceValue = 0;
  document.getElementById("ro-open-advance").textContent = "-";
  document.getElementById("f-paid-hours").value = "";

  recomputeAvailableAdvance();
  fetchOpenAdvanceValue(id);
  fetchTotalPaidHours(id);
}

// נוסחה זהה (רק בסדר איברים שונה) בשתי האפליקציות, לפי הנוסחה שסופקה:
// Off_Day_Value * Off_Days_Listed + Hour_Rate * Total_Paid_Hours - Open_Advance_Value
function computeAvailableValueAdvance(offDaysListed, paidHours) {
  return (Number(state.offDayValue) || 0) * (Number(offDaysListed) || 0) +
    (Number(state.hourRate) || 0) * (Number(paidHours) || 0) -
    (Number(state.openAdvanceValue) || 0);
}

// מחשב מחדש ומציג את "סכום אפשרי למקדמה" - נקרא מ-onEmployeeSelected/
// fetchOpenAdvanceValue (בחירת עובד) וגם מה-listener על f-off-days/f-paid-hours
// (עריכה ידנית של אחד מהם, ראו bindEvents) כדי שהתצוגה תמיד תהיה עדכנית.
function recomputeAvailableAdvance() {
  var offDaysListed = document.getElementById("f-off-days").value;
  var paidHours = document.getElementById("f-paid-hours").value;
  document.getElementById("ro-available").textContent =
    disp2(computeAvailableValueAdvance(offDaysListed, paidHours));
}

// 4/10 ("רענון נתונים", תוקן בהמשך אותו יום לפי בירור עם המשתמש): מריצה מחדש
// את **ארבעת** מקורות הנתונים שמחושבים/נשלפים עבור העובד הנבחר - תעריפים
// גלובליים, מקדמות פתוחות, שעות משולמות החודש הנוכחי, **וגם ימי חופש
// צבורים**. בהתחלה f-off-days הוחרג בכוונה (הנחה שזה קלט-בקשה של המשתמש),
// אבל הוברר (ולפי השם - "צבורים", לא "מבוקשים") שזה בעצם מאזן נוכחי של
// העובד בטופס Employees, שעלול לעלות/לרדת בדיוק כמו מקדמות פתוחות/שעות -
// ולכן נכלל גם הוא. משתמשת שוב ב-fetchOpenAdvanceValue/fetchTotalPaidHours
// הקיימות (כבר בנויות להיקרא-מחדש בבטחה - בודקות ש-state.selectedEmployeeId
// לא השתנה בינתיים לפני שמיישמות תוצאה), מוסיפה את היישום החסר של
// loadAdvanceRates (שם הפונקציה הזו מעדכנת רק את הקאש הגלובלי
// state.advanceRates, לא את state.offDayValue/hourRate/התצוגה - בדיוק כמו
// ב-onEmployeeSelected), ומוסיפה פונקציה חדשה - fetchAccVacationDays -
// ששולפת טרייה את הרשומה (לא מהקאש state.employeesData, שמתעדכן רק כשהעובד
// נמצא דרך חיפוש ועשוי להיות ישן).
function refreshComputedFields(empId) {
  return Promise.all([
    loadAdvanceRates(),
    fetchOpenAdvanceValue(empId),
    fetchTotalPaidHours(empId),
    fetchAccVacationDays(empId)
  ]).then(function () {
    state.offDayValue = state.advanceRates.offDayValue || 0;
    state.hourRate = state.advanceRates.hourRate || 0;
    document.getElementById("ro-off-day-value").textContent = disp2(state.offDayValue);
    document.getElementById("ro-hour-rate").textContent = disp2(state.hourRate);
    recomputeAvailableAdvance();
  });
}

// 4/10 (תוספת שנייה, "רענון נתונים"): שליפה טרייה של "ימי חופש צבורים"
// (Acc_Vecation_Days) ישירות מרשומת העובד בטופס Employees - ולא מהקאש
// (state.employeesData), שנבנה ע"י runEmployeeSearch ומתעדכן רק כשהעובד
// נמצא דרך חיפוש, ולכן עשוי להיות ישן בדיוק כמו שאר השדות שמרעננים כאן.
// אותו דפוס הגנה מפני תשובה "תקועה" כמו fetchOpenAdvanceValue/
// fetchTotalPaidHours: בודקת ש-state.selectedEmployeeId לא השתנה בינתיים
// לפני שמיישמת תוצאה.
function fetchAccVacationDays(empId) {
  // 24/11: השליפה עצמה הועברה ל-fetchEmployeeRecord (משותפת גם לשיטת התשלום)
  return fetchEmployeeRecord(empId).then(function (rec) {
    if (String(state.selectedEmployeeId) !== String(empId)) { return; } // העובד הנבחר השתנה בינתיים
    if (!rec) { return; } // שגיאה/לא נמצא - משאירים את הערך הקיים בטופס כמו שהוא, לא דורסים בלי צורך
    var accVacationDays = Number(rec.Acc_Vecation_Days);
    document.getElementById("f-off-days").value = isNaN(accVacationDays) ? 0 : num2(accVacationDays);
    applyPaymentMethodFromEmployee(rec); // 24/11: גם שיטת התשלום מתרעננת
    recomputeAvailableAdvance();
  });
}

// 4/10: כפתור "רענון נתונים" - לפי בקשה מפורשת: הערכים המחושבים/נשלפים
// אוטומטית (תעריפים/מקדמות פתוחות/שעות משולמות/ימי חופש צבורים) נקבעים פעם
// אחת בלבד (בבחירת העובד, או ביצירה האוטומטית מהצד השני) ולא מתעדכנים לבד
// אחר כך - אם הבקשה יושבת זמן-מה לפני אישור, הם עלולים להיות לא עדכניים.
// מרעננת אותם ו**שומרת** (בשתי האפליקציות, כמו שמירה רגילה) - לא רק מציגה
// בלי לשמור. חסומה על בקשה מאושרת/דחויה (גם ב-refreshUIState למטה - הגנה
// כפולה, כמו שאר הכפתורים).
function onRecalculate() {
  if (state.mode !== "existing") { return; }
  if (state.status === STATUS.APPROVED || state.status === STATUS.REJECTED) { return; }
  if (!state.selectedEmployeeId) {
    toast("יש לבחור עובד לפני רענון הנתונים", "error");
    return;
  }

  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  setBusy(true);
  refreshComputedFields(state.selectedEmployeeId).then(function () {
    return updateInBoth(readFormData()); // נקרא מחדש - f-paid-hours/f-off-days כבר התעדכנו ברענון
  }).then(function () {
    setBusy(false);
    captureFormSnapshot();
    toast("הנתונים רועננו ונשמרו", "success");
    refreshUIState();
  }).catch(function (e) {
    setBusy(false);
    toast("שגיאה ברענון הנתונים: " + errMsg(e), "error");
  });
}

function formatEmployeeName(rec) {
  var nameField = rec.Name;
  if (nameField && typeof nameField === "object") {
    var full = [nameField.first_name, nameField.last_name].filter(Boolean).join(" ");
    if (full) { return full; }
  } else if (typeof nameField === "string" && nameField.trim()) {
    return nameField.trim();
  }
  if (rec.Employee_Tag_Finance) { return String(rec.Employee_Tag_Finance); }
  return "עובד #" + rec.ID;
}

/* ============================================================
   מסך רשימה - טעינת כל הרשומות, מיון/סינון, ורינדור הטבלה
   ============================================================ */
function loadAllRecords() {
  // 24/11: דרך Custom API (AdvanceFlow.readData, part=requests) - שני הצדדים
  setListLoading(true);
  return apiReadAll("requests").then(function (res) {
    setListLoading(false);
    state.allRecords = decodeList(res.rows, decodeRequest, res.employees);
    state.reqEmployees = res.employees || {}; // 25/11: שמות עובדים לטאב הקיזוזים
    // 03/12: מספר צק ותאריך אישור מקדמה (מהמקדמה של הבקשה) לעמודות בטבלה
    var advMap = res.adv || {};
    state.allRecords.forEach(function (rec) {
      var a = advMap[String(rec.ID)];
      rec._advDate = a ? normDate(a[0]) : "";
      rec._checkNo = a ? String(a[1] == null ? "" : a[1]).trim() : "";
    });
    if (res.capped) { console.warn("[רשימה] הוצגו " + state.allRecords.length + " הבקשות האחרונות בלבד (מגבלת שרת)"); }
    renderTable();
  }).catch(function (err) {
    setListLoading(false);
    toast("שגיאה בטעינת רשימת הבקשות: " + errMsg(err), "error");
  });
}

function setListLoading(isLoading) {
  document.getElementById("list-loading").style.display = isLoading ? "block" : "none";
}

// הופך רשומה גולמית משרת Zoho לאובייקט "שטוח" ונוח למיון/סינון/תצוגה בטבלה
function normalizeRecord(rec) {
  return {
    raw: rec,
    id: rec.ID,
    employee: getLookupDisplay(rec[F.EMPLOYEE]) || "",
    amount: Number(rec[F.REQUEST_AMOUNT]) || 0,
    date: rec[F.REQUEST_DATE] || "",
    dateSort: fromCreatorDate(rec[F.REQUEST_DATE]), // ISO (YYYY-MM-DD), נוח למיון מחרוזתי
    // תאריך יצירת הרשומה (30/9, עמודה חדשה לפי בקשה) - שדה המערכת המובנה של Zoho
    // (Added_Time), קיים אוטומטית על כל רשומה בלי הגדרה נוספת. מוצג כמו שהוא חוזר
    // מהשרת בלי לנסות לפרסר/לעצב מחדש - מאותה סיבה בדיוק שגם ב-Added_Time של
    // תגובות (ראו loadComments/renderComments): הפורמט המדויק לא אומת, ופרסור
    // ידני חשוף לאותם כאבי ראש שכבר היו בפרויקט עם פורמטי תאריך לא-צפויים. אין לו
    // תמיכת מיון (בכוונה, מאותה סיבה - ראו גם עמודת "קובץ" שגם היא בלי data-sort).
    createdAt: rec.Added_Time || "",
    paymentMethod: rec[F.PAYMENT_METHOD] || "",
    // 03/12: מהמקדמה של הבקשה (קיימת רק אחרי אישור)
    checkNumber: rec._checkNo || "",
    approvalDate: rec._advDate || "",
    approvalDateSort: rec._advDate ? fromCreatorDate(rec._advDate) : "",
    status: rec[F.STATUS] || STATUS.PENDING,
    // 24/11: יתרה לקיזוז - null כשלא רלוונטי (לא אושרה / הקיזוזים עוד לא נטענו)
    remaining: remainingForRow(rec),
    description: rec[F.DESCRIPTION] || "",
    hasFile: !!rec[F.FILE]
  };
}

/* ============================================================
   23/12: סנן "תאריך אישור מקדמה" - תקופות יחסיות להיום (מחושבות מחדש בכל
   רינדור) או טווח תאריכים חופשי. התאריך קיים רק בבקשות שאושרו, ולכן:
   - בחירת תקופה כשהסטטוס הוא לטיפול/ממתין/נדחה מעבירה את הסטטוס ל"אושר".
   - בחירת סטטוס כזה מאפסת את סנן התאריך. בלי זה הרשימה הייתה יוצאת ריקה.
   ============================================================ */
function approvalRange() {
  var mode = document.getElementById("filter-approval").value;
  if (!mode) { return null; }
  var t = new Date();
  var y = t.getFullYear(), m = t.getMonth(), d = t.getDate();
  // new Date מגלגל לבד ימים/חודשים שליליים; יום 0 = היום האחרון של החודש הקודם
  function iso(yy, mm, dd) {
    var x = new Date(yy, mm, dd);
    return x.getFullYear() + "-" + pad2(x.getMonth() + 1) + "-" + pad2(x.getDate());
  }
  if (mode === "today") { return { from: iso(y, m, d), to: iso(y, m, d) }; }
  if (mode === "last7") { return { from: iso(y, m, d - 6), to: iso(y, m, d) }; }
  if (mode === "last30") { return { from: iso(y, m, d - 29), to: iso(y, m, d) }; }
  if (mode === "month") { return { from: iso(y, m, 1), to: iso(y, m + 1, 0) }; }
  if (mode === "prevMonth") { return { from: iso(y, m - 1, 1), to: iso(y, m, 0) }; }
  if (mode === "year") { return { from: iso(y, 0, 1), to: iso(y, 11, 31) }; }
  var from = document.getElementById("filter-approval-from").value;
  var to = document.getElementById("filter-approval-to").value;
  if (!from && !to) { return null; } // טווח שעוד לא מולא - לא מסנן
  if (from && to && from > to) { return { from: to, to: from }; }
  return { from: from, to: to };
}

function onApprovalFilterChange() {
  var mode = document.getElementById("filter-approval").value;
  document.getElementById("filter-approval-range").style.display = mode === "custom" ? "flex" : "none";
  var statusEl = document.getElementById("filter-status");
  if (mode && statusEl.value && statusEl.value !== STATUS.APPROVED) { statusEl.value = STATUS.APPROVED; }
  renderTable();
}

function syncApprovalWithStatus() {
  var status = document.getElementById("filter-status").value;
  if (!status || status === STATUS.APPROVED) { return; }
  document.getElementById("filter-approval").value = "";
  document.getElementById("filter-approval-range").style.display = "none";
}

function applyFilters(rows) {
  var approval = approvalRange();
  var idQ = document.getElementById("filter-id").value.trim();
  var employeeQ = document.getElementById("filter-employee").value.trim().toLowerCase();
  var descQ = document.getElementById("filter-description").value.trim().toLowerCase();
  var checkQ = document.getElementById("filter-check").value.trim();
  var pmQ = document.getElementById("filter-payment-method").value;
  var statusQ = document.getElementById("filter-status").value;

  return rows.filter(function (r) {
    if (idQ && String(r.id).indexOf(idQ) === -1) { return false; }
    if (employeeQ && r.employee.toLowerCase().indexOf(employeeQ) === -1) { return false; }
    if (descQ && r.description.toLowerCase().indexOf(descQ) === -1) { return false; }
    if (checkQ && r.checkNumber.indexOf(checkQ) === -1) { return false; }
    if (pmQ && r.paymentMethod !== pmQ) { return false; }
    if (statusQ && statusGroup(r.status) !== statusQ) { return false; }
    if (approval) {
      if (!r.approvalDateSort) { return false; }
      if (approval.from && r.approvalDateSort < approval.from) { return false; }
      if (approval.to && r.approvalDateSort > approval.to) { return false; }
    }
    return true;
  });
}

function getSortValue(row, key) {
  if (key === "date") { return row.dateSort; }
  if (key === "approvalDate") { return row.approvalDateSort; }
  // 1/10, תוקן (לפי בקשה: "בכספים אם אני יוצר בקשה חדשה היא מופיעה למטה"): היה
  // Number(row.id) - אבל מזהי רשומות של Zoho יכולים להגיע עד כ-19 ספרות, הרבה
  // מעבר ל-Number.MAX_SAFE_INTEGER (כ-16 ספרות, 9007199254740991) - בדיוק אותה
  // בעיית איבוד-דיוק שכבר תועדה כאן פעם אחת (ראו README, זיהוי משתמש מחובר,
  // 4535407000010076006 -> 4535407000010076000 אחרי Number()). שתי רשומות
  // שנוצרו קרוב זו לזו עלולות "להתעגל" לאותו Number - המיון אז מתייחס אליהן
  // כ"שוות" ונופל חזרה לסדר שבו השרת החזיר אותן (שלא בהכרח הכי-חדש-קודם), בדיוק
  // התסמין שדווח. BigInt שומר על דיוק מלא לכל אורך המספר, בלי קירוב.
  if (key === "remaining") { return row.remaining == null ? -1 : row.remaining; }
  if (key === "id") {
    try { return BigInt(row.id); } catch (e) { return Number(row.id) || 0; }
  }
  return row[key];
}

function sortRows(rows) {
  var key = state.sortKey || "id";
  var dir = state.sortDir === "asc" ? 1 : -1;
  return rows.slice().sort(function (a, b) {
    var av = getSortValue(a, key);
    var bv = getSortValue(b, key);
    if (av === bv) { return 0; }
    if (typeof av === "string" || typeof bv === "string") {
      return String(av).localeCompare(String(bv), "he") * dir;
    }
    return (av > bv ? 1 : -1) * dir;
  });
}

// אייקון "קיים קובץ מצורף" בעמודת "קובץ" ברשימה (30/9, לפי בקשה - החליף נקודה
// כחולה, .file-dot, שהוסרה). SVG אטב-נייר (Feather Icons, MIT) - stroke="currentColor"
// כדי שהצבע יגיע לגמרי מ-CSS (.file-icon ב-style.css), לא מוטבע בתוך ה-SVG עצמו.
var FILE_ICON_SVG = '<svg class="file-icon" viewBox="0 0 24 24" fill="none" ' +
  'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ' +
  'aria-hidden="true"><title>קיים קובץ מצורף</title>' +
  '<path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"></path>' +
  '</svg>';

function renderTable() {
  var rows = state.allRecords.map(normalizeRecord);
  rows = applyFilters(rows);
  rows = sortRows(rows);
  state.filtered = rows;

  var tbody = document.getElementById("records-tbody");
  tbody.innerHTML = "";

  document.getElementById("list-empty-state").style.display = rows.length ? "none" : "block";

  rows.forEach(function (row, idx) {
    var tr = document.createElement("tr");
    tr.className = "data-row";
    tr.innerHTML =
      "<td>" + escapeHtml(row.id) + "</td>" +
      "<td>" + escapeHtml(row.employee || "-") + "</td>" +
      "<td>" + formatCurrency(row.amount) + "</td>" +
      "<td>" + escapeHtml(row.date || "-") + "</td>" +
      "<td>" + escapeHtml(row.createdAt || "-") + "</td>" +
      "<td>" + escapeHtml(row.paymentMethod || "-") + "</td>" +
      "<td class=\"num\">" + escapeHtml(row.checkNumber || "-") + "</td>" +
      "<td class=\"num\">" + escapeHtml(row.approvalDate || "-") + "</td>" +
      "<td>" + statusBadgeHtml(row.status) + "</td>" +
      "<td class=\"col-returns\">" + returnsCellHtml(row) + "</td>" +
      "<td class=\"col-remaining\">" + remainingCellHtml(row) + "</td>" +
      "<td class=\"desc-cell\" title=\"" + escapeHtml(row.description) + "\">" + escapeHtml(truncate(row.description, 40)) + "</td>" +
      "<td class=\"col-file\">" + (row.hasFile ? FILE_ICON_SVG : "") + "</td>";
    tr.addEventListener("click", function () { openModal(idx); });
    tbody.appendChild(tr);
  });

  var totalBadge = document.getElementById("total-count-badge");
  totalBadge.textContent = (rows.length === state.allRecords.length)
    ? String(rows.length)
    : rows.length + " / " + state.allRecords.length;

  renderStatusSummary();
  updateSortIndicators();
  renderReturnsView(); // 25/11: טאב הקיזוזים מתעדכן מאותם נתונים
}

function updateSortIndicators() {
  document.querySelectorAll("#records-table thead .header-row th[data-sort]").forEach(function (th) {
    th.classList.remove("sorted-asc", "sorted-desc");
    if (th.getAttribute("data-sort") === state.sortKey) {
      th.classList.add(state.sortDir === "asc" ? "sorted-asc" : "sorted-desc");
    }
  });
}

// 21/10: שורת סיכום + צ'יפים לסינון סטטוס (בסגנון ווידג'ט הנוכחות). מחושב מכל
// הבקשות שנטענו (לא רק המסוננות), כדי שהמספרים לא "יקפצו" בזמן סינון.
function renderStatusSummary() {
  var all = state.allRecords.map(normalizeRecord);
  var c = { draft: 0, pending: 0, approved: 0, rejected: 0, draftSum: 0, pendingSum: 0, approvedSum: 0 };
  all.forEach(function (r) {
    if (r.status === STATUS.APPROVED) { c.approved++; c.approvedSum += r.amount; }
    else if (r.status === STATUS.REJECTED) { c.rejected++; }
    else if (r.status === STATUS.DRAFT) { c.draft++; c.draftSum += r.amount; }
    else { c.pending++; c.pendingSum += r.amount; }
  });
  var set = function (id, v) { var el = document.getElementById(id); if (el) { el.textContent = v; } };
  set("st-draft", c.draft);
  set("st-draft-sum", formatCurrency(c.draftSum));
  set("chip-n-draft", c.draft);
  set("st-pending", c.pending);
  set("st-pending-sum", formatCurrency(c.pendingSum));
  set("st-approved", c.approved);
  set("st-approved-sum", formatCurrency(c.approvedSum));
  set("st-rejected", c.rejected);
  // 24/11: סה"כ יתרה לקיזוז על פני כל הבקשות שאושרו
  if (state.returnsLoaded) {
    var remSum = 0, remN = 0;
    all.forEach(function (r) { if (r.remaining) { remSum += r.remaining; remN++; } });
    set("st-remaining", formatCurrency(remSum));
    set("st-remaining-n", remN + " בקשות עם יתרה");
  }
  set("chip-n-all", all.length);
  set("chip-n-pending", c.pending);
  set("chip-n-approved", c.approved);
  set("chip-n-rejected", c.rejected);
  var cur = document.getElementById("filter-status").value;
  document.querySelectorAll("#status-chips .fchip[data-status]").forEach(function (chip) {
    chip.classList.toggle("on", chip.getAttribute("data-status") === cur);
  });
}

/* ============================================================
   28/10: מקדמה וקיזוזים
   - ברשימה: עמודת "קיזוזים" = כמה קיזוזים בסטטוס "בוצע" מתוך כל הקיזוזים של
     הבקשה (רק לבקשות שאושרו). כל הקיזוזים נטענים בקריאה אחת (loadAllReturns)
     ומקובצים לפי Advance_Request.
   - בפופאפ: פאנל "מקדמה וקיזוזים" (רק לבקשה שאושרה) - רשומת התשלום (Advances)
     ולוח הקיזוזים (Returns), נטענים טרי לבקשה הזו בלבד (loadLinkedPayments).
   חשוב: getRecords מחזיר רק שדות שמוצגים כעמודות בדוח - בדוחות All_Returns /
   All_Advances חייבים להופיע Advance_Request, Status ושאר השדות שמוצגים כאן.
   ============================================================ */
// 24/11: fetchAllPages הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

// 9220 = "אין רשומות בדוח" (מגיע כשגיאה, לא כתשובה ריקה) - ראו גם isNoRecordsError
function isEmptyResultError(err) {
  if (!err) { return false; }
  if (err.code === 9220) { return true; }
  var txt = "";
  try { txt = String(err.responseText || err.message || "") || JSON.stringify(err); } catch (e) { return false; }
  return txt.indexOf('"code":9220') >= 0 || txt.indexOf('"code\\":9220') >= 0 || /No records (exist|found)/i.test(txt);
}

function loadAllReturns() {
  // 24/11: דרך Custom API (part=returns)
  return apiReadAll("returns", { emps: "false" }).then(function (res) { return decodeList(res.rows, decodeReturn, null); }).then(function (recs) {
    var map = {};
    recs.forEach(function (r) {
      var reqId = getLookupId(r[R.ADVANCE_REQUEST]);
      if (!reqId) { return; }
      reqId = String(reqId);
      (map[reqId] = map[reqId] || []).push(r);
    });
    state.returnsByRequest = map;
    state.returnsLoaded = true;
    state.returnsError = "";
    console.info("[קיזוזים] נטענו", recs.length, "קיזוזים עבור", Object.keys(map).length, "בקשות");
    renderTable();
  }).catch(function (err) {
    state.returnsLoaded = false;
    state.returnsError = errMsg(err); // 25/11: מוצג בטאב הקיזוזים
    console.warn("[קיזוזים] טעינת לוח הקיזוזים (" + FINANCE_RETURNS_REPORT + ") נכשלה:", err);
    renderTable();
  });
}

// 24/11: סכום הקיזוזים "ממתין לקיזוז" ברשימת קיזוזים
function sumPendingReturns(list) {
  var sum = 0;
  (list || []).forEach(function (r) {
    if (r[R.STATUS] === RETURN_STATUS.PENDING) { sum += Number(r[R.RETURN_AMOUNT]) || 0; }
  });
  return sum;
}

function remainingForRow(rec) {
  if ((rec[F.STATUS] || STATUS.PENDING) !== STATUS.APPROVED || !state.returnsLoaded) { return null; }
  return sumPendingReturns(state.returnsByRequest[String(rec.ID)]);
}

function remainingCellHtml(row) {
  if (row.status !== STATUS.APPROVED) { return ""; }
  if (!state.returnsLoaded) { return "<span class=\"ret-none\">…</span>"; }
  if (!row.remaining) { return "<span class=\"ret-none\">₪0</span>"; }
  return "<b class=\"num\">" + formatCurrency(row.remaining) + "</b>";
}

function countReturns(list) {
  var done = 0;
  (list || []).forEach(function (r) { if (r[R.STATUS] === RETURN_STATUS.DONE) { done++; } });
  return { done: done, total: (list || []).length };
}

function returnsCellHtml(row) {
  if (row.status !== STATUS.APPROVED) { return ""; }
  if (!state.returnsLoaded) { return "<span class=\"ret-none\">…</span>"; }
  var c = countReturns(state.returnsByRequest[String(row.id)]);
  if (!c.total) { return "<span class=\"ret-none\">אין קיזוזים</span>"; }
  var pct = Math.round(c.done / c.total * 100);
  return "<span class=\"ret-prog" + (c.done === c.total ? " full" : "") + "\" title=\"" +
    c.done + " בוצעו מתוך " + c.total + "\">" +
    "<span class=\"bar\"><span style=\"width:" + pct + "%\"></span></span>" +
    "<b><span class=\"num\">" + c.done + "</span> מתוך <span class=\"num\">" + c.total + "</span></b></span>";
}

function chipHtml(text, tone) {
  return "<span class=\"status-badge tone-" + tone + "\">" + escapeHtml(text || "-") + "</span>";
}

function returnStatusTone(st) {
  if (st === RETURN_STATUS.DONE) { return "ok"; }
  if (st === RETURN_STATUS.PENDING) { return "warn"; }
  return "neutral";
}

function advanceStatusTone(st) {
  if (st === ADVANCE_PAYMENT_STATUS.PAID) { return "ok"; }
  if (st === ADVANCE_PAYMENT_STATUS.CANCELLED) { return "danger"; }
  if (st === ADVANCE_PAYMENT_STATUS.LEGACY_PENDING) { return "warn"; }
  return "neutral";
}

function hidePaymentsPanel() {
  state.paymentsReqId = null;
  document.getElementById("payments-panel").style.display = "none";
  document.getElementById("payments-body").innerHTML = "";
  document.getElementById("payments-summary").textContent = "";
}

// נקרא בפתיחת בקשה, אחרי אישור ואחרי ביטול אישור. על בקשה שלא אושרה - מסתיר.
function loadLinkedPayments() {
  var reqId = state.financeId ? String(state.financeId) : null;
  if (!reqId || state.mode !== "existing" || state.status !== STATUS.APPROVED) {
    hidePaymentsPanel();
    return Promise.resolve();
  }
  state.paymentsReqId = reqId;
  var panel = document.getElementById("payments-panel");
  var body = document.getElementById("payments-body");
  panel.style.display = "block";
  document.getElementById("payments-summary").textContent = "";
  body.innerHTML = "<div class=\"comments-empty\">טוען מקדמה וקיזוזים...</div>";

  var advances = [];
  // 24/11: מקדמה + קיזוזים של הבקשה בקריאה אחת (part=payments)
  return apiRead("payments", { id: reqId })
    .then(function (res) {
      advances = decodeList(res.advances, decodeAdvance, res.employees);
      return decodeList(res.returns, decodeReturn, res.employees);
    })
    .then(function (returns) {
      if (state.paymentsReqId !== reqId) { return; } // נפתחה בינתיים בקשה אחרת
      state.returnsByRequest[reqId] = returns;
      // 23/12: בקשה שאושרה עכשיו - התאריך ומספר הצק מתעדכנים ברשימה בלי רענון
      if (advances.length) {
        state.allRecords.forEach(function (r) {
          if (String(r.ID) !== reqId) { return; }
          r._advDate = normDate(advances[0][AD.ADVANCE_DATE]);
          r._checkNo = String(advances[0][AD_CHECK_NUMBER] == null ? "" : advances[0][AD_CHECK_NUMBER]).trim();
        });
      }
      renderPayments(advances, returns);
      renderTable(); // מעדכן את "X מתוך Y" בשורה של הבקשה הזו
    })
    .catch(function (err) {
      if (state.paymentsReqId !== reqId) { return; }
      body.innerHTML = "<div class=\"err\">שגיאה בטעינת המקדמה והקיזוזים: " + escapeHtml(errMsg(err)) + "</div>";
    });
}

function renderPayments(advances, returns) {
  var body = document.getElementById("payments-body");
  var html = "";

  // --- רשומת התשלום (Advances)
  html += "<div class=\"pay-sec-h\">מקדמה</div>";
  if (!advances.length) {
    html += "<div class=\"comments-empty\">לא נמצאה רשומת מקדמה מקושרת</div>";
  } else {
    advances.forEach(function (a) {
      var check = a[AD_CHECK_NUMBER];
      html += "<div class=\"adv-card\">" +
        "<div><span>סכום מקדמה</span><b class=\"num\">" + formatCurrency(a[AD.ADVANCE_AMOUNT]) + "</b></div>" +
        "<div><span>תאריך אישור מקדמה</span><b class=\"num\">" + escapeHtml(a[AD.ADVANCE_DATE] || "-") + "</b></div>" +
        "<div><span>סטטוס</span>" + chipHtml(a[AD.STATUS], advanceStatusTone(a[AD.STATUS])) + "</div>" +
        "<div><span>מספר צ'ק</span><b class=\"num\">" + escapeHtml(check || "—") + "</b></div>" +
        "</div>";
    });
  }

  // --- לוח הקיזוזים (Returns), לפי סדר כרונולוגי
  var sorted = returns.slice().sort(function (x, y) {
    var ax = (Number(x[R.YEAR]) || 0) * 100 + (Number(x[R.MONTH_NUMBER]) || 0);
    var ay = (Number(y[R.YEAR]) || 0) * 100 + (Number(y[R.MONTH_NUMBER]) || 0);
    return ax - ay;
  });
  var c = countReturns(returns);
  var doneSum = 0, totalSum = 0;
  sorted.forEach(function (r) {
    var amt = Number(r[R.RETURN_AMOUNT]) || 0;
    totalSum += amt;
    if (r[R.STATUS] === RETURN_STATUS.DONE) { doneSum += amt; }
  });

  html += "<div class=\"pay-sec-h\">קיזוזים</div>";
  if (!sorted.length) {
    html += "<div class=\"comments-empty\">לא נמצאו קיזוזים מקושרים</div>";
  } else {
    html += "<div class=\"ret-wrap\"><table class=\"ret-tbl\"><thead><tr>" +
      "<th>#</th><th>חודש קיזוז</th><th>מועד קיזוז</th><th>סכום</th><th>סטטוס</th></tr></thead><tbody>";
    sorted.forEach(function (r, i) {
      var m = Number(r[R.MONTH_NUMBER]), y = Number(r[R.YEAR]);
      var validYm = (m >= 1 && m <= 12 && y);
      var label = validYm ? monthLabelHe(y, m) : ((r[R.MONTH_NUMBER] || "-") + "/" + (r[R.YEAR] || "-"));
      var dueLabel = validYm ? ymdToDisplay(returnDeductionDate(y, m)) : "-"; // 24/11
      html += "<tr" + (r[R.STATUS] === RETURN_STATUS.DONE ? " class=\"done\"" : "") + ">" +
        "<td class=\"num\">" + (i + 1) + "</td>" +
        "<td>" + escapeHtml(label) + "</td>" +
        "<td class=\"num\">" + escapeHtml(dueLabel) + "</td>" +
        "<td class=\"num\">" + formatCurrency(r[R.RETURN_AMOUNT]) + "</td>" +
        "<td>" + chipHtml(r[R.STATUS], returnStatusTone(r[R.STATUS])) + "</td></tr>";
    });
    html += "</tbody><tfoot><tr><td></td><td>קוזז</td><td></td><td class=\"num\">" + formatCurrency(doneSum) +
      " <span class=\"muted\">מתוך " + formatCurrency(totalSum) + "</span></td><td></td></tr>" +
      "<tr><td></td><td>יתרה לקיזוז</td><td></td><td class=\"num\"><b>" + formatCurrency(sumPendingReturns(returns)) + "</b></td><td></td></tr>" +
      "</tfoot></table></div>";
  }
  body.innerHTML = html;

  document.getElementById("payments-summary").innerHTML = c.total
    ? "<span class=\"ret-prog" + (c.done === c.total ? " full" : "") + "\"><span class=\"bar\"><span style=\"width:" +
      Math.round(c.done / c.total * 100) + "%\"></span></span><b>בוצעו <span class=\"num\">" + c.done + "</span> מתוך <span class=\"num\">" + c.total + "</span></b></span>"
    : "";
}

function statusBadgeHtml(status) {
  var cls = "status-badge ";
  if (status === STATUS.APPROVED) { cls += "status-approved"; }
  else if (status === STATUS.REJECTED) { cls += "status-rejected"; }
  else if (status === STATUS.DRAFT) { cls += "status-draft"; }
  else { cls += "status-pending"; }
  if (status && !isKnownStatus(status)) {
    return "<span class=\"" + cls + "\" title=\"סטטוס לא מוכר - יש לתקן ברשומה בכספים\">⚠ " + escapeHtml(status) + "</span>";
  }
  return "<span class=\"" + cls + "\">" + escapeHtml(status || STATUS.PENDING) + "</span>";
}

/* ============================================================
   פופאפ (מודאל) - פתיחה/סגירה/ניווט הקודמת-הבאה
   ============================================================ */
function isModalOpen() {
  return document.getElementById("record-modal-overlay").style.display !== "none";
}

function showModal() {
  document.getElementById("record-modal-overlay").style.display = "flex";
  // מנקה הודעת toast ישנה שנשארה תלויה מפתיחה קודמת של הפופאפ
  document.getElementById("modal-toast").style.display = "none";
  // 30/9, לפי בקשה: כשהפופאפ במסך מלא, טבלת הרשומות שמאחוריו (עם סרגל הגלילה
  // הפנימי שלה, .table-wrapper) ממשיכה "לחיות" מתחת לפופאפ - גם אם היא מכוסה
  // ויזואלית ע"י ה-overlay, סרגל הגלילה שלה עדיין נראה (ב-RTL סרגל גלילה של
  // אלמנט גולל נדחק לצד שמאל - זה מה שנראה "מוזר שם"), וגלגלת עכבר מעל אזור
  // בפופאפ שאין לו גלילה פנימית משלו (למשל שוליים) "מדליפה" לרשימה שמאחורי במקום
  // לגלול את הפופאפ. הפתרון החזק ביותר: להסתיר את #content **לגמרי** (display:none)
  // כל עוד הפופאפ פתוח - אלמנט display:none לא מצייר שום דבר (כולל סרגל גלילה)
  // ולא יכול לקבל אירועי גלילה/עכבר בכלל, בלי תלות ב-z-index/עדיפות ציור. משוחזר
  // בדיוק לערך שגם showApp() קובעת ("block") ב-hideModal. document.body.style.overflow
  // כרשת ביטחון נוספת (זול, לא אמור להזיק) למקרה שמשהו אחר בדף עצמו גולל.
  document.getElementById("content").style.display = "none";
  document.body.style.overflow = "hidden";
}

function hideModal() {
  document.getElementById("record-modal-overlay").style.display = "none";
  document.getElementById("content").style.display = "block"; // תואם למה ש-showApp() קובעת
  document.body.style.overflow = ""; // משחזר את הגלילה הרגילה של הדף
}

/* ============================================================
   דיאלוג אישור מותאם-עיצוב - תחליף ל-window.confirm הבסיסי של הדפדפן.
   showConfirmDialog(message, onConfirm, options) מציג את ההודעה ומריץ
   onConfirm רק אם לוחצים בפועל על כפתור האישור.
   1/10: הורחב לתמוך בשדה קלט אופציונלי בתוך הדיאלוג (כרגע: סיבת דחייה,
   ראו onDecision). options (כולם אופציונליים, עם ברירת מחדל זהה להתנהגות
   הישנה - מחיקה, בלי שדה קלט):
     okLabel    - טקסט כפתור האישור (ברירת מחדל: "כן, למחוק")
     okClass    - מחלקת הצבע של כפתור האישור (ברירת מחדל: "btn-red")
     needsInput - אם true, מציג textarea (#confirm-input) בתוך הדיאלוג
     inputPlaceholder - placeholder לשדה הקלט
     inputRequired - אם true (ברירת מחדל כש-needsInput), לא ניתן לאשר עם
                     שדה ריק - מוצגת שגיאה בתוך הדיאלוג עצמו, לא toast (כי
                     #modal-toast נמצא *מתחת* ל-confirm-overlay ולא יוצג)
   onConfirm נקרא עם ערך הקלט (מחרוזת, אחרי trim) כשneedsInput=true, ובלי
   פרמטרים כשneedsInput=false/לא סופק (תאימות לאחור לקריאות הקיימות).
   ============================================================ */
var confirmDialogCallback = null;
var confirmDialogNeedsInput = false;
var confirmDialogInputRequired = true;
// 1/10: מצב שלישי (מלבד הודעה-פשוטה וneedsInput) - מציג את שדות "אזור החלטה"
// (סכום לאישור/תיאור החלטה) בתוך הדיאלוג עצמו, לעריכה לפני אישור. ראו
// onApproveClick/showConfirmDialog(options.approveFields).
var confirmDialogApproveFields = false;

function isConfirmDialogOpen() {
  return document.getElementById("confirm-overlay").style.display !== "none";
}

function showConfirmDialog(message, onConfirm, options) {
  options = options || {};
  confirmDialogCallback = onConfirm;
  confirmDialogNeedsInput = !!options.needsInput;
  confirmDialogInputRequired = options.inputRequired !== false;
  confirmDialogApproveFields = !!options.approveFields;

  document.getElementById("confirm-message").textContent = message;

  var okBtn = document.getElementById("confirm-ok");
  okBtn.textContent = options.okLabel || "כן, למחוק";
  okBtn.className = "btn " + (options.okClass || "btn-red");
  document.getElementById("confirm-cancel").textContent = options.cancelLabel || "ביטול";

  var inputWrap = document.getElementById("confirm-input-wrap");
  var inputEl = document.getElementById("confirm-input");
  var errorEl = document.getElementById("confirm-input-error");
  errorEl.style.display = "none";
  if (confirmDialogNeedsInput) {
    inputWrap.style.display = "block";
    inputEl.value = "";
    inputEl.placeholder = options.inputPlaceholder || "";
  } else {
    inputWrap.style.display = "none";
  }

  // 1/10: שדות "אזור החלטה" בתוך הדיאלוג - נטענים עם הערכים *הנוכחיים* מהטופס
  // הראשי (כולל עריכות שעדיין לא נשמרו - זו בדיוק הנקודה: לתת למשתמש לסקור/
  // לכוון אותם ממש לפני האישור, בלי לדרוש שמירה נפרדת קודם). ראו onApproveClick.
  var approveFieldsWrap = document.getElementById("confirm-approve-fields");
  if (confirmDialogApproveFields) {
    approveFieldsWrap.style.display = "block";
    document.getElementById("confirm-amount-approve").value = num2(document.getElementById("f-amount-approve").value);
    document.getElementById("confirm-decision-description").value = document.getElementById("f-decision-description").value;
  } else {
    approveFieldsWrap.style.display = "none";
  }

  document.getElementById("confirm-overlay").style.display = "flex";
  if (confirmDialogNeedsInput) {
    // setTimeout קצר - פוקוס מיד אחרי שהדיאלוג בפועל מוצג (display:flex)
    setTimeout(function () { inputEl.focus(); }, 0);
  }
}

function hideConfirmDialog() {
  document.getElementById("confirm-overlay").style.display = "none";
  confirmDialogCallback = null;
  confirmDialogNeedsInput = false;
  confirmDialogApproveFields = false;
}

// פותח את הפופאפ עבור הרשומה באינדקס idx בתוך state.filtered (הרשימה הנוכחית אחרי סינון/מיון)
function openModal(idx) {
  var row = state.filtered[idx];
  if (!row) { return; }
  state.currentIndex = idx;
  populateForm(row.raw);
  state.mode = "existing";
  showModal();
  updateModalNav();
  refreshUIState();
  // 1/10: רשומת הרשימה (row.raw) כוללת את state.hrId (לוקאפ מהרשומה שלנו) אבל
  // לא את הסטטוס של הרשומה המקושרת ב-HR עצמה (זו קריאה חוצת-אפליקציה נפרדת) -
  // נדרש כדי לדעת אם "שליחה למשאבי אנוש" צריך להיות פעיל. ראו refreshUIState.
  refreshLinkedHrStatus();
}

// פותח את הפופאפ במצב "בקשה חדשה" (לא חלק מרשימת הניווט)
function openModalForNew() {
  state.currentIndex = -1;
  enterNewMode();
  showModal();
  updateModalNav();
}

// פותח רשומה קיימת לפי ID (משמש לקישור עומק ?ID=... בטעינה הראשונית).
// אם ה-ID כבר קיים ברשימה שנטענה - פותח משם מיידית (כולל ניווט הקודמת/הבאה).
// אם לא (למשל דוח ריק/סינון) - שולף ישירות מהשרת, בלי ניווט.
function openRecordById(id) {
  var idx = state.filtered.findIndex(function (r) { return String(r.id) === String(id); });
  if (idx >= 0) { openModal(idx); return; }

  setBusy(true);
  apiRead("request", { id: String(id) }).then(function (res) {
    setBusy(false);
    if (!res.row || !res.row.length) {
      toast("לא נמצאה בקשה עם המזהה שהוזן", "error");
      return;
    }
    state.currentIndex = -1;
    populateForm(decodeRequest(res.row, res.employees));
    state.mode = "existing";
    showModal();
    updateModalNav();
    refreshLinkedHrStatus(); // ראו הערה מקבילה ב-openModal
  }).catch(function (err) {
    setBusy(false);
    toast("שגיאה בטעינת הבקשה: " + errMsg(err), "error");
  });
}

function closeModal() {
  // 1/10: אם פעולת שרת אסינכרונית עדיין רצה על הרשומה הנוכחית (שמירה/אישור/דחייה/
  // ביטול אישור - setBusy(true) קורה בתחילת כל אחת מהן) - חוסמים סגירה. למה: שלוש
  // הדרכים לסגור את הפופאפ (X, קליק על הרקע, Escape) כולן קוראות closeModal ישירות,
  // בלי שעוברות דרך setBusy(true) של הנעילה הגורפת (הנעילה מכבה רק אלמנטים עם
  // class="btn", וכפתור ה-X הוא בכוונה "modal-close" ולא "btn" - ראו widget.html).
  // בלי החסימה הזו, המשתמש יכול היה לסגור את הפופאפ באמצע פעולה ולפתוח רשומה
  // *אחרת*, ואז כשהקריאה המקורית מסתיימת (ב-.then) היא כותבת על סמך state.financeId
  // העדכני - שכבר מצביע על הרשומה החדשה שנפתחה, לא זו שעליה בוצעה הפעולה בפועל.
  if (state.busy) {
    toast("פעולה מתבצעת ברקע, נא להמתין לסיומה לפני סגירה", "error");
    return;
  }
  hideModal();
  loadAllRecords(); // מרעננים את הרשימה כדי לשקף שינויים שנעשו בפופאפ (יצירה/עדכון/מחיקה)
}

function modalPrev() {
  if (state.currentIndex > 0) { openModal(state.currentIndex - 1); }
}

function modalNext() {
  if (state.currentIndex < state.filtered.length - 1) { openModal(state.currentIndex + 1); }
}

function updateModalNav() {
  var counter = document.getElementById("modal-counter");
  var prevBtn = document.getElementById("modal-prev");
  var nextBtn = document.getElementById("modal-next");

  if (state.currentIndex < 0 || !state.filtered.length) {
    counter.textContent = "";
    prevBtn.disabled = true;
    nextBtn.disabled = true;
    return;
  }
  counter.textContent = (state.currentIndex + 1) + " / " + state.filtered.length;
  prevBtn.disabled = state.currentIndex <= 0;
  nextBtn.disabled = state.currentIndex >= state.filtered.length - 1;
}

/* ============================================================
   טעינת נתוני רשומה לטופס בתוך הפופאפ
   ============================================================ */
function populateForm(rec) {
  state.financeId = rec.ID;
  state.hrId = null; // 24/11: אין יותר עותק ב-HR - גם אם לרשומה ישנה יש קישור, מתעלמים ממנו
  // 1/10: מתאפס כאן בכוונה - populateForm לא יודעת את סטטוס ה-HR (זו קריאה
  // חוצת-אפליקציה נפרדת) - ראו refreshLinkedHrStatus, שנקרא אחרי populateForm
  // בכל מקום שפותח רשומה (openModal/openRecordById/createInBoth).
  state.hrStatus = null;
  state.status = rec[F.STATUS] || STATUS.PENDING;
  state.pendingFile = null; // מנקה קובץ ממתין-להעלאה שנשאר מרשומה קודמת שנפתחה בפופאפ

  var employeeDisplay = getLookupDisplay(rec[F.EMPLOYEE]);
  // ה-ID של העובד נלקח ישירות מה-Lookup של הרשומה עצמה (מהימן תמיד) - לא מנוסה
  // להתאים מחדש לפי טקסט התצוגה. ראו הערה על state.selectedEmployeeId למעלה.
  state.selectedEmployeeId = getLookupId(rec[F.EMPLOYEE]);

  document.getElementById("f-employee").value = employeeDisplay;
  document.getElementById("f-amount").value = num2(rec[F.REQUEST_AMOUNT] || "");
  document.getElementById("f-date").value = fromCreatorDate(rec[F.REQUEST_DATE]);
  // 24/11: הערך השמור מוצג מיד; בבקשה פתוחה הוא מסונכרן מול כרטיס העובד ברקע
  // (syncPaymentMethodFromEmployee, בסוף הפונקציה). בבקשה מאושרת/דחויה - נשאר השמור.
  document.getElementById("f-payment-method").value = rec[F.PAYMENT_METHOD] || "";
  var pmHint = document.getElementById("hint-payment-method");
  if (pmHint) { pmHint.textContent = "נקבע לפי \"צק במקום העברה\" בכרטיס העובד"; pmHint.classList.remove("warn"); }
  document.getElementById("f-return-count").value = rec[F.RETURN_COUNT] || 1;
  // 1/10: היה .value = ... ישיר על input type="date" - הוחלף ל-select של 12 חודשים
  // (ראו populateFirstReturnMonthOptions למטה) - בונה מחדש את רשימת האופציות ובוחר
  // את הערך השמור (גם אם הוא "ישן"/לא נופל בטווח 12 החודשים - ראו שם).
  populateFirstReturnMonthOptions(
    document.getElementById("f-first-return-date"),
    fromCreatorDate(rec[F.FIRST_RETURN_DATE])
  );
  updateFirstReturnHint(); // 24/11
  document.getElementById("f-description").value = rec[F.DESCRIPTION] || "";

  document.getElementById("f-amount-approve").value = num2(rec[F.AMOUNT_TO_APPROVE] || rec[F.REQUEST_AMOUNT] || "");
  // 1/10: אם "סכום לאישור" השמור שונה בפועל מ"סכום בקשה" השמור - מניחים שזו
  // הפרדה מכוונת (למשל הוחלט בעבר על סכום חלקי), ולא עוקבים אחריה אוטומטית
  // יותר. אם הם זהים (המצב הרגיל - ראו הבאג המתועד ליד ה-listener על f-amount
  // למעלה) או ש"סכום לאישור" ריק - ממשיכים לעקוב אוטומטית, בדיוק כמו ברשומה
  // חדשה.
  state.amountApproveTouched = !!(rec[F.AMOUNT_TO_APPROVE] &&
    Number(rec[F.AMOUNT_TO_APPROVE]) !== Number(rec[F.REQUEST_AMOUNT] || 0));
  document.getElementById("f-status-display").value = state.status;
  document.getElementById("f-decision-description").value = rec[F.DECISION_DESCRIPTION] || "";

  // שדות קלט רגילים (29/9, לא לקריאה בלבד יותר) - ראו הערה ב-widget.html/F.OFF_DAYS_LISTED
  document.getElementById("f-off-days").value = num2(valueOrEmpty(rec[F.OFF_DAYS_LISTED]));
  document.getElementById("f-paid-hours").value = num2(valueOrEmpty(rec[F.TOTAL_PAID_HOURS]));

  document.getElementById("ro-off-day-value").textContent = disp2(rec[F.OFF_DAY_VALUE]);
  document.getElementById("ro-hour-rate").textContent = disp2(rec[F.HOUR_RATE]);
  document.getElementById("ro-open-advance").textContent = disp2(rec[F.OPEN_ADVANCE_VALUE]);
  document.getElementById("ro-available").textContent = disp2(rec[F.AVAILABLE_VALUE_ADVANCE]);
  // 1/10: מאתחלים את שלושת הרכיבים מהערכים **השמורים** ברשומה עצמה (לא מרעננים
  // חי מהעובד/מהשרת כאן) - כדי שעריכה מאוחרת יותר של "ימי חופש צבורים"/"סך שעות
  // משולמות" ברשומה קיימת תמשיך לחשב "סכום אפשרי למקדמה" נכון
  // (recomputeAvailableAdvance), בלי לדרוס בטעות תמונת מצב היסטורית בבחירת עובד
  // מחדש שלא התבקשה. ראו ההבדל מ-onEmployeeSelected (בחירה בפועל, כן מרענן חי).
  state.offDayValue = Number(rec[F.OFF_DAY_VALUE]) || 0;
  state.hourRate = Number(rec[F.HOUR_RATE]) || 0;
  state.openAdvanceValue = Number(rec[F.OPEN_ADVANCE_VALUE]) || 0;

  document.getElementById("record-id-label").textContent = "מזהה בקשה: " + rec.ID;
  document.getElementById("modal-title").textContent = employeeDisplay || ("בקשה #" + rec.ID);
  renderFileFromRecord(rec);
  loadComments(); // 29/9 - טוען את התגובות של הרשומה הזו (יש ID לקשר אליו)
  // 28/10: מקדמה וקיזוזים - רק אם הבקשה אושרה. state.mode עשוי להתעדכן ל-"existing"
  // רק אחרי populateForm, ולכן נדחה לסוף ה-tick הנוכחי.
  setTimeout(loadLinkedPayments, 0);

  // תמונת מצב "נשמר" לצורך isFormDirty - נלקחת אחרי שכל שדות הטופס מולאו מהרשומה,
  // כדי שפתיחת רשומה קיימת בלי שום עריכה לא תיחשב "מלוכלכת". ראו הערה מלאה ליד
  // captureFormSnapshot/isFormDirty למטה.
  captureFormSnapshot();

  // 24/11: בקשה פתוחה - שיטת התשלום מתיישרת לכרטיס העובד העדכני
  if (state.status !== STATUS.APPROVED && state.status !== STATUS.REJECTED) {
    syncPaymentMethodFromEmployee(state.selectedEmployeeId);
  }
}

function enterNewMode() {
  hidePaymentsPanel(); // 28/10
  state.mode = "new";
  state.financeId = null;
  state.hrId = null;
  state.hrStatus = null;
  state.status = null;
  state.selectedEmployeeId = null;
  state.pendingFile = null;
  state.amountApproveTouched = false; // ראו ההערה ליד הגדרת state - רשומה חדשה תמיד מתחילה בעקיבה אוטומטית
  // 1/10: מאפסים גם את "מידע נוסף" - בלי זה, פתיחת "בקשה חדשה" מיד אחרי סגירת
  // רשומה קיימת הייתה משאירה את הערכים הישנים (מהרשומה הקודמת) מוצגים עד
  // שנבחר עובד. ro-*: advance-form.reset() לא נוגע בהם (לא <input>/<select>).
  state.offDayValue = 0;
  state.hourRate = 0;
  state.openAdvanceValue = 0;

  document.getElementById("advance-form").reset();
  document.getElementById("f-date").value = todayIso();
  document.getElementById("f-return-count").value = 1;
  populateFirstReturnMonthOptions(document.getElementById("f-first-return-date"), "");
  updateFirstReturnHint(); // 24/11
  document.getElementById("f-payment-method").value = ""; // 24/11: נקבע עם בחירת העובד
  var pmHintNew = document.getElementById("hint-payment-method");
  if (pmHintNew) { pmHintNew.textContent = "נקבע לפי \"צק במקום העברה\" בכרטיס העובד"; pmHintNew.classList.remove("warn"); }
  document.getElementById("f-status-display").value = "";
  document.getElementById("ro-off-day-value").textContent = "-";
  document.getElementById("ro-hour-rate").textContent = "-";
  document.getElementById("ro-open-advance").textContent = "-";
  document.getElementById("ro-available").textContent = "-";
  document.getElementById("record-id-label").textContent = "בקשה חדשה (טרם נשמרה)";
  document.getElementById("modal-title").textContent = "בקשה חדשה";
  renderFileFromBlob(null);
  // תגובות דורשות ID אמיתי לקשר אליו (C.RELATED_RECORDS) - אין עדיין לבקשה חדשה שטרם
  // נשמרה, אז מנקים את הרשימה ומציגים הודעה במקום לנסות לטעון/להציג משהו
  state.comments = [];
  document.getElementById("comments-list").innerHTML = "<div class=\"comments-empty\">אפשר להוסיף תגובות אחרי השמירה הראשונה</div>";
  captureFormSnapshot(); // לא ממש רלוונטי כאן (אישור/דחייה ממילא נעולים ב"בקשה חדשה") - לשלמות בלבד
  refreshUIState();
}

/* ============================================================
   שמירה (יצירה חדשה או עדכון + סנכרון)
   ============================================================ */
function readFormData() {
  // employeeId נלקח מ-state.selectedEmployeeId (מוגדר ב-populateForm עבור רשומה
  // קיימת, ישירות מה-Lookup של הרשומה - או מה-change listener על f-employee כשנבחר/
  // הוקלד שם) - לא משוחזר כאן מחדש מהטקסט המוצג בשדה. זה מונע false-negative של
  // "יש לבחור עובד" ברשומה קיימת שבה טקסט התצוגה מ-Zoho (display_value) לא זהה
  // מילה-במילה למחרוזת המקומית שנבנתה מ-formatEmployeeName (ראו README, 29/9).
  return {
    employeeId: state.selectedEmployeeId,
    amount: num2(document.getElementById("f-amount").value),
    date: document.getElementById("f-date").value,
    offDaysListed: num2(document.getElementById("f-off-days").value),
    paidHours: num2(document.getElementById("f-paid-hours").value),
    paymentMethod: document.getElementById("f-payment-method").value,
    returnCount: document.getElementById("f-return-count").value,
    firstReturnDate: document.getElementById("f-first-return-date").value,
    description: document.getElementById("f-description").value,
    amountToApprove: num2(document.getElementById("f-amount-approve").value),
    decisionDescription: document.getElementById("f-decision-description").value
  };
}

function validateForm(data) {
  // 30/9 (v46), תוקן שוב אחרי צילום מסך חדש ומדויק יותר של Field Properties
  // (פאנל רשימת השדות עם אייקוני הסוג + כוכבית אדומה, לכספים ול-HR בנפרד):
  // מסתבר שרק **שני** שדות מסומנים חובה ב-Zoho בפועל - "ימי חופש צבורים"
  // ו"סך שעות משולמות". עובד/סכום בקשה/תאריך בקשה **אינם** מסומנים חובה שם,
  // בניגוד להנחה הקודמת (שהתבססה על צילום מסך אחר, פחות מדויק, שהראה 5 שדות).
  // בהתאם לבקשה מפורשת - הוסרו כאן בדיקות החובה על עובד/סכום/תאריך, כך שהטופס
  // תואם בדיוק את מה שבאמת מסומן ב-Zoho. שימו לב: אישור בקשה (onApproveClick)
  // עדיין דורש עובד+סכום בנפרד משם, כי יצירת רשומת התשלום/לוח הקיזוזים לא
  // יכולה לקרות בלעדיהם - ראו ההערה שם.
  //
  // 1/10: נוספה בדיקה נפרדת שעובד נבחר (לא כחלק מה"חובה לפי Zoho" למעלה, אלא כי
  // ניסיון שמירה בלי עובד נבחר בפועל מחזיר שגיאת API גולמית ("Invalid column
  // value \"null\" specified") במקום הודעה ידידותית - ה-Lookup עצמו כנראה לא
  // מקבל ערך ריק בפועל גם אם לא מסומן "חובה" ויזואלית בטופס. לפי בקשת המשתמש.
  if (!data.employeeId) {
    return "יש לבחור עובד מתוך הרשימה";
  }
  if (data.offDaysListed === "" || isNaN(Number(data.offDaysListed)) || Number(data.offDaysListed) < 0) {
    return "יש להזין ימי חופש צבורים (מספר תקין, 0 ומעלה)";
  }
  if (data.paidHours === "" || isNaN(Number(data.paidHours)) || Number(data.paidHours) < 0) {
    return "יש להזין סך שעות משולמות (מספר תקין, 0 ומעלה)";
  }
  return null;
}

/* ============================================================
   מעקב אחר שינויים שלא נשמרו - "תמונת מצב" (snapshot) של נתוני הטופס נלקחת בכל
   פעם שהטופס משקף בדיוק את מה שבפועל שמור בשרת: פתיחת רשומה קיימת (populateForm),
   כניסה למצב "בקשה חדשה" (enterNewMode), ואחרי שמירה מוצלחת (onSave/performSaveThenApprove).
   isFormDirty משווה את המצב הנוכחי של הטופס לתמונה הזו.
   1/10 (עודכן): משמש עדיין לחסום **דחייה** (onRejectClick/runDecision) אם יש
   עריכות שלא נשמרו - לפי אותה בקשה מקורית (29/9). **אישור כבר לא עובר דרך
   הבדיקה הזו** (שונה 1/10, לפי בקשה מפורשת) - onApproveClick שומר תמיד לפני
   שהוא מאשר (performSaveThenApprove), כך שאין יותר צורך לחסום על "לא שמור".
   ============================================================ */
function captureFormSnapshot() {
  state.savedSnapshot = JSON.stringify(readFormData());
}

function isFormDirty() {
  // קובץ שנבחר מקומית וטרם הועלה בפועל (state.pendingFile) הוא גם "שינוי לא-שמור",
  // גם אם אף שדה טקסט/מספר בטופס לא נגע - ראו onUploadFile/uploadPendingFileIfAny.
  if (state.pendingFile) { return true; }
  return JSON.stringify(readFormData()) !== state.savedSnapshot;
}

function onSave() {
  // 24/11: משאבי אנוש שומר רק בקשה חדשה או טיוטה
  if (isHrSide() && state.mode === "existing" && state.status !== STATUS.DRAFT) { return; }
  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  setBusy(true);
  var isNew = state.mode === "new";

  // מעלים קובץ שנבחר מקומית (אם נבחר) רק אחרי ששמירת שדות הבקשה עצמה הצליחה - כך
  // שקובץ נשמר בפועל בשרת רק בלחיצה על "שמירה", בדיוק כמו כל שדה אחר בטופס.
  // 23/12: שיטת התשלום נשלפת טרייה מכרטיס העובד גם בשמירה רגילה (כמו בשליחה ובאישור)
  fetchEmployeeRecord(data.employeeId)
    .then(function (empRec) {
      applyPaymentMethodFromEmployee(empRec);
      data = readFormData();
      return isNew ? createInBoth(data) : updateInBoth(data);
    })
    .then(function () { return uploadPendingFileIfAny(); })
    .then(function () {
      setBusy(false);
      // 1/10: תלוי גם ב-state.hrId בפועל, לא רק ב-SYNC_TO_HR - ביצירה חדשה הקישור
      // ל-HR נקבע ע"י הטריגר הקיים ב-Zoho (ראו createInBoth), אז רגע אחרי היצירה
      // ייתכן (לעיתים רחוקות) שהוא עדיין לא הספיק לרוץ.
      var doneMsg = isNew
        ? (state.hrId
            ? "הבקשה נוצרה ונשמרה בכספים ובמשאבי אנוש"
            : "הבקשה נוצרה ונשמרה בכספים (רשומת משאבי אנוש המקבילה נוצרת אוטומטית)")
        : "הבקשה נשמרה";
      toast(doneMsg, "success");
      document.getElementById("modal-title").textContent = document.getElementById("f-employee").value || ("בקשה #" + state.financeId);
      // עדכון תמונת המצב ל"נשמר" (29/9) - מרגע זה הטופס שוב לא "מלוכלך", כלומר
      // "אישור"/"דחייה" חסומים רק על עריכות חדשות שייעשו *אחרי* השמירה הזו.
      captureFormSnapshot();
      // אם זו הייתה בקשה חדשה - עכשיו יש לה ID אמיתי בפעם הראשונה, ופאנל התגובות
      // עובר מ"אפשר להוסיף אחרי שמירה" לרשימה טעונה בפועל (ריקה כרגע, וזה בסדר)
      loadComments();
      refreshUIState();
    }).catch(function (e) {
      setBusy(false);
      toast("שגיאה ב" + (isNew ? "שמירה" : "עדכון") + ": " + errMsg(e), "error");
    });
}

// 1/10: שוכתבה לגמרי - **לא** יוצרת רשומת HR מה-JS הזה יותר. יש כבר טריגר קיים
// ב-Zoho על טופס הכספים עצמו ("Advance Request Update Action", רץ על כל שמירה
// מוצלחת, גם דרך API) שיוצר אוטומטית רשומת HR מקבילה בכל פעם שנוצרת רשומת
// כספים בלי Advance_Request_HR מקושר (ראו README, "סנכרון יצירה"). אם גם כאן
// היינו יוצרים רשומת HR - היינו מקבלים **כפילות**: שתי רשומות HR לכל בקשה
// שנוצרת בכספים. לכן: יוצרים רק את רשומת הכספים, ואז קוראים אותה שוב כדי לגלות
// את ה-hrId שהטריגר קישר (בדרך כלל כבר קיים ברגע שהקריאה חוזרת, כי ה-On Success
// רץ כחלק מאותה שמירה - אם לא, המשתמש יכול פשוט לפתוח את הרשומה מחדש).
// 1/10: הטריגר הקיים ב-Zoho שיוצר את רשומת ה-HR האוטומטית (ראו README) הוא
// Workflow, לא בהכרח סקריפט on-success סינכרוני קלאסי - ייתכן שהוא רץ עם
// השהיה קלה ביחס לתשובת ה-addRecords. קריאה חוזרת מיידית אחת עלולה לא
// לתפוס עדיין את הקישור שהטריגר עומד לכתוב ל-Advance_Request_HR. הפונקציה
// הזו מנסה כמה פעמים עם השהיה קצרה ביניהן, ומוותרת בעדינות אם זה לא נתפס
// גם אחרי זה - הקישור עדיין ייתפס בפעם הבאה שהרשומה נפתחת (refreshLinkedHrStatus).
// 24/11: fetchFinanceRecordUntilLinked הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

function createInBoth(data) {
  // 24/11: יצירה דרך Custom API. השרת קובע את הסטטוס לפי הצד:
  // HR -> "לטיפול", כספים -> "ממתין לאישור".
  return apiAct("create", { f: apiFields(data) }).then(function (res) {
    if (!res.row || !res.row.length) { throw new Error("הבקשה נוצרה אבל לא הוחזרה מהשרת - יש לרענן את הרשימה"); }
    // populateForm מאפסת state.pendingFile - שומרים אותו, הוא מועלה מיד אחרי זה ב-onSave
    var pendingFile = state.pendingFile;
    populateForm(decodeRequest(res.row, res.employees));
    state.pendingFile = pendingFile;
    if (pendingFile) { renderFileFromBlob(pendingFile, pendingFile.name); }
    state.mode = "existing";
    refreshUIState();
  });
}

// 1/10: קוראת את הרשומה המקושרת ב-HR (אם יש) כדי לגלות את הסטטוס הנוכחי שלה -
// נדרש כדי להחליט מתי כפתור "שליחה למשאבי אנוש" צריך להיות פעיל (רק כש-HR
// במצב "ממתין לכספים" - ראו refreshUIState). נקראת אחרי populateForm בכל מקום
// שפותח/יוצר רשומה (openModal/openRecordById/createInBoth) - populateForm
// עצמה לא יכולה למלא את זה, כי זו קריאה חוצת-אפליקציה נפרדת לגמרי.
function refreshLinkedHrStatus() {
  // 24/11: אין יותר רשומה מקושרת ב-HR - רק מרענן את מצב הכפתורים
  state.hrStatus = null;
  refreshUIState();
  return Promise.resolve();
}

// 30/9 (v47): פרמטר newStatus אופציונלי נוסף - כשמסופק, נכתב מפורשות לשני
// הצדדים (כספים, וגם HR אם מסונכרן). שמירה רגילה (onSave) לא מעבירה אותו
// בכלל, כך שהיא **לא נוגעת בשדה הסטטוס כלל**, ורק onDecision (אישור/דחייה)
// מעביר אותו. ראו הערה מלאה ב-buildFinanceData למטה, על הבאג שזה פותר.
function updateInBoth(data, newStatus) {
  // 24/11: כל עדכון עובר דרך Custom API. newStatus קובע את הפעולה בשרת:
  //   (ריק)                         -> update        שמירת שדות בלבד
  //   "אושר"                        -> approve       השרת יוצר מקדמה + לוח קיזוזים, תאריך בקשה = היום
  //   "נדחה"                        -> reject
  //   "ממתין לאישור" מבקשה מאושרת   -> cancelApproval מוחק מקדמה + קיזוזים
  //   "ממתין לאישור" / "לטיפול"     -> send          HR: שליחה לכספים; כספים: החזרה ל-HR
  var action = "update";
  if (newStatus === STATUS.APPROVED) { action = "approve"; }
  else if (newStatus === STATUS.REJECTED) { action = "reject"; }
  else if (newStatus === STATUS.PENDING && state.status === STATUS.APPROVED) { action = "cancelApproval"; }
  else if (newStatus) { action = "send"; }
  return apiAct(action, { id: String(state.financeId), f: apiFields(data) }).then(function (res) {
    if (res.row && res.row.length) {
      var rec = decodeRequest(res.row, res.employees);
      // מעדכן גם את הרשומה ברשימה, בלי לטעון את כולה מחדש
      for (var i = 0; i < state.allRecords.length; i++) {
        if (String(state.allRecords[i].ID) === String(rec.ID)) {
          // 23/12: תאריך אישור ומספר צק מגיעים מהמקדמה ולא מהשורה שחזרה - לא לאבד אותם
          if (action !== "cancelApproval") {
            rec._advDate = state.allRecords[i]._advDate;
            rec._checkNo = state.allRecords[i]._checkNo;
          }
          state.allRecords[i] = rec;
          break;
        }
      }
    }
    return res;
  });
}

function buildFinanceData(data) {
  var out = {};
  out[F.EMPLOYEE] = lookupValue(data.employeeId);
  out[F.REQUEST_AMOUNT] = Number(data.amount);
  out[F.REQUEST_DATE] = toCreatorDate(data.date);
  out[F.OFF_DAYS_LISTED] = Number(data.offDaysListed); // 29/9 - עכשיו נשלח גם בעדכון, לא רק ביצירה
  out[F.TOTAL_PAID_HOURS] = Number(data.paidHours);
  out[F.PAYMENT_METHOD] = data.paymentMethod;
  out[F.RETURN_COUNT] = Number(data.returnCount);
  out[F.FIRST_RETURN_DATE] = toCreatorDate(data.firstReturnDate);
  out[F.DESCRIPTION] = data.description;
  out[F.AMOUNT_TO_APPROVE] = Number(data.amountToApprove || data.amount);
  out[F.DECISION_DESCRIPTION] = data.decisionDescription;
  // 1/10: אותם ארבעה שדות שנוספו ב-createInBoth/financeData למעלה - גם בעדכון
  // רגיל (לא רק ביצירה) חייבים להישלח, אחרת עריכת רשומה קיימת הייתה מאפסת/
  // מדרסת אותם בחזרה ל-undefined (לא נשלחים כלל בפיילוד).
  out[F.OFF_DAY_VALUE] = Number(state.offDayValue) || 0;
  out[F.HOUR_RATE] = Number(state.hourRate) || 0;
  out[F.OPEN_ADVANCE_VALUE] = Number(state.openAdvanceValue) || 0;
  // 1/10: F.AVAILABLE_VALUE_ADVANCE הוסר מכאן גם - ראו הערה מלאה למעלה
  // (createInBoth/financeData) - שדה Formula, Zoho מחשב אותו לבד.
  // 30/9 (v47): F.STATUS **הוסר מכאן בכוונה** - תוקן אחרי שה-HR widget (אותה
  // תבנית קוד בדיוק) קיבל {"code":3001,"error":["Invalid column value for
  // Status"]} בעדכון רגיל (לא אישור/דחייה) של רשומה קיימת. לפני התיקון, כל
  // שמירה רגילה הייתה שולחת מחדש את הערך הנוכחי של state.status (הטעון
  // מהרשומה) - ואם לרשומה מסוימת יש ערך "תקוע" בשדה הסטטוס שלא תואם אף אחת
  // מהאפשרויות התקפות היום (למשל רשומת בדיקה ישנה), הכתיבה החוזרת שלו נכשלת -
  // גם אם בפועל לא ניגעתם בשדה הסטטוס בכלל באותה שמירה. הפתרון: שמירה רגילה
  // כבר לא כוללת את שדה הסטטוס בפייload בכלל - רק updateInBoth עם newStatus
  // מפורש (מ-onDecision) כותב אליו, עם הערך התקין החדש שנבחר.
  return out;
}

function buildHrData(data) {
  var out = {};
  out[H.EMPLOYEE] = lookupValue(data.employeeId);
  out[H.REQUEST_AMOUNT] = Number(data.amount);
  out[H.REQUEST_DATE] = toCreatorDate(data.date);
  out[H.OFF_DAYS_LISTED] = Number(data.offDaysListed); // 29/9 - ראו הערה מקבילה ב-buildFinanceData
  out[H.TOTAL_PAID_HOURS] = Number(data.paidHours);
  out[H.PAYMENT_METHOD] = data.paymentMethod;
  out[H.RETURN_COUNT] = Number(data.returnCount);
  // 1/10: נוסף - H.FIRST_RETURN_DATE קיים בפועל בטופס ה-HR (ראו הערה ליד ההגדרה
  // במיפוי H למעלה) - בעבר הוחסר כאן בטעות מתוך הנחה שגויה שהשדה לא קיים שם.
  out[H.FIRST_RETURN_DATE] = toCreatorDate(data.firstReturnDate);
  out[H.DESCRIPTION] = data.description;
  out[H.AMOUNT_TO_APPROVE] = Number(data.amountToApprove || data.amount);
  out[H.DECISION_DESCRIPTION] = data.decisionDescription;
  // 30/9 (v47): H.STATUS הוסר מכאן גם כן, אותה סיבה בדיוק כמו ב-buildFinanceData
  // למעלה. משפיע גם על onSendToHR (שמשתמש באותה פונקציה) - גם שם אין סיבה
  // אמיתית לגעת בסטטוס. (1/10: כשצריך לכתוב סטטוס ל-HR בפועל - ראו
  // translateStatusForHr, לא כתיבה ישירה של ערך הכספים.)
  return out;
}

/* ============================================================
   מחיקה
   ============================================================ */
function onDelete() {
  if (state.mode !== "existing") { return; }
  // 1/10: נבדק גם state.hrId, לא רק SYNC_TO_HR - כדי שההודעה תשקף נכון מה
  // שבאמת יקרה גם ברשומה (נדירה) שאין לה בפועל קישור ל-HR.
  // 23/12: מחיקה מכספים בלבד, ורק לבקשה שלא אושרה ולא נדחתה (נאכף גם בשרת - AdvanceFlow.runAction)
  if (isHrSide() || state.status === STATUS.APPROVED || state.status === STATUS.REJECTED) { return; }
  var confirmMsg = "למחוק את הבקשה?\nהפעולה אינה הפיכה.";

  // דיאלוג מותאם-עיצוב (29/9) במקום window.confirm הבסיסי - הפעולה עצמה קורית
  // רק בתוך ה-callback, כלומר רק אם באמת לוחצים "כן, למחוק" בדיאלוג.
  showConfirmDialog(confirmMsg, function () {
    setBusy(true);
    // 24/11: מחיקה בשרת
    apiAct("delete", { id: String(state.financeId) }).then(function () {
      setBusy(false); // משחרר את כל הכפתורים (כולל אלה שמחוץ לפופאפ) לפני החזרה למסך הרשימה
      toast("הבקשה נמחקה", "success");
      closeModal(); // הרשומה נמחקה - חוזרים לרשימה (שמתרעננת אוטומטית) במקום להישאר בפופאפ
    }).catch(function (e) {
      setBusy(false);
      toast("שגיאה במחיקה: " + errMsg(e), "error");
    });
  });
}

/* ============================================================
   אישור / דחייה
   ============================================================ */
// 1/10 (שונה): אישור כבר לא דורש שמירה מוקדמת ולא חוסם על "יש שינויים שלא
// נשמרו" - תמיד פותח דיאלוג "לאשר את הבקשה?" (עם שדות אזור ההחלטה לעריכה/
// תצוגה בתוכו), ורק בלחיצה על "כן" שומר ואז מאשר ברצף אחד (performSaveThenApprove).
// לחיצה על "לא"/ביטול פשוט סוגרת את הדיאלוג, בלי לשמור או לשנות כלום. דחייה
// (onRejectClick) ממשיכה לדרוש שמירה מוקדמת כרגיל - לא התבקש שינוי שם.
function onApproveClick() {
  // 24/11: אישור / דחייה - כספים בלבד, ורק בקשה שנשלחה ("ממתין לאישור")
  if (isHrSide() || state.status !== STATUS.PENDING) { return; }
  if (state.mode !== "existing") { return; }
  if (state.status === STATUS.APPROVED) {
    toast("הבקשה כבר אושרה", "error");
    return;
  }

  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  // הבדיקות הבאות (מספר תשלומים/תאריך קיזוז ראשון/תאריך בקשה) תלויות בשדות
  // שלא נמצאים בדיאלוג האישור עצמו - אם חסרים, אין טעם לפתוח את הדיאלוג בכלל,
  // כי המשתמש יצטרך לחזור לטופס הראשי ולמלא אותם. נבדקות על הערכים *הנוכחיים*
  // בטופס (גם אם עדיין לא נשמרו) - כי בכל מקרה עומדים להישמר כחלק מהזרימה הזו.
  if (!data.returnCount || parseInt(data.returnCount, 10) < 1 || !data.firstReturnDate) {
    toast("כדי לאשר, יש להזין מספר תשלומים לקיזוז ותאריך קיזוז ראשון (נדרשים ליצירת לוח הקיזוזים)", "error");
    return;
  }
  if ((!data.amount || Number(data.amount) <= 0) && !data.amountToApprove) {
    toast("כדי לאשר, יש להזין סכום בקשה או סכום לאישור תקין", "error");
    return;
  }
  // 24/11: הבדיקה על תאריך בקשה הוסרה - Advance_Date נקבע עכשיו לתאריך האישור
  // (createAdvancePayment), ולא לפי תאריך הבקשה.

  showConfirmDialog(
    "לאשר את הבקשה?",
    function (amountApprove, decisionDescription) {
      // כותבים את מה שהמשתמש סקר/שינה בדיאלוג בחזרה לטופס הראשי - performSaveThenApprove
      // קורא readFormData() מחדש אחרי זה, כך שהשמירה (ואז האישור) משתמשים בערכים העדכניים.
      if (amountApprove) {
        document.getElementById("f-amount-approve").value = num2(amountApprove);
        state.amountApproveTouched = true; // עריכה מכוונת בדיאלוג - לא לדרוס עם עקיבה אוטומטית
      }
      document.getElementById("f-decision-description").value = decisionDescription || "";
      performSaveThenApprove();
    },
    { approveFields: true, okLabel: "כן", okClass: "btn-green", cancelLabel: "לא" }
  );
}

// 1/10: שומר את הטופס (אותה שרשרת בדיוק כמו onSave - כולל קובץ ממתין אם יש),
// ורק *אחרי* ששמירה הצליחה ממשיך לשרשרת האישור עצמה (performDecision) - ללא
// setBusy(false) באמצע, כדי שהממשק יישאר נעול ברצף אחד מתחילת השמירה ועד סוף
// האישור. אם השמירה נכשלת - האישור לא מתבצע בכלל (ה-catch כאן תופס רק כשלונות
// שמירה/העלאת-קובץ; כשלונות באישור עצמו מטופלים בתוך performDecision).
function performSaveThenApprove() {
  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  setBusy(true);
  var isNew = state.mode === "new"; // תיאורטית תמיד false כאן (אישור דורש רשומה קיימת) - לשלמות

  // 24/11: לפני השמירה והאישור - שיטת התשלום נשלפת טרייה מכרטיס העובד, כך
  // שהבקשה המאושרת נושאת תמיד את מה שרשום במשאבי אנוש ברגע האישור.
  fetchEmployeeRecord(data.employeeId)
    .then(function (empRec) {
      applyPaymentMethodFromEmployee(empRec);
      data = readFormData();
      return isNew ? createInBoth(data) : updateInBoth(data);
    })
    .then(function () { return uploadPendingFileIfAny(); })
    .then(function () {
      captureFormSnapshot();
      loadComments();
      return performDecision(data, STATUS.APPROVED);
    })
    .catch(function (e) {
      setBusy(false);
      toast("שגיאה בשמירה: " + errMsg(e), "error");
    });
}

function onRejectClick() {
  // 24/11: אישור / דחייה - כספים בלבד, ורק בקשה שנשלחה ("ממתין לאישור")
  if (isHrSide() || state.status !== STATUS.PENDING) { return; }
  if (state.mode !== "existing") { return; }
  if (isFormDirty()) {
    toast("יש בבקשה שינויים שלא נשמרו - יש ללחוץ \"שמירה\" לפני דחייה", "error");
    return;
  }
  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  showConfirmDialog(
    "מה סיבת הדחייה?",
    function (reason) { runDecision(STATUS.REJECTED, reason); },
    {
      needsInput: true,
      inputRequired: true,
      inputPlaceholder: "סיבת הדחייה...",
      okLabel: "דחה בקשה",
      okClass: "btn-red"
    }
  );
}

// 1/10: הליבה המשותפת ל**דחייה בלבד** מעכשיו (אישור עובר דרך onApproveClick/
// performSaveThenApprove למעלה, בלי לדרוש שמירה מוקדמת). עדיין עושה את כל
// הבדיקות שלה בעצמה, כך שהיא בטוחה-לקריאה גם ישירות אם יתווסף עוד קורא בעתיד.
function runDecision(newStatus, decisionDescriptionOverride) {
  if (state.mode !== "existing") { return; }

  // חדש (29/9, לפי בקשה מפורשת): אם יש בטופס שינויים שעדיין לא נשמרו - לא מאפשרים
  // לקבל החלטה על הבקשה. כך ההחלטה תמיד מתקבלת על סמך מה ששמור בפועל, ולא על
  // טיוטה שהמשתמש ערך אך עדיין לא לחץ עליה "שמירה". ראו isFormDirty/captureFormSnapshot
  // למעלה. (1/10: אישור כבר לא עובר כאן בכלל - ראו ההערה מעל onApproveClick
  // למה הדרישה הזו הוסרה *שם* ספציפית.)
  if (isFormDirty()) {
    toast("יש בבקשה שינויים שלא נשמרו - יש ללחוץ \"שמירה\" לפני דחייה", "error");
    return;
  }

  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }

  // 1/10: סיבת דחייה מגיעה מהדיאלוג (onRejectClick) ולא מהטופס עצמו - נכתבת
  // גם ל-data (כדי ש-buildFinanceData/buildHrData ישלחו אותה) וגם בחזרה
  // לשדה בטופס (f-decision-description), כדי שהתצוגה תשקף את מה שבאמת נשמר.
  if (decisionDescriptionOverride != null) {
    data.decisionDescription = decisionDescriptionOverride;
    document.getElementById("f-decision-description").value = decisionDescriptionOverride;
  }

  performDecision(data, newStatus);
}

// 1/10: חולצה מתוך מה שהיה פעם הסוף המשותף של runDecision - עכשיו משמשת גם
// את performSaveThenApprove (אישור) וגם את runDecision (דחייה), כדי לא לשכפל
// את לוגיקת השרשור/הצלחה/שגיאה. data חייב להיות כבר סופי ומאומת (validateForm
// + הבדיקות הספציפיות לאישור, לפי העניין) בשלב שבו זה נקרא.
function performDecision(data, newStatus) {
  if (newStatus === STATUS.APPROVED && state.status === STATUS.APPROVED) {
    // הגנה כפולה מעבר לנעילת הכפתור ב-UI: לעולם לא ליצור פעמיים את לוח הקיזוזים
    setBusy(false);
    toast("הבקשה כבר אושרה", "error");
    return;
  }

  if (newStatus === STATUS.APPROVED && !data.amountToApprove) {
    data.amountToApprove = data.amount; // ברירת מחדל: הסכום שנתבקש
    document.getElementById("f-amount-approve").value = num2(data.amountToApprove);
  }

  setBusy(true);

  // 1/10: סדר הפעולות באישור הוחלף בכוונה - **קודם** נוצרות רשומת התשלום
  // (Advances) ולוח הקיזוזים (Returns), ו**רק אחרי** ששתיהן הצליחו נכתב שדה
  // הסטטוס "אושר" בפועל (updateInBoth עם newStatus, בסוף). לפני התיקון זה
  // היה הפוך: הסטטוס נכתב ראשון, ורק אז נוצרו הרשומות התלויות - כך שאם
  // היצירה שלהן נכשלה, הבקשה הייתה נשארת "תקועה" ב-Zoho עם סטטוס "אושר"
  // **בלי** רשומת תשלום/לוח קיזוזים בכלל - ובלי אפשרות לנסות שוב, כי ההגנה
  // למעלה (state.status===APPROVED) חוסמת אישור חוזר על בקשה שכבר "אושרה".
  // גם state.status/f-status-display הוזזו מ"לפני השרשור" (עדכון אופטימי)
  // ל"אחרי הצלחה" למטה - כך שהתצוגה לא מראה סטטוס חדש אם בפועל שום דבר לא
  // נשמר. דחייה (REJECTED) לא יוצרת שום רשומה תלויה, אז שם אין סיכון דומה -
  // updateInBoth פשוט רץ ישירות.
  // 1/10: אם שלב כלשהו באישור נכשל *אחרי* שרשומת התשלום ו/או חלק מלוח הקיזוזים
  // כבר נוצרו - בלי הטיפול הזה, הבקשה הייתה נשארת "ממתין לאישור" (תודות לתיקון
  // הסדר למעלה) אבל עם רשומות **יתומות** ב-Zoho, ואישור חוזר (createAdvancePayment
  // מההתחלה) היה יוצר כפילויות. ה-.catch כאן (רק בענף האישור) מנקה את כל מה
  // שכבר נוצר לבקשה הזו (רשומת תשלום + לוח קיזוזים, מלא או חלקי) לפני שמחזיר
  // את השגיאה הלאה - כך שניסיון חוזר תמיד מתחיל נקי. ראו rollbackAfterFailedApproval
  // למטה לפירוט המלא, כולל מה קורה אם הניקוי עצמו נכשל.
  // 24/11: האישור כולו (מקדמה, לוח קיזוזים, סטטוס, תאריך בקשה = היום) נעשה בשרת
  // בקריאה אחת (AdvanceFlow.runAction, action=approve). השרת מוחק קודם מקדמה/קיזוזים קיימים
  // של הבקשה, כך שאישור חוזר אחרי כישלון לא יוצר כפילויות.
  if (newStatus === STATUS.APPROVED) { data.date = todayIso(); }
  var chain = updateInBoth(data, newStatus);

  return chain.then(function () {
    state.status = newStatus;
    document.getElementById("f-status-display").value = newStatus;
    if (newStatus === STATUS.APPROVED) {
      document.getElementById("f-date").value = data.date; // 24/11: תאריך האישור
      captureFormSnapshot();
    }
    setBusy(false);
    toast(newStatus === STATUS.APPROVED ? "הבקשה אושרה, נוצרו רשומת התשלום ולוח הקיזוזים" : "הבקשה נדחתה", "success");
    refreshUIState();
    loadLinkedPayments(); // 28/10: מציג מיד את המקדמה ולוח הקיזוזים שנוצרו
  }).catch(function (e) {
    setBusy(false);
    var errActionLabel = (newStatus === STATUS.APPROVED) ? "באישור" : "בדחייה";
    toast("שגיאה " + errActionLabel + ": " + errMsg(e), "error");
  });
}

// 1/10: מנגנון בטחון - מופעל (רק בענף האישור של performDecision, ראו שם) כל
// פעם שהשרשרת createAdvancePayment→generateReturnSchedule→updateInBoth נכשלת
// בכל שלב, אחרי שרשומת תשלום ו/או חלק מלוח הקיזוזים כבר עשויים להיות קיימים
// ב-Zoho בפועל. מנקה הכל (אותו `deleteMatchingRecords` המדויק שכבר מאומת
// ועובד ב"ביטול אישור" - אותה סינון-לפי-ID-של-הבקשה-הזו-בלבד, אין סיכון
// למחוק רשומות של בקשות אחרות) לפני שמעבירה את השגיאה הלאה ל-.catch החיצוני
// ב-performDecision, שמציג אותה כ-toast. "אין רשומות תואמות" נחשב הצלחה ריקה
// (isNoRecordsResponse/Error בתוך deleteMatchingRecords) - כך שאם השלב שנכשל
// היה createAdvancePayment *עצמו* (שום דבר לא נוצר בכלל), הניקוי כאן הוא
// no-op בטוח, לא שגיאה נוספת.
// בכוונה **לא** מנסה לנקות מחדש אם הניקוי עצמו נכשל (לא לולאת-retry) - לפי
// בקשה מפורשת: אם המחיקה האוטומטית נכשלת, עדיף להגיד זאת במפורש ולהפנות
// לבדיקה ידנית/תמיכה, לא לנסות שוב ושוב על דעת עצמו.
// 24/11: rollbackAfterFailedApproval הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

/* ============================================================
   רשומת תשלום (Advances) - נוצרת אוטומטית עם האישור, יחד עם לוח הקיזוזים
   שמתחת. בנפרד מלוח הקיזוזים (Returns), שמייצג איך הסכום ינוכה בחזרה מהשכר.
   24/11 (לפי בקשה):
   - סטטוס "הועבר" מיד ביצירה - ברגע שמאשרים, מבחינת החברה המקדמה שולמה
     ("ממתין להעברה" כבר לא רלוונטי).
   - Advance_Date ("תאריך אישור מקדמה") = תאריך האישור (היום), לא תאריך
     הבקשה ולא תאריך פתיחת הבקשה במערכת.
   Check_Number לא נכתב כאן - מתמלא ידנית ע"י הכספים.
   ============================================================ */
// 24/11: createAdvancePayment הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

/* ============================================================
   לוח קיזוזים (Returns) - נוצר אוטומטית עם האישור.
   דוגמה: מאשרים 3000 ב-3 תשלומים -> 3 רשומות של 1000, בחודש
   הקיזוז הראשון שצוין בטופס, ואז חודש-חודש אחריו.
   הרשומות נוצרות רק באפליקציית הכספים (אין טופס קיזוזים ב-HR).
   הסכום מחושב לפי "סכום לאישור" (ולא לפי הסכום שהתבקש), כי זה
   הסכום שבפועל שולם לעובד ושצריך לקזז מהשכר. אם ההיגיון הרצוי
   שונה - זה המקום היחיד בקוד שצריך לשנות.
   ============================================================ */
// 24/11: generateReturnSchedule הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

/* ============================================================
   ביטול אישור (1/10, לפי בקשה מפורשת) - זמין רק על בקשה שסטטוסה "אושר"
   (ראו refreshUIState/widget.html - btn-cancel-approval). פותח דיאלוג אישור
   (בלי שדה קלט, בדומה למחיקה), ואם מאושר: מוחק את רשומת התשלום (Advances)
   ואת *כל* רשומות לוח הקיזוזים (Returns) ש**הבקשה הספציפית הזו** יצרה -
   סינון לפי Advance_Request==state.financeId (קישור חזרה לבקשה עצמה), לא
   לפי עובד - כך שרשומות אחרות של אותו עובד (מבקשות קודמות/אחרות) לא נפגעות
   בכלל. רק אחרי שהמחיקה הצליחה, מחזיר את סטטוס הבקשה ל"ממתין לאישור" - אותו
   עיקרון בדיוק כמו ב-runDecision (סטטוס נכתב אחרון, לא ראשון) - כישלון
   באמצע המחיקה לא ישאיר את הבקשה במצב לא-עקבי.
   ============================================================ */
function onCancelApproval() {
  if (isHrSide()) { return; } // 24/11: כספים בלבד
  if (state.mode !== "existing" || state.status !== STATUS.APPROVED) { return; }
  // אותה הגנה כמו ב-runDecision - performCancelApproval שומרת מחדש את כל שדות
  // הטופס (updateInBoth), אז עדיף שלא יהיו בו שינויים לא-שמורים לפני שמתחילים
  // במחיקת רשומות (בלתי הפיכה).
  if (isFormDirty()) {
    toast("יש בבקשה שינויים שלא נשמרו - יש ללחוץ \"שמירה\" לפני ביטול האישור", "error");
    return;
  }

  showConfirmDialog(
    "לבטל את אישור הבקשה?\nפעולה זו תמחק את רשומת המקדמה ואת לוח הקיזוזים שנוצרו לבקשה הזו, ותחזיר אותה לסטטוס \"ממתין לאישור\".",
    function () { performCancelApproval(); },
    { okLabel: "כן, בטל אישור", okClass: "btn-red" }
  );
}

function performCancelApproval() {
  // 1/10: data נקרא כאן, *לפני* תחילת שרשרת המחיקות האסינכרונית - בכוונה, לא
  // בתוך ה-.then שאחרי המחיקות כמו שהיה קודם. הסיבה: updateInBoth כותבת מחדש
  // את *כל* שדות הטופס (buildFinanceData/buildHrData), לא רק את הסטטוס. אם data
  // היה נקרא רק אחרי שתי המחיקות (שיכולות לקחת זמן, במיוחד עם כמה רשומות Returns),
  // ו-setBusy(true) לא נועל שדות קלט (רק כפתורים עם class="btn") - המשתמש היה יכול
  // לערוך את הטופס *בזמן* שהמחיקה רצה ברקע, ואז הכתיבה הסופית הייתה שומרת את
  // הערכים הלא-שמורים האלה על הרשומה. כך, בדיוק כמו ב-runDecision, ה"תמונה" של
  // הטופס שננעלת היא זו שהייתה קיימת (ונבדקה כנקייה, ראו isFormDirty ב-onCancelApproval)
  // ברגע שהמשתמש אישר את הפעולה - לא מה שבטופס כשהמחיקות מסתיימות.
  var data = readFormData();
  setBusy(true);
  // 24/11: השרת מוחק את המקדמה והקיזוזים ומחזיר ל"ממתין לאישור" (action=cancelApproval)
  updateInBoth(data, STATUS.PENDING)
    .then(function () {
      state.status = STATUS.PENDING;
      document.getElementById("f-status-display").value = STATUS.PENDING;
      setBusy(false);
      toast("אישור הבקשה בוטל - הרשומות שנוצרו נמחקו והבקשה חזרה למצב \"ממתין לאישור\"", "success");
      refreshUIState();
      delete state.returnsByRequest[String(state.financeId)]; // 28/10
      loadLinkedPayments(); // מסתיר את הפאנל (הבקשה כבר לא מאושרת)
    })
    .catch(function (e) {
      setBusy(false);
      toast("שגיאה בביטול האישור: " + errMsg(e), "error");
    });
}

// שולף את כל הרשומות שבהן lookupFieldLinkName==recordId מתוך reportName, ומוחק
// אותן אחת-אחת ברצף (לא במקביל - אותו דפוס כמו generateReturnSchedule). "אין
// רשומות תואמות" (isNoRecordsResponse/Error, ראו למטה) נחשב הצלחה ריקה - לא
// שגיאה - כי זה מצב לגיטימי (למשל בקשה שאין לה בכלל Returns, או שכבר בוטלה
// חלקית בניסיון קודם שנכשל).
// 1/10 ⚠️ לא נבדק בפועל מול Zoho בשיחה הזו: קריטריון השוואת Lookup לפי ID
// (LookupField == ID, בלי מרכאות - ID מספרי) מתועד רשמית ב-Zoho ל-v2.1 Get
// Records, אבל לא אומת כאן בפועל כמו שאר השדות בפרויקט הזה - כדאי לעקוב
// בבדיקה הראשונה של "ביטול אישור" ולתקן אם זה לא תופס את הרשומות הנכונות.
// 24/11: deleteMatchingRecords הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

/* ============================================================
   שליחה למשאבי אנוש (היה "שליחה לכוח אדם") - שומרת בשתי המערכות ודוחפת את
   הסטטוס ב-HR ל"לטיפול". לעולם לא יוצרת רשומה חדשה ב-HR (זה תפקיד הטריגר
   הקיים ב-Zoho, או "שליחה לכספים" בכיוון ההפוך - ראו README).
   ============================================================ */
// 1/10: שוכתבה לגמרי לפי ההסבר המלא שהמשתמש נתן על הזרימה. התפקיד של הכפתור
// הזה הוא ספציפית לדחוף בקשה שכבר מקושרת ל-HR קדימה מ"ממתין לכספים" ל"לטיפול"
// (סימן ל-HR "אפשר להתחיל לטפל") - לכן הוא פעיל **רק** כש-HR באמת נמצא שם כרגע
// (ראו refreshUIState/refreshLinkedHrStatus). שומר את שדות הטופס הנוכחיים
// בשתי המערכות (כמו שמירה רגילה) **ובנוסף** כותב את הסטטוס החדש ל-HR - בקריאה
// אחת לכל צד, לא דרך updateInBoth (שהיה כותב גם ל"סטטוס" בכספים, שלא אמור
// להשתנות כאן בכלל - נשאר "ממתין לאישור" לכל אורך התהליך הזה).
// 24/11: כפתור אחד, שתי משמעויות לפי הצד (הטקסט נקבע ב-applySide):
//   משאבי אנוש: "שליחה לכספים"       - "לטיפול" -> "ממתין לאישור"
//   כספים:      "החזרה למשאבי אנוש"  - "ממתין לאישור" / "לטיפול" -> "לטיפול"
// שומר קודם את שדות הטופס (כמו שמירה רגילה) ורק אז משנה סטטוס.
function onSendToHR() {
  if (state.mode !== "existing") { return; }
  var toStatus = isHrSide() ? STATUS.PENDING : STATUS.DRAFT;
  if (isHrSide() && state.status !== STATUS.DRAFT) { return; }
  if (!isHrSide() && state.status !== STATUS.PENDING) { return; }
  var data = readFormData();
  var err = validateForm(data);
  if (err) { toast(err, "error"); return; }
  if (isHrSide() && !(Number(data.amount) > 0)) { toast("לפני שליחה לכספים יש להזין סכום בקשה", "error"); return; }

  var go = function () {
    setBusy(true);
    // שיטת התשלום נשלפת טרייה מכרטיס העובד לפני השליחה
    fetchEmployeeRecord(data.employeeId).then(function (empRec) {
      applyPaymentMethodFromEmployee(empRec);
      data = readFormData();
      return updateInBoth(data, toStatus);
    }).then(function () {
      return uploadPendingFileIfAny();
    }).then(function () {
      state.status = toStatus;
      document.getElementById("f-status-display").value = toStatus;
      captureFormSnapshot();
      setBusy(false);
      toast(isHrSide() ? "הבקשה נשלחה לכספים" : "הבקשה הוחזרה לטיפול משאבי אנוש", "success");
      refreshUIState();
    }).catch(function (e) {
      setBusy(false);
      toast((isHrSide() ? "שגיאה בשליחה לכספים: " : "שגיאה בהחזרה למשאבי אנוש: ") + errMsg(e), "error");
    });
  };
  if (isHrSide()) {
    showConfirmDialog("לשלוח את הבקשה לכספים?\nאחרי השליחה לא ניתן לערוך אותה ממשאבי אנוש.", go);
  } else {
    go();
  }
}

/* ============================================================
   תגובות (Comments) - נשמרות בטופס נפרד באפליקציה אחרת (COMMENT_APP), מקושרות
   לבקשת המקדמה לפי C.RELATED_RECORDS (שדה Multi Line עם רשימת IDs מופרדת בפסיקים,
   לא Lookup אמיתי - ראו הערה ליד COMMENT_APP). מסוננות ב-loadComments לפי contains
   (לא ==) כי הרשומה עשויה להיות מקושרת ליותר מ-ID אחד ברשימה (למשל גם Finance וגם
   HR, ראו onAddComment). מוצג/פעיל רק על בקשה קיימת (יש ID לקשר אליו) - ראו
   populateForm/enterNewMode/refreshUIState. עריכה/מחיקה מוצגות רק על תגובה שנכתבה
   ע"י המשתמש המחובר כרגע (state.currentPeleUserId, ראו resolveCurrentPeleUser).
   ============================================================ */
// "אין רשומות תואמות" מגיע מ-Zoho בשתי צורות שונות, שתיהן נראו בפועל בפרויקט הזה:
// (1) resolve עם code 3001 - כך זה קורה בקריאות בלי criteria (למשל loadEmployees
// מול דוח ריק). (2) reject עם קוד HTTP 400 ו-code 9280 בתוך err.responseText
// (מחרוזת JSON) - כך זה קרה בפועל (29/9) ב-getRecords *עם* criteria שלא תואם שום
// רשומה (למשל הרשומה הראשונה שנפתחת אחרי שהפיצ'ר עולה, לפני שיש בכלל תגובה אחת
// בדוח). שתי הצורות אומרות בדיוק אותו דבר - "אין נתונים", לא שגיאה אמיתית - אז שתי
// הפונקציות האלה בודקות את שתיהן, גם ב-.then וגם ב-.catch.
function isNoRecordsResponse(resp) {
  return !!(resp && (resp.code === 3001 || resp.code === 9280));
}

function isNoRecordsError(err) {
  if (!err) { return false; }
  if (err.code === 3001 || err.code === 9280) { return true; }
  if (typeof err.responseText === "string") {
    try {
      var parsed = JSON.parse(err.responseText);
      return !!(parsed && (parsed.code === 3001 || parsed.code === 9280));
    } catch (e) { return false; }
  }
  return false;
}

function loadComments() {
  var list = document.getElementById("comments-list");
  list.innerHTML = "<div class=\"comments-empty\">טוען תגובות...</div>";

  return ZOHO.CREATOR.DATA.getRecords({
    app_name: COMMENT_APP,
    report_name: COMMENT_REPORT,
    // contains ולא == - הרשומה בדוח התגובות עשויה להיות מקושרת ליותר מ-ID אחד ברשימה
    // (למשל Finance + HR ביחד, ראו onAddComment), אז מחפשים את ה-ID שלנו כתת-מחרוזת.
    // אושר במפורש ע"י הלקוח (30/9) על אף הסיכון העקרוני ב-contains (התאמת-יתר בין
    // IDs חופפים) - כי כל ה-IDs באורך קבוע זהה ואין כפילויות בין אפליקציות.
    // 30/9: הוסרו הסוגריים העוטפים החיצוניים - בניגוד ל-== (שם תמיד עטפנו ב-"(...)"
    // ועבד תקין), עם .contains(...) זה גרם בפועל לשגיאת שרת גנרית לגמרי
    // ({"code":2930,"message":"Error Occurred..."} + HTTP 404) - תואם בדיוק לתחביר
    // הרשמי בתיעוד Zoho (v2.1 Get Records, דוגמת ה-Feedback.contains(...)), שם אין
    // סוגריים עוטפים כאלה כלל סביב ביטוי .contains יחיד.
    criteria: buildRelatedRecordsCriteria(state.financeId),
    field_config: "all",
    max_records: 500
  }).then(function (resp) {
    if (isNoRecordsResponse(resp)) { state.comments = []; renderComments(); return; }
    if (resp.code !== 3000) { throw resp; }
    // ממיינים בצד הלקוח לפי ה-ID (עולה מספרית) - לא לפי שדה תאריך/שעה, כי לא בטוחים
    // בפורמט המדויק שחוזר מ-Added_Time (ראו כאבי ראש קודמים בפרויקט עם פורמטי תאריך
    // לא צפויים). ה-ID עצמו הוא מספר עולה תמיד, ולכן משקף נאמנה את סדר היצירה.
    var reqId = state.financeId;
    var comments = (resp.data || []).slice().sort(function (a, b) {
      return Number(a.ID) - Number(b.ID);
    });
    return fillMissingAuthors(comments).then(function () {
      if (state.financeId !== reqId) { return; } // נפתחה בינתיים בקשה אחרת
      state.comments = comments;
      renderComments();
    });
  }).catch(function (err) {
    if (isNoRecordsError(err)) { state.comments = []; renderComments(); return; }
    // 1/10: אבחון זמני לבאג 400 שדווח (קורה לפעמים מיד אחרי שמירת רשומה חדשה) -
    // מדפיסים לקונסול את ה-state.financeId המדויק (כולל typeof) ואת שגיאת ה-API
    // המלאה, כדי שבפעם הבאה שזה יקרה אפשר יהיה לצלם את הקונסול ולראות בדיוק מה
    // נשלח. ראו אותה תוספת בדיוק בצד HR.
    console.error("[loadComments] נכשל. state.financeId =", state.financeId,
      "(typeof " + (typeof state.financeId) + "), criteria =", buildRelatedRecordsCriteria(state.financeId),
      "שגיאה מלאה:", err);
    list.innerHTML = "<div class=\"comments-empty\">שגיאה בטעינת תגובות: " + escapeHtml(errMsg(err)) + "</div>";
  });
}

// 1/10: חולצה מתוך loadComments כדי שגם ה-log האבחוני (בהצלחה ובכישלון) יבנה את
// אותו מחרוזת criteria בדיוק, בלי לשכפל את הביטוי פעמיים וליצור סיכון שהם יסטו.
function buildRelatedRecordsCriteria(id) {
  return C.RELATED_RECORDS + '.contains("' + String(id) + '")';
}

// קו צבעוני משמאל לכרטיס תגובה, לפי מקורה (30/9, לפי בקשה) - ראו COMMENT_ORIGIN/
// COMMENT_ORIGIN_HR למעלה והערה ב-style.css (.comment-origin-finance/-hr). ערך
// לא-מזוהה (למשל תגובה ישנה בלי Origin_App, או מקור עתידי נוסף) - בלי קו בכלל,
// לא ברירת מחדל לאחד הצבעים, כדי לא "לנחש" שיוך שגוי.
function commentOriginClass(originValue) {
  if (originValue === COMMENT_ORIGIN) { return "comment-origin-finance"; }
  if (originValue === COMMENT_ORIGIN_HR) { return "comment-origin-hr"; }
  return "";
}

/* 23/12: שם כותב התגובה כשהלוקאפ Pele_User ריק (הזיהוי נכשל בזמן הכתיבה).
   לפי Added_User של התגובה (שם משתמש, כמו "contact_pele-ways") מול Pele_Users.User.
   דורש ש-Added_User יוצג כעמודה בדוח All_Comments - אחרת ה-API לא מחזיר אותו.
   אם אין רשומה תואמת / אין הרשאה לדוח - מוצג שם המשתמש עצמו. */
var peleUsersPromise = null; // שם משתמש -> { id, name }

function userKey(val) {
  if (Array.isArray(val)) { val = val[0]; }
  if (val && typeof val === "object") { val = val.display_value || val.zc_display_value || ""; }
  return String(val || "").trim();
}

function loadPeleUsers() {
  if (!peleUsersPromise) {
    peleUsersPromise = ZOHO.CREATOR.DATA.getRecords({
      app_name: CRM_APP,
      report_name: PELE_USERS_REPORT,
      field_config: "all",
      max_records: 500
    }).then(function (resp) {
      var map = {};
      ((resp && resp.data) || []).forEach(function (u) {
        var key = userKey(u[PU.USER]).toLowerCase();
        if (key) { map[key] = { id: String(u.ID), name: userKey(u[PU.NAME]) }; }
      });
      return map;
    }).catch(function (err) {
      console.warn("[תגובות] טעינת Pele_Users נכשלה - יוצג שם המשתמש במקום השם:", err);
      peleUsersPromise = null; // ניסיון נוסף בפתיחה הבאה
      return {};
    });
  }
  return peleUsersPromise;
}

// ממלא _authorName/_authorId לתגובות בלי Pele_User. לא חוסם את התצוגה אם הטעינה איטית.
function fillMissingAuthors(comments) {
  var missing = comments.filter(function (rec) {
    return !getPeleUserDisplay(rec[C.PELE_USER]) && userKey(rec.Added_User);
  });
  if (!missing.length) { return Promise.resolve(); }
  return withTimeoutNull(loadPeleUsers(), 5000).then(function (map) {
    missing.forEach(function (rec) {
      var login = userKey(rec.Added_User);
      var u = (map || {})[login.toLowerCase()];
      rec._authorName = (u && u.name) || login;
      rec._authorId = u ? u.id : null;
    });
  });
}

function renderComments() {
  var list = document.getElementById("comments-list");
  list.innerHTML = "";

  if (!state.comments.length) {
    list.innerHTML = "<div class=\"comments-empty\">אין עדיין תגובות</div>";
    return;
  }

  state.comments.forEach(function (rec) {
    var authorId = getPeleUserId(rec[C.PELE_USER]) || rec._authorId;
    var authorName = getPeleUserDisplay(rec[C.PELE_USER]) || rec._authorName || "משתמש לא מזוהה";
    var isOwn = !!(state.currentPeleUserId && authorId && String(authorId) === String(state.currentPeleUserId));

    var item = document.createElement("div");
    item.className = "comment-item " + commentOriginClass(rec[C.ORIGIN_APP]);

    var meta = document.createElement("div");
    meta.className = "comment-meta";
    meta.innerHTML =
      "<span class=\"comment-author\">" + escapeHtml(authorName) + "</span>" +
      "<span class=\"comment-time\">" + escapeHtml(valueOr(rec.Added_Time)) + "</span>";
    item.appendChild(meta);

    var body = document.createElement("div");
    body.className = "comment-body";
    body.textContent = rec[C.BODY] || "";
    item.appendChild(body);

    if (isOwn) {
      var actions = document.createElement("div");
      actions.className = "comment-actions";

      var editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "btn btn-outline btn-comment";
      editBtn.textContent = "עריכה";
      editBtn.addEventListener("click", function () { startEditComment(rec, item); });

      var deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.className = "btn btn-red btn-comment";
      deleteBtn.textContent = "מחיקה";
      deleteBtn.addEventListener("click", function () { onDeleteComment(rec); });

      actions.appendChild(editBtn);
      actions.appendChild(deleteBtn);
      item.appendChild(actions);
    }

    list.appendChild(item);
  });

  list.scrollTop = list.scrollHeight; // גולל לתגובה האחרונה (הכי חדשה, בתחתית)
}

function startEditComment(rec, itemEl) {
  var bodyEl = itemEl.querySelector(".comment-body");
  var actionsEl = itemEl.querySelector(".comment-actions");

  bodyEl.innerHTML = "";
  var textarea = document.createElement("textarea");
  textarea.className = "comment-edit-textarea";
  textarea.rows = 2;
  textarea.value = rec[C.BODY] || "";
  bodyEl.appendChild(textarea);
  textarea.focus();

  actionsEl.innerHTML = "";

  var saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "btn btn-blue btn-comment";
  saveBtn.textContent = "שמירה";
  saveBtn.addEventListener("click", function () {
    var newText = textarea.value.trim();
    if (!newText) { toast("לא ניתן לשמור תגובה ריקה", "error"); return; }
    saveEditedComment(rec.ID, newText);
  });

  var cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "btn btn-outline btn-comment";
  cancelBtn.textContent = "ביטול";
  cancelBtn.addEventListener("click", function () { renderComments(); }); // אין קריאה לשרת - רק מציירים מחדש מהמצב הקיים

  actionsEl.appendChild(saveBtn);
  actionsEl.appendChild(cancelBtn);
}

function saveEditedComment(commentId, newText) {
  var payload = {};
  payload[C.BODY] = newText;

  setBusy(true);
  ZOHO.CREATOR.DATA.updateRecordById({
    app_name: COMMENT_APP,
    report_name: COMMENT_REPORT,
    id: commentId,
    payload: { data: payload }
  }).then(function (resp) {
    if (resp.code !== 3000) { throw resp; }
    setBusy(false);
    toast("התגובה עודכנה", "success");
    return loadComments();
  }).catch(function (e) {
    setBusy(false);
    toast("שגיאה בעדכון התגובה: " + errMsg(e), "error");
  });
}

function onDeleteComment(rec) {
  showConfirmDialog("למחוק את התגובה?\nהפעולה אינה הפיכה.", function () {
    setBusy(true);
    ZOHO.CREATOR.DATA.deleteRecordById({
      app_name: COMMENT_APP,
      report_name: COMMENT_REPORT,
      id: rec.ID
    }).then(function (resp) {
      if (resp.code !== 3000) { throw resp; }
      setBusy(false);
      toast("התגובה נמחקה", "success");
      return loadComments();
    }).catch(function (e) {
      setBusy(false);
      toast("שגיאה במחיקת התגובה: " + errMsg(e), "error");
    });
  });
}

function onAddComment() {
  if (state.mode !== "existing" || !state.financeId) { return; } // הכפתור ממילא מוסתר במצב "בקשה חדשה" - הגנה כפולה
  var textarea = document.getElementById("comment-input");
  var text = textarea.value.trim();
  if (!text) { toast("לא ניתן להוסיף תגובה ריקה", "error"); return; }

  var data = {};
  data[C.BODY] = text;
  // רשימת IDs מופרדת בפסיקים, בלי רווחים ("ID,ID,...") - כך שכל צד (כספים/HR/עתידי)
  // שמחזיק ID רלוונטי ימצא את התגובה הזו דרך contains ב-loadComments.
  var relatedIds = [String(state.financeId)];
  if (state.hrId) { relatedIds.push(String(state.hrId)); }
  data[C.RELATED_RECORDS] = relatedIds.join(",");
  data[C.ORIGIN_APP] = COMMENT_ORIGIN;
  // אם לא הצלחנו לזהות את המשתמש המחובר (state.currentPeleUserId ריק) - לא שולחים
  // את המפתח Pele_User בכלל (לא ערך ריק) כדי לא לגרום לשגיאת קלט על שדה Lookup,
  // ולא חוסמים את הוספת התגובה עצמה - ראו resolveCurrentPeleUser.
  // 23/12: אם הזיהוי עוד לא הסתיים או נכשל בטעינה - ניסיון נוסף לפני השמירה.
  setBusy(true);
  var identify = state.currentPeleUserId ? Promise.resolve() : withTimeoutNull(resolveCurrentPeleUser(), 6000);
  identify.then(function () {
    if (state.currentPeleUserId) { data[C.PELE_USER] = lookupValue(state.currentPeleUserId); }
    return ZOHO.CREATOR.DATA.addRecords({
      app_name: COMMENT_APP,
      form_name: COMMENT_FORM,
      payload: { data: data }
    });
  }).then(function (resp) {
    if (resp.code !== 3000) { throw resp; }
    setBusy(false);
    textarea.value = "";
    toast("התגובה נוספה", "success");
    return loadComments();
  }).catch(function (e) {
    setBusy(false);
    toast("שגיאה בהוספת תגובה: " + errMsg(e), "error");
  });
}

/* ============================================================
   בחירת קובץ - נשמר רק מקומית בזיכרון (state.pendingFile) ומוצג מיד כתצוגה מקדימה,
   בלי לגעת בשרת. ההעלאה בפועל (לרשומת הכספים, ואם קיימת רשומת HR מקושרת - גם אליה,
   כדי לשמור על סנכרון הקבצים בין המערכות) קורית רק בתוך onSave/uploadPendingFileIfAny,
   אחרי לחיצה על "שמירה" - בדיוק כמו כל שדה אחר בטופס, לא לפני כן.
   (עד ל-29/9 הקובץ הועלה מיד עם הבחירה, גם בלי לשמור - שונה לפי בקשת המשתמש.)
   ============================================================ */
function onUploadFile(evt) {
  var file = evt.target.files && evt.target.files[0];
  evt.target.value = ""; // מאפשר לבחור את אותו קובץ שוב בפעם הבאה
  if (!file) { return; }

  state.pendingFile = file;
  renderFileFromBlob(file, file.name);
  toast('הקובץ נבחר - יישמר בפועל בלחיצה על "שמירה"', "info");
}

// מעלה לשרת קובץ שנבחר מקומית (state.pendingFile) ועדיין לא הועלה בפועל. נקרא מתוך
// onSave, אחרי ששמירת שדות הבקשה עצמה הצליחה - כלומר יש כבר financeId (ו-hrId, אם
// רלוונטי) עדכניים לשימוש. אם לא נבחר קובץ חדש, לא עושה כלום ומחזיר Promise שנפתר מיד.
function uploadPendingFileIfAny() {
  var file = state.pendingFile;
  if (!file) { return Promise.resolve(); }
  // 24/11: כספים מעלים ישירות לרשומה. משאבי אנוש (בלי הרשאה לכספים) מעלים לטופס
  // ביניים ב-HR, ופונקציה בכספים מעתיקה משם לרשומה (action=attachHrFile).
  var upload = isHrSide() ? uploadFileViaHrStaging(file) : ZOHO.CREATOR.FILE.uploadFile({
    app_name: FINANCE_APP,
    report_name: FINANCE_REPORT,
    id: state.financeId,
    field_name: F.FILE,
    file: file
  }).then(function (resp) {
    if (resp.code !== 3000) { throw resp; }
    return resp;
  });
  return upload.then(function (resp) {
    state.pendingFile = null;
    return resp;
  }).catch(function (e) {
    // הבקשה עצמה כבר נשמרה - מדווחים על הקובץ בנפרד, כדי שלא ישמרו שוב
    throw new Error("הבקשה נשמרה, אבל העלאת הקובץ נכשלה: " + errMsg(e));
  });
}

function uploadFileViaHrStaging(file) {
  var stagingId = null;
  var rec = {};
  rec[HR_FILE_STAGING.requestField] = String(state.financeId);
  return ZOHO.CREATOR.DATA.addRecords({
    app_name: HR_APP,
    form_name: HR_FILE_STAGING.form,
    payload: { data: rec }
  }).then(function (resp) {
    var inner = Array.isArray(resp && resp.result) ? resp.result[0] : null;
    stagingId = (resp && resp.data && resp.data.ID) || (inner && inner.data && inner.data.ID);
    if (!stagingId) { throw (inner || resp); }
    return ZOHO.CREATOR.FILE.uploadFile({
      app_name: HR_APP,
      report_name: HR_FILE_STAGING.report,
      id: stagingId,
      field_name: HR_FILE_STAGING.fileField,
      file: file
    });
  }).then(function (resp) {
    if (resp.code !== 3000) { throw resp; }
    return apiAct("attachHrFile", { id: String(state.financeId), stagingId: String(stagingId), fileName: file.name || "" });
  }).then(function (res) {
    // הרשומה הזמנית כבר לא נחוצה - מחיקה שקטה (כישלון כאן לא משפיע על הבקשה)
    ZOHO.CREATOR.DATA.deleteRecordById({ app_name: HR_APP, report_name: HR_FILE_STAGING.report, id: stagingId })
      .catch(function (err) { console.warn("[קובץ] מחיקת רשומת הביניים נכשלה:", err); });
    return res;
  });
}

// 1/10: **תיקון באג סימטרי** - אותו באג בדיוק שתועד ונמצא קודם ב-HR
// (copyExistingFileToFinanceIfNeeded שם, ראו ההסבר המלא), באותו סיכון בדיוק
// כאן: uploadPendingFileIfAny (למעלה) מטפלת רק בקובץ שנבחר *בסשן הנוכחי*
// (state.pendingFile) - אם קובץ הועלה ונשמר בכספים בפעולה *קודמת ונפרדת*,
// ורק אחר כך "שליחה למשאבי אנוש" נלחץ בנפרד, state.pendingFile כבר ריק
// ושום דבר לא מעתיק את הקובץ ל-HR. סוגרת את הפער: קוראת את הרשומה העדכנית
// מהכספים, ואם יש שם קובץ שלא טופל ע"י uploadPendingFileIfAny באותה קריאה
// (alreadyHandled=false), שולפת אותו (אותו מנגנון כמו תצוגה מקדימה) ומעלה
// אותו ל-HR.
// 24/11: copyExistingFileToHrIfNeeded הוסרה - הפעולה נעשית עכשיו בשרת (AdvanceFlow.runAction / AdvanceFlow.readData)

// שליפת תוכן הקובץ כ-Blob, בלי לצייר אותו (בניגוד ל-renderFileFromRecord/
// renderFileViaCustomApi/renderFileViaReadFile למטה, שמיועדות לתצוגה מקדימה)
// - אותו מנגנון בדיוק (Custom API ואז נפילה חזרה ל-readFile), רק כ-Promise<Blob|null>.
function fetchFileBlobForFinanceRecord(rec, fileName) {
  if (FILE_PREVIEW_CUSTOM_API.publicKey) {
    return ZOHO.CREATOR.DATA.invokeCustomApi({
      api_name: FILE_PREVIEW_CUSTOM_API.name,
      http_method: "POST",
      content_type: "application/json",
      payload: { recordId: String(rec.ID) },
      public_key: FILE_PREVIEW_CUSTOM_API.publicKey
    }).then(function (response) {
      var result = (response && response.result) || response;
      var b64 = result && (result.fileBase64 || result.file_base64);
      var blob = b64 ? base64ToBlob(b64, mimeTypeForFileName(fileName)) : null;
      return blob || fetchFileBlobViaReadFileRaw(rec, fileName);
    }).catch(function () {
      return fetchFileBlobViaReadFileRaw(rec, fileName);
    });
  }
  return fetchFileBlobViaReadFileRaw(rec, fileName);
}

function fetchFileBlobViaReadFileRaw(rec, fileName) {
  if (isHrSide()) { return Promise.resolve(null); } // 24/11: ל-HR אין גישה ישירה לכספים - רק דרך Custom API
  return ZOHO.CREATOR.FILE.readFile({
    app_name: FINANCE_APP,
    report_name: FINANCE_REPORT,
    id: rec.ID,
    field_name: F.FILE
  }).then(function (response) {
    return resolveFileBlob(response, fileName);
  }).catch(function () { return null; });
}

/* ============================================================
   תצוגת הקובץ המצורף
   ============================================================
   רקע (אומת בקונסול ב-28/9, מול קובץ PNG אמיתי שהועלה): קודי-התווים
   שחוזרים מ-ZOHO.CREATOR.FILE.readFile הם 65533,80,78,71,13,10,26,10,...
   כלומר רק הבית הראשון (0x89, שאמור לפתוח כל קובץ PNG) התחלף ב-65533
   (U+FFFD, "תו החלפה"), בדיוק התבנית הקלאסית של פענוח שגוי כ-UTF-8.
   readFile מחזיר את תוכן הקובץ אחרי שעבר המרה ל-UTF-8 איפשהו בתוך ה-SDK,
   וכל בית בינארי (0x80+) שלא הרכיב רצף UTF-8 תקין הולך לאיבוד באופן בלתי
   הפיך - *לפני* שהמחרוזת בכלל מגיעה לקוד שלנו. אין שום דרך לתקן את זה
   ב-JavaScript בצד הלקוח (בדקנו כמה גישות - שחזור בתים, setImageData - אף
   אחת לא עוזרת כי המידע כבר אבד קודם לכן).

   מצאנו את אותו ממצא, מתועד באופן זהה, בקוד המקור של ווידג'ט אחר קיים
   שבו תצוגת הקובץ *כן* עובדת (shift_approval_widget_finance) - שם הפתרון
   הוא Custom API של Deluge שקורא את הקובץ בצד השרת (שם אין את בעיית
   ה-UTF-8) ומחזיר אותו כמחרוזת Base64 להצגה בצד הלקוח. FILE_PREVIEW_CUSTOM_API
   למעלה הוא בדיוק אותו מנגנון, מותאם לאפליקציה שלנו. ראו README.md לקוד
   ה-Deluge המוצע ולהוראות המלאות ליצירת ה-Custom API ב-Zoho Creator.

   כל עוד FILE_PREVIEW_CUSTOM_API.publicKey ריק (או שהקריאה נכשלת), נופלים
   חזרה ל-readFile - עדיין שימושי לקבצים לא-בינאריים (טקסט/CSV) שבהם UTF-8
   לא הורס כלום כי הם תקינים כטקסט מלכתחילה - ואם גם זה לא מניב תוכן תקין,
   מוצגת הודעה כנה במקום תמונה שבורה או תיבה ריקה. ------------------------------------------------------------ */
var currentFileObjectUrl = null;

/* מצב תצוגת הזום/סיבוב/גרירה של התמונה המוצגת כרגע (30/9, לפי בקשה - בהשראת התצוגה
   הקיימת בווידג'ט shift_approval_widget_finance, ראו wireImageViewer למטה). activeImageViewer
   מוחלף בכל תצוגת קובץ חדשה (בתוך releaseFileObjectUrl, שכל נקודות הכניסה כבר קוראות
   לה קודם - ראו renderFileFromBlob/renderFileFromRecord). מאזיני wheel/mousemove/mouseup
   נרשמים **פעם אחת בלבד**, ברמת document, ולא מחדש בכל תצוגת תמונה - כדי לא לצבור
   עשרות מאזינים כפולים על window/document ככל שמנווטים בין רשומות (בדיוק הבעיה
   שהייתה קורית אילו נרשמו בתוך wireImageViewer עצמה בכל קריאה). */
var activeImageViewer = null;
var imageDrag = null;

document.addEventListener("wheel", function (evt) {
  if (!activeImageViewer || !activeImageViewer.box.contains(evt.target)) { return; }
  evt.preventDefault();
  var factor = evt.deltaY < 0 ? IMAGE_ZOOM_WHEEL_STEP : 1 / IMAGE_ZOOM_WHEEL_STEP;
  activeImageViewer.setZoom(activeImageViewer.zoom * factor);
}, { passive: false });

document.addEventListener("mousemove", function (evt) {
  if (!imageDrag || !activeImageViewer) { return; }
  activeImageViewer.panX = evt.clientX - imageDrag.startX;
  activeImageViewer.panY = evt.clientY - imageDrag.startY;
  activeImageViewer.applyTransform();
});

document.addEventListener("mouseup", function () {
  if (imageDrag && activeImageViewer) { activeImageViewer.img.style.cursor = "grab"; }
  imageDrag = null;
});

function releaseFileObjectUrl() {
  if (currentFileObjectUrl) {
    URL.revokeObjectURL(currentFileObjectUrl);
    currentFileObjectUrl = null;
  }
  // מנקה את מצב הזום/הגרירה הקודם, כדי שהמאזינים הגלובליים למעלה לא ימשיכו "לזכור"
  // תמונה שכבר לא מוצגת (למשל אחרי מעבר לרשומה הבאה/הקודמת, או לקובץ מסוג אחר).
  activeImageViewer = null;
  imageDrag = null;
}

function isImageFileName(name) {
  return /\.(png|jpe?g|gif|webp|bmp)$/i.test(String(name || ""));
}

// 30/9, לפי בקשה: תצוגה מקדימה גם ל-PDF (עד עכשיו PDF נפל תמיד לענף ה"קישור הורדה"
// הכללי ב-showFilePreview, כי לא היה מזוהה כתמונה - התוכן עצמו תמיד היה תקין/זמין,
// רק לא הוצג inline). ראו שימוש ב-showFilePreview למטה.
function isPdfFileName(name) {
  return /\.pdf$/i.test(String(name || ""));
}

function mimeTypeForFileName(name) {
  var ext = String(name || "").split(".").pop().toLowerCase();
  var map = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    bmp: "image/bmp",
    pdf: "application/pdf"
  };
  return map[ext] || "application/octet-stream";
}

// true אם המחרוזת מכילה תו שמעבר לטווח בית בודד (0-255) - הסימן החד-משמעי לכך
// שהיא עברה פענוח (decode) כטקסט/UTF-8 ואיבדה בתים מקוריים באופן בלתי הפיך.
function hasNonByteCharacters(str) {
  return typeof str === "string" && /[^\x00-\xff]/.test(str.slice(0, 4096));
}

// בונה Uint8Array/Blob ממחרוזת "בינארית" (כל תו = בית אחד, 0-255) - תקין רק אם
// המחרוזת לא עברה פענוח UTF-8 שגוי (ראו hasNonByteCharacters).
function binaryStringToBlob(str, mimeType) {
  var bytes = new Uint8Array(str.length);
  for (var i = 0; i < str.length; i++) {
    bytes[i] = str.charCodeAt(i) & 0xFF;
  }
  return new Blob([bytes], { type: mimeType });
}

function base64ToBlob(b64, mimeType) {
  try {
    var binaryStr = atob(String(b64).replace(/\s+/g, ""));
    return binaryStringToBlob(binaryStr, mimeType);
  } catch (e) {
    console.error("base64ToBlob: atob נכשל על התוכן שהתקבל:", e);
    return null;
  }
}

/* ============================================================
   כלי זום/סיבוב/גרירה לתמונה המוצגת (30/9, לפי בקשה מפורשת + דוגמה מצורפת)
   ============================================================
   בהשראת התצוגה הקיימת ב-shift_approval_widget_finance (ledger.js שם) - אותו
   רעיון בדיוק (transform: translate/scale/rotate על ה-img, סרגל כלים צף בתחתית
   התיבה, גרירה עם העכבר, זום בגלגלת), מותאם לסגנון הקוד הוניל/ES5 של הקובץ הזה
   (createElement/addEventListener, לא ספריית ה-html`` שם). ==================== */
var IMAGE_ZOOM_STEP = 1.25;
var IMAGE_ZOOM_WHEEL_STEP = 1.1;
var IMAGE_ZOOM_MIN = 0.5;
var IMAGE_ZOOM_MAX = 4; // גבוה קצת מהמקור (2) - שימושי לזום-פנימה על טקסט/חתימה קטנים בטופס סרוק

// נתיבי SVG בסגנון Feather (כמו FILE_ICON_SVG למעלה) - stroke="currentColor" כדי
// שהצבע ייקבע כולו מ-CSS (.file-image-tools button).
var IMAGE_TOOL_ICON_PATHS = {
  zoomIn: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>' +
    '<line x1="11" y1="8" x2="11" y2="14"></line><line x1="8" y1="11" x2="14" y2="11"></line>',
  zoomOut: '<circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line>' +
    '<line x1="8" y1="11" x2="14" y2="11"></line>',
  rotateCw: '<polyline points="23 4 23 10 17 10"></polyline>' +
    '<path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path>',
  rotateCcw: '<polyline points="1 4 1 10 7 10"></polyline>' +
    '<path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"></path>'
};

function imageToolButton(title, svgPath) {
  var btn = document.createElement("button");
  btn.type = "button";
  btn.title = title;
  btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + svgPath + "</svg>";
  return btn;
}

// בונה את סרגל הכלים הצף (איפוס/זום-פנימה/זום-החוצה/סיבוב) ומחבר את הגרירה/הזום
// בגלגלת על ה-img שכבר נמצא ב-box. activeImageViewer הוא מצב "התצוגה הפעילה" -
// אליו פונים המאזינים הגלובליים שנרשמו פעם אחת למעלה (wheel/mousemove/mouseup).
function wireImageViewer(box, img) {
  var state = {
    img: img,
    box: box,
    zoom: 1,
    rotation: 0,
    panX: 0,
    panY: 0
  };
  state.applyTransform = function () {
    img.style.transform = "translate(" + state.panX + "px, " + state.panY + "px) " +
      "scale(" + state.zoom + ") rotate(" + state.rotation + "deg)";
  };
  state.setZoom = function (next) {
    state.zoom = Math.min(IMAGE_ZOOM_MAX, Math.max(IMAGE_ZOOM_MIN, next));
    state.applyTransform();
  };
  activeImageViewer = state;

  var tools = document.createElement("div");
  tools.className = "file-image-tools";

  var resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.className = "file-image-tools-text";
  resetBtn.title = "איפוס תצוגה";
  resetBtn.textContent = "איפוס";
  resetBtn.addEventListener("click", function () {
    state.zoom = 1;
    state.rotation = 0;
    state.panX = 0;
    state.panY = 0;
    state.applyTransform();
  });

  var zoomInBtn = imageToolButton("הגדלה", IMAGE_TOOL_ICON_PATHS.zoomIn);
  zoomInBtn.addEventListener("click", function () { state.setZoom(state.zoom * IMAGE_ZOOM_STEP); });

  var zoomOutBtn = imageToolButton("הקטנה", IMAGE_TOOL_ICON_PATHS.zoomOut);
  zoomOutBtn.addEventListener("click", function () { state.setZoom(state.zoom / IMAGE_ZOOM_STEP); });

  var rotateCwBtn = imageToolButton("סיבוב 90° עם כיוון השעון", IMAGE_TOOL_ICON_PATHS.rotateCw);
  rotateCwBtn.addEventListener("click", function () {
    state.rotation = ((state.rotation + 90) % 360 + 360) % 360;
    state.applyTransform();
  });

  var rotateCcwBtn = imageToolButton("סיבוב 90° נגד כיוון השעון", IMAGE_TOOL_ICON_PATHS.rotateCcw);
  rotateCcwBtn.addEventListener("click", function () {
    state.rotation = ((state.rotation - 90) % 360 + 360) % 360;
    state.applyTransform();
  });

  tools.appendChild(resetBtn);
  tools.appendChild(zoomInBtn);
  tools.appendChild(zoomOutBtn);
  tools.appendChild(rotateCwBtn);
  tools.appendChild(rotateCcwBtn);
  box.appendChild(tools);

  img.draggable = false;
  img.style.cursor = "grab";
  img.addEventListener("mousedown", function (evt) {
    evt.preventDefault(); // מונע את "רוח-הרפאים" הגרירה המובנית של הדפדפן לתמונות
    imageDrag = { startX: evt.clientX - state.panX, startY: evt.clientY - state.panY };
    img.style.cursor = "grabbing";
  });
}

// בונה את תצוגת הקובץ בפועל (תמונה עם fallback אם הטעינה נכשלת, או קישור הורדה) בתוך
// תיבת "הצגת הקובץ". בנוי עם createElement/addEventListener במכוון (ולא innerHTML עם
// onerror="...") כדי לא להתנגש עם מדיניות ה-CSP שראינו בקונסול של הסביבה שלכם.
function showFilePreview(box, blob, fileName, objectUrl) {
  box.innerHTML = "";
  // נקודת ביטחון נוספת (מעבר לניקוי שכבר קורה ב-releaseFileObjectUrl): גם אם
  // showFilePreview נקראת בלי שקדם לה releaseFileObjectUrl (לא קורה היום, אבל
  // שלא נישבר בעתיד) - box.innerHTML התרוקן כרגע ממילא, אז אין טעם שה-viewer
  // הפעיל עדיין יצביע על תוכן שכבר לא שם.
  activeImageViewer = null;
  imageDrag = null;
  var looksLikeImage = isImageFileName(fileName) || (blob && blob.type && blob.type.indexOf("image/") === 0);
  var looksLikePdf = !looksLikeImage &&
    (isPdfFileName(fileName) || (blob && blob.type === "application/pdf"));

  if (looksLikeImage) {
    var img = document.createElement("img");
    img.alt = fileName;
    img.addEventListener("error", function () {
      activeImageViewer = null; // התמונה שה-viewer הפעיל הצביע עליה עומדת להיעלם מה-DOM
      box.innerHTML = "";
      var label = document.createElement("div");
      label.className = "file-empty";
      label.textContent = fileName;
      var note = document.createElement("div");
      note.className = "file-empty";
      note.textContent = "לא ניתן להציג תצוגה מקדימה של הקובץ, אך הוא שמור ברשומה";
      box.appendChild(label);
      box.appendChild(note);
    });
    img.src = objectUrl;
    box.appendChild(img);
    // 30/9, לפי בקשה מפורשת (עם דוגמה מצורפת): זום/סיבוב/גרירה, כמו בווידג'ט
    // shift_approval_widget_finance - ראו wireImageViewer למעלה. רק לתמונות, לא ל-PDF.
    wireImageViewer(box, img);
  } else if (looksLikePdf) {
    // 30/9, לפי בקשה: תצוגה מקדימה inline ל-PDF, באותה תיבה שבה תמונות כבר מוצגות.
    // iframe (לא embed/object) כי הוא נתמך בעקביות בכל הדפדפנים המודרניים לתצוגת
    // PDF מ-blob: URL, ולא תלוי בתוסף PDF חיצוני מותקן. אם מסיבה כלשהי הדפדפן לא
    // יודע להציג PDF בעצמו (נדיר), ה-iframe פשוט יישאר ריק/יציג הודעת דפדפן - לכן
    // גם כאן, כמו בתמונה, נשאר קישור הורדה כגיבוי מתחת לתצוגה.
    //
    // #toolbar=0&navpanes=0 (30/9, לפי בקשה: "אפשר אולי להוריד את ה-UI?") - פרמטרי
    // ה-fragment המוכרים של מציג ה-PDF המובנה בכרום (תואמים לאחור לתוסף Acrobat
    // הישן) - מסתירים את סרגל הכלים הכבד ואת פאנל התמונות-הממוזערות שהדפדפן מוסיף
    // אוטומטית כשפותחים PDF, ומשאירים רק את גוף המסמך עצמו. **תלוי-דפדפן** (מתועד
    // באופן לא-רשמי, לא בתקן) - נתמך בעקביות בכרום/דפדפנים מבוססי-כרום (כנראה
    // הרלוונטי כאן), אך לא בהכרח בכל דפדפן; אם דפדפן מתעלם מהפרמטרים, הוא פשוט
    // מציג את סרגל הכלים הרגיל שלו - לא שובר כלום, רק לא "מצטמצם". scrollbar
    // נשאר (לא scrollbar=0) כדי שעדיין אפשר לגלול בין עמודים במסמכים רב-עמודיים.
    //
    // 1/10: נוסה כאן זום (transform:scale + viewport/scaler עוטפים) - הוסר לפי
    // בקשה מפורשת ("תעזוב את הרעיון... תחזיר את זה בדיוק למה שזה היה") - חזרה
    // ל-iframe ישיר כמו שהיה, בלי שכבות עטיפה נוספות.
    var iframe = document.createElement("iframe");
    iframe.className = "file-pdf-frame";
    iframe.title = fileName;
    iframe.src = objectUrl + "#toolbar=0&navpanes=0";
    box.appendChild(iframe);

    var pdfLink = document.createElement("a");
    pdfLink.className = "file-link";
    pdfLink.href = objectUrl;
    pdfLink.download = fileName;
    pdfLink.textContent = "הורדת הקובץ";
    box.appendChild(pdfLink);
  } else {
    var wrap = document.createElement("div");
    var label2 = document.createElement("div");
    label2.className = "file-empty";
    label2.textContent = fileName;
    var link = document.createElement("a");
    link.className = "file-link";
    link.href = objectUrl;
    link.download = fileName;
    link.textContent = "הורדת הקובץ";
    wrap.appendChild(label2);
    wrap.appendChild(link);
    box.appendChild(wrap);
  }
}

// מציג "אין תצוגה מקדימה" באופן כן - שם הקובץ תמיד מוצג, וההסבר משתנה לפי אם
// ה-Custom API כבר מוגדר (ואז זו כנראה שגיאה חד-פעמית) או שעדיין לא (ואז זו הסיבה
// הידועה: readFile לבדו לא יכול להציג קבצים בינאריים בסביבה הזו).
function showFileUnavailable(box, fileName) {
  box.innerHTML = "";
  var label = document.createElement("div");
  label.className = "file-empty";
  label.textContent = fileName;
  var note = document.createElement("div");
  note.className = "file-empty";
  note.style.fontSize = "11px";
  note.textContent = FILE_PREVIEW_CUSTOM_API.publicKey
    ? "אירעה שגיאה בטעינת תצוגת הקובץ. פרטים בקונסול (F12)."
    : "לא ניתן להציג תצוגה מקדימה של הקובץ מהווידג'ט בסביבה הזו. הקובץ שמור ברשומה - להפעלת תצוגה מקדימה יש להגדיר Custom API (ראו README.md).";
  box.appendChild(label);
  box.appendChild(note);
}

// מציג קובץ מ-Blob מקומי שכבר בידינו (למשל מיד אחרי בחירה/העלאה) - בלי לפנות לשרת כלל.
function renderFileFromBlob(blob, fileName) {
  releaseFileObjectUrl();
  var box = document.getElementById("file-display");
  if (!blob) {
    box.innerHTML = '<div class="file-empty">לא הועלה קובץ</div>';
    return;
  }
  currentFileObjectUrl = URL.createObjectURL(blob);
  showFilePreview(box, blob, fileName, currentFileObjectUrl);
}

// טוען את הקובץ המצורף לרשומה קיימת ומציג אותו - ניסיון ראשון דרך ה-Custom API
// (אם מוגדר), ורק אם הוא לא מוגדר/נכשל, נופל חזרה ל-ZOHO.CREATOR.FILE.readFile.
function renderFileFromRecord(rec) {
  releaseFileObjectUrl();
  var box = document.getElementById("file-display");
  var fileFieldValue = rec[F.FILE];

  if (!fileFieldValue) {
    box.innerHTML = '<div class="file-empty">לא הועלה קובץ</div>';
    return;
  }

  var fileName = extractFileName(fileFieldValue);
  box.innerHTML = '<div class="file-empty">טוען תצוגת קובץ...</div>';

  function fallbackToReadFile() {
    renderFileViaReadFile(box, rec, fileName);
  }

  if (FILE_PREVIEW_CUSTOM_API.publicKey) {
    renderFileViaCustomApi(box, rec, fileName, fallbackToReadFile);
  } else {
    fallbackToReadFile();
  }
}

// הדרך המומלצת (ומאומתת כעובדת בווידג'ט אחר): Custom API של Deluge שקורא את הקובץ
// בצד השרת ומחזיר {fileBase64, fileName}. ראו README.md לקוד ה-Deluge המוצע.
function renderFileViaCustomApi(box, rec, fileName, onFailure) {
  ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: FILE_PREVIEW_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    payload: { recordId: String(rec.ID) },
    public_key: FILE_PREVIEW_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    var b64 = result && (result.fileBase64 || result.file_base64);
    if (!b64) {
      console.warn("Custom API (" + FILE_PREVIEW_CUSTOM_API.name + "): לא חזר fileBase64. תשובה מלאה:", response);
      onFailure();
      return;
    }
    var blob = base64ToBlob(b64, mimeTypeForFileName(fileName));
    if (!blob) { onFailure(); return; }
    currentFileObjectUrl = URL.createObjectURL(blob);
    showFilePreview(box, blob, fileName, currentFileObjectUrl);
  }).catch(function (err) {
    console.error("Custom API (" + FILE_PREVIEW_CUSTOM_API.name + ") נכשל:", err);
    onFailure();
  });
}

// גיבוי: ZOHO.CREATOR.FILE.readFile. עובד רק לתוכן שהוא כבר טקסט תקין (למשל CSV) -
// לקבצים בינאריים (תמונות/PDF) מזהה את הקורפציה (hasNonByteCharacters) ונכנע בכבוד
// במקום להציג תמונה שבורה.
function renderFileViaReadFile(box, rec, fileName) {
  if (isHrSide()) { // 24/11: ל-HR אין גישה ישירה לכספים
    box.innerHTML = "<div class=\"file-empty\">לא ניתן להציג את הקובץ</div>";
    return;
  }
  ZOHO.CREATOR.FILE.readFile({
    app_name: FINANCE_APP,
    report_name: FINANCE_REPORT,
    id: rec.ID,
    field_name: F.FILE
  }).then(function (response) {
    return resolveFileBlob(response, fileName);
  }).then(function (blob) {
    if (!blob) { showFileUnavailable(box, fileName); return; }
    currentFileObjectUrl = URL.createObjectURL(blob);
    showFilePreview(box, blob, fileName, currentFileObjectUrl);
  }).catch(function (err) {
    console.error("שגיאה בטעינת תצוגת הקובץ (readFile):", err);
    showFileUnavailable(box, fileName);
  });
}

// תשובת ZOHO.CREATOR.FILE.readFile עלולה להגיע בכמה צורות שונות בהתאם לגרסת ה-SDK -
// מנסים את כל האפשרויות הסבירות ומחזירים Promise<Blob|null>. אומת ב-28/9 מול בדיקה
// בקונסול שהצורה בפועל (בסביבה הזו, לתוכן בינארי) היא מחרוזת שכבר עברה קורפציה.
function resolveFileBlob(response, fileName) {
  if (!response) { return Promise.resolve(null); }
  if (response instanceof Blob) { return Promise.resolve(response); }
  if (typeof Response !== "undefined" && response instanceof Response) { return response.blob(); }
  if (response.data instanceof Blob) { return Promise.resolve(response.data); }
  if (typeof response.blob === "function") { return response.blob(); }
  if (typeof response === "string" && response.length) {
    if (hasNonByteCharacters(response)) {
      console.warn("readFile: התוכן חזר כטקסט מפוענח (לא בייטים גולמיים) - הבתים " +
        "המקוריים אבדו ולא ניתנים לשחזור בצד הלקוח. אורך:", response.length);
      return Promise.resolve(null);
    }
    var normalized = response.replace(/\s+/g, "");
    var looksBase64 = /^[A-Za-z0-9+/]+=*$/.test(normalized) && normalized.length % 4 === 0 && normalized.length > 0;
    if (looksBase64) {
      var blobFromB64 = base64ToBlob(normalized, mimeTypeForFileName(fileName));
      if (blobFromB64) { return Promise.resolve(blobFromB64); }
    }
    return Promise.resolve(binaryStringToBlob(response, mimeTypeForFileName(fileName)));
  }
  console.warn("readFile: לא זוהתה צורת תשובה מוכרת:", response);
  return Promise.resolve(null);
}

function extractFileName(fileValue) {
  if (typeof fileValue === "string") {
    var parts = fileValue.split("/");
    return parts[parts.length - 1] || "קובץ מצורף";
  }
  if (fileValue && typeof fileValue === "object" && fileValue.file_name) { return fileValue.file_name; }
  return "קובץ מצורף";
}

/* ============================================================
   ניהול מצב תצוגה (הפעלה/נטרול כפתורים ושדות לפי מצב הבקשה)
   ============================================================ */
function refreshUIState() {
  var banner = document.getElementById("status-banner");
  var decisionSection = document.getElementById("decision-section");
  var readonlyInfo = document.getElementById("readonly-info");
  var commentsCompose = document.getElementById("comments-compose");
  // f-status-display מוחרג בכוונה: הוא תמיד read-only, לא נשלט ע"י הלוגיקה הכללית
  var formInputs = document.querySelectorAll(
    "#advance-form input:not(#f-status-display), #advance-form select:not(#f-payment-method), #advance-form textarea"
  );

  // כפתורים ש"תמיד" זמינים (לא חלק מ-allControlled למטה) - setBusy(true) נועל את כל
  // ה-.btn גורף (כולל אותם), אז כאן, שנקרא בסוף כל פעולה, משחררים אותם בחזרה במפורש.
  // btn-add-comment: הנראות שלו כבר נשלטת בנפרד למטה (commentsCompose.style.display).
  // confirm-cancel/confirm-ok: כפתורי דיאלוג האישור המותאם (showConfirmDialog) -
  // גם הם .btn, ולכן גם הם ננעלים ע"י setBusy(true) בלי קשר אם הדיאלוג פתוח כרגע
  // (למשל דיאלוג מחיקה שנפתח *אחרי* פעולת שמירה/תגובה קודמת באותו סשן) - נראות
  // הדיאלוג נשלטת בנפרד לגמרי (confirm-overlay.style.display), כאן רק מאפסים את
  // ה-disabled שלהם כדי שלא יישארו תקועים. **כלל אצבע לעתיד**: כל כפתור .btn חדש
  // שלא חלק מ-allControlled למטה (ומופיע גם כשהטופס לא נטען, למשל דיאלוג/פאנל
  // קבוע) חייב להתווסף לרשימה הזו, אחרת הוא ייתקע disabled אחרי setBusy(true) הראשון.
  ["btn-new-list", "btn-bulk-new", "btn-refresh-list", "btn-export-excel", "btn-add-comment", "confirm-cancel", "confirm-ok", "export-cancel", "export-run", "ret-export"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) { el.disabled = false; }
  });

  var allControlled = ["btn-save", "btn-delete", "btn-approve", "btn-reject", "btn-send-hr", "btn-upload", "btn-recalculate"];

  var isNew = state.mode === "new";
  decisionSection.style.display = isNew ? "none" : "block";
  readonlyInfo.style.display = isNew ? "none" : "block";
  // תגובות דורשות ID אמיתי לקשר אליו - אין לבקשה חדשה שטרם נשמרה (ראו enterNewMode
  // לתוכן ה"ריק" שמוצג ברשימה במקרה הזה, ו-onSave/populateForm לטעינה בפועל ברגע
  // שיש ID). לא תלוי בסטטוס (אושר/נדחה/ממתין) - תגובות תמיד מותרות על בקשה קיימת.
  commentsCompose.style.display = isNew ? "none" : "flex";

  if (isNew) {
    allControlled.forEach(function (id) { document.getElementById(id).disabled = true; });
    document.getElementById("btn-save").disabled = false; // רק שמירה זמינה עבור בקשה חדשה
    // btn-upload כן פתוח גם בבקשה חדשה - העלאת קובץ כבר לא דורשת רשומה קיימת, היא רק
    // נשמרת מקומית ומועלית בפועל עם שאר הטופס בלחיצה על "שמירה" (ראו onUploadFile/uploadPendingFileIfAny)
    document.getElementById("btn-upload").disabled = false;
    banner.style.display = "none";
    formInputs.forEach(function (el) { el.disabled = false; });
    document.getElementById("f-amount-approve").disabled = true;
    document.getElementById("f-decision-description").disabled = true;
    // 1/10: בקשה חדשה - "ביטול אישור" תמיד מוסתר (רלוונטי רק לבקשה קיימת ומאושרת)
    document.getElementById("btn-cancel-approval").style.display = "none";
    document.getElementById("btn-cancel-approval").disabled = true;
    updateModalNav();
    return;
  }

  // ---------- 24/11: בקשה קיימת - כללים לפי צד וסטטוס ----------
  // ברירת מחדל: הכל נעול; כל ענף פותח רק את מה שמותר בו.
  allControlled.forEach(function (id) { document.getElementById(id).disabled = true; });
  formInputs.forEach(function (el) { el.disabled = true; });
  banner.style.display = "block";
  var cancelBtn = document.getElementById("btn-cancel-approval");
  cancelBtn.style.display = "none";
  cancelBtn.disabled = true;
  function enable(ids) { ids.forEach(function (id) { document.getElementById(id).disabled = false; }); }
  function editable() { formInputs.forEach(function (el) { el.disabled = false; }); }

  if (state.status === STATUS.REJECTED) {
    banner.className = "banner rejected";
    banner.textContent = "הבקשה נדחתה. לא ניתן לערוך אותה.";
  } else if (state.status === STATUS.APPROVED) {
    banner.className = "banner approved";
    if (isHrSide()) {
      banner.textContent = "הבקשה אושרה בכספים. פרטי המקדמה והקיזוזים מופיעים למטה.";
    } else {
      // רשומה מאושרת לא ניתנת לעריכה - הדרך היחידה לשנות היא "ביטול אישור"
      banner.textContent = "הבקשה אושרה. לא ניתן לערוך אותה - לביטול האישור (כדי לאפשר עריכה מחדש) יש להשתמש בכפתור למטה.";
      cancelBtn.style.display = "";
      cancelBtn.disabled = false;
    }
  } else if (state.status === STATUS.DRAFT) {
    banner.className = "banner draft";
    if (isHrSide()) {
      banner.textContent = "בטיפול משאבי אנוש. לאחר השלמת הפרטים - \"שליחה לכספים\".";
      editable();
      enable(["btn-save", "btn-send-hr", "btn-upload", "btn-recalculate"]);
    } else {
      // כספים רואה טיוטות של HR אבל לא מאשר אותן לפני שנשלחו
      banner.textContent = "הבקשה עדיין בטיפול משאבי אנוש וטרם נשלחה לכספים.";
      editable();
      enable(["btn-save", "btn-delete", "btn-upload", "btn-recalculate"]);
    }
  } else if (!isKnownStatus(state.status)) {
    // 23/12: השרת חוסם אישור/דחייה/שליחה לסטטוס לא מוכר - אומרים את זה במקום כפתורים שלא עובדים
    banner.className = "banner pending";
    banner.textContent = "סטטוס הבקשה הוא \"" + state.status + "\" - ערך לא מוכר, ולכן אי אפשר לטפל בה מכאן. " +
      "יש לתקן את שדה הסטטוס ברשומה בטופס Advance_Requests במערכת כספים.";
    if (!isHrSide()) { enable(["btn-delete"]); }
  } else {
    // ממתין לאישור
    banner.className = "banner pending";
    if (isHrSide()) {
      banner.textContent = "נשלחה לכספים וממתינה לאישור. לא ניתן לערוך מכאן.";
    } else {
      banner.textContent = "ממתינה לאישור.";
      editable();
      enable(["btn-save", "btn-delete", "btn-approve", "btn-reject", "btn-send-hr", "btn-upload", "btn-recalculate"]);
    }
  }
  // שדות ההחלטה - בכספים בלבד
  if (isHrSide()) {
    document.getElementById("f-amount-approve").disabled = true;
    document.getElementById("f-decision-description").disabled = true;
  }

  updateModalNav();
}

/* ============================================================
   עזרי פורמט
   ============================================================ */

// המרה מ-<input type="date"> (YYYY-MM-DD) לפורמט ש-Creator מצפה לו בכתיבה (DD/MM/YYYY).
// אומת ב-28/9 מול נתונים אמיתיים שחזרו מ-getRecordById (Request_Date/First_Return_Date
// הגיעו כ-"02/07/2026") - הפורמט המקורי שהיה כאן (DD-MMM-YYYY, לדוגמה 02-Jul-2026)
// היה שגוי ולכן שני שדות התאריך בטופס לא התמלאו בטעינה.
function toCreatorDate(isoDate) {
  if (!isoDate) { return ""; }
  var parts = isoDate.split("-");
  if (parts.length !== 3) { return isoDate; }
  var y = parts[0], m = parts[1], d = parts[2];
  return d + "/" + m + "/" + y;
}

// המרה מהפורמט שמוחזר מ-Creator (DD/MM/YYYY) לפורמט של <input type="date"> (YYYY-MM-DD)
function fromCreatorDate(creatorDate) {
  if (!creatorDate || typeof creatorDate !== "string") { return ""; }
  var m = creatorDate.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) { return ""; }
  var day = ("0" + m[1]).slice(-2);
  var month = ("0" + m[2]).slice(-2);
  return m[3] + "-" + month + "-" + day;
}

// מפרק "YYYY-MM-DD" ל-{y, m} (m הוא 1-12), לשימוש בחישוב לוח הקיזוזים
function parseIsoDate(isoDate) {
  if (!isoDate) { return null; }
  var parts = isoDate.split("-");
  if (parts.length !== 3) { return null; }
  return { y: parseInt(parts[0], 10), m: parseInt(parts[1], 10) };
}

// מוסיף n חודשים ל-{y, m} ומנרמל גלישת שנה (לדוגמה: 2026-12 + 2 חודשים -> 2027-02)
function addMonths(ym, n) {
  var total = (ym.m - 1) + n;
  var y = ym.y + Math.floor(total / 12);
  var m = (total % 12) + 1;
  return { y: y, m: m };
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

// 21/10: כל המספרים בשדות הבקשה מעוגלים ל-2 ספרות אחרי הנקודה.
// num2 - לערך של שדה קלט (input.value): מחזיר מחרוזת מעוגלת, "" נשאר "",
// ערך לא-מספרי חוזר כמו שהוא (כדי שהוולידציה הקיימת תתפוס אותו).
function num2(v) {
  if (v === undefined || v === null) { return ""; }
  var str = String(v).trim();
  if (str === "") { return ""; }
  var n = Number(str);
  if (isNaN(n)) { return v; }
  return String(round2(n));
}

// disp2 - לתצוגה בלבד (מידע נוסף): מעוגל ל-2 ספרות, עם מפריד אלפים. ריק -> "-".
function disp2(v) {
  if (v === undefined || v === null || v === "") { return "-"; }
  var n = Number(v);
  if (isNaN(n)) { return v; }
  return round2(n).toLocaleString("he-IL", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

// 1/10: עיגול למספר שלם - ספציפית בשביל Return_Amount (ראו generateReturnSchedule),
// ששדה שלו ב-Zoho מוגדר "Decimal Points: 0" (אומת מול Field Properties בפועל).
// round2 (מעלה) נשאר כמו שהיה, לשימוש בשדות שכן תומכים בעשרוניים.
function roundToInt(n) {
  return Math.round(n);
}

function todayIso() {
  var d = new Date();
  var m = ("0" + (d.getMonth() + 1)).slice(-2);
  var day = ("0" + d.getDate()).slice(-2);
  return d.getFullYear() + "-" + m + "-" + day;
}

/* ---------- 24/11: מועד קיזוז וסטטוס קיזוז ---------- */
// תאריך הקיזוז בפועל של חודש קיזוז {y, m}: היום ה-9 של החודש העוקב
function returnDeductionDate(y, m) {
  var next = addMonths({ y: y, m: m }, 1);
  return { y: next.y, m: next.m, d: RETURN_DEDUCTION_DAY };
}

function ymdToDisplay(o) {
  return ("0" + o.d).slice(-2) + "/" + ("0" + o.m).slice(-2) + "/" + o.y;
}

// true אם תאריך הקיזוז של החודש הזה כבר הגיע (כולל היום עצמו)
function isReturnDue(y, m) {
  var due = returnDeductionDate(y, m);
  var t = new Date();
  var todayKey = t.getFullYear() * 10000 + (t.getMonth() + 1) * 100 + t.getDate();
  var dueKey = due.y * 10000 + due.m * 100 + due.d;
  return todayKey >= dueKey;
}

// הסטטוס הנכון לקיזוז חדש לפי החודש שלו - אותו כלל כמו התזמון בצד השרת
function returnStatusFor(y, m) {
  return isReturnDue(y, m) ? RETURN_STATUS.DONE : RETURN_STATUS.PENDING;
}

// שורת ההסבר מתחת ל"חודש קיזוז ראשון": מתי הקיזוז הראשון יתבצע בפועל
function updateFirstReturnHint() {
  var el = document.getElementById("hint-first-return");
  if (!el) { return; }
  var ym = parseIsoDate(document.getElementById("f-first-return-date").value);
  el.classList.remove("warn");
  if (!ym) { el.textContent = ""; return; }
  var dueText = ymdToDisplay(returnDeductionDate(ym.y, ym.m));
  if (isReturnDue(ym.y, ym.m)) {
    el.textContent = "מועד הקיזוז (" + dueText + ") כבר עבר - הקיזוז הזה יסומן כבוצע";
    el.classList.add("warn");
  } else {
    el.textContent = "הקיזוז הראשון יבוצע ב-" + dueText;
  }
}

/* ---------- 24/11: שיטת תשלום לפי כרטיס העובד ---------- */
// מחזיר "צק" / "העברה בנקאית", או null אם השדה לא הגיע ברשומה (לא מופיע בדוח)
function paymentMethodFromEmployee(empRec) {
  if (!empRec) { return null; }
  var v = empRec[EMP_CHECK_INSTEAD_OF_TRANSFER];
  if (v === undefined || v === null) {
    console.warn("[שיטת תשלום] השדה " + EMP_CHECK_INSTEAD_OF_TRANSFER + " לא הגיע ברשומת העובד - " +
      "יש להוסיף אותו כעמודה בדוח " + HR_EMPLOYEES_REPORT + " (אפליקציית " + HR_APP + "). מפתחות קיימים:",
      Object.keys(empRec));
    return null;
  }
  var isCheck = (v === true || String(v).toLowerCase() === "true");
  return isCheck ? PAYMENT_METHOD.CHECK : PAYMENT_METHOD.TRANSFER;
}

// כותב את שיטת התשלום הנגזרת לשדה בטופס. אם לא ידוע (השדה חסר בדוח) - לא נוגע.
function applyPaymentMethodFromEmployee(empRec) {
  var method = paymentMethodFromEmployee(empRec);
  var hint = document.getElementById("hint-payment-method");
  if (!method) {
    if (hint) {
      hint.textContent = "לא ניתן לקרוא את \"צק במקום העברה\" מכרטיס העובד";
      hint.classList.add("warn");
    }
    return false;
  }
  if (hint) {
    hint.textContent = "נקבע לפי \"צק במקום העברה\" בכרטיס העובד";
    hint.classList.remove("warn");
  }
  document.getElementById("f-payment-method").value = method;
  return true;
}

// שליפה טרייה של רשומת עובד אחת (null בכישלון/לא נמצא). משותף ל"רענון נתונים"
// ולסנכרון שיטת התשלום.
function fetchEmployeeRecord(empId) {
  return ZOHO.CREATOR.DATA.getRecords({
    app_name: HR_APP,
    report_name: HR_EMPLOYEES_REPORT,
    criteria: "ID == " + empId,
    max_records: 200,
    field_config: "all"
  }).then(function (response) {
    if (response.code === 3001) { return null; }
    if (response.code !== 3000) { throw response; }
    var rec = (response.data || [])[0] || null;
    if (rec) { state.employeesData[empId] = rec; }
    return rec;
  }).catch(function (err) {
    if (isEmptyResultError(err) || isNoRecordsError(err)) { return null; }
    console.warn("[עובד] שליפת רשומת עובד #" + empId + " נכשלה:", err);
    return null;
  });
}

// מסנכרן את שיטת התשלום של בקשה פתוחה מול כרטיס העובד העדכני. אם הטופס היה
// "נקי" לפני העדכון, תמונת המצב מתעדכנת - כדי ששינוי שנגזר אוטומטית לא ייחשב
// "עריכה שלא נשמרה" (הוא נשמר בשמירה/באישור הבאים).
function syncPaymentMethodFromEmployee(empId) {
  if (!empId) { return Promise.resolve(); }
  return fetchEmployeeRecord(empId).then(function (rec) {
    if (String(state.selectedEmployeeId) !== String(empId)) { return; }
    if (state.status === STATUS.APPROVED || state.status === STATUS.REJECTED) { return; }
    var wasClean = !isFormDirty();
    applyPaymentMethodFromEmployee(rec);
    if (wasClean) { captureFormSnapshot(); }
  });
}

/* ============================================================
   דרופדאון "חודש קיזוז ראשון" (1/10, לפי בקשה מפורשת)
   ============================================================
   היה input type="date" (מאפשר לבחור כל יום בחודש, לא רק את ה-1) - הוחלף לדרופדאון
   של 12 החודשים הקרובים, לא כולל החודש הנוכחי. ה-value של כל option הוא עדיין
   מחרוזת ISO "YYYY-MM-01" (היום הראשון בחודש) - **אותו פורמט בדיוק** שה-input
   type="date" היה מחזיר קודם (ראו todayIso/parseIsoDate למעלה) - כך ששאר הקוד
   (toCreatorDate, parseIsoDate/addMonths ב-generateReturnSchedule, validateForm וכו')
   ממשיך לעבוד בלי שום שינוי נוסף; רק המקור של הערך השתנה (דרופדאון במקום input). ============================================================ */
var MONTH_NAMES_HE = [
  "ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני",
  "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"
];

function monthLabelHe(y, m) {
  return MONTH_NAMES_HE[m - 1] + " " + y;
}

// "YYYY-MM-DD" -> "DD/MM/YYYY" (רק לתצוגה, לא קשור ל-toCreatorDate/fromCreatorDate
// שמשמשות לתקשורת עם Zoho - הפונקציה כאן משרתת רק את התווית ל"ערך קיים" למטה).
function isoToDisplayDate(iso) {
  var parts = String(iso || "").split("-");
  return parts.length === 3 ? (parts[2] + "/" + parts[1] + "/" + parts[0]) : String(iso || "");
}

// בונה (או בונה-מחדש) את רשימת האופציות של "חודש קיזוז ראשון": החודש הקודם,
// החודש הנוכחי ו-12 החודשים הקרובים (נוספו 22/10 ו-02/11 לפי בקשה). currentIsoValue (אופציונלי) הוא הערך השמור ברשומה קיימת -
// אם הוא לא נופל בתוך 12 החודשים האלה (למשל ערך שנשמר *לפני* השינוי הזה, עם יום
// שאינו ה-1, או חודש שכבר חלף) מתווספת עבורו אופציה נוספת בראש הרשימה, כדי לא
// "לאבד" אותו בשקט (select.value על ערך שלא קיים כ-option כלל פשוט היה מציג ריק) -
// המשתמש עדיין חופשי לבחור מחדש אחד מ-12 החודשים הרגילים אם ירצה.
function populateFirstReturnMonthOptions(selectEl, currentIsoValue) {
  selectEl.innerHTML = "";

  var placeholderOpt = document.createElement("option");
  placeholderOpt.value = "";
  placeholderOpt.textContent = "— בחרו חודש —";
  selectEl.appendChild(placeholderOpt);

  var today = new Date();
  var ym = { y: today.getFullYear(), m: today.getMonth() + 1 };
  var generatedValues = {};

  // 22/10: נוסף החודש הנוכחי. 02/11: נוסף גם החודש הקודם (i = -1), לפי בקשה.
  // הסדר: חודש קודם, החודש הנוכחי, ואחריו 12 החודשים הקרובים.
  for (var i = -1; i <= 12; i++) {
    var monthYm = addMonths(ym, i);
    var iso = monthYm.y + "-" + ("0" + monthYm.m).slice(-2) + "-01";
    generatedValues[iso] = true;
    var opt = document.createElement("option");
    opt.value = iso;
    opt.textContent = monthLabelHe(monthYm.y, monthYm.m);
    selectEl.appendChild(opt);
  }

  if (currentIsoValue && !generatedValues[currentIsoValue]) {
    var legacyParsed = parseIsoDate(currentIsoValue);
    var legacyOpt = document.createElement("option");
    legacyOpt.value = currentIsoValue;
    // 1/10, לפי בקשה מפורשת: בלי קידומת "ערך קיים:" - תמיד רק "{חודש בעברית}
    // {שנה}", לא משנה מאיפה/איך הערך הגיע (בחירה מהדרופדאון הרגיל, או ערך "ישן"
    // שלא נופל בטווח 12 החודשים, שזה המקרה היחיד שבו האופציה הזו בכלל נוצרת).
    legacyOpt.textContent = legacyParsed
      ? monthLabelHe(legacyParsed.y, legacyParsed.m)
      : currentIsoValue;
    selectEl.insertBefore(legacyOpt, placeholderOpt.nextSibling);
  }

  selectEl.value = currentIsoValue || "";
}

// פורמט כתיבה לשדה Lookup ב-API v2.1: מחרוזת פשוטה עם ה-ID, לא אובייקט {ID:"..."}.
// תוקן ב-29/9 אחרי שגיאה אמיתית בשמירה: {"code":3001,"error":["Invalid column value
// \"{\"ID\":\"...\"}\" specified"]} - כלומר Zoho דחה את פורמט האובייקט. אומת גם מול
// התיעוד הרשמי (add-records API v2.1): הדוגמה שם מראה "Lookup": "2000000053950" -
// מחרוזת ID פשוטה, לא אובייקט מקונן.
function lookupValue(id) {
  return String(id);
}

// קריאה של שדה Lookup שחוזר מ-getRecords/getRecordById (עשוי להגיע כאובייקט או כמחרוזת)
function getLookupId(val) {
  if (!val) { return null; }
  if (typeof val === "object") { return val.ID || val.id || null; }
  return val;
}

function getLookupDisplay(val) {
  if (!val) { return ""; }
  if (typeof val === "object") {
    if (val.display_value) { return val.display_value; }
    if (val.zc_display_value) { return val.zc_display_value; }
    var id = val.ID || val.id;
    return state.employeesById[id] || "";
  }
  return state.employeesById[val] || "";
}

// כמו getLookupId/getLookupDisplay למעלה, אבל לשדה ה-Lookup Pele_User (בטופס Comment) -
// בלי הנפילה חזרה ל-state.employeesById (זה מיפוי עובדים, לא רלוונטי כאן). אם הלוקאפ
// חוזר כאובייקט (הצפוי, עם field_config:"all") השם מגיע מ-display_value/zc_display_value
// (Pele_User_Name, כי כך הלוקאפ מוגדר להציג) - בלי מיפוי מקומי משלנו לכל המשתמשים.
function getPeleUserId(val) {
  if (!val) { return null; }
  if (typeof val === "object") { return val.ID || val.id || null; }
  return val;
}

function getPeleUserDisplay(val) {
  if (!val || typeof val !== "object") { return ""; }
  return val.display_value || val.zc_display_value || "";
}

function valueOr(v) {
  return (v === undefined || v === null || v === "") ? "-" : v;
}

// כמו valueOr, אבל למילוי שדה קלט אמיתי (input.value) ולא טקסט לתצוגה בלבד -
// "-" בתוך <input type="number"> לא תקין ורק יבלבל, אז כאן חוזרים ל-"" (29/9).
function valueOrEmpty(v) {
  return (v === undefined || v === null) ? "" : v;
}

function formatCurrency(n) {
  var num = round2(Number(n) || 0);
  return "₪" + num.toLocaleString("he-IL", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function truncate(str, n) {
  str = String(str || "");
  return str.length > n ? str.slice(0, n) + "…" : str;
}

function escapeHtml(str) {
  return String(str === undefined || str === null ? "" : str).replace(/[&<>"']/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
  });
}

function errMsg(e) {
  if (!e) { return "שגיאה לא ידועה"; }
  if (typeof e === "string") { return e; }
  return e.message || (e.data && e.data.message) || JSON.stringify(e);
}

function setBusy(isBusy) {
  state.busy = isBusy;
  if (isBusy) {
    // בזמן קריאה לשרת - כל הכפתורים ננעלים גורפות
    document.querySelectorAll(".btn").forEach(function (b) { b.disabled = true; });
    showBusyOverlay();
  } else {
    hideBusyOverlay();
    // בסיום - refreshUIState קובע מחדש, באופן מלא ואחיד, מי אמור להיות זמין
    refreshUIState();
  }
}

// 1/10, לפי בקשה מפורשת: אנימציית טעינה (ספינר) בזמן שפעולת שרת אסינכרונית רצה ברקע
// (אישור/דחייה/ביטול אישור/שמירה/מחיקה/תגובות - כל מה שכבר עובר דרך state.busy, ראו
// setBusy למעלה). 1/10 (תוקן): הגרסה הראשונה ניסתה שתי תיבות נפרדות (אחת בתוך
// הפופאפ עם position:absolute, אחת page-level) ולא עבדה בפועל אצל הלקוח - הוחלפה
// באלמנט בודד #busy-overlay (position:fixed, ב-widget.html כילד ישיר של
// #widget-root - לא בתוך #record-modal) שמכסה תמיד את כל המסך, בלי תלות במצב
// הפופאפ (פתוח/סגור) או בשרשרת stacking-context של אלמנטים אחרים - ראו ההערה
// המלאה ב-style.css ליד .busy-overlay.
function showBusyOverlay() {
  document.getElementById("busy-overlay").style.display = "flex";
}

function hideBusyOverlay() {
  document.getElementById("busy-overlay").style.display = "none";
}

// כשהפופאפ פתוח, ההודעה מוצגת בתוך גוף הפופאפ עצמו (#modal-toast, עם מחלקות .banner
// הקיימות ממילא) ולא בהודעה הצפה הרגילה (#toast) שממוקמת fixed ביחס לכל הווידג'ט -
// זו האחרונה, כשהפופאפ פתוח, יכולה להיראות "מחוץ" לפופאפ כי היא לא קשורה אליו ויזואלית.
//
// בכוונה בלי טיימר להיעלמות אוטומטית (הוסר ב-29/9 לפי בקשה): הודעה - במיוחד שגיאה -
// צריכה להישאר גלויה עד שקורה משהו שבאמת מחליף אותה: המשתמש מנסה שוב וזה מצליח
// (מוצגת הודעת הצלחה חדשה), או שקופצת שגיאה אחרת שהוא צריך לראות במקום. היעלמות
// אחרי X שניות קבועות מראש רק מסתירה בדיוק כשלא סיימת לקרוא. #modal-toast מתאפס
// (display:none) כשנפתח פופאפ חדש - ראו showModal.
function toast(message, type) {
  var inModal = isModalOpen();
  var el = document.getElementById(inModal ? "modal-toast" : "toast");
  el.textContent = message;
  el.className = (inModal ? "modal-toast banner " : "toast ") + (type || "info");
  el.style.display = "block";
}

/* ============================================================
   25/11: טאב קיזוזים
   - הנתונים: state.returnsByRequest (כבר נטען ע"י loadAllReturns, בלי קריאה נוספת).
     שמות העובדים: מפת העובדים שחזרה עם הבקשות (state.reqEmployees) - לכל קיזוז יש בקשה.
   - תקופה: קיצורים (החודש / הקודם / הבא / השנה / הכל), שנים + חודשים (בחירה מרובה),
     או טווח תאריכים.
   - "לפי": חודש הקיזוז (Month_Number + Year_field) או מועד הקיזוז בפועל
     (9 לחודש העוקב - returnDeductionDate). ברירת מחדל: חודש הקיזוז של החודש הנוכחי,
     כי אלה הקיזוזים שעדיין "ממתין לקיזוז" (יקוזזו ב-9 לחודש הבא).
   - מספר קיזוז n/N: מיקום הקיזוז בין הקיזוזים שלא בוטלו של אותה בקשה, לפי חודש.
   - תצוגות: פירוט / סיכום לפי חודש / סיכום לפי עובד. לחיצה על שורת סיכום
     פותחת את הפירוט שלה; לחיצה על שורת פירוט פותחת את הבקשה.
   - הכרטיסים למעלה מסכמים את התקופה (לפני סינון הסטטוס והחיפוש), כמו בטאב הבקשות.
   ============================================================ */
var INITIAL_VIEW = "";
var RET_YEARS_BACK = 3;
var RET_YEARS_AHEAD = 2;
var retView = {
  view: "requests",
  mode: "ym",          // ym | dates | all
  years: {},
  months: {},
  basis: "month",      // month | due
  status: RETURN_STATUS.PENDING,
  search: "",
  group: "detail",     // detail | month | employee
  sortKey: "due",
  sortDir: "asc",
  lastRows: []         // השורות שבתצוגה (לייצוא)
};

function setView(view) {
  retView.view = view === "returns" ? "returns" : "requests";
  document.body.classList.toggle("v-returns", retView.view === "returns");
  document.querySelectorAll(".view-tab").forEach(function (t) {
    var on = t.getAttribute("data-view") === retView.view;
    t.classList.toggle("on", on);
    t.setAttribute("aria-selected", on ? "true" : "false");
  });
  if (retView.view === "returns") { renderReturnsView(); }
}

function initReturnsView() {
  var t = new Date();
  retView.years = {};
  retView.years[t.getFullYear()] = true;
  retView.months = {};
  retView.months[t.getMonth() + 1] = true;
  document.getElementById("ret-from").value = t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-01";
  document.getElementById("ret-to").value = t.getFullYear() + "-" + pad2(t.getMonth() + 1) + "-" + pad2(lastDayOfMonth(t.getFullYear(), t.getMonth() + 1));

  var monthsEl = document.getElementById("ret-months");
  MONTH_NAMES_HE.forEach(function (name, i) {
    var mb = document.createElement("button");
    mb.type = "button";
    mb.className = "fchip";
    mb.setAttribute("data-month", String(i + 1));
    mb.textContent = name;
    monthsEl.appendChild(mb);
  });

  document.querySelectorAll(".view-tab").forEach(function (tab) {
    tab.addEventListener("click", function () { setView(tab.getAttribute("data-view")); });
  });
  document.getElementById("ret-presets").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-preset]");
    if (b) { applyRetPreset(b.getAttribute("data-preset")); }
  });
  document.getElementById("ret-mode").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-mode]");
    if (!b) { return; }
    retView.mode = b.getAttribute("data-mode");
    if (retView.mode === "ym" && !Object.keys(retView.years).length) { retView.years[new Date().getFullYear()] = true; }
    renderReturnsView();
  });
  document.getElementById("ret-years").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-year]");
    if (!b) { return; }
    var k = b.getAttribute("data-year");
    if (retView.years[k]) { delete retView.years[k]; } else { retView.years[k] = true; }
    renderReturnsView();
  });
  monthsEl.addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-month]");
    if (!b) { return; }
    var k = b.getAttribute("data-month");
    if (retView.months[k]) { delete retView.months[k]; } else { retView.months[k] = true; }
    renderReturnsView();
  });
  document.getElementById("ret-months-clear").addEventListener("click", function () {
    retView.months = {};
    renderReturnsView();
  });
  ["ret-from", "ret-to"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", renderReturnsView);
  });
  document.getElementById("ret-basis").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-basis]");
    if (!b) { return; }
    retView.basis = b.getAttribute("data-basis");
    renderReturnsView();
  });
  document.getElementById("ret-status-chips").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-rstatus]");
    if (!b) { return; }
    retView.status = b.getAttribute("data-rstatus");
    renderReturnsView();
  });
  document.getElementById("ret-search").addEventListener("input", function () {
    retView.search = this.value;
    renderReturnsView();
  });
  document.getElementById("ret-group").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-group]");
    if (!b) { return; }
    retView.group = b.getAttribute("data-group");
    renderReturnsView();
  });
  document.getElementById("ret-thead").addEventListener("click", function (evt) {
    var th = evt.target.closest("[data-rsort]");
    if (!th) { return; }
    var k = th.getAttribute("data-rsort");
    if (retView.sortKey === k) { retView.sortDir = retView.sortDir === "asc" ? "desc" : "asc"; }
    else { retView.sortKey = k; retView.sortDir = "asc"; }
    renderReturnsView();
  });
  document.getElementById("ret-tbody").addEventListener("click", function (evt) {
    var tr = evt.target.closest("tr[data-act]");
    if (!tr) { return; }
    var act = tr.getAttribute("data-act");
    var val = tr.getAttribute("data-val");
    if (act === "req") { openRecordById(val); return; }
    if (act === "month") {
      // מעבר לפירוט של החודש הזה (באותו בסיס - חודש קיזוז / מועד קיזוז)
      var p = val.split("-");
      retView.mode = "ym";
      retView.years = {}; retView.years[Number(p[0])] = true;
      retView.months = {}; retView.months[Number(p[1])] = true;
      retView.group = "detail";
      renderReturnsView();
      return;
    }
    if (act === "emp") {
      retView.search = val;
      document.getElementById("ret-search").value = val;
      retView.group = "detail";
      renderReturnsView();
    }
  });
  document.getElementById("ret-export").addEventListener("click", exportReturnsView);

  setView(INITIAL_VIEW === "returns" ? "returns" : "requests");
}

function applyRetPreset(preset) {
  var t = new Date();
  var ym = { y: t.getFullYear(), m: t.getMonth() + 1 };
  if (preset === "all") { retView.mode = "all"; renderReturnsView(); return; }
  retView.mode = "ym";
  retView.years = {};
  retView.months = {};
  if (preset === "year") {
    retView.years[ym.y] = true;
  } else {
    var target = addMonths(ym, preset === "prev" ? -1 : (preset === "next" ? 1 : 0));
    retView.years[target.y] = true;
    retView.months[target.m] = true;
  }
  renderReturnsView();
}

// איזה קיצור תואם את הבחירה הנוכחית (להדגשה)
function currentRetPreset() {
  if (retView.mode === "all") { return "all"; }
  if (retView.mode !== "ym") { return ""; }
  var ys = sortedKeys(retView.years), ms = sortedKeys(retView.months);
  var t = new Date();
  var ym = { y: t.getFullYear(), m: t.getMonth() + 1 };
  if (ys.length === 1 && !ms.length && ys[0] === ym.y) { return "year"; }
  if (ys.length !== 1 || ms.length !== 1) { return ""; }
  var map = { prev: addMonths(ym, -1), cur: ym, next: addMonths(ym, 1) };
  var found = "";
  Object.keys(map).forEach(function (k) { if (map[k].y === ys[0] && map[k].m === ms[0]) { found = k; } });
  return found;
}

// כל הקיזוזים כשורות שטוחות, עם מספר קיזוז n/N ופרטי עובד
function buildReturnRows() {
  var reqById = {};
  (state.allRecords || []).forEach(function (r) { reqById[String(r.ID)] = r; });
  var out = [];
  Object.keys(state.returnsByRequest || {}).forEach(function (reqId) {
    var list = (state.returnsByRequest[reqId] || []).map(function (r) {
      return { rec: r, y: Number(r[R.YEAR]) || 0, m: Number(r[R.MONTH_NUMBER]) || 0 };
    });
    list.sort(function (a, b) {
      var ka = a.y * 100 + a.m, kb = b.y * 100 + b.m;
      if (ka !== kb) { return ka - kb; }
      return String(a.rec.ID).localeCompare(String(b.rec.ID), "en", { numeric: true });
    });
    var active = list.filter(function (x) { return x.rec[R.STATUS] !== RETURN_STATUS.CANCELLED; });
    var req = reqById[reqId];
    list.forEach(function (x) {
      var r = x.rec;
      var empId = getLookupId(r[R.EMPLOYEE]) || (req ? getLookupId(req[F.EMPLOYEE]) : "");
      var info = empInfo(state.reqEmployees || {}, empId);
      var display = (info.display && info.display !== String(empId)) ? info.display
        : (req ? getLookupDisplay(req[F.EMPLOYEE]) : String(empId || ""));
      var emp = splitEmployeeDisplay(display);
      var idx = active.indexOf(x);
      var due = returnDeductionDate(x.y, x.m);
      out.push({
        id: String(r.ID),
        reqId: reqId,
        empId: String(empId || ""),
        empTag: info.tag || emp.tag,
        empName: emp.name || String(empId || "-"),
        amount: Number(r[R.RETURN_AMOUNT]) || 0,
        y: x.y,
        m: x.m,
        monthKey: x.y + "-" + pad2(x.m),
        dueIso: (x.y && x.m) ? (due.y + "-" + pad2(due.m) + "-" + pad2(due.d)) : "",
        due: due,
        status: r[R.STATUS] || "",
        no: idx >= 0 ? (idx + 1) : 0,
        of: active.length
      });
    });
  });
  return out;
}

// התאמה לתקופה, לפי הבסיס שנבחר (חודש הקיזוז / מועד הקיזוז)
function retMatchesPeriod(row) {
  if (retView.mode === "all") { return true; }
  if (!row.y || !row.m) { return false; }
  var y = retView.basis === "due" ? row.due.y : row.y;
  var m = retView.basis === "due" ? row.due.m : row.m;
  if (retView.mode === "dates") {
    var from = document.getElementById("ret-from").value;
    var to = document.getElementById("ret-to").value;
    if (!from || !to) { return true; }
    if (retView.basis === "due") { return row.dueIso >= from && row.dueIso <= to; }
    var monthStart = y + "-" + pad2(m) + "-01";
    var monthEnd = y + "-" + pad2(m) + "-" + pad2(lastDayOfMonth(y, m));
    return monthStart <= to && monthEnd >= from;
  }
  if (!retView.years[y]) { return false; }
  return !Object.keys(retView.months).length || !!retView.months[m];
}

function retMatchesSearch(row) {
  var q = String(retView.search || "").trim().toLowerCase();
  if (!q) { return true; }
  return [row.empName, row.empTag, row.reqId, row.id].some(function (v) {
    return String(v || "").toLowerCase().indexOf(q) >= 0;
  });
}

function retStatusClass(st) {
  if (st === RETURN_STATUS.PENDING) { return "status-ret-pending"; }
  if (st === RETURN_STATUS.DONE) { return "status-ret-done"; }
  return "status-ret-cancel";
}

function retRangeLabelHtml() {
  var ofDue = retView.basis === "due";
  if (retView.mode === "all") { return "כל הקיזוזים, בלי הגבלת תקופה"; }
  if (retView.mode === "dates") {
    var f = document.getElementById("ret-from").value, t = document.getElementById("ret-to").value;
    if (!f || !t) { return "יש לבחור מתאריך ועד תאריך"; }
    return (ofDue ? "קיזוזים שמועד הקיזוז שלהם " : "קיזוזים שחודש הקיזוז שלהם חופף ל-") +
      "<b>" + isoToDisplayDate(f) + " – " + isoToDisplayDate(t) + "</b>";
  }
  var ys = sortedKeys(retView.years), ms = sortedKeys(retView.months);
  if (!ys.length) { return "יש לבחור לפחות שנה אחת"; }
  if (ys.length === 1 && ms.length === 1) {
    var y = ys[0], m = ms[0];
    if (ofDue) {
      var src = addMonths({ y: y, m: m }, -1);
      return "מקוזזים ב-<b>" + pad2(RETURN_DEDUCTION_DAY) + "/" + pad2(m) + "/" + y + "</b> · קיזוזי " + monthLabelHe(src.y, src.m);
    }
    var d = returnDeductionDate(y, m);
    return "קיזוזי <b>" + monthLabelHe(y, m) + "</b> · מקוזזים בפועל ב-" + pad2(d.d) + "/" + pad2(d.m) + "/" + d.y;
  }
  var monthsTxt = ms.length ? ms.map(function (x) { return MONTH_NAMES_HE[x - 1]; }).join(", ") : "כל החודשים";
  return (ofDue ? "מועד קיזוז: " : "חודש קיזוז: ") + "<b>" + monthsTxt + "</b> · " + ys.join(", ");
}

function renderRetFilters(dataYears) {
  var preset = currentRetPreset();
  document.querySelectorAll("#ret-presets [data-preset]").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-preset") === preset);
  });
  document.querySelectorAll("#ret-mode [data-mode]").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-mode") === retView.mode);
  });
  document.querySelectorAll("#ret-basis [data-basis]").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-basis") === retView.basis);
  });
  document.querySelectorAll("#ret-group [data-group]").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-group") === retView.group);
  });
  document.querySelectorAll("#ret-status-chips [data-rstatus]").forEach(function (b) {
    b.classList.toggle("on", b.getAttribute("data-rstatus") === retView.status);
  });
  document.getElementById("ret-pane-years").style.display = retView.mode === "ym" ? "" : "none";
  document.getElementById("ret-pane-months").style.display = retView.mode === "ym" ? "" : "none";
  document.getElementById("ret-pane-dates").style.display = retView.mode === "dates" ? "" : "none";

  // שנים: טווח סביב השנה הנוכחית + כל שנה שקיימת בנתונים
  var thisYear = new Date().getFullYear();
  var years = {};
  for (var y = thisYear - RET_YEARS_BACK; y <= thisYear + RET_YEARS_AHEAD; y++) { years[y] = true; }
  Object.keys(dataYears || {}).forEach(function (k) { years[k] = true; });
  Object.keys(retView.years).forEach(function (k) { years[k] = true; });
  var yearsEl = document.getElementById("ret-years");
  yearsEl.innerHTML = sortedKeys(years).map(function (yy) {
    return "<button type=\"button\" class=\"fchip" + (retView.years[yy] ? " on" : "") + "\" data-year=\"" + yy + "\">" + yy + "</button>";
  }).join("");
  document.querySelectorAll("#ret-months [data-month]").forEach(function (b) {
    b.classList.toggle("on", !!retView.months[b.getAttribute("data-month")]);
  });
  document.getElementById("ret-range-label").innerHTML = retRangeLabelHtml();
}

function renderReturnsView() {
  if (!document.getElementById("ret-tbody")) { return; }
  var all = buildReturnRows();
  var dataYears = {};
  all.forEach(function (r) {
    if (r.y) { dataYears[r.y] = true; }
    if (r.due && r.due.y) { dataYears[r.due.y] = true; }
  });
  renderRetFilters(dataYears);

  var loading = document.getElementById("ret-loading");
  if (!state.returnsLoaded) {
    loading.style.display = "block";
    loading.textContent = state.returnsError ? ("טעינת הקיזוזים נכשלה: " + state.returnsError + " · אפשר ללחוץ על רענון") : "טוען קיזוזים...";
  } else {
    loading.style.display = "none";
  }

  // תקופה -> סיכום כרטיסים וספירה בצ'יפים; אחר כך סטטוס + חיפוש -> הטבלה
  var inPeriod = all.filter(retMatchesPeriod);
  var c = { pN: 0, pS: 0, dN: 0, dS: 0, xN: 0, xS: 0, tN: 0, tS: 0, emps: {}, reqs: {} };
  inPeriod.filter(retMatchesSearch).forEach(function (r) {
    c.tN++; c.tS += r.amount;
    if (r.status === RETURN_STATUS.PENDING) { c.pN++; c.pS += r.amount; }
    else if (r.status === RETURN_STATUS.DONE) { c.dN++; c.dS += r.amount; }
    else { c.xN++; c.xS += r.amount; }
    c.emps[r.empId] = true; c.reqs[r.reqId] = true;
  });
  var set = function (id, v) { var el = document.getElementById(id); if (el) { el.textContent = v; } };
  set("rst-pending-sum", formatCurrency(c.pS)); set("rst-pending-n", c.pN + " קיזוזים");
  set("rst-done-sum", formatCurrency(c.dS)); set("rst-done-n", c.dN + " קיזוזים");
  set("rst-cancel-sum", formatCurrency(c.xS)); set("rst-cancel-n", c.xN + " קיזוזים");
  set("rst-total-sum", formatCurrency(c.tS)); set("rst-total-n", c.tN + " קיזוזים");
  set("rst-emps", Object.keys(c.emps).length); set("rst-reqs", Object.keys(c.reqs).length + " בקשות");
  set("rchip-pending", c.pN); set("rchip-done", c.dN); set("rchip-cancel", c.xN); set("rchip-all", c.tN);

  var rows = inPeriod.filter(function (r) {
    return (!retView.status || r.status === retView.status) && retMatchesSearch(r);
  });
  retView.lastRows = rows;
  set("ret-count-badge", state.returnsLoaded ? String(rows.length) : "…");

  if (retView.group === "month") { renderRetByMonth(rows); }
  else if (retView.group === "employee") { renderRetByEmployee(rows); }
  else { renderRetDetail(rows); }
  document.getElementById("ret-empty").style.display = (state.returnsLoaded && !rows.length) ? "block" : "none";
}

function retTh(label, key) {
  if (!key) { return "<th>" + label + "</th>"; }
  var cls = retView.sortKey === key ? (retView.sortDir === "asc" ? " class=\"sorted-asc\"" : " class=\"sorted-desc\"") : "";
  return "<th data-rsort=\"" + key + "\"" + cls + ">" + label + "<span class=\"sort-arrow\"></span></th>";
}

function sortRetRows(rows, accessors, fallbackKey) {
  var key = accessors[retView.sortKey] ? retView.sortKey : fallbackKey;
  var get = accessors[key];
  var dir = (key === retView.sortKey && retView.sortDir === "desc") ? -1 : 1;
  return rows.slice().sort(function (a, b) {
    var va = get(a), vb = get(b);
    var r = (typeof va === "number" && typeof vb === "number") ? (va - vb) : String(va).localeCompare(String(vb), "he", { numeric: true });
    if (r === 0) { r = String(a.empName || "").localeCompare(String(b.empName || ""), "he"); }
    return r * dir;
  });
}

function renderRetDetail(rows) {
  var today = todayIso();
  document.getElementById("ret-thead").innerHTML = "<tr>" +
    retTh("עובד", "employee") + retTh("מספר קיזוז", "no") + retTh("חודש קיזוז", "month") +
    retTh("מועד קיזוז", "due") + retTh("סכום", "amount") + retTh("סטטוס", "status") + retTh("מזהה בקשה", "req") + "</tr>";
  var sorted = sortRetRows(rows, {
    employee: function (r) { return r.empName; },
    no: function (r) { return r.no; },
    month: function (r) { return r.y * 100 + r.m; },
    due: function (r) { return r.dueIso; },
    amount: function (r) { return r.amount; },
    status: function (r) { return r.status; },
    req: function (r) { return r.reqId; }
  }, "due");
  document.getElementById("ret-tbody").innerHTML = sorted.map(function (r) {
    var late = r.status === RETURN_STATUS.PENDING && r.dueIso && r.dueIso <= today;
    return "<tr class=\"clickable\" data-act=\"req\" data-val=\"" + escapeHtml(r.reqId) + "\" title=\"פתיחת הבקשה\">" +
      "<td>" + (r.empTag ? "<span class=\"emp-tag num\">" + escapeHtml(r.empTag) + "</span>" : "") + escapeHtml(r.empName) + "</td>" +
      "<td>" + (r.no ? "<span class=\"ret-no\">" + r.no + "/" + r.of + "</span>" : "<span class=\"muted\">—</span>") + "</td>" +
      "<td class=\"num\">" + (r.y ? pad2(r.m) + "/" + r.y : "-") + "</td>" +
      "<td class=\"num\">" + (r.dueIso ? isoToDisplayDate(r.dueIso) : "-") +
        (late ? "<span class=\"ret-late\" title=\"מועד הקיזוז עבר והסטטוס עדיין ממתין - התזמון היומי עדכן?\">עבר המועד</span>" : "") + "</td>" +
      "<td class=\"amt num\">" + formatCurrency(r.amount) + "</td>" +
      "<td><span class=\"status-badge " + retStatusClass(r.status) + "\">" + escapeHtml(r.status || "-") + "</span></td>" +
      "<td class=\"muted num\">" + escapeHtml(r.reqId) + "</td></tr>";
  }).join("");
  var sum = 0;
  rows.forEach(function (r) { sum += r.amount; });
  document.getElementById("ret-tfoot").innerHTML = rows.length
    ? "<tr><td>סה\"כ " + rows.length + " קיזוזים</td><td></td><td></td><td></td><td class=\"num\">" + formatCurrency(sum) + "</td><td></td><td></td></tr>"
    : "";
}

// קיבוץ לשורות סיכום: key -> {count, sum, pending, done, cancel, emps}
function groupRetRows(rows, keyFn) {
  var groups = {};
  rows.forEach(function (r) {
    var k = keyFn(r);
    var g = groups[k] || (groups[k] = { key: k, first: r, n: 0, sum: 0, pending: 0, done: 0, cancel: 0, emps: {} });
    g.n++; g.sum += r.amount; g.emps[r.empId] = true;
    if (r.status === RETURN_STATUS.PENDING) { g.pending += r.amount; }
    else if (r.status === RETURN_STATUS.DONE) { g.done += r.amount; }
    else { g.cancel += r.amount; }
  });
  return Object.keys(groups).map(function (k) { return groups[k]; });
}

function retSummaryFoot(groups, leadCols) {
  var t = { n: 0, sum: 0, pending: 0, done: 0, cancel: 0 };
  groups.forEach(function (g) { t.n += g.n; t.sum += g.sum; t.pending += g.pending; t.done += g.done; t.cancel += g.cancel; });
  var lead = "<td>סה\"כ</td>";
  for (var i = 1; i < leadCols; i++) { lead += "<td></td>"; }
  document.getElementById("ret-tfoot").innerHTML = groups.length
    ? "<tr>" + lead + "<td class=\"num\">" + t.n + "</td><td class=\"num\">" + formatCurrency(t.pending) + "</td><td class=\"num\">" +
      formatCurrency(t.done) + "</td><td class=\"num\">" + formatCurrency(t.cancel) + "</td><td class=\"num\">" + formatCurrency(t.sum) + "</td></tr>"
    : "";
}

function renderRetByMonth(rows) {
  var byDue = retView.basis === "due";
  // הקיבוץ לפי הבסיס שנבחר: חודש הקיזוז, או חודש מועד הקיזוז בפועל
  var groups = groupRetRows(rows, function (r) { return byDue ? (r.due.y + "-" + pad2(r.due.m)) : r.monthKey; });
  document.getElementById("ret-thead").innerHTML = "<tr>" +
    retTh(byDue ? "חודש מועד הקיזוז" : "חודש קיזוז", "month") + retTh(byDue ? "קיזוזי חודש" : "מועד קיזוז") + retTh("עובדים", "emps") +
    retTh("קיזוזים", "n") + retTh("ממתין לקיזוז", "pending") + retTh("בוצע", "done") + retTh("בוטל", "cancel") + retTh("סה\"כ", "sum") + "</tr>";
  var sorted = sortRetRows(groups, {
    month: function (g) { return g.key; },
    emps: function (g) { return Object.keys(g.emps).length; },
    n: function (g) { return g.n; },
    pending: function (g) { return g.pending; },
    done: function (g) { return g.done; },
    cancel: function (g) { return g.cancel; },
    sum: function (g) { return g.sum; }
  }, "month");
  document.getElementById("ret-tbody").innerHTML = sorted.map(function (g) {
    var p = g.key.split("-");
    var y = Number(p[0]), m = Number(p[1]);
    var other;
    if (byDue) {
      var src = addMonths({ y: y, m: m }, -1);
      other = monthLabelHe(src.y, src.m);
    } else {
      other = isoToDisplayDate(g.first.dueIso);
    }
    var label = byDue ? (pad2(RETURN_DEDUCTION_DAY) + "/" + pad2(m) + "/" + y) : monthLabelHe(y, m);
    return "<tr class=\"clickable\" data-act=\"month\" data-val=\"" + g.key + "\" title=\"פירוט החודש\">" +
      "<td><b>" + escapeHtml(label) + "</b></td><td class=\"muted\">" + escapeHtml(other) + "</td>" +
      "<td class=\"num\">" + Object.keys(g.emps).length + "</td><td class=\"num\">" + g.n + "</td>" +
      "<td class=\"num\">" + formatCurrency(g.pending) + "</td><td class=\"num\">" + formatCurrency(g.done) + "</td>" +
      "<td class=\"num muted\">" + formatCurrency(g.cancel) + "</td><td class=\"amt num\">" + formatCurrency(g.sum) + "</td></tr>";
  }).join("");
  retSummaryFoot(groups, 3);
}

function renderRetByEmployee(rows) {
  var groups = groupRetRows(rows, function (r) { return r.empId || r.empName; });
  document.getElementById("ret-thead").innerHTML = "<tr>" +
    retTh("מספר עובד", "tag") + retTh("עובד", "employee") + retTh("בקשות", "reqs") +
    retTh("קיזוזים", "n") + retTh("ממתין לקיזוז", "pending") + retTh("בוצע", "done") + retTh("בוטל", "cancel") + retTh("סה\"כ", "sum") + "</tr>";
  groups.forEach(function (g) {
    var reqs = {};
    rows.forEach(function (r) { if ((r.empId || r.empName) === g.key) { reqs[r.reqId] = true; } });
    g.reqN = Object.keys(reqs).length;
  });
  var sorted = sortRetRows(groups.map(function (g) { g.empName = g.first.empName; return g; }), {
    tag: function (g) { return g.first.empTag; },
    employee: function (g) { return g.first.empName; },
    reqs: function (g) { return g.reqN; },
    n: function (g) { return g.n; },
    pending: function (g) { return g.pending; },
    done: function (g) { return g.done; },
    cancel: function (g) { return g.cancel; },
    sum: function (g) { return g.sum; }
  }, "employee");
  document.getElementById("ret-tbody").innerHTML = sorted.map(function (g) {
    return "<tr class=\"clickable\" data-act=\"emp\" data-val=\"" + escapeHtml(g.first.empName) + "\" title=\"פירוט הקיזוזים של העובד\">" +
      "<td class=\"num muted\">" + escapeHtml(g.first.empTag || "-") + "</td><td><b>" + escapeHtml(g.first.empName) + "</b></td>" +
      "<td class=\"num\">" + g.reqN + "</td><td class=\"num\">" + g.n + "</td>" +
      "<td class=\"num\">" + formatCurrency(g.pending) + "</td><td class=\"num\">" + formatCurrency(g.done) + "</td>" +
      "<td class=\"num muted\">" + formatCurrency(g.cancel) + "</td><td class=\"amt num\">" + formatCurrency(g.sum) + "</td></tr>";
  }).join("");
  retSummaryFoot(groups, 3);
}

// ייצוא מה שבתצוגה: גיליון פירוט + סיכום לפי חודש + סיכום לפי עובד + פרטי ייצוא
function exportReturnsView() {
  if (typeof XLSX === "undefined") { toast("ספריית האקסל לא נטענה - יש להעלות מחדש את קובץ הווידג'ט", "error"); return; }
  var rows = retView.lastRows || [];
  if (!rows.length) { toast("אין קיזוזים בתצוגה לייצוא", "error"); return; }
  var sorted = rows.slice().sort(function (a, b) {
    if (a.dueIso !== b.dueIso) { return a.dueIso < b.dueIso ? -1 : 1; }
    return a.empName.localeCompare(b.empName, "he");
  });
  var detail = sorted.map(function (r) {
    return [
      textCell(r.empTag), textCell(r.empName), textCell(r.no ? (r.no + "/" + r.of) : "-"),
      textCell(pad2(r.m) + "/" + r.y), excelDateCell(r.due.y, r.due.m, r.due.d), numCell(r.amount),
      textCell(r.status), textCell(r.reqId), textCell(r.id)
    ];
  });
  var byDue = retView.basis === "due";
  var monthGroups = groupRetRows(sorted, function (r) { return byDue ? (r.due.y + "-" + pad2(r.due.m)) : r.monthKey; })
    .sort(function (a, b) { return a.key < b.key ? -1 : 1; });
  var monthRows = monthGroups.map(function (g) {
    var p = g.key.split("-");
    var y = Number(p[0]), m = Number(p[1]);
    var dueCell = byDue ? excelDateCell(y, m, RETURN_DEDUCTION_DAY) : excelDateCell(g.first.due.y, g.first.due.m, g.first.due.d);
    var srcYm = byDue ? addMonths({ y: y, m: m }, -1) : { y: y, m: m };
    return [textCell(pad2(srcYm.m) + "/" + srcYm.y), dueCell, numCell(Object.keys(g.emps).length), numCell(g.n),
      numCell(g.pending), numCell(g.done), numCell(g.cancel), numCell(g.sum)];
  });
  var empGroups = groupRetRows(sorted, function (r) { return r.empId || r.empName; })
    .sort(function (a, b) { return a.first.empName.localeCompare(b.first.empName, "he"); });
  var empRows = empGroups.map(function (g) {
    return [textCell(g.first.empTag), textCell(g.first.empName), numCell(g.n),
      numCell(g.pending), numCell(g.done), numCell(g.cancel), numCell(g.sum)];
  });

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildSheet(
    ["מספר עובד", "שם עובד", "מספר קיזוז", "חודש קיזוז", "מועד קיזוז", "סכום", "סטטוס", "מזהה בקשה", "מזהה קיזוז"],
    detail, 5, [11, 22, 11, 11, 12, 12, 13, 21, 21]), "פירוט");
  XLSX.utils.book_append_sheet(wb, buildSheet(
    ["חודש קיזוז", "מועד קיזוז", "עובדים", "קיזוזים", "ממתין לקיזוז", "בוצע", "בוטל", "סה\"כ"],
    monthRows, [3, 4, 5, 6, 7], [12, 12, 9, 9, 13, 12, 12, 12]), "לפי חודש");
  XLSX.utils.book_append_sheet(wb, buildSheet(
    ["מספר עובד", "שם עובד", "קיזוזים", "ממתין לקיזוז", "בוצע", "בוטל", "סה\"כ"],
    empRows, [2, 3, 4, 5, 6], [11, 22, 9, 13, 12, 12, 12]), "לפי עובד");
  var tmp = document.createElement("div");
  tmp.innerHTML = retRangeLabelHtml();
  var info = XLSX.utils.aoa_to_sheet([
    ["תקופה", tmp.textContent],
    ["בסיס", byDue ? "מועד הקיזוז בפועל (9 לחודש העוקב)" : "חודש הקיזוז"],
    ["סטטוס", retView.status || "הכל"],
    ["חיפוש", retView.search || "-"],
    ["קיזוזים", rows.length],
    ["הופק", isoToDisplayDate(todayIso()) + " " + new Date().toTimeString().slice(0, 5)]
  ]);
  info["!cols"] = [{ wch: 10 }, { wch: 60 }];
  XLSX.utils.book_append_sheet(wb, info, "פרטי ייצוא");
  wb.Workbook = { Views: [{ RTL: true }] };
  XLSX.writeFile(wb, "קיזוזים " + todayIso() + ".xlsx", { compression: true });
  toast("הקובץ הורד: " + rows.length + " קיזוזים", "success");
}

/* ============================================================
   24/11: ייצוא מקדמות וקיזוזים לאקסל
   - מה: מקדמות (Advances) ו/או קיזוזים (Returns) - גיליון לכל אחד + גיליון "פרטי ייצוא".
   - טווח: (א) שנים וחודשים - בחירה מרובה; בלי חודשים = כל השנים שנבחרו.
           (ב) תאריכים ספציפיים - מתאריך / עד תאריך (כולל).
   - מקדמה נבחרת לפי Advance_Date (תאריך אישור מקדמה).
   - קיזוז נבחר לפי חודש הקיזוז (Month_Number + Year_field). בטווח תאריכים -
     כל חודש קיזוז שחופף לטווח. בקובץ מוצג גם מועד הקיזוז בפועל (9 לחודש העוקב).
   הנתונים נשלפים טרי בכל ייצוא (כל הדוח, עד 10,000 רשומות לדוח) והסינון נעשה
   כאן - בלי criteria על תאריכים, שהפורמט שלה ב-API לא אומת.
   חשוב: getRecords מחזיר רק עמודות שמוצגות בדוח. שדות קשורים של העובד (בנק,
   סניף, חשבון, מספר עובד) נקראים מהעמודות Employee.* בדוח All_Advances - אם לא
   חוזרים, העמודות שלהם פשוט לא ייכללו בקובץ.
   ============================================================ */
var exportState = {
  what: { requests: true, advances: true, returns: true },
  mode: "ym",
  years: {},
  months: {},
  running: false
};
var EXPORT_YEARS_BACK = 3;   // שנים אחורה בבורר השנים
var EXPORT_YEARS_AHEAD = 1;  // שנים קדימה (קיזוזים עתידיים)

function initExportDialog() {
  var thisYear = new Date().getFullYear();
  exportState.years = {};
  exportState.years[thisYear] = true;

  var yearsEl = document.getElementById("export-years");
  yearsEl.innerHTML = "";
  for (var y = thisYear - EXPORT_YEARS_BACK; y <= thisYear + EXPORT_YEARS_AHEAD; y++) {
    var yb = document.createElement("button");
    yb.type = "button";
    yb.className = "fchip";
    yb.setAttribute("data-year", String(y));
    yb.textContent = String(y);
    yearsEl.appendChild(yb);
  }
  var monthsEl = document.getElementById("export-months");
  monthsEl.innerHTML = "";
  MONTH_NAMES_HE.forEach(function (name, i) {
    var mb = document.createElement("button");
    mb.type = "button";
    mb.className = "fchip";
    mb.setAttribute("data-month", String(i + 1));
    mb.textContent = name;
    monthsEl.appendChild(mb);
  });

  document.getElementById("btn-export-excel").addEventListener("click", openExportDialog);
  document.getElementById("export-cancel").addEventListener("click", closeExportDialog);
  document.getElementById("export-close").addEventListener("click", closeExportDialog);
  document.getElementById("export-overlay").addEventListener("click", function (evt) {
    if (evt.target === this) { closeExportDialog(); }
  });
  document.addEventListener("keydown", function (evt) {
    if (evt.key === "Escape" && document.getElementById("export-overlay").style.display !== "none") {
      closeExportDialog();
    }
  });
  document.getElementById("export-what").addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-what]");
    if (!b) { return; }
    var k = b.getAttribute("data-what");
    exportState.what[k] = !exportState.what[k];
    renderExportDialog();
  });
  yearsEl.addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-year]");
    if (!b) { return; }
    var k = b.getAttribute("data-year");
    if (exportState.years[k]) { delete exportState.years[k]; } else { exportState.years[k] = true; }
    renderExportDialog();
  });
  monthsEl.addEventListener("click", function (evt) {
    var b = evt.target.closest("[data-month]");
    if (!b) { return; }
    var k = b.getAttribute("data-month");
    if (exportState.months[k]) { delete exportState.months[k]; } else { exportState.months[k] = true; }
    renderExportDialog();
  });
  document.getElementById("export-months-clear").addEventListener("click", function () {
    exportState.months = {};
    renderExportDialog();
  });
  document.querySelectorAll(".export-tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      exportState.mode = tab.getAttribute("data-mode");
      renderExportDialog();
    });
  });
  ["export-from", "export-to"].forEach(function (id) {
    document.getElementById(id).addEventListener("change", renderExportDialog);
  });
  document.getElementById("export-run").addEventListener("click", runExport);
}

/* ---------- 23/12: הייצוא לפי הסינון בטבלת הבקשות ----------
   גיליון "בקשות" = בדיוק השורות שבטבלה (כולל בקשות שעוד לא אושרו, שאין להן
   מקדמה). כשיש סינון פעיל - גם המקדמות והקיזוזים מצטמצמים לבקשות שבטבלה,
   ובנוסף חל עליהם הטווח שנבחר בדיאלוג. בלי סינון - כמו קודם, הכל לפי הטווח. */
function activeFilterLabels() {
  var out = [];
  function add(id, label) {
    var el = document.getElementById(id);
    if (!el.value.trim()) { return; }
    out.push(label + ": " + (el.tagName === "SELECT" ? el.options[el.selectedIndex].text : el.value.trim()));
  }
  add("filter-status", "סטטוס");
  add("filter-id", "מזהה");
  add("filter-employee", "עובד");
  add("filter-payment-method", "שיטת תשלום");
  add("filter-check", "מספר צק");
  var range = approvalRange();
  if (range) {
    out.push("תאריך אישור מקדמה: " + (range.from ? "מ-" + isoToDisplayDate(range.from) : "") +
      (range.to ? " עד " + isoToDisplayDate(range.to) : ""));
  }
  add("filter-description", "תיאור");
  return out;
}

// השורות שבטבלה עכשיו - אותו סינון ואותו מיון כמו renderTable
function visibleRequestRows() {
  return sortRows(applyFilters(state.allRecords.map(normalizeRecord)));
}

// רק רשומות (מקדמות/קיזוזים) ששייכות לבקשות שבטבלה. בלי סינון פעיל - ללא שינוי.
function limitToVisibleRequests(list, requestField) {
  if (!activeFilterLabels().length) { return list; }
  var ids = {};
  visibleRequestRows().forEach(function (r) { ids[String(r.id)] = true; });
  return list.filter(function (rec) { return !!ids[String(getLookupId(rec[requestField]) || "")]; });
}

function buildRequestsRows() {
  var headers = ["מזהה בקשה", "מספר עובד", "שם עובד", "סכום בקשה", "תאריך בקשה", "תאריך יצירה", "שיטת תשלום",
    "מספר צ'ק", "תאריך אישור מקדמה", "סטטוס", "תשלומים", "יתרה לקיזוז", "תיאור"];
  var rows = visibleRequestRows().map(function (r) {
    var emp = splitEmployeeDisplay(r.employee);
    var count = r.raw[F.RETURN_COUNT];
    return [
      textCell(r.id), textCell(emp.tag), textCell(emp.name), numCell(r.amount), excelDateFromIso(r.dateSort),
      textCell(r.createdAt), textCell(r.paymentMethod), textCell(r.checkNumber), excelDateFromIso(r.approvalDateSort),
      textCell(r.status), (count === "" || count == null) ? textCell("") : { t: "n", v: Number(count) || 0 },
      r.remaining == null ? textCell("") : numCell(r.remaining), textCell(r.description)
    ];
  });
  return { headers: headers, rows: rows, widths: [21, 11, 22, 12, 12, 19, 13, 11, 16, 14, 9, 12, 40], totalCol: [3, 11] };
}

function renderExportFilterNote() {
  var labels = activeFilterLabels();
  document.getElementById("export-filter-note").textContent = labels.length
    ? "לפי הסינון בטבלה - " + labels.join(" · ") + " (" + visibleRequestRows().length + " בקשות)"
    : "אין סינון פעיל בטבלה - כל הבקשות (" + state.allRecords.length + ")";
}

function openExportDialog() {
  // בטאב הקיזוזים - אותו ייצוא כמו הכפתור שבטאב, לפי הסינונים שלו
  if (retView.view === "returns") { exportReturnsView(); return; }
  renderExportFilterNote();
  if (!document.getElementById("export-from").value) {
    var t = new Date();
    document.getElementById("export-from").value = t.getFullYear() + "-" + ("0" + (t.getMonth() + 1)).slice(-2) + "-01";
    document.getElementById("export-to").value = todayIso();
  }
  setExportError("");
  renderExportDialog();
  document.getElementById("export-overlay").style.display = "flex";
}

function closeExportDialog() {
  if (exportState.running) { return; }
  document.getElementById("export-overlay").style.display = "none";
}

function setExportError(msg) {
  var el = document.getElementById("export-error");
  el.textContent = msg || "";
  el.style.display = msg ? "block" : "none";
}

function renderExportDialog() {
  document.querySelectorAll("#export-what [data-what]").forEach(function (b) {
    var on = !!exportState.what[b.getAttribute("data-what")];
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
  });
  document.querySelectorAll("#export-years [data-year]").forEach(function (b) {
    b.classList.toggle("on", !!exportState.years[b.getAttribute("data-year")]);
  });
  document.querySelectorAll("#export-months [data-month]").forEach(function (b) {
    b.classList.toggle("on", !!exportState.months[b.getAttribute("data-month")]);
  });
  document.querySelectorAll(".export-tab").forEach(function (tab) {
    tab.classList.toggle("on", tab.getAttribute("data-mode") === exportState.mode);
  });
  document.getElementById("export-pane-ym").style.display = exportState.mode === "ym" ? "" : "none";
  document.getElementById("export-pane-dates").style.display = exportState.mode === "dates" ? "" : "none";
  document.getElementById("export-summary").textContent = exportRangeLabel();
  var runBtn = document.getElementById("export-run");
  runBtn.disabled = exportState.running;
  runBtn.textContent = exportState.running ? "מכין קובץ..." : "ייצוא";
  document.getElementById("export-cancel").disabled = exportState.running;
}

function sortedKeys(obj) {
  return Object.keys(obj).map(Number).sort(function (a, b) { return a - b; });
}

// תיאור מילולי של הטווח שנבחר - מוצג בדיאלוג ונכתב לגיליון "פרטי ייצוא"
function exportRangeLabel() {
  if (exportState.mode === "dates") {
    var f = document.getElementById("export-from").value;
    var t = document.getElementById("export-to").value;
    if (!f || !t) { return ""; }
    return "מ-" + isoToDisplayDate(f) + " עד " + isoToDisplayDate(t);
  }
  var years = sortedKeys(exportState.years);
  if (!years.length) { return ""; }
  var months = sortedKeys(exportState.months);
  var monthsTxt = months.length
    ? months.map(function (m) { return MONTH_NAMES_HE[m - 1]; }).join(", ")
    : "כל החודשים";
  return "שנים: " + years.join(", ") + " · חודשים: " + monthsTxt;
}

function validateExport() {
  if (!exportState.what.requests && !exportState.what.advances && !exportState.what.returns) { return "יש לבחור מה לייצא"; }
  if (!exportState.what.advances && !exportState.what.returns) { return null; } // הטווח לא חל על גיליון הבקשות
  if (exportState.mode === "dates") {
    var f = document.getElementById("export-from").value;
    var t = document.getElementById("export-to").value;
    if (!f || !t) { return "יש לבחור מתאריך ועד תאריך"; }
    if (f > t) { return "\"מתאריך\" מאוחר מ\"עד תאריך\""; }
    return null;
  }
  if (!sortedKeys(exportState.years).length) { return "יש לבחור לפחות שנה אחת"; }
  return null;
}

function lastDayOfMonth(y, m) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function pad2(n) { return ("0" + n).slice(-2); }

// מקדמה - לפי תאריך (ISO). קיזוז - לפי חודש/שנה.
function exportMatchesDate(iso) {
  if (!iso) { return false; }
  if (exportState.mode === "dates") {
    return iso >= document.getElementById("export-from").value && iso <= document.getElementById("export-to").value;
  }
  var p = parseIsoDate(iso);
  return exportMatchesYm(p.y, p.m);
}

function exportMatchesYm(y, m) {
  if (!y || !m) { return false; }
  if (exportState.mode === "dates") {
    var from = document.getElementById("export-from").value;
    var to = document.getElementById("export-to").value;
    var monthStart = y + "-" + pad2(m) + "-01";
    var monthEnd = y + "-" + pad2(m) + "-" + pad2(lastDayOfMonth(y, m));
    return monthStart <= to && monthEnd >= from;
  }
  if (!exportState.years[y]) { return false; }
  return !Object.keys(exportState.months).length || !!exportState.months[m];
}

// ערך שדה קשור מהדוח (למשל "Employee.Bank_Name"), בכמה צורות אפשריות של התשובה
function relatedValue(rec, lookupField, subField) {
  var direct = rec[lookupField + "." + subField];
  if (direct !== undefined && direct !== null) {
    return (typeof direct === "object") ? (direct.display_value || direct.zc_display_value || "") : direct;
  }
  var lk = rec[lookupField];
  if (lk && typeof lk === "object" && lk[subField] !== undefined && lk[subField] !== null) { return lk[subField]; }
  return "";
}

// "123 | ישראל ישראלי" -> { tag: "123", name: "ישראל ישראלי" }
function splitEmployeeDisplay(display) {
  var txt = String(display || "");
  var i = txt.indexOf("|");
  if (i < 0) { return { tag: "", name: txt.trim() }; }
  return { tag: txt.slice(0, i).trim(), name: txt.slice(i + 1).trim() };
}

// תא תאריך אמיתי באקסל (מספר סידורי + פורמט), בלי תלות באזור הזמן של הדפדפן
function excelDateCell(y, m, d) {
  if (!y || !m || !d) { return { t: "s", v: "" }; }
  var serial = (Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86400000;
  return { t: "n", v: serial, z: "dd/mm/yyyy" };
}

function excelDateFromIso(iso) {
  var parts = String(iso || "").split("-");
  if (parts.length !== 3) { return { t: "s", v: "" }; }
  return excelDateCell(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10));
}

function textCell(v) { return { t: "s", v: (v === undefined || v === null) ? "" : String(v) }; }
function numCell(v) { return { t: "n", v: Number(v) || 0, z: "#,##0" }; }

// בונה גיליון מכותרות + שורות תאים, עם שורת סה"כ (אופציונלי) ורוחב עמודות
function buildSheet(headers, rows, totalCols, widths) {
  var aoa = [headers.map(function (h) { return { t: "s", v: h }; })].concat(rows);
  var cols = (totalCols == null) ? [] : [].concat(totalCols);
  if (cols.length && rows.length) {
    var totalRow = headers.map(function () { return { t: "s", v: "" }; });
    totalRow[0] = { t: "s", v: "סה\"כ (" + rows.length + ")" };
    cols.forEach(function (ci) {
      var sum = 0;
      rows.forEach(function (r) { sum += Number(r[ci].v) || 0; });
      totalRow[ci] = numCell(sum);
    });
    aoa.push(totalRow);
  }
  var ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = widths.map(function (w) { return { wch: w }; });
  ws["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: headers.length - 1 } }) };
  return ws;
}

function buildAdvancesRows(advances, allReturns) {
  // 24/11: יתרה לקיזוז לכל בקשה - נכון להיום, מכל הקיזוזים (לא רק אלה שבטווח)
  var pendingByReq = {};
  (allReturns || []).forEach(function (r) {
    if (r[R.STATUS] !== RETURN_STATUS.PENDING) { return; }
    var rid = getLookupId(r[R.ADVANCE_REQUEST]);
    if (!rid) { return; }
    pendingByReq[String(rid)] = (pendingByReq[String(rid)] || 0) + (Number(r[R.RETURN_AMOUNT]) || 0);
  });
  var requestsById = {};
  state.allRecords.forEach(function (r) { requestsById[String(r.ID)] = r; });

  var matched = advances.map(function (a) {
    return { rec: a, iso: fromCreatorDate(a[AD.ADVANCE_DATE]) };
  }).filter(function (x) { return exportMatchesDate(x.iso); });
  matched.sort(function (x, y) { return x.iso < y.iso ? -1 : (x.iso > y.iso ? 1 : 0); });

  var bankCols = [
    { key: "Bank_Name", title: "שם הבנק", w: 14 },
    { key: "Branch_Number", title: "מספר סניף", w: 11 },
    { key: "Bank_Account_Number", title: "מספר חשבון", w: 14 }
  ].filter(function (col) {
    return matched.some(function (x) { return String(relatedValue(x.rec, AD.EMPLOYEE, col.key) || "") !== ""; });
  });

  var headers = ["מזהה מקדמה", "מספר עובד", "שם עובד", "סכום מקדמה", "תאריך אישור מקדמה", "סטטוס",
    "שיטת תשלום", "מספר צ'ק", "מזהה בקשה", "תשלומים", "יתרה לקיזוז"].concat(bankCols.map(function (c) { return c.title; }));
  var widths = [21, 11, 22, 12, 16, 10, 13, 11, 21, 9, 12].concat(bankCols.map(function (c) { return c.w; }));

  var rows = matched.map(function (x) {
    var a = x.rec;
    var emp = splitEmployeeDisplay(getLookupDisplay(a[AD.EMPLOYEE]));
    var tag = relatedValue(a, AD.EMPLOYEE, "Employee_Tag_Finance") || emp.tag;
    var reqId = getLookupId(a[AD.ADVANCE_REQUEST]);
    var req = reqId ? requestsById[String(reqId)] : null;
    var method = req ? (req[F.PAYMENT_METHOD] || "") : "";
    if (!method) {
      var flag = relatedValue(a, AD.EMPLOYEE, EMP_CHECK_INSTEAD_OF_TRANSFER);
      if (flag !== "") {
        method = (flag === true || String(flag).toLowerCase() === "true" || flag === "כן") ? PAYMENT_METHOD.CHECK : PAYMENT_METHOD.TRANSFER;
      }
    }
    var count = req ? req[F.RETURN_COUNT] : relatedValue(a, AD.ADVANCE_REQUEST, "Return_Count");
    var row = [
      textCell(a.ID), textCell(tag), textCell(emp.name), numCell(a[AD.ADVANCE_AMOUNT]),
      excelDateFromIso(x.iso), textCell(a[AD.STATUS]), textCell(method), textCell(a[AD_CHECK_NUMBER]),
      textCell(reqId || ""), (count === "" || count == null) ? textCell("") : { t: "n", v: Number(count) || 0 },
      numCell(reqId ? (pendingByReq[String(reqId)] || 0) : 0)
    ];
    bankCols.forEach(function (c) { row.push(textCell(relatedValue(a, AD.EMPLOYEE, c.key))); });
    return row;
  });
  return { headers: headers, rows: rows, widths: widths, totalCol: [3, 10] };
}

function buildReturnsRows(returns) {
  var matched = returns.filter(function (r) {
    return exportMatchesYm(Number(r[R.YEAR]), Number(r[R.MONTH_NUMBER]));
  });
  matched.sort(function (x, y) {
    var kx = Number(x[R.YEAR]) * 100 + Number(x[R.MONTH_NUMBER]);
    var ky = Number(y[R.YEAR]) * 100 + Number(y[R.MONTH_NUMBER]);
    if (kx !== ky) { return kx - ky; }
    return getLookupDisplay(x[R.EMPLOYEE]).localeCompare(getLookupDisplay(y[R.EMPLOYEE]), "he");
  });
  var headers = ["מזהה קיזוז", "מספר עובד", "שם עובד", "חודש קיזוז", "מועד קיזוז", "סכום לקיזוז", "סטטוס", "מזהה בקשה"];
  var widths = [21, 11, 22, 11, 12, 12, 13, 21];
  var rows = matched.map(function (r) {
    var y = Number(r[R.YEAR]), m = Number(r[R.MONTH_NUMBER]);
    var due = returnDeductionDate(y, m);
    var emp = splitEmployeeDisplay(getLookupDisplay(r[R.EMPLOYEE]));
    return [
      textCell(r.ID), textCell(emp.tag), textCell(emp.name), textCell(pad2(m) + "/" + y),
      excelDateCell(due.y, due.m, due.d), numCell(r[R.RETURN_AMOUNT]), textCell(r[R.STATUS]),
      textCell(getLookupId(r[R.ADVANCE_REQUEST]) || "")
    ];
  });
  return { headers: headers, rows: rows, widths: widths, totalCol: 5 };
}

function runExport() {
  if (exportState.running) { return; }
  var err = validateExport();
  if (err) { setExportError(err); return; }
  if (typeof XLSX === "undefined") { setExportError("ספריית האקסל לא נטענה - יש להעלות מחדש את קובץ הווידג'ט"); return; }
  setExportError("");
  exportState.running = true;
  renderExportDialog();

  var advances = [], returns = [];
  var p = Promise.resolve();
  if (exportState.what.advances) {
    p = p.then(function () {
      return apiReadAll("advances").then(function (res) { advances = decodeList(res.rows, decodeAdvance, res.employees); });
    });
  }
  if (exportState.what.returns || exportState.what.advances) { // 24/11: גם למקדמות - לחישוב היתרה
    p = p.then(function () {
      return apiReadAll("returns").then(function (res) { returns = decodeList(res.rows, decodeReturn, res.employees); });
    });
  }
  p.then(function () {
    var req = exportState.what.requests ? buildRequestsRows() : null;
    var adv = exportState.what.advances ? buildAdvancesRows(limitToVisibleRequests(advances, AD.ADVANCE_REQUEST), returns) : null;
    var ret = exportState.what.returns ? buildReturnsRows(limitToVisibleRequests(returns, R.ADVANCE_REQUEST)) : null;
    var reqCount = req ? req.rows.length : 0;
    var filterText = activeFilterLabels().join(" · ");
    var advCount = adv ? adv.rows.length : 0;
    var retCount = ret ? ret.rows.length : 0;
    console.info("[ייצוא] נשלפו", advances.length, "מקדמות ו-", returns.length, "קיזוזים; בטווח:", advCount, "/", retCount);
    if (!reqCount && !advCount && !retCount) {
      throw new Error(filterText ? "לא נמצאו רשומות לפי הסינון בטבלה והטווח שנבחר" : "לא נמצאו רשומות בטווח שנבחר");
    }

    var wb = XLSX.utils.book_new();
    if (req) { XLSX.utils.book_append_sheet(wb, buildSheet(req.headers, req.rows, req.totalCol, req.widths), "בקשות"); }
    if (adv) { XLSX.utils.book_append_sheet(wb, buildSheet(adv.headers, adv.rows, adv.totalCol, adv.widths), "מקדמות"); }
    if (ret) { XLSX.utils.book_append_sheet(wb, buildSheet(ret.headers, ret.rows, ret.totalCol, ret.widths), "קיזוזים"); }
    var info = XLSX.utils.aoa_to_sheet([
      ["סינון בטבלה", filterText || "ללא"],
      ["בקשות", req ? (reqCount + " (השורות שבטבלה, בלי תלות בטווח)") : "לא נכלל"],
      ["טווח", exportRangeLabel()],
      ["סוג טווח", exportState.mode === "dates" ? "תאריכים ספציפיים" : "שנים וחודשים"],
      ["מקדמות", adv ? (advCount + " (לפי תאריך אישור מקדמה)") : "לא נכלל"],
      ["קיזוזים", ret ? (retCount + " (לפי חודש הקיזוז; מועד קיזוז = 9 לחודש העוקב)") : "לא נכלל"],
      ["יתרה לקיזוז", "סכום הקיזוזים \"ממתין לקיזוז\" של כל בקשה, נכון ליום ההפקה (לא רק בטווח)"],
      ["הופק", isoToDisplayDate(todayIso()) + " " + new Date().toTimeString().slice(0, 5)]
    ]);
    info["!cols"] = [{ wch: 12 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, info, "פרטי ייצוא");
    wb.Workbook = { Views: [{ RTL: true }] };

    var parts = [];
    if (req) { parts.push("בקשות"); }
    if (adv) { parts.push("מקדמות"); }
    if (ret) { parts.push("קיזוזים"); }
    var fileName = parts.join(" ") + " " + todayIso() + ".xlsx";
    XLSX.writeFile(wb, fileName, { compression: true });

    exportState.running = false;
    closeExportDialog();
    var msgParts = [];
    if (req) { msgParts.push(reqCount + " בקשות"); }
    if (adv) { msgParts.push(advCount + " מקדמות"); }
    if (ret) { msgParts.push(retCount + " קיזוזים"); }
    toast("הקובץ הורד: " + msgParts.join(", "), "success");
  }).catch(function (e) {
    exportState.running = false;
    renderExportDialog();
    setExportError((e && e.message) ? e.message : ("שגיאה בייצוא: " + errMsg(e)));
  });
}

/* ============================================================
   24/11: כמה בקשות מקדמה במקביל - צד משאבי אנוש בלבד (הכפתור מוסתר בכספים)
   מסך אחד עם טבלה: כל שורה = בקשה נפרדת לעובד אחד. בבחירת עובד בשורה נמלאים
   אוטומטית (כמו בטופס הבודד): ימי חופש צבורים ושיטת תשלום מכרטיס העובד,
   שעות משולמות החודש ומקדמות פתוחות (Custom APIs), ותעריפים גלובליים.
   "שמירת הבקשות" יוצרת את הרשומות אחת אחרי השנייה בסטטוס "לטיפול" - בדיוק
   כמו שמירה של בקשה חדשה בטופס הרגיל. שליחה לכספים וצירוף קובץ - מתוך כל
   בקשה בנפרד, אחרי השמירה. שורה שנשמרה ננעלת; שורה שנכשלה נשארת לתיקון
   ולשמירה חוזרת (לא נשמרת פעמיים).
   ============================================================ */
var BULK_INITIAL_ROWS = 3;
var bulk = {
  rows: [],
  seq: 0,
  saving: false,
  closeArmed: false,
  activeRowKey: null,
  searchTimer: null,
  searchSeq: 0,
  activeIndex: -1
};

function bulkInit() {
  document.getElementById("btn-bulk-new").addEventListener("click", openBulkDialog);
  document.getElementById("bulk-close").addEventListener("click", closeBulkDialog);
  document.getElementById("bulk-cancel").addEventListener("click", closeBulkDialog);
  document.getElementById("bulk-add-row").addEventListener("click", function () {
    var row = bulkNewRow();
    bulk.rows.push(row);
    bulkRender();
    var input = document.querySelector('#bulk-tbody tr[data-key="' + row.key + '"] .bulk-emp');
    if (input) { input.focus(); }
  });
  document.getElementById("bulk-apply-defaults").addEventListener("click", bulkApplyDefaults);
  document.getElementById("bulk-save").addEventListener("click", bulkSave);

  var tbody = document.getElementById("bulk-tbody");
  tbody.addEventListener("input", bulkOnInput);
  tbody.addEventListener("change", bulkOnInput);
  tbody.addEventListener("focusin", function (evt) {
    if (evt.target.classList.contains("bulk-emp")) { bulkStartSearch(evt.target); }
  });
  tbody.addEventListener("focusout", function (evt) {
    if (evt.target.classList.contains("bulk-emp")) {
      setTimeout(function () {
        bulkHideDropdown();
        var row = bulkRowByKey(evt.target.getAttribute("data-key"));
        if (row && !row.employeeId) { evt.target.value = row.employeeName || ""; }
      }, 150);
    }
  });
  tbody.addEventListener("keydown", bulkOnKeydown);
  tbody.addEventListener("click", function (evt) {
    var del = evt.target.closest(".bulk-del");
    if (!del) { return; }
    var key = del.getAttribute("data-key");
    bulk.rows = bulk.rows.filter(function (r) { return r.key !== key; });
    if (!bulk.rows.length) { bulk.rows.push(bulkNewRow()); }
    bulkRender();
  });
  document.querySelector("#bulk-overlay .modal-body").addEventListener("scroll", bulkHideDropdown);
  document.querySelector("#bulk-overlay .bulk-table-wrap").addEventListener("scroll", bulkHideDropdown);
}

function isBulkOpen() {
  return document.getElementById("bulk-overlay").style.display !== "none";
}

function openBulkDialog() {
  if (!isHrSide()) { return; }
  bulk.rows = [];
  bulk.closeArmed = false;
  for (var i = 0; i < BULK_INITIAL_ROWS; i++) { bulk.rows.push(null); }
  document.getElementById("bulk-date").value = todayIso();
  document.getElementById("bulk-def-count").value = 1;
  document.getElementById("bulk-def-desc").value = "";
  document.getElementById("bulk-send-now").checked = false;
  populateFirstReturnMonthOptions(document.getElementById("bulk-def-first"), "");
  bulk.rows = bulk.rows.map(function () { return bulkNewRow(); });
  bulkSetBanner("", "");
  bulkRender();
  document.getElementById("bulk-overlay").style.display = "flex";
  // התעריפים הגלובליים נטענים בעליית הווידג'ט; אם נכשלו - ניסיון נוסף כאן
  if (!state.advanceRates.hourRate && !state.advanceRates.offDayValue) { loadAdvanceRates(); }
}

function closeBulkDialog() {
  if (bulk.saving) { return; }
  var pending = bulk.rows.filter(function (r) { return r.status !== "saved" && !bulkRowIsEmpty(r); }).length;
  if (pending && !bulk.closeArmed) {
    bulk.closeArmed = true;
    bulkSetBanner("יש " + pending + " שורות שלא נשמרו. לחיצה נוספת על \"סגירה\" תסגור בלי לשמור אותן.", "pending");
    return;
  }
  bulkHideDropdown();
  document.getElementById("bulk-overlay").style.display = "none";
}

function bulkNewRow() {
  bulk.seq++;
  return {
    key: "r" + bulk.seq,
    employeeId: null,
    employeeName: "",
    amount: "",
    returnCount: String(document.getElementById("bulk-def-count").value || 1),
    firstReturn: document.getElementById("bulk-def-first").value || "",
    description: document.getElementById("bulk-def-desc").value || "",
    offDays: "",
    paidHours: "",
    openAdvance: null,
    offDayValue: 0,
    hourRate: 0,
    method: "",
    methodKnown: true,
    loading: 0,
    status: "new",   // new | saving | saved | error
    message: "",
    savedId: null
  };
}

function bulkRowByKey(key) {
  for (var i = 0; i < bulk.rows.length; i++) { if (bulk.rows[i].key === key) { return bulk.rows[i]; } }
  return null;
}

function bulkRowIsEmpty(r) {
  return !r.employeeId && String(r.amount).trim() === "";
}

function bulkApplyDefaults() {
  var cnt = String(document.getElementById("bulk-def-count").value || 1);
  var first = document.getElementById("bulk-def-first").value || "";
  var desc = document.getElementById("bulk-def-desc").value || "";
  bulk.rows.forEach(function (r) {
    if (r.status === "saved") { return; }
    r.returnCount = cnt;
    r.firstReturn = first;
    r.description = desc;
  });
  bulkRender();
}

function bulkSetBanner(text, tone) {
  var el = document.getElementById("bulk-banner");
  el.textContent = text || "";
  el.className = "banner " + (tone || "");
  el.style.display = text ? "block" : "none";
}

function bulkAvailable(r) {
  return round2((Number(r.offDays) || 0) * (Number(r.offDayValue) || 0) +
    (Number(r.paidHours) || 0) * (Number(r.hourRate) || 0) -
    (Number(r.openAdvance) || 0));
}

// HTML של שורה אחת. ערכים עוברים escape; הסלקט של חודש הקיזוז נבנה אחרי הרינדור.
function bulkRowHtml(r, idx) {
  var locked = r.status === "saved" || r.status === "saving" || bulk.saving;
  var dis = locked ? " disabled" : "";
  var ready = r.employeeId && !r.loading;
  var avail = ready ? bulkAvailable(r) : null;
  var over = ready && Number(r.amount) > 0 && Number(r.amount) > avail;
  var stateHtml;
  if (r.status === "saved") {
    stateHtml = "<span class=\"bulk-state ok\">נשמרה · מזהה " + escapeHtml(r.savedId || "") + "</span>";
  } else if (r.status === "saving") {
    stateHtml = "<span class=\"bulk-state\">שומר...</span>";
  } else if (r.status === "error") {
    stateHtml = "<span class=\"bulk-state err\">" + escapeHtml(r.message) + "</span>";
  } else if (r.loading) {
    stateHtml = "<span class=\"bulk-state bulk-muted\">טוען נתוני עובד...</span>";
  } else if (over) {
    stateHtml = "<span class=\"bulk-state warn\">הסכום גבוה מהסכום האפשרי</span>";
  } else {
    stateHtml = "";
  }
  var pmText = !r.employeeId ? "<span class=\"bulk-muted\">—</span>"
    : (r.method ? escapeHtml(r.method) : "<span class=\"bulk-state err\" title=\"השדה צק במקום העברה לא נקרא מכרטיס העובד\">לא ידוע</span>");
  return "<tr data-key=\"" + r.key + "\" class=\"" + (r.status === "saved" ? "is-saved" : (r.status === "error" ? "is-error" : "")) + "\">" +
    "<td class=\"c-num\">" + (idx + 1) + "</td>" +
    "<td class=\"c-emp\"><input type=\"text\" class=\"bulk-in bulk-emp\" data-key=\"" + r.key + "\" data-f=\"employee\" placeholder=\"חיפוש עובד...\" autocomplete=\"off\" value=\"" + escapeHtml(r.employeeName) + "\"" + dis + "></td>" +
    "<td class=\"c-amt\"><input type=\"number\" class=\"bulk-in\" data-key=\"" + r.key + "\" data-f=\"amount\" min=\"0\" step=\"0.01\" inputmode=\"decimal\" value=\"" + escapeHtml(r.amount) + "\"" + dis + "></td>" +
    "<td class=\"c-cnt\"><input type=\"number\" class=\"bulk-in\" data-key=\"" + r.key + "\" data-f=\"returnCount\" min=\"1\" step=\"1\" value=\"" + escapeHtml(r.returnCount) + "\"" + dis + "></td>" +
    "<td class=\"c-first\"><select class=\"bulk-in bulk-first\" data-key=\"" + r.key + "\" data-f=\"firstReturn\"" + dis + "></select></td>" +
    "<td class=\"c-desc\"><input type=\"text\" class=\"bulk-in\" data-key=\"" + r.key + "\" data-f=\"description\" value=\"" + escapeHtml(r.description) + "\"" + dis + "></td>" +
    "<td class=\"c-off\"><input type=\"number\" class=\"bulk-in\" data-key=\"" + r.key + "\" data-f=\"offDays\" min=\"0\" step=\"0.01\" inputmode=\"decimal\" value=\"" + escapeHtml(r.offDays) + "\"" + dis + "></td>" +
    "<td class=\"c-hrs\"><input type=\"number\" class=\"bulk-in\" data-key=\"" + r.key + "\" data-f=\"paidHours\" min=\"0\" step=\"0.01\" inputmode=\"decimal\" value=\"" + escapeHtml(r.paidHours) + "\"" + dis + "></td>" +
    "<td class=\"c-pm\">" + pmText + "</td>" +
    "<td class=\"c-avail\"><span class=\"bulk-avail" + (over ? " over" : "") + "\" data-avail=\"" + r.key + "\">" + (ready ? num2Or(avail) : "<span class=\"bulk-muted\">—</span>") + "</span></td>" +
    "<td class=\"c-state\" data-state=\"" + r.key + "\">" + stateHtml + "</td>" +
    "<td class=\"c-del\"><button type=\"button\" class=\"bulk-del\" data-key=\"" + r.key + "\" aria-label=\"מחיקת שורה\"" + (locked ? " disabled" : "") + ">" +
    "<svg width=\"16\" height=\"16\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" aria-hidden=\"true\"><line x1=\"6\" y1=\"6\" x2=\"18\" y2=\"18\"/><line x1=\"18\" y1=\"6\" x2=\"6\" y2=\"18\"/></svg></button></td>" +
    "</tr>";
}

function bulkRender() {
  var tbody = document.getElementById("bulk-tbody");
  tbody.innerHTML = bulk.rows.map(bulkRowHtml).join("");
  bulk.rows.forEach(function (r) {
    var sel = tbody.querySelector('select.bulk-first[data-key="' + r.key + '"]');
    if (sel) { populateFirstReturnMonthOptions(sel, r.firstReturn); }
  });
  bulkUpdateFooter();
}

// עדכון שורה אחת במקום (בלי לאבד פוקוס בשורות אחרות)
function bulkRenderRow(r) {
  var tr = document.querySelector('#bulk-tbody tr[data-key="' + r.key + '"]');
  if (!tr) { return; }
  var idx = bulk.rows.indexOf(r);
  var focusedField = document.activeElement && tr.contains(document.activeElement)
    ? document.activeElement.getAttribute("data-f") : null;
  var tmp = document.createElement("tbody");
  tmp.innerHTML = bulkRowHtml(r, idx);
  var fresh = tmp.firstChild;
  tr.parentNode.replaceChild(fresh, tr);
  var sel = fresh.querySelector("select.bulk-first");
  if (sel) { populateFirstReturnMonthOptions(sel, r.firstReturn); }
  if (focusedField) {
    var el = fresh.querySelector('[data-f="' + focusedField + '"]');
    if (el && !el.disabled) { el.focus(); }
  }
  bulkUpdateFooter();
}

// עדכון התאים המחושבים בלבד (סכום אפשרי + מצב) - בזמן הקלדה
function bulkRefreshComputed(r) {
  var ready = r.employeeId && !r.loading;
  var avail = ready ? bulkAvailable(r) : null;
  var over = ready && Number(r.amount) > 0 && Number(r.amount) > avail;
  var a = document.querySelector('[data-avail="' + r.key + '"]');
  if (a) {
    a.className = "bulk-avail" + (over ? " over" : "");
    a.innerHTML = ready ? num2Or(avail) : "<span class=\"bulk-muted\">—</span>";
  }
  var st = document.querySelector('[data-state="' + r.key + '"]');
  if (st && r.status !== "saved" && r.status !== "saving" && r.status !== "error" && !r.loading) {
    st.innerHTML = over ? "<span class=\"bulk-state warn\">הסכום גבוה מהסכום האפשרי</span>" : "";
  }
  bulkUpdateFooter();
}

function bulkUpdateFooter() {
  var filled = bulk.rows.filter(function (r) { return !bulkRowIsEmpty(r); });
  var saved = bulk.rows.filter(function (r) { return r.status === "saved"; });
  var toSave = filled.filter(function (r) { return r.status !== "saved"; });
  var sum = 0;
  toSave.forEach(function (r) { sum += Number(r.amount) || 0; });
  var txt = toSave.length + " בקשות לשמירה · סה\"כ " + num2Or(sum) + " ₪";
  if (saved.length) { txt += " · " + saved.length + " נשמרו"; }
  document.getElementById("bulk-count").textContent = txt;
  var btn = document.getElementById("bulk-save");
  btn.disabled = bulk.saving || !toSave.length;
  btn.textContent = bulk.saving ? "שומר..." : (toSave.length ? "שמירת " + toSave.length + " בקשות" : "שמירת הבקשות");
  document.getElementById("bulk-cancel").disabled = bulk.saving;
  document.getElementById("bulk-add-row").disabled = bulk.saving;
  document.getElementById("bulk-apply-defaults").disabled = bulk.saving;
}

function bulkOnInput(evt) {
  var el = evt.target;
  var key = el.getAttribute("data-key");
  var f = el.getAttribute("data-f");
  var r = bulkRowByKey(key);
  if (!r || !f) { return; }
  bulk.closeArmed = false;
  if (f === "employee") {
    if (evt.type !== "input") { return; }
    r.employeeId = null;
    r.employeeName = el.value;
    r.method = "";
    r.offDays = "";
    r.paidHours = "";
    r.openAdvance = null;
    bulkScheduleSearch(el);
    bulkRefreshComputed(r);
    return;
  }
  r[f] = el.value;
  el.classList.remove("invalid");
  if (r.status === "error") { r.status = "new"; r.message = ""; }
  bulkRefreshComputed(r);
}

/* ---------- חיפוש עובד בשורה (תפריט צף אחד לכל הטבלה) ---------- */
function bulkStartSearch(input) {
  bulk.activeRowKey = input.getAttribute("data-key");
  var row = bulkRowByKey(bulk.activeRowKey);
  if (row && row.employeeId) { return; } // כבר נבחר - לא פותחים תפריט על פוקוס בלבד
  bulkScheduleSearch(input);
}

function bulkPositionDropdown(input) {
  var dd = document.getElementById("bulk-emp-dropdown");
  var rect = input.getBoundingClientRect();
  dd.style.width = Math.max(rect.width, 260) + "px";
  dd.style.left = Math.max(8, rect.right - Math.max(rect.width, 260)) + "px";
  var below = window.innerHeight - rect.bottom;
  if (below < 260 && rect.top > below) {
    dd.style.top = "";
    dd.style.bottom = (window.innerHeight - rect.top + 4) + "px";
  } else {
    dd.style.bottom = "";
    dd.style.top = (rect.bottom + 4) + "px";
  }
}

function bulkDropdownMessage(input, text) {
  var dd = document.getElementById("bulk-emp-dropdown");
  dd.innerHTML = "<div class=\"autocomplete-empty\">" + escapeHtml(text) + "</div>";
  bulk.activeIndex = -1;
  bulkPositionDropdown(input);
  dd.style.display = "block";
}

function bulkHideDropdown() {
  document.getElementById("bulk-emp-dropdown").style.display = "none";
  bulk.activeIndex = -1;
}

function bulkScheduleSearch(input) {
  clearTimeout(bulk.searchTimer);
  bulk.activeRowKey = input.getAttribute("data-key");
  var q = input.value.trim();
  if (q.length < EMPLOYEE_SEARCH_MIN_CHARS) {
    bulk.searchSeq++;
    bulkDropdownMessage(input, "הקלד לפחות " + EMPLOYEE_SEARCH_MIN_CHARS + " תווים לחיפוש עובד");
    return;
  }
  bulkDropdownMessage(input, "מחפש...");
  bulk.searchTimer = setTimeout(function () { bulkRunSearch(input, q); }, 300);
}

function bulkRunSearch(input, q) {
  var seq = ++bulk.searchSeq;
  ZOHO.CREATOR.DATA.getRecords({
    app_name: HR_APP,
    report_name: HR_EMPLOYEES_REPORT,
    criteria: buildEmployeeSearchCriteria(q),
    max_records: 200,
    field_config: "all"
  }).then(function (response) {
    if (seq !== bulk.searchSeq) { return; }
    var results = (response && response.code === 3000) ? (response.data || []) : [];
    if (response && response.code !== 3000 && response.code !== 3001) { throw response; }
    results.forEach(function (rec) {
      var name = formatEmployeeName(rec);
      state.employeesById[rec.ID] = name;
      state.employeesByName[name] = rec.ID;
      state.employeesData[rec.ID] = rec;
    });
    bulkRenderResults(input, results, q);
  }).catch(function (err) {
    if (seq !== bulk.searchSeq) { return; }
    if (isNoRecordsError(err)) { bulkRenderResults(input, [], q); return; }
    console.warn("[כמה בקשות] חיפוש עובדים נכשל עבור \"" + q + "\":", err);
    bulkDropdownMessage(input, "שגיאה בחיפוש עובדים");
  });
}

function bulkRenderResults(input, records, q) {
  if (document.activeElement !== input) { return; }
  var dd = document.getElementById("bulk-emp-dropdown");
  dd.innerHTML = "";
  bulk.activeIndex = -1;
  if (!records.length) {
    dd.innerHTML = "<div class=\"autocomplete-empty\">לא נמצאו עובדים תואמים</div>";
  } else {
    records.slice(0, EMPLOYEE_SEARCH_DISPLAY_CAP).forEach(function (rec) {
      var name = formatEmployeeName(rec);
      var item = document.createElement("div");
      item.className = "autocomplete-item";
      item.textContent = name;
      item.setAttribute("data-id", rec.ID);
      item.addEventListener("mousedown", function (evt) {
        evt.preventDefault();
        bulkPickEmployee(input.getAttribute("data-key"), rec.ID, name);
      });
      dd.appendChild(item);
    });
    if (records.length > EMPLOYEE_SEARCH_DISPLAY_CAP) {
      var more = document.createElement("div");
      more.className = "autocomplete-empty";
      more.textContent = "יש עוד תוצאות (" + records.length + ") - הקלד תווים נוספים לצמצום";
      dd.appendChild(more);
    }
  }
  bulkPositionDropdown(input);
  dd.style.display = "block";
}

function bulkOnKeydown(evt) {
  var input = evt.target;
  if (!input.classList.contains("bulk-emp")) { return; }
  var dd = document.getElementById("bulk-emp-dropdown");
  if (evt.key === "Escape") { evt.stopPropagation(); bulkHideDropdown(); return; }
  if (dd.style.display === "none") { return; }
  var items = dd.querySelectorAll(".autocomplete-item");
  if (!items.length) { return; }
  if (evt.key === "ArrowDown" || evt.key === "ArrowUp") {
    evt.preventDefault();
    bulk.activeIndex = evt.key === "ArrowDown"
      ? Math.min(bulk.activeIndex + 1, items.length - 1)
      : Math.max(bulk.activeIndex - 1, 0);
    items.forEach(function (it, i) { it.classList.toggle("active", i === bulk.activeIndex); });
    items[bulk.activeIndex].scrollIntoView({ block: "nearest" });
  } else if (evt.key === "Enter" && bulk.activeIndex >= 0) {
    evt.preventDefault();
    var picked = items[bulk.activeIndex];
    bulkPickEmployee(input.getAttribute("data-key"), picked.getAttribute("data-id"), picked.textContent);
  }
}

// בחירת עובד בשורה: נתונים מכרטיס העובד מיד, ושני ה-Custom APIs ברקע
function bulkPickEmployee(key, empId, name) {
  var r = bulkRowByKey(key);
  if (!r) { return; }
  bulkHideDropdown();
  var dup = bulk.rows.filter(function (o) { return o !== r && String(o.employeeId) === String(empId); })[0];
  r.employeeId = empId;
  r.employeeName = name;
  r.offDayValue = state.advanceRates.offDayValue || 0;
  r.hourRate = state.advanceRates.hourRate || 0;
  var empRec = state.employeesData[empId];
  var acc = empRec ? Number(empRec.Acc_Vecation_Days) : NaN;
  r.offDays = isNaN(acc) ? "0" : num2Input(acc);
  r.method = paymentMethodFromEmployee(empRec) || "";
  r.openAdvance = null;
  r.paidHours = "";
  r.loading = 2;
  r.status = "new";
  r.message = "";
  if (dup) {
    r.status = "error";
    r.message = "העובד כבר מופיע בשורה " + (bulk.rows.indexOf(dup) + 1);
  }
  bulkRenderRow(r);
  var amountInput = document.querySelector('#bulk-tbody tr[data-key="' + key + '"] [data-f="amount"]');
  if (amountInput) { amountInput.focus(); }

  bulkFetchOpenAdvance(empId).then(function (v) {
    if (String(r.employeeId) !== String(empId)) { return; }
    r.openAdvance = v;
    r.loading--;
    bulkRenderRow(r);
  });
  bulkFetchPaidHours(empId).then(function (h) {
    if (String(r.employeeId) !== String(empId)) { return; }
    if (String(r.paidHours).trim() === "") { r.paidHours = num2Input(h); }
    r.loading--;
    bulkRenderRow(r);
  });
}

// גרסאות "טהורות" של fetchOpenAdvanceValue/fetchTotalPaidHours - מחזירות ערך
// ולא נוגעות בטופס הבודד או ב-state
function bulkFetchOpenAdvance(empId) {
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: OPEN_ADVANCES_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    payload: { empID: String(empId) },
    public_key: OPEN_ADVANCES_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    return round2(Number(result && result.totalValue) || 0);
  }).catch(function (err) {
    console.warn("[כמה בקשות] מקדמות פתוחות נכשלו עבור עובד #" + empId + ":", err);
    return 0;
  });
}

function bulkFetchPaidHours(empId) {
  var today = new Date();
  return ZOHO.CREATOR.DATA.invokeCustomApi({
    api_name: ATTENDANCE_HOURS_CUSTOM_API.name,
    http_method: "POST",
    content_type: "application/json",
    payload: { monthNumber: today.getMonth() + 1, year: today.getFullYear(), empID: String(empId) },
    public_key: ATTENDANCE_HOURS_CUSTOM_API.publicKey
  }).then(function (response) {
    var result = (response && response.result) || response;
    return round2(Number(result && result.workingHours) || 0);
  }).catch(function (err) {
    console.warn("[כמה בקשות] שעות משולמות נכשלו עבור עובד #" + empId + ":", err);
    return 0;
  });
}

/* ---------- בדיקה ושמירה ---------- */
// מחזיר הודעת שגיאה לשורה, או null. מסמן את השדה הבעייתי.
function bulkValidateRow(r, seenEmp) {
  var tr = document.querySelector('#bulk-tbody tr[data-key="' + r.key + '"]');
  function mark(f) {
    var el = tr && tr.querySelector('[data-f="' + f + '"]');
    if (el) { el.classList.add("invalid"); }
  }
  if (!r.employeeId) { mark("employee"); return "יש לבחור עובד מהרשימה"; }
  if (seenEmp[String(r.employeeId)]) { mark("employee"); return "העובד כבר מופיע בשורה " + seenEmp[String(r.employeeId)]; }
  if (r.loading) { return "נתוני העובד עדיין נטענים"; }
  if (!(Number(r.amount) > 0)) { mark("amount"); return "יש להזין סכום בקשה"; }
  var cnt = parseInt(r.returnCount, 10);
  if (!cnt || cnt < 1) { mark("returnCount"); return "מספר תשלומים חייב להיות 1 ומעלה"; }
  if (String(r.offDays).trim() === "" || isNaN(Number(r.offDays)) || Number(r.offDays) < 0) { mark("offDays"); return "יש להזין ימי חופש צבורים"; }
  if (String(r.paidHours).trim() === "" || isNaN(Number(r.paidHours)) || Number(r.paidHours) < 0) { mark("paidHours"); return "יש להזין שעות משולמות"; }
  return null;
}

function bulkBuildPayload(r, requestDateIso) {
  // 24/11: נשלח ל-Custom API (action=create). send=true -> נוצרת ישר "ממתין לאישור"
  return {
    send: document.getElementById("bulk-send-now").checked ? "true" : "false",
    f: {
      employeeId: String(r.employeeId),
      amount: String(round2(Number(r.amount))),
      date: requestDateIso,
      offDays: String(round2(Number(r.offDays))),
      paidHours: String(round2(Number(r.paidHours))),
      method: r.method || "",
      returnCount: String(parseInt(r.returnCount, 10)),
      firstReturn: r.firstReturn || "",
      description: r.description || "",
      amountApprove: String(round2(Number(r.amount))),
      decision: "",
      offDayValue: String(round2(Number(r.offDayValue) || 0)),
      hourRate: String(round2(Number(r.hourRate) || 0)),
      openValue: String(round2(Number(r.openAdvance) || 0))
    }
  };
}

function bulkSave() {
  if (bulk.saving) { return; }
  bulk.closeArmed = false;
  var dateIso = document.getElementById("bulk-date").value;
  if (!dateIso) { bulkSetBanner("יש לבחור תאריך בקשה", "error"); return; }

  // שורות שנשמרו נחשבות לבדיקת כפילות עובד, אבל לא נשמרות שוב
  var seenEmp = {};
  bulk.rows.forEach(function (r, i) {
    if (r.status === "saved" && r.employeeId) { seenEmp[String(r.employeeId)] = i + 1; }
  });
  var toSave = bulk.rows.filter(function (r) { return r.status !== "saved" && !bulkRowIsEmpty(r); });
  if (!toSave.length) { bulkSetBanner("אין שורות לשמירה", "error"); return; }

  bulkRender(); // מנקה סימוני שגיאה קודמים
  var errors = 0;
  toSave.forEach(function (r) {
    var msg = bulkValidateRow(r, seenEmp);
    if (r.employeeId && !seenEmp[String(r.employeeId)]) { seenEmp[String(r.employeeId)] = bulk.rows.indexOf(r) + 1; }
    if (msg) {
      errors++;
      r.status = "error";
      r.message = msg;
      var st = document.querySelector('[data-state="' + r.key + '"]');
      if (st) { st.innerHTML = "<span class=\"bulk-state err\">" + escapeHtml(msg) + "</span>"; }
      var tr = document.querySelector('#bulk-tbody tr[data-key="' + r.key + '"]');
      if (tr) { tr.className = "is-error"; }
    }
  });
  if (errors) {
    bulkSetBanner("יש " + errors + " שורות עם שגיאה - לא נשמר דבר. יש לתקן ולשמור שוב.", "error");
    return;
  }

  bulk.saving = true;
  bulkSetBanner("שומר " + toSave.length + " בקשות...", "pending");
  toSave.forEach(function (r) { r.status = "saving"; r.message = ""; });
  bulkRender();

  var ok = 0, failed = 0;
  toSave.reduce(function (chain, r) {
    return chain.then(function () {
      // 24/11: כל שורה = יצירה אחת דרך Custom API. send=true -> ישר "ממתין לאישור"
      return apiAct("create", bulkBuildPayload(r, dateIso)).then(function (res) {
        r.status = "saved";
        r.savedId = String(res.id || "");
        ok++;
      }).catch(function (e) {
        r.status = "error";
        r.message = "השמירה נכשלה: " + errMsg(e);
        failed++;
      }).then(function () {
        bulkSetBanner("שומר... " + (ok + failed) + " / " + toSave.length, "pending");
        bulkRenderRow(r);
      });
    });
  }, Promise.resolve()).then(function () {
    bulk.saving = false;
    bulkRender();
    if (failed) {
      bulkSetBanner("נשמרו " + ok + " מתוך " + toSave.length + ". השורות שנכשלו מסומנות - אפשר לתקן ולשמור שוב.", "error");
    } else {
      bulkSetBanner(document.getElementById("bulk-send-now").checked
        ? "נשמרו " + ok + " בקשות ונשלחו לכספים. צירוף קובץ - מתוך כל בקשה ברשימה."
        : "נשמרו " + ok + " בקשות בסטטוס \"לטיפול\". שליחה לכספים וצירוף קובץ - מתוך כל בקשה ברשימה.", "success");
    }
    if (ok) { loadAllRecords(); }
  });
}

// 24/11: עזרי מספרים מהווידג'ט של HR (בשימוש בטבלת "כמה בקשות")
function num2Input(v) {
  if (v === undefined || v === null || v === "" || isNaN(Number(v))) { return ""; }
  return round2(v).toFixed(2);
}

function num2Or(v) {
  if (v === undefined || v === null || v === "" || isNaN(Number(v))) { return "-"; }
  return round2(v).toLocaleString("he-IL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/* ============================================================
   24/11: שכבת נתונים - Custom APIs של אפליקציית הכספים
   כל הקריאה והכתיבה של בקשות / מקדמות / קיזוזים עוברות כאן, משני הצדדים.
   לכל צד זוג Custom APIs משלו (קריאה + פעולה). ה-Deluge של כל זוג קובע את
   הצד בעצמו ("hr" / "finance") - הווידג'ט לא יכול להתחזות לצד השני, כי מפתח
   ה-HR מגיע רק לפונקציות של HR. השרת אוכף לפי צד וסטטוס (ראו AdvanceFlow.runAction).
   publicKey ריק = הקריאה רצה בהרשאת OAuth של המשתמש המחובר.
   מה שנשאר ישיר: עובדים (אפליקציית hr), תגובות (projectmanagement), ותעריפים /
   מקדמות פתוחות / שעות (Custom APIs קיימים).
   סדר העמודות בתשובות (tuples) - חייב להיות זהה ל-Deluge (AdvanceFlow.readData).
   עמודות חדשות מוסיפים רק בסוף.
   ============================================================ */
var ADV_API = {
  hr: {
    read: { name: "advancesReadHr", publicKey: "" },
    action: { name: "advancesActionHr", publicKey: "" }
  },
  finance: {
    read: { name: "advancesReadFinance", publicKey: "" },
    action: { name: "advancesActionFinance", publicKey: "" }
  }
};
var API_COLS = {
  // בקשה (Advance_Requests)
  req: ["id", "empId", "amount", "date", "offDays", "paidHours", "status", "amountApprove", "returnCount",
    "firstReturn", "description", "method", "openValue", "decision", "offDayValue", "hourRate", "file", "added", "available"],
  // קיזוז (Returns)
  ret: ["id", "reqId", "empId", "amount", "month", "year", "status"],
  // מקדמה (Advances)
  adv: ["id", "reqId", "empId", "amount", "date", "status", "checkNumber"],
  // עובד (מאפליקציית hr, דרך hr.API.getEmployeesInfoMap)
  emp: ["display", "tag", "bankName", "branch", "account", "checkInsteadOfTransfer"]
};
// הטופס לשמירת קובץ מ-HR (שלב ביניים - משאבי אנוש לא כותבים ישירות לכספים)
var HR_FILE_STAGING = {
  form: "Advance_File_Staging",
  report: "Advance_File_Staging_API",
  fileField: "File_field",
  requestField: "Finance_Request_ID"
};

function apiConf(kind) {
  return ADV_API[isHrSide() ? SIDE_HR : SIDE_FINANCE][kind];
}

function apiCall(kind, payloadObj) {
  var conf = apiConf(kind);
  var req = {
    api_name: conf.name,
    http_method: "POST",
    content_type: "application/json",
    payload: { data: JSON.stringify(payloadObj) }
  };
  if (conf.publicKey) { req.public_key = conf.publicKey; }
  console.info("[api] →", conf.name, payloadObj);
  return ZOHO.CREATOR.DATA.invokeCustomApi(req).then(function (resp) {
    var result = (resp && resp.result) || resp;
    if (typeof result === "string") {
      try { result = JSON.parse(result); } catch (e) { /* נשאר טקסט */ }
    }
    console.info("[api] ←", conf.name, result);
    if (!result || typeof result !== "object") { throw new Error("תשובה לא תקינה מהשרת (" + conf.name + ")"); }
    if (result.ok === false) { throw new Error(result.message || "הפעולה נדחתה בשרת"); }
    return result;
  });
}

function apiRead(part, params) {
  var p = params || {};
  p.part = part;
  return apiCall("read", p);
}

// קריאה של רשימה בדפים (השרת מחזיר more=true כשיש עוד) - מאחד שורות ועובדים
function apiReadAll(part, params) {
  var rows = [];
  var emps = {};
  var adv = {}; // 03/12: requests - מזהה בקשה -> [תאריך מקדמה, מספר צק]
  function page(offset, n) {
    var p = {};
    Object.keys(params || {}).forEach(function (k) { p[k] = params[k]; });
    p.offset = String(offset);
    return apiRead(part, p).then(function (res) {
      rows = rows.concat(res.rows || []);
      var e = res.employees || {};
      Object.keys(e).forEach(function (k) { emps[k] = e[k]; });
      var a = res.adv || {};
      Object.keys(a).forEach(function (k) { adv[k] = a[k]; });
      if (res.more && n < 30) { return page(offset + (res.rows || []).length, n + 1); }
      return { rows: rows, employees: emps, adv: adv };
    });
  }
  return page(0, 1);
}

function apiAct(action, params) {
  var p = params || {};
  p.action = action;
  return apiCall("action", p);
}

// תאריך מכל פורמט סביר שהשרת מחזיר -> "dd/MM/yyyy" (הפורמט שכל שאר הקוד מצפה לו)
var MONTH_ABBR = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function normDate(raw) {
  if (raw === undefined || raw === null) { return ""; }
  var t = String(raw).trim();
  if (!t) { return ""; }
  var m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) { return pad2(m[3]) + "/" + pad2(m[2]) + "/" + m[1]; }
  m = t.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/);
  if (m) { return pad2(m[1]) + "/" + pad2(m[2]) + "/" + m[3]; }
  m = t.match(/^(\d{1,2})-([A-Za-z]{3})-(\d{4})/);
  if (m && MONTH_ABBR[m[2].toLowerCase()]) { return pad2(m[1]) + "/" + pad2(MONTH_ABBR[m[2].toLowerCase()]) + "/" + m[3]; }
  return "";
}

// תאריך-שעה -> "dd/MM/yyyy HH:mm:ss"
function normDateTime(raw) {
  if (raw === undefined || raw === null) { return ""; }
  var t = String(raw).trim();
  var d = normDate(t);
  var tm = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (!d) { return t; }
  return d + (tm ? " " + pad2(tm[1]) + ":" + tm[2] + ":" + (tm[3] || "00") : "");
}

function tupleToObj(cols, t) {
  var o = {};
  cols.forEach(function (c, i) { o[c] = (t && t[i] !== undefined && t[i] !== null) ? t[i] : ""; });
  return o;
}

function empInfo(emps, empId) {
  var t = emps && emps[String(empId)];
  return t ? tupleToObj(API_COLS.emp, t) : { display: String(empId || ""), tag: "", bankName: "", branch: "", account: "", checkInsteadOfTransfer: "" };
}

function lookupObj(id, display) {
  return id ? { ID: String(id), display_value: display || String(id), zc_display_value: display || String(id) } : "";
}

// 23/12: בבקשה פתוחה שיטת התשלום מוצגת לפי כרטיס העובד עכשיו, ולא לפי מה שנשמר
// ביצירה (הסימון בכרטיס יכול להשתנות אחר כך). הערך נכתב לבקשה בשמירה/שליחה/אישור.
// אושרה/נדחתה, או שהנתון לא הגיע - null (נשאר הערך השמור).
function openRequestMethod(status, checkFlag) {
  if (status === STATUS.APPROVED || status === STATUS.REJECTED) { return null; }
  if (checkFlag === "" || checkFlag === undefined || checkFlag === null) { return null; }
  return String(checkFlag).toLowerCase() === "true" ? PAYMENT_METHOD.CHECK : PAYMENT_METHOD.TRANSFER;
}

// tuple של בקשה -> אובייקט בצורה שבה getRecords החזיר את הרשומה (כך ששאר הקוד לא משתנה)
function decodeRequest(t, emps) {
  var o = tupleToObj(API_COLS.req, t);
  var e = empInfo(emps, o.empId);
  var rec = {};
  rec.ID = String(o.id);
  rec[F.EMPLOYEE] = lookupObj(o.empId, e.display);
  rec[F.REQUEST_AMOUNT] = o.amount;
  rec[F.REQUEST_DATE] = normDate(o.date);
  rec[F.OFF_DAYS_LISTED] = o.offDays;
  rec[F.TOTAL_PAID_HOURS] = o.paidHours;
  rec[F.STATUS] = o.status;
  rec[F.AMOUNT_TO_APPROVE] = o.amountApprove;
  rec[F.RETURN_COUNT] = o.returnCount;
  rec[F.FIRST_RETURN_DATE] = normDate(o.firstReturn);
  rec[F.DESCRIPTION] = o.description;
  rec[F.PAYMENT_METHOD] = openRequestMethod(o.status, e.checkInsteadOfTransfer) || o.method;
  rec[F.OPEN_ADVANCE_VALUE] = o.openValue;
  rec[F.DECISION_DESCRIPTION] = o.decision;
  rec[F.OFF_DAY_VALUE] = o.offDayValue;
  rec[F.HOUR_RATE] = o.hourRate;
  rec[F.FILE] = o.file;
  rec.Added_Time = normDateTime(o.added);
  rec[F.AVAILABLE_VALUE_ADVANCE] = o.available; // שדה נוסחה בכספים
  return rec;
}

function decodeReturn(t, emps) {
  var o = tupleToObj(API_COLS.ret, t);
  var e = empInfo(emps, o.empId);
  var rec = { ID: String(o.id) };
  rec[R.ADVANCE_REQUEST] = lookupObj(o.reqId, String(o.reqId));
  rec[R.EMPLOYEE] = lookupObj(o.empId, e.display);
  rec[R.RETURN_AMOUNT] = o.amount;
  rec[R.MONTH_NUMBER] = o.month;
  rec[R.YEAR] = o.year;
  rec[R.STATUS] = o.status;
  return rec;
}

function decodeAdvance(t, emps) {
  var o = tupleToObj(API_COLS.adv, t);
  var e = empInfo(emps, o.empId);
  var rec = { ID: String(o.id) };
  rec[AD.ADVANCE_REQUEST] = lookupObj(o.reqId, String(o.reqId));
  rec[AD.EMPLOYEE] = lookupObj(o.empId, e.display);
  rec[AD.ADVANCE_AMOUNT] = o.amount;
  rec[AD.ADVANCE_DATE] = normDate(o.date);
  rec[AD.STATUS] = o.status;
  rec[AD_CHECK_NUMBER] = o.checkNumber;
  // שדות העובד בצורה שבה הדוח All_Advances החזיר אותם (משמש את הייצוא לאקסל)
  rec["Employee.Employee_Tag_Finance"] = e.tag;
  rec["Employee.Bank_Name"] = e.bankName;
  rec["Employee.Branch_Number"] = e.branch;
  rec["Employee.Bank_Account_Number"] = e.account;
  rec["Employee." + EMP_CHECK_INSTEAD_OF_TRANSFER] = e.checkInsteadOfTransfer;
  return rec;
}

function decodeList(rows, decoder, emps) {
  return (rows || []).map(function (t) { return decoder(t, emps || {}); });
}

// השדות של הטופס, בשמות ניטרליים - מה שהשרת מקבל ב-f (ראו AdvanceFlow.writeFields)
function apiFields(data) {
  return {
    employeeId: data.employeeId ? String(data.employeeId) : "",
    amount: data.amount === "" || data.amount == null ? "" : String(Number(data.amount)),
    date: data.date || "",
    offDays: data.offDaysListed === "" || data.offDaysListed == null ? "" : String(Number(data.offDaysListed)),
    paidHours: data.paidHours === "" || data.paidHours == null ? "" : String(Number(data.paidHours)),
    method: data.paymentMethod || "",
    returnCount: data.returnCount ? String(parseInt(data.returnCount, 10)) : "",
    firstReturn: data.firstReturnDate || "",
    description: data.description || "",
    amountApprove: String(Number(data.amountToApprove || data.amount || 0)),
    decision: data.decisionDescription || "",
    offDayValue: String(Number(state.offDayValue) || 0),
    hourRate: String(Number(state.hourRate) || 0),
    openValue: String(Number(state.openAdvanceValue) || 0)
  };
}

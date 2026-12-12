# merhav-one-pager

יחידת למידה קצרה (One-pager) לעובדים ברשת המשרדים "מרחב": איך מגישים בקשת רכש מלאה כבר בפעם הראשונה. היחידה מחוברת ל-Moodle כחבילת SCORM 1.2. פותחה במסגרת הקורס "תכנות 3", מטלת אמצע. "מרחב" היא לקוח מדומה.

היחידה מחולקת לשני מסלולים לפי ותק – "חדש" ו"ותיק" – והלומד בוחר ביניהם בפתיח. ציון המעבר הוא 75.

יוצרות: תמר יחיאלי ושחר פריד.

## הפעלה

- **בתוך Moodle:** מעלים לרכיב SCORM קובץ ZIP של היחידה (ראו "חבילת SCORM" למטה). שם הלומד מוצג בפתיח, והתשובות, הציון והסטטוס מדווחים ל-Moodle.
- **מחוץ ל-LMS:** פותחים את `index.html` בדפדפן, ואין צורך בהתקנה. היחידה עובדת כרגיל, ובראש העמוד מופיעה הודעה שהתשובות וההתקדמות לא יישמרו. גרסה ב-GitHub Pages: https://shahar646.github.io/Merhav-middle-task/

## טכנולוגיות

- HTML, CSS ו-JavaScript (בלי ספריות נוספות מעבר ל-Bootstrap ול-pipwerks)
- Bootstrap 5.3.2 (RTL), מקבצים מקומיים: Grid, Navbar, Collapse, ScrollSpy, Progress, Forms (ולידציה), Alert ו-Spinner
- SCORM 1.2, דרך ספריית העזר pipwerks SCORM API Wrapper (Philip Hutchison, רישיון MIT)
- Google Fonts: Rubik (כותרות), Assistant (טקסט)
- SVG: איורים בתיקייה `images/`, ואייקונים כ-sprite בתחילת `index.html`

## קרדיטים וזכויות יוצרים

- Bootstrap v5.3.2 (`css/bootstrap.rtl.min.css`, `js/bootstrap.bundle.js`): רישיון MIT
- pipwerks SCORM API Wrapper (`js/SCORM_API_wrapper.js`): Philip Hutchison, רישיון MIT
- Google Fonts, Rubik ו-Assistant: רישיון SIL Open Font License
- ערכת העיצוב [Online Learning Website UI Kit](https://www.figma.com/community/file/1347574909378778608/online-learning-website-ui-kit) מאת Haliza Asyifa (Figma Community), ברישיון [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), ועובדה על ידינו
- האיורים `hero-form.svg`, `logo-mark.svg` ו-`finish-stamp.svg`: נוצרו בעזרת AI (Claude, Anthropic) ועובדו על ידינו
- האיורים `practice-start.svg` ו-`examples-intro.svg`, ואייקוני ה-sprite: נוצרו בעזרת AI (Claude Code)
- מסכי העיצוב בפיגמה (מטרה חזותית): נוצרו בעזרת AI (Claude) על בסיס הקיט

## מבנה הקבצים

| קובץ | תפקיד |
| --- | --- |
| `index.html` | כל מקטעי היחידה, וה-sprite של האייקונים |
| `imsmanifest.xml` | קובץ המניפסט של חבילת ה-SCORM: מזהה, גרסה (1.2) ורשימת הקבצים. חייב להיות בשורש |
| `css/bootstrap.rtl.min.css` | Bootstrap (מהתבנית, לא נוגעים) |
| `css/style.css` | העיצוב שלנו: משתני העיצוב (`:root`), חיבור Bootstrap למשתנים, רכיבים (`merhav-`) וכללים לכל מקטע |
| `js/bootstrap.bundle.js` | Bootstrap (מהתבנית, לא נוגעים) |
| `js/data.js` | הנתונים: שני המסלולים, השאלות והתשובות הנכונות, כללי בדיקה, נוסחי משוב, נוסחת הציון וציון המעבר, נוסחים קצרים בממשק והודעות ה-LMS |
| `js/SCORM_API_wrapper.js` | ספריית pipwerks לתקשורת עם ה-LMS (מהתבנית, לא נוגעים) |
| `js/main.js` | ההתנהגות: ניווט, מעקב התקדמות, נעילת מקטעים, בדיקת שאלות, טופס התרגול ומשוב, והחיבור ל-LMS (חלק 10) |
| `images/` | איורים: `hero-form.svg` (פתיח), `logo-mark.svg` (לוגו), `examples-intro.svg` (פתיח הדוגמאות, מסלול ותיקים), `practice-start.svg` (פתיח התרגול), `finish-stamp.svg` (מסך הסיום) |

## חבילת SCORM

ה-ZIP כולל את `imsmanifest.xml`, `index.html` ו-`README.md` בשורש (בלי תיקייה עוטפת), ואת התיקיות `css/`, `js/` ו-`images/`.

## תיעוד

מסמכי התיעוד – שימוש ב-AI, QA וקבלת החלטות, וזכויות יוצרים – מוגשים בנפרד, במסמך המלווה להגשה.

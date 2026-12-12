// All checkable data for the unit: answers, rules and feedback texts.
// Texts are copied word for word from docs/content-merhav.md.
// Shared wording for partial/wrong in the ordering question only; the calculation of the two results stays separate
const sequenceRetryFeedback = "לא בדיוק... עיינו בתרשים ‘הסדר הנכון’. מנהל הסניף מאשר רק בקשה מלאה, ולרכז הרכש מעבירים אותה רק לאחר האישור והשלמת פרטי המאשר.";
const unitData = {
  // Section 4: all the question definitions. q1 is shared; the second question depends on the track
  // (trackChoice.tracks[].question2 = "q2New" / "q2Veteran"). On the screen, in unitState and in suspend_data
  // the two questions are always "q1" / "q2", and main.js (getQuestionData) translates "q2" to the track's definition.
  // type: "single" (radio, in index.html), "multi" (checkboxes) or "sequence" (ordering list);
  //   multi / sequence are built in main.js from a <template> in index.html (buildQuestion2).
  // options: in display order. The order sets the letters in the LMS report (a, b, c...; scorm-spec-merhav.md, appendix).
  // correct: in multi – the correct answers; in sequence – the step ids in the correct order (number 1 first).
  // requiredSelections (multi): at most this many selections, and "בדיקה" checks only with exactly this number.
  // checkFormValues: values that replace unitData.checkForm.values as long as this question is on the screen.
  // formNote: a line above the question when its form differs from the one in question 1 (linked to the legend).
  // hideCheckForm: Noa's form is not shown as long as this question is on the screen (new: the numbered parts reveal the order).
  // correctOrder (sequence): the "הסדר הנכון" diagram after the check – the heading, and for which results it is shown (showOn).
  //   The steps and the order are taken from the question's options and correct.
  questions: [
    {
      id: "q1",
      type: "single", // radio
      correct: ["no"],
      options: [
        { id: "yes", text: "כן." },
        { id: "no", text: "לא." }
      ],
      feedback: {
        empty: "יש לבחור תשובה.",
        correct: "נכון. בבקשה חסרים פרטים, והיא עוד לא אושרה על ידי מנהל הסניף. בקשה כזו הייתה חוזרת אליכם להשלמה, וספירת 3 ימי העבודה הייתה מתחילה מחדש.",
        wrong: "לא בדיוק. הבקשה לא מוכנה להעברה לרכש: חסרים בה פרטים, והיא עוד לא אושרה על ידי מנהל הסניף. בקשה עוברת לרכש רק כשכל השדות מלאים והיא מאושרת. בקשה חסרה חוזרת אליכם להשלמה, וספירת 3 ימי העבודה מתחילה מחדש."
      }
    },
    {
      // New track: ordering the 5 steps by the check order; the options order also sets the report letters
      id: "q2New",
      type: "sequence", // the interface returns ids by place; the calculation and the reporting have no change
      text: "לפניכם חמישה שלבים למילוי בקשת רכש. סדרו אותם לפי סדר הבדיקה הנכון. גררו כל שלב למקום שלו. שימו לב: 1 הוא השלב הראשון.",
      instruction: "",
      ordering: {
        // For screen reader only (q2-order-help, aria-describedby from the cards)
        help: "הקישו על שלב כדי להרים אותו, ואז על השלב שבמקומו הוא צריך להיות. אפשר גם לגרור את הכרטיס. במגע גוללים מהמספרים ומהרווחים שמחוץ לכרטיסים. במקלדת: רווח או Enter להרמה ולשחרור, חצים להזזה, Escape לביטול.",
        dragging: "נגרר…",
        position: "{text}, מקום {position} מתוך {total}",
        lifted: "הורם: {text}, מקום {position} מתוך {total}. בחרו את השלב שבמקומו הוא יוצב, או הזיזו בחצים. רווח או Enter לשחרור, Escape לביטול.",
        moved: "{text}, מקום {position} מתוך {total}",
        dropped: "שוחרר: {text}, מקום {position} מתוך {total}",
        cancelled: "הסידור בוטל: {text}, מקום {position} מתוך {total}",
        // For screen reader only, linked to the cards until the first change in position (spec-merhav.md, 11.12.2026)
        checkHint: "כפתור 'בדיקה' יופעל אחרי שתזיזו לפחות שלב אחד."
      },
      options: [
        { id: "transfer", text: "העברה לרכז הרכש" },
        { id: "approverDetails", text: "פרטי מנהל מאשר" },
        { id: "requester", text: "פרטי מבקש" },
        { id: "managerApproval", text: "אישור מנהל סניף" },
        { id: "item", text: "פרטי פריט" }
      ],
      correct: ["requester", "item", "managerApproval", "approverDetails", "transfer"],
      hideCheckForm: true,
      correctOrder: {
        title: "הסדר הנכון",
        showOn: ["partial", "wrong"]
      },
      feedback: {
        correct: "נכון. קודם ממלאים מי מבקש ולמה (פרטי המבקש), ואז מה וכמה (פרטי הפריט). בקשה מלאה נשלחת לאישור מנהל הסניף, אחרי האישור מוסיפים לטופס את פרטי המנהל המאשר, ורק אז מעבירים את הבקשה לרכז הרכש.",
        partial: sequenceRetryFeedback,
        wrong: sequenceRetryFeedback
      }
    },
    {
      // Veteran track: the details missing in Noa's form, after she completed the SKU (content-merhav.md, part C, section 4)
      id: "q2Veteran",
      type: "multi", // checkboxes
      text: "איך תשלימו את הפרטים החסרים בטופס הבקשה?",
      instruction: "(בחרו 3 תשובות נכונות)",
      // Exactly 3: after 3 main.js locks the other boxes, and "בדיקה" with fewer shows feedback.empty
      requiredSelections: 3,
      // Live counter below the answers; {count} = how many were selected, {max} = requiredSelections
      selectionCounter: "נבחרו {count} מתוך {max}",
      formNote: "הטופס התעדכן: נועה השלימה את המק\"ט.",
      checkFormValues: { sku: "40218" },
      options: [
        { id: "role", text: "ממלאים את שם התפקיד" },
        { id: "managerApproval", text: "מאשרים מול מנהל הסניף את הבקשה" },
        { id: "need", text: "מפרטים את הסבר הצורך לבקשה" },
        { id: "itemName", text: "כותבים את שם הפריט כפי שמופיע בקטלוג" },
        { id: "approverDetails", text: "ממלאים את פרטי המנהל המאשר" },
        { id: "quantity", text: "משלימים את הכמות" }
      ],
      correct: ["managerApproval", "need", "approverDetails"],
      feedback: {
        empty: "יש לבחור 3 תשובות.",
        correct: "נכון. \"צריך\" לא מסביר לאן ילך הציוד ולמה, והבקשה עוד לא אושרה. אחרי שמפרטים את הצורך, מאשרים את הבקשה מול מנהל הסניף ומוסיפים לטופס את שמו ואת תאריך האישור. רק בקשה מלאה ומאושרת עוברת לרכש.",
        partial: "כמעט. בטופס חסרים הסבר צורך מפורט (\"צריך\" לא מסביר לאן ילך הציוד ולמה), אישור של מנהל הסניף, ופרטי המנהל המאשר. שאר הפרטים שבחרתם כבר מלאים.",
        wrong: "לא בדיוק. הפרטים שבחרתם כבר מלאים בטופס. בטופס חסרים הסבר צורך מפורט, אישור של מנהל הסניף, ופרטי המנהל המאשר (שם ותאריך)."
      }
    }
  ],
  // Section 4: Noa's partly filled form (one form in index.html; main.js, fillCheckForm).
  // One value for each [data-check-field] in the form; "" = stays empty. Dates: yyyy-mm-dd.
  // A question's checkFormValues replace some of the values as long as the question is on the screen.
  checkForm: {
    values: {
      fullName: "נועה לוי",
      role: "רכזת הדרכה",
      branch: "חיפה",
      requestDate: "2026-11-11",
      need: "צריך",
      itemName: "לוח מחיק מגנטי לתלייה על קיר, 120×90 ס\"מ",
      sku: "",
      quantity: "2",
      approverName: "",
      approvalDate: ""
    }
  },
  // Section 5: the practice form. One object per field; main.js loops over them (checkPracticeFields).
  // part: "A" / "B" are checked when sending for approval (stage 1, the branch manager);
  // part "C" is checked on transfer to purchasing (stage 2). Both stages check, in this order:
  // empty, too short, format, match to the scenario. Any problem returns the request (approved / returned).
  // minLength: open text fields need at least minLength characters (after trimming spaces), message: tooShort.
  //   The max of 255 characters is maxlength="255" on the field in index.html (SCORM student_response limit).
  // A field with no accepted / keywordGroups / requiredKeywords / matchesApprovalDate matches any value (fullName).
  // format: "minWords" (at least minWords words), "digits" (digits only), "positiveInteger" (whole number > 0).
  // managerChecksEmptyOnly: the manager's stage checks only that the field is not empty (no minLength / format);
  //   the purchasing stage still checks everything (need, 12.12.2026).
  // accepted: matching answers; compared without extra spaces and without upper/lower case.
  // keywordGroups: matches only if the answer contains at least ONE keyword from EACH group (substring, e.g. "need").
  // requiredKeywords: matches only if the answer contains ALL of the keywords (substring, e.g. "role").
  practiceForm: {
    // Time (ms) between "שליחה לאישור מנהל סניף" and the manager's email (loading spinner)
    managerReplyDelayMs: 1500,
    fields: [
      {
        id: "fullName",
        part: "A",
        minLength: 2,
        format: "minWords",
        minWords: 2,
        messages: {
          empty: "יש למלא את שמכם המלא.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          format: "כתבו שם פרטי ושם משפחה."
        }
      },
      {
        id: "role",
        part: "A",
        minLength: 2,
        // Both words must appear: "מזכירת הסניף", "המזכיר בסניף" and so on
        requiredKeywords: ["מזכיר", "סניף"],
        messages: {
          empty: "יש למלא את התפקיד שלכם.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          mismatch: "כתבו את התפקיד המלא שלכם, כפי שמופיע בתרחיש."
        }
      },
      {
        id: "branch",
        part: "A",
        accepted: ["אשדוד"],
        messages: {
          empty: "יש לבחור סניף מהרשימה.",
          mismatch: "הסניף לא תואם לתרחיש. בדקו שוב באיזה סניף אתם עובדים."
        }
      },
      {
        // Filled automatically with today's date and locked (readonly); not checked (no messages)
        id: "requestDate",
        part: "A",
        autoFill: "today"
      },
      {
        // Final fixes round (12.12.2026): managerChecksEmptyOnly – the manager checks only that the field is not empty (after trimming spaces).
        // Purchasing checks as before the round: minLength, minWords (3) and keywordGroups, with the same messages.
        id: "need",
        part: "A",
        managerChecksEmptyOnly: true,
        minLength: 2,
        format: "minWords",
        minWords: 3,
        keywordGroups: {
          whatOrWhere: ["חדר", "ציוד", "מחסן", "סניף", "משרד", "ארון", "ארונ", "מסמכ", "קלסר"],
          reason: [
            "צפוף", "צפופ", "צפיפות", "דחוס", "עמוס", "עומס",
            "מקום", "מקומ", "אחסן", "אחסון", "אחסנה",
            "סדר", "סודר", "בלגן", "בלאגן", "מבולגן", "מפוזר",
            "חסר", "מחסור"
          ]
        },
        messages: {
          empty: "יש לפרט את הסבר הצורך.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          format: "ההסבר קצר מדי. כתבו לאן ילך הציוד ולמה הוא נחוץ.",
          mismatch: "כדי שהרכש יבין את הצורך, כתבו גם לאן ילך הציוד (למשל, לאיזה חדר) וגם למה הוא נחוץ (מה הבעיה בסניף)."
        }
      },
      {
        id: "itemName",
        part: "B",
        minLength: 2,
        accepted: ["ארון מתכת דגם R11"],
        ignoreWords: ["דגם"],
        ignoreChars: "-",
        messages: {
          empty: "יש לכתוב את שם הפריט.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          mismatch: "שם הפריט לא תואם לתרחיש. כתבו אותו כפי שהוא מופיע בקטלוג."
        }
      },
      {
        id: "sku",
        part: "B",
        minLength: 2,
        format: "digits",
        accepted: ["55210"],
        messages: {
          empty: "יש למלא את המק\"ט.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          format: "מק\"ט מכיל ספרות בלבד.",
          mismatch: "המק\"ט לא תואם לפריט. בדקו שוב בתרחיש."
        }
      },
      {
        id: "quantity",
        part: "B",
        format: "positiveInteger",
        accepted: ["2"],
        messages: {
          empty: "יש למלא כמות.",
          format: "יש להזין מספר שלם הגדול מ-0.",
          mismatch: "הכמות לא תואמת לתרחיש. בדקו שוב כמה יחידות צריך להזמין."
        }
      },
      {
        id: "approverName",
        part: "C",
        minLength: 2,
        accepted: ["דנה אברהם"],
        messages: {
          empty: "יש למלא את שם מנהלת הסניף שאישרה.",
          tooShort: "התשובה קצרה מדי. כתבו לפחות 2 תווים.",
          mismatch: "השם לא תואם למייל האישור. בדקו שוב מי אישרה."
        }
      },
      {
        // The accepted answer is the date in the approval email (today, saved when the email arrives)
        id: "approvalDate",
        part: "C",
        matchesApprovalDate: true,
        messages: {
          empty: "יש למלא את תאריך האישור.",
          mismatch: "התאריך לא תואם למייל האישור. בדקו שוב מתי הבקשה אושרה."
        }
      }
    ],
    // Shown in the aria-live area next to the spinner while the "manager" reads the request
    loadingText: "הבקשה נשלחה למנהלת הסניף...",
    // Note above part C: before approval (the reason it is locked, Rule 10) and after it
    partCLockedNote: "חלק ג' נעול עד שהמנהלת מאשרת.",
    partCOpenNote: "חלק ג' פתוח. העתיקו מהמייל את שם המאשרת ואת תאריך האישור, ואז העבירו את הבקשה לרכז הרכש.",
    // The manager's emails. {date} in approved.dateLine is today's date (dd.mm.yyyy)
    managerEmails: {
      from: "דנה אברהם, מנהלת סניף אשדוד",
      returned: {
        subject: "בקשת הרכש שלך הוחזרה",
        body: "שלום, קיבלתי את הבקשה, אבל חסרים בה פרטים, ואני לא יכולה לאשר אותה ככה. זו כבר הפעם השנייה השבוע שזה קורה. השלימו את השדות המסומנים ושלחו שוב.",
        signature: "דנה"
      },
      approved: {
        subject: "בקשת הרכש שלך אושרה",
        body: "שלום, עברתי על הבקשה ואישרתי אותה. אפשר להעביר לרכז הרכש.",
        signature: "דנה אברהם, מנהלת סניף אשדוד",
        dateLine: "תאריך אישור: {date}"
      }
    },
    // Purchasing's answer after "העברה לרכש" (a feedback message, no email): approved / returned
    feedback: {
      approved: "כל הכבוד! רכז הרכש קיבל את הבקשה: כל הפרטים מלאים ונכונים, והיא אושרה על ידי מנהלת הסניף. בקשה מלאה כזו מטופלת תוך 3 ימי עבודה.",
      returned: "רכז הרכש החזיר את הבקשה: חלק מהפרטים חסרים, לא תקינים או לא תואמים לתרחיש ולמייל של מנהלת הסניף. תקנו את השדות המסומנים והעבירו שוב לרכש. אין צורך לשלוח שוב למנהלת."
    },
    // The button at the bottom of the approved feedback (main.js, showFinishButton): opens section 6 with confetti
    finishButton: "סיימתי!"
  },

  // Section 0: greeting and track choice, and the hero by track
  // (content-merhav.md, part C, sections 0 and 0a; main.js, initTrackChoice / selectTrack / applyTrack).
  // greetingStart + learner name (from the LMS, may be empty) + greetingEnd = "שלום דנה, איזה כיף לראות אותך!".
  // The order of tracks sets the LMS letter of Track_selection: first a, second b (scorm-spec-merhav.md, part 9).
  // description: the sentence shown after a track button is pressed (aria-live).
  // heroLines: the hero paragraph after "המשך", with a line break between the items.
  // sections: the track's own sections, in order (spec-merhav.md, "מקור אחד לכל מה שתלוי במסלול"). They open after "המשך";
  // a menu/footer link to one of them is shown only in its track. The first one is the target of the button in "למה לי?".
  // checkLinkLockedNote: screen reader text in the locked "בדיקת בקשה" link after the choice.
  // question2: the id (in unitData.questions) of the track's second question in section 4.
  trackChoice: {
    greetingStart: "שלום",
    greetingEnd: ", איזה כיף לראות אותך!",
    instruction: "לפני שנמשיך, בחרו את סטטוס העובד שלכם.",
    tracks: [
      {
        id: "new",
        label: "חדש",
        description: "תכירו את חלקי טופס הבקשה ואת סדר הבדיקה, ותתרגלו מילוי בקשה מלאה.",
        heroLines: [
          "מה צריך למלא וממי מקבלים אישור לפני שמעבירים בקשה לרכש?",
          "ביחידה הזו תכירו את טופס הבקשה של \"מרחב\" ותתרגלו מילוי בקשה מלאה בעצמכם."
        ],
        sections: ["overview", "form"],
        checkLinkLockedNote: "ייפתח אחרי שתסיימו את מבנה הטופס",
        question2: "q2New"
      },
      {
        id: "veteran",
        label: "ותיק",
        description: "תעברו על דוגמאות קצרות של בקשות שחזרו להשלמה, ותתרגלו מילוי בקשה מלאה.",
        heroLines: [
          "גם לכם חזרה בקשת רכש? גם אתם נתקעתם בלי הציוד שהייתם צריכים?",
          "ביחידה הזו תיחשפו לדוגמאות של בקשות שחזרו להשלמה ותתמקדו בפרטים החסרים."
        ],
        sections: ["examples"],
        checkLinkLockedNote: "ייפתח אחרי שתסיימו את הדוגמאות",
        question2: "q2Veteran"
      }
    ],
    continueLabel: "המשך",
    continueNote: "אחרי \"המשך\" לא ניתן לשנות את המסלול."
  },

  // New track, section 3 "מבנה הטופס" (V3): the explanation of each form part, in the order of the 1·2·3 buttons
  // (data-form-part in index.html = the index here). main.js fills the one explanation card with these texts
  // (fillFormCard, textContent only); the labels "דוגמה:" and "אם חסר פרט:" stay in index.html.
  // The texts are unchanged from before V3 (content-merhav.md, section 3). name: the part name on its button in the mobile row
  formParts: [
    {
      title: "1. פרטי המבקש",
      name: "פרטי המבקש",
      body: "ממלאים את שמכם המלא, תפקיד וסניף. תאריך הבקשה ממולא אוטומטית. בהסבר הצורך מציינים לאן הציוד מיועד ולמה הוא נחוץ. כך הרכש יודע לתעדף את הבקשה ולוודא שהפריט מתאים לשימוש.",
      example: "\"לחדר ההדרכה בסניף חיפה. הלוח הקיים שבור, וההדרכות השבועיות לעובדים חדשים מתקיימות בלי לוח.\"",
      missing: "משלימים את החסר. אם בהסבר כתוב רק \"צריך\", מוסיפים איפה ישתמשו בציוד ולמה."
    },
    {
      title: "2. פרטי הפריט",
      name: "פרטי הפריט",
      body: "כותבים את שם הפריט כפי שמופיע בקטלוג מרחב, את המק\"ט שלו ואת הכמות הנדרשת. כך הרכש יודע בדיוק מה להזמין ובאיזו כמות.",
      example: "לוח מחיק מגנטי לתלייה על קיר, 120×90 ס\"מ, מק\"ט 40218, שתי יחידות.",
      missing: "מאתרים את הדגם בקטלוג ומעתיקים את המק\"ט. אם חסרה כמות, מבררים כמה יחידות דרושות."
    },
    {
      title: "3. אישור מנהל סניף",
      name: "אישור מנהל סניף",
      body: "מאשרים מול מנהל הסניף את הבקשה. רק בקשה מאושרת עוברת לרכש.",
      example: "אבי כהן, 12.11.2026.",
      missing: "רכז הרכש מחזיר את הבקשה למבקש. המבקש משלים את הפרט ומעביר אותה שוב לרכש."
    }
  ],

  // Veteran track: examples of returned requests (content-merhav.md, part C, "מסלול ותיקים – מקטע דוגמאות").
  // main.js builds one example per item from <template id="example-template"> (buildExamples), in this order.
  // Text column: title + topic (the h3 in two lines), intro, rule (highlighted surface), guide (the instruction
  // before the reveal) and nextText (the yellow button that replaces it after the reveal, aria-live).
  // legend + fields: the part of the form with the mistake. Each field (label + value, "" = left empty) is shown
  // inside the one reveal button, with ✗ + a visible "(שגוי)" from ui.choiceMarks; wrongAriaLabel starts with the
  // visible text (WCAG 2.5.3) and names an empty field "לא מולא".
  // correctHeading + correctText: the panel revealed by the button (✓ before the heading, which ends with "(נכון)").
  examples: [
    {
      title: "דוגמה 1",
      topic: "הסבר צורך חלקי",
      intro: "הטופס שלפניכם הוחזר להשלמה מרכז הרכש. הסיבה להחזרה הייתה הסבר צורך חלקי. כדי להימנע מהחזרת בקשה מסיבה זו בעתיד, נזכיר איך כותבים הסבר צורך באופן תקין.",
      rule: "בהסבר הצורך מציינים לאן הציוד מיועד ולמה הוא נחוץ. כך הרכש יודע לתעדף את הבקשה ולוודא שהפריט מתאים לשימוש.",
      guide: "לחצו על הסבר הצורך כדי לראות את צורת הניסוח התקינה שלו.",
      legend: "1. פרטי המבקש",
      fields: [
        { label: "הסבר הצורך", value: "חסרים כיסאות." }
      ],
      wrongAriaLabel: "הסבר הצורך: חסרים כיסאות. (שגוי). הצגת הנוסח התקין",
      correctHeading: "הניסוח התקין (נכון)",
      correctText: "(לאן:) חדר הישיבות. (למה:) החדר אמור לאכלס 10 משתתפים, וכיום יש בו 7 כיסאות בלבד. נדרשת השלמה ל-10 כיסאות.",
      nextText: "גללו למטה כדי לצפות בדוגמה הבאה."
    },
    {
      title: "דוגמה 2",
      topic: "אישור מנהל חסר",
      intro: "הטופס שלפניכם הוחזר להשלמה מרכז הרכש. הסיבה להחזרה הייתה חוסר באישור מנהל. כדי להימנע מהחזרת בקשה מסיבה זו בעתיד, ודאו ששלחתם את הבקשה לאישור המנהל והוספתם את שמו ואת תאריך האישור.",
      rule: "בקשה עוברת לרכש רק אחרי אישור מנהל הסניף. בחלק 3 של הטופס רושמים את שם המאשר ואת תאריך האישור, וכך הרכש יודע שהבקשה אושרה.",
      guide: "לחצו על שם המאשר ותאריך האישור כדי לראות את החלק בשלמותו.",
      legend: "3. אישור מנהל סניף",
      fields: [
        { label: "שם המאשר", value: "" },
        { label: "תאריך אישור", value: "" }
      ],
      wrongAriaLabel: "שם המאשר: לא מולא. תאריך אישור: לא מולא. (שגוי). הצגת הפרטים המלאים",
      correctHeading: "החלק המלא (נכון)",
      correctText: "שם המאשר: אבי כהן · תאריך אישור: 12.11.2026",
      nextText: "גללו למטה לבדיקת בקשה."
    }
  ],

  // G6: the score formula and the passing score (grading-g6-merhav.md, parts 2–5 and 8; scorm-spec-merhav.md part 9). Not shown to the learner.
  // q1: points by the status of question 1 (any other status – 0).
  // q2ByCorrectCount: question 2 points by track and by correctCount – veterans: the number of correct answers (0–3);
  //   new: the number of steps in the correct place (exactly 4 is impossible). A value with no points in the map – 0 (main.js, q2Score).
  // stages: max for each stage, and returnPenalties – the deduction for the first, the second, the third return, and the last one for each return
  //   from the fourth on. The count is separate in each stage, and the floor in each stage is 0. stage1 = manager, stage2 = purchasing.
  // passingScore: score ≥ passingScore ← passed, otherwise failed.
  scoring: {
    q1: { correct: 5 },
    q2ByCorrectCount: {
      veteran: [0, 1, 5, 15],
      new: { 0: 0, 1: 1, 2: 3, 3: 5, 5: 15 }
    },
    stages: {
      stage1: { max: 35, returnPenalties: [4, 8, 12, 16] },
      stage2: { max: 45, returnPenalties: [5, 10, 15, 20] }
    },
    passingScore: 75
  },

  // Short interface texts (content-merhav.md, "נוסחים קצרים בממשק")
  ui: {
    // Progress counter under the vertical bar in section 3; {done} and {total} are replaced in main.js
    progressText: "{done}/{total}",
    // aria-label of the vertical progressbar in section 3; {done} and {total} are replaced in main.js.
    // The initial value in index.html must match this text with {done} = 0 and {total} = 3.
    progressAriaLabel: "התקדמות: {done} מתוך {total} חלקים",
    // Appended to the aria-label of a 1·2·3 hotspot button in section 3 after its part was opened (first time)
    partOpenedSuffix: "(נפתח)",
    // Label at the start of each question legend in section 4; {current} and {total} are replaced in main.js
    questionCounter: "שאלה {current} מתוך {total}",
    // Screen reader text inside locked menu/footer links while they are unavailable.
    // trackLinkLockedNote: links to "למה לי?" and the tracks' sections, and "בדיקת בקשה", before the track is chosen.
    // After the choice "בדיקת בקשה" gets the track's note (trackChoice.tracks[].checkLinkLockedNote).
    trackLinkLockedNote: "ייפתח אחרי שתבחרו מסלול",
    practiceLinkLockedNote: "ייפתח אחרי שתענו על שתי שאלות הבדיקה",
    // Practice progress meter (sections 4-5): counter and accessible label
    practiceProgressText: "{done} מתוך {total}",
    practiceProgressCompactText: "{done}/{total}",
    practiceProgressAriaLabel: "התקדמות בתרגול: {done} מתוך {total} שלבים",
    // Character counter next to the "הסבר הצורך" label (section 5). {count} = characters typed,
    // {max} = the field's maxlength in index.html. From warnAt characters the counter is highlighted.
    // srLimit is a fixed screen reader text linked to the field (aria-describedby); the visible counter is aria-hidden.
    charCounter: {
      text: "{count}/{max}",
      warnAt: 230,
      srLimit: "עד {max} תווים"
    },
    // Labels in the header of the manager's email card (section 5)
    emailFromLabel: "מאת:",
    emailSubjectLabel: "נושא:",
    // LMS notice at the top of the page (docs/scorm-spec-merhav.md, parts 5-6):
    // offline = the unit runs outside the LMS; review = lesson_mode is "review" or "browse"
    lmsNotices: {
      offline: "היחידה פועלת מחוץ למערכת הקורס: אפשר לתרגל, אבל התשובות וההתקדמות לא יישמרו.",
      review: "מצב צפייה: התשובות וההתקדמות לא יישמרו.",
      // A save (LMSCommit) failed inside the LMS
      saveFailed: "השמירה במערכת הקורס נכשלה: ההתקדמות שלכם לא נשמרה. אפשר להמשיך לתרגל.",
      // Back to the page from the browser cache (bfcache) after the connection was closed
      connectionClosed: "החיבור למערכת הקורס נסגר: אפשר להמשיך לתרגל, אבל התשובות וההתקדמות לא יישמרו. כדי לשמור, פתחו את היחידה מחדש מתוך הקורס.",
      // The saved progress (suspend_data) is broken: the unit starts from the beginning
      restoreFailed: "שחזור ההתקדמות הקודמת נכשל: היחידה מתחילה מההתחלה, וההתקדמות הקודמת שלכם לא נשמרה."
    },
    // Marks added to a chosen option in partial feedback (section 4) and to a checked field (section 5):
    // visible symbol + screen reader text
    choiceMarks: {
      correct: { symbol: "✓", srText: "(נכון)" },
      wrong: { symbol: "✗", srText: "(שגוי)" },
      // A correct option the learner did not choose (choice questions in section 4, both tracks; 12.12.2026)
      missed: { symbol: "✓", srText: "(זו התשובה הנכונה)" }
    }
  }
};

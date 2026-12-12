/* =========================================
   main.js - the learning unit "מגישים בקשת רכש מלאה"

   Why there is a separate data.js file:
   All the texts the learner sees (questions, correct answers, feedback, emails,
   field messages and interface labels) are in data.js in one object: unitData.
   This file holds only the behavior. To change a text or an answer,
   edit data.js and do not touch the code.

   File order:
   1. State           - one object that tracks the learner's progress
   2. Page load       - all init functions run on DOMContentLoaded
   3. Navigation      - mobile menu, ScrollSpy, aria-current
   3a. Section 0      - track choice (new / veteran) and Hero by track
   4. Sections        - opening locked sections and moving to them
   5. Progress meters - the section 3 meter and the 5-step practice meter
   6. Section 3       - getting to know the 3 form parts
   6a. Veteran track  - examples of requests returned for completion
   7. Section 4       - two check questions with feedback
   8. Section 5       - the practice form: sending, manager email, passing to purchasing
   9. Helper functions
   10. LMS connection - opening the connection (SCORM 1.2), learner name, message at the top of the page,
                      reporting the comprehension questions and the practice form as interactions, score and status,
                      saving and restore (suspend_data), closing
   ========================================= */


/* =========================================
   1. State
   ========================================= */
// One object that tracks the learner's progress in the unit
const unitState = {
    track: null,                     // the track after "המשך": new / veteran (saved in suspend_data)
    pendingTrack: null,              // the track that was marked and not yet confirmed with "המשך" (not saved)
    openedFormParts: new Set(),      // indexes of the section 3 parts (unitData.formParts) opened at least once
    activeFormPart: null,            // the part whose explanation is now shown in the section 3 card (null = opening state; not saved)
    isFormStructureComplete: false,
    revealedExamples: 0,             // how many examples (veteran track) were revealed, in order (not saved in suspend_data)
    // q1 / q2 – the two slots of section 4 (q2 by track, getQuestionData).
    // correctCount: number of correct answers / positions (the question 2 score – q2Score). Not saved in suspend_data – recalculated from the selection.
    questions: {
        q1: { status: null, selected: [], correctCount: 0 },
        q2: { status: null, selected: [], correctCount: 0 }
    },
    practice: {
        isSending: false,            // true while the "manager" spinner is running
        approvalDateIso: null,       // the date shown in the approval email (yyyy-mm-dd)
        // The two approval stages. Each attempt is recorded at the moment of the click (recordPracticeAttempt):
        // { outcome: 'approved' | 'returned', fields: [{ id, value (as typed), status }] }
        // status of a field: correct / empty / tooShort / format / mismatch. Number of attempts = attempts.length
        stage1: { isApproved: false, attempts: [] },   // sending for branch manager approval (parts A-B)
        stage2: { isApproved: false, attempts: [] },   // passing to purchasing (parts A-C)
        // Fields already reported to the LMS as wrong (data.js ids). Each field is reported once in the whole practice (spec, part 4)
        reportedFields: []
    }
};

// The only field with a character counter in the practice form (template and text in unitData.ui.charCounter)
const CHAR_COUNTER_FIELD_ID = 'need';

// Temporary display target only, while navigating to the practice on mobile; not part of the progress or the saving
let practiceMeterNavigationTarget = null;

// Local ordering state only: not saved and not reported; original holds the cards before the lift.
// pending: a pointer press that has not yet passed the drag threshold; suppressClick: the click after a drag does not count as a tap;
// arranging: the cards are moved in the DOM (focusout in the middle does not cancel); hasMoved: there was a drop at another place ("בדיקה" enabled)
const sequenceState = {
    lifted: null, original: [], pointerId: null, pointerY: 0, frame: null, frameTime: null,
    pending: null, suppressClick: false, arranging: false, hasMoved: false
};

// Operation threshold in pixels: a smaller movement is a tap, and above it a drag starts (spec-merhav.md, 11.12.2026)
const SEQUENCE_DRAG = { startDistance: 8 };

// Edge scrolling operation constants: transition time over the edge area height and time limit between frames, in milliseconds
const SEQUENCE_SCROLL = { travelMs: 200, maxFrameMs: 32 };

// Number of confetti pieces in section 6 (launchConfetti)
const CONFETTI_PIECE_COUNT = 40;

// The two check stages in the practice form: which parts are checked, whether a match to the scenario/email is checked, where the attempts are saved, and which button sends
const PRACTICE_STAGES = {
    send: { stateKey: 'stage1', parts: ['A', 'B'], checksMatch: false, buttonId: 'practice-send-btn' },
    transfer: { stateKey: 'stage2', parts: ['A', 'B', 'C'], checksMatch: true, buttonId: 'practice-transfer-btn' }
};

// LMS connection state (separate from unitState, which tracks only the learner's progress)
const lmsState = {
    isConnected: false,              // true after a successful init, false outside the LMS and after quit
    isClosed: false,                 // true after quit (the connection cannot be reopened after LMSFinish)
    lessonMode: null,                // cmi.core.lesson_mode: normal / review / browse
    sessionStartMs: null,            // when the connection opened (Date.now()), for calculating cmi.core.session_time
    isFinalStatusSent: false,        // true after passed / failed was sent (sets cmi.core.exit on quit)
    savedProgress: null,             // the suspend_data read and checked on init, until the restore ends
    isRestoring: false               // true during the restore: nothing is sent to the LMS
};

// suspend_data (spec, part 5 – "שמירה ושחזור"): the structure version, the SCORM 1.2 limit,
// and the sections in order (the furthest section opened is saved in section)
const SUSPEND_DATA_VERSION = 4;          // 2: track added. 3: questions.q2 by track. 4: practice.reportedFields (spec, part 9). Earlier versions – invalid
const SUSPEND_DATA_MAX_LENGTH = 4096;
const SECTION_ORDER = ['form', 'check', 'practice', 'finish'];

// The shared section that is hidden until a track is chosen; the links to it are locked until then (spec, "לפני הבחירה ואחריה").
// The sections of each track are defined only in data.js (unitData.trackChoice.tracks[].sections), and are also locked until the choice.
const TRACK_SHARED_GATED_SECTIONS = ['why'];

// The id of the track choice in the interactions report – the first interaction (spec, part 9)
const LMS_TRACK_INTERACTION_ID = 'Track_selection';

// The two slots of the comprehension questions in section 4, in order. q1 is shared, and q2 is the track's question
// (unitData.trackChoice.tracks[].question2 in data.js; getQuestionData translates)
const QUESTION_SLOTS = ['q1', 'q2'];

// The id of each comprehension question in the LMS interactions report, by the definition id in data.js (spec, parts 4 and 9)
const LMS_QUESTION_IDS = {
    q1: 'Q1_request_ready',
    q2New: 'Q2_new_check_order',
    q2Veteran: 'Q2_veteran_missing_details'
};

// Question type in data.js ← interaction type in SCORM 1.2
const LMS_QUESTION_TYPES = {
    single: 'choice',
    multi: 'choice',
    sequence: 'sequencing'
};

// The base id and the type of each practice form field in the interactions report (spec, part 4).
// A field is reported once in the whole practice, on the first mistake, and the full id gets the mistake type: Form_sku_empty.
// The request date (requestDate) is not reported.
const LMS_FORM_FIELDS = {
    fullName: { id: 'Form_full_name', type: 'fill-in' },
    role: { id: 'Form_role', type: 'fill-in' },
    branch: { id: 'Form_branch', type: 'choice' },
    need: { id: 'Form_need', type: 'fill-in' },
    itemName: { id: 'Form_item_name', type: 'fill-in' },
    sku: { id: 'Form_sku', type: 'fill-in' },
    quantity: { id: 'Form_quantity', type: 'numeric' },
    approverName: { id: 'Form_approver_name', type: 'fill-in' },
    approvalDate: { id: 'Form_approval_date', type: 'fill-in' }
};

// The final wording of the need explanation: always reported, on purchasing approval (spec, part 4)
const LMS_NEED_FINAL = { fieldId: 'need', id: 'Form_need_final' };

// The base id of the decision in each stage (+ _tryN), sent on every click with approved / returned
const LMS_STAGE_REVIEW_IDS = {
    stage1: 'Manager_review',
    stage2: 'Purchasing_review'
};

// The attempt counters of each stage, sent on purchasing approval
const LMS_ATTEMPTS_IDS = {
    stage1: 'Manager_attempts',
    stage2: 'Purchasing_attempts'
};


/* =========================================
   2. Page load
   ========================================= */
document.addEventListener('DOMContentLoaded', () => {
    initLmsConnection();             // first: the learner name and the message are shown before everything else
    initTrackChoice();
    initMobileNavbar();
    initCurrentSectionAria();
    initScrollSpy();
    initFormStructure();
    initExamples();
    initSectionUnlocking();
    initLockedNavLinks();
    initCheckSection();
    initQuestionCounters();
    initQuestionHandlers();
    initPracticeForm();
    updatePracticeProgress();
    restoreProgress();               // last: after all the components are ready (re-entry / review mode)
});


/* =========================================
   3. Navigation
   ========================================= */

// Mobile: closing the open menu after clicking a link (a locked link does nothing)
function initMobileNavbar() {
    const menu = document.getElementById('mainNavbarMenu');
    if (!menu) return;

    menu.querySelectorAll('.nav-link, .btn').forEach(link => {
        link.addEventListener('click', () => {
            if (link.getAttribute('aria-disabled') === 'true') return;
            if (menu.classList.contains('show')) {
                bootstrap.Collapse.getOrCreateInstance(menu, { toggle: false }).hide();
            }
        });
    });
}

// Bootstrap ScrollSpy: the menu link of the section on screen gets .active.
// The "current" section is the one that crosses a thin line at 40% of the screen height.
function initScrollSpy() {
    if (!document.getElementById('mainNavbarMenu')) return;

    bootstrap.ScrollSpy.getOrCreateInstance(document.body, {
        target: '#mainNavbarMenu',
        rootMargin: '-39% 0px -60%',
        threshold: [0]
    });
}

// ScrollSpy tracks only sections that were visible the last time it checked,
// so it is refreshed after every section reveal
function refreshScrollSpy() {
    bootstrap.ScrollSpy.getInstance(document.body)?.refresh();
}

// Accessibility: the ScrollSpy .active is copied to aria-current="location".
// MutationObserver is used because ScrollSpy sends no event when it turns off all the links.
function initCurrentSectionAria() {
    const menu = document.getElementById('mainNavbarMenu');
    if (!menu) return;

    const links = menu.querySelectorAll('a[href^="#"]');
    // Copies the ScrollSpy .active to aria-current="location", and removes it from a link that is not active
    const syncAriaCurrent = () => {
        links.forEach(link => {
            if (link.classList.contains('active')) link.setAttribute('aria-current', 'location');
            else link.removeAttribute('aria-current');
        });
    };

    new MutationObserver(syncAriaCurrent).observe(menu, { subtree: true, attributeFilter: ['class'] });
    syncAriaCurrent();
}


/* =========================================
   3a. Section 0 – track choice and Hero by track
   A two-step choice: clicking a track marks it and shows a sentence about it, and "המשך" confirms.
   After "המשך" the choice is locked. The spec: spec-merhav.md and scorm-spec-merhav.md, part 9
   ========================================= */

// Section 0 texts from data.js, and wiring the track buttons and "המשך"
function initTrackChoice() {
    const texts = unitData.trackChoice;
    setTextById('greeting-start', texts.greetingStart);
    setTextById('greeting-end', texts.greetingEnd);
    setTextById('track-instruction', texts.instruction);
    setTextById('track-continue-btn', texts.continueLabel);
    setTextById('track-continue-note', texts.continueNote);

    document.querySelectorAll('[data-track]').forEach(button => {
        const track = getTrackData(button.dataset.track);
        if (track) button.querySelector('.merhav-track-tile-name')?.replaceChildren(track.label);
        button.addEventListener('click', () => selectTrack(button.dataset.track));
    });

    document.getElementById('track-continue-btn')?.addEventListener('click', confirmTrack);
    updateTrackNavVisibility(null);   // before the choice: only the shared links
}

// The data of a track in data.js (new / veteran), or undefined
function getTrackData(trackId) {
    return unitData.trackChoice.tracks.find(track => track.id === trackId);
}

// All the sections that belong to any track (by data.js). A section not in the list – shared.
function getTrackSectionIds() {
    return unitData.trackChoice.tracks.flatMap(track => track.sections);
}

// true if the section belongs to the chosen track
function isTrackSection(sectionId) {
    return getTrackData(unitState.track)?.sections.includes(sectionId) === true;
}

// One rule for the menu and the footer: a link to a track section is shown only in that track (its li is hidden in the others).
// Links to shared sections do not change. trackId = null: before the choice, only the shared ones.
function updateTrackNavVisibility(trackId) {
    const ownSections = getTrackData(trackId)?.sections || [];
    const trackSections = getTrackSectionIds();

    document.querySelectorAll('nav a[href^="#"]').forEach(link => {
        const sectionId = link.getAttribute('href').slice(1);
        const item = link.closest('li');
        if (!item || !trackSections.includes(sectionId)) return;
        item.hidden = !ownSections.includes(sectionId);
    });
}

// Replacing the hidden note in a section's locked links (in the menu and the footer). A link already opened – no note, and no change.
function setLockedLinkNote(sectionId, note) {
    document.querySelectorAll(`nav a[href="#${sectionId}"] .locked-link-note`).forEach(noteEl => {
        noteEl.textContent = ' ' + note;
    });
}

// Step 1: marking a track. Only one button with aria-pressed="true" (and filled, .active). The description is shown inside the chosen tile
// (aria-hidden, so the accessible name stays the track name) and announced in #track-description (aria-live),
// and "המשך" with its note appear (before the choice they are hidden, V2). Clicking the already marked track does not cancel it.
function selectTrack(trackId) {
    const track = getTrackData(trackId);
    if (!track || unitState.track) return;

    unitState.pendingTrack = trackId;
    document.querySelectorAll('[data-track]').forEach(button => {
        const isSelected = button.dataset.track === trackId;
        button.setAttribute('aria-pressed', String(isSelected));
        button.classList.toggle('active', isSelected);
        const descEl = button.querySelector('.merhav-track-tile-desc');
        if (!descEl) return;
        descEl.textContent = isSelected ? track.description : '';
        descEl.hidden = !isSelected;
    });

    setTextById('track-description', track.description);
    const continueBlock = document.getElementById('track-continue');
    if (continueBlock) continueBlock.hidden = false;
}

// Step 2: "המשך". Once only: showing the track's Hero, reporting Track_selection (first in the report) and saving,
// and focus to the heading – the button that had focus was hidden. No scrolling, so the message at the top of the page stays visible.
function confirmTrack() {
    if (unitState.track || !unitState.pendingTrack) return;

    applyTrack(unitState.pendingTrack);
    reportTrackSelection(unitState.track);
    document.getElementById('top-heading')?.focus();
}

// The track on screen – shared by "המשך" and the restore, and reports nothing: the choice block is hidden, the track's Hero is shown,
// "למה לי?" and the track sections open together with the links to them, the button in "למה לי?" leads to the track's first section,
// the menu and the footer show only the track links, and question 2 in section 4 is built by track
function applyTrack(trackId) {
    const track = getTrackData(trackId);
    if (!track) return;

    unitState.track = trackId;
    renderHeroText(track.heroLines);
    const choice = document.getElementById('track-choice');
    if (choice) choice.hidden = true;
    const hero = document.getElementById('track-hero');
    if (hero) hero.hidden = false;

    [...TRACK_SHARED_GATED_SECTIONS, ...track.sections].forEach(sectionId => unlockSection(sectionId));
    document.getElementById('why-continue-link')?.setAttribute('href', `#${track.sections[0]}`);
    setLockedLinkNote('check', track.checkLinkLockedNote);
    updateTrackNavVisibility(trackId);
    buildQuestion2(trackId);   // before the restore of the answers (restoreQuestion)
}

// The Hero paragraph by track: each line as text, with a line break (<br>) between them – no innerHTML
function renderHeroText(lines) {
    const textEl = document.getElementById('hero-track-text');
    if (!textEl) return;

    textEl.replaceChildren();
    lines.forEach((line, index) => {
        if (index > 0) textEl.appendChild(document.createElement('br'));
        textEl.appendChild(document.createTextNode(line));
    });
}


/* =========================================
   4. Sections: opening and moving between them
   ========================================= */

// true if the user turned on "reduce motion" in the operating system settings
function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The only place that scrolls and moves focus (smooth scrolling, unless reduce motion is on)
function scrollAndFocus(scrollTarget, focusTarget, block = 'start') {
    scrollTarget.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: block });
    focusTarget.focus({ preventScroll: true });
}

// Scrolling to a section and focus on its heading ("<sectionId>-heading", with tabindex="-1")
function navigateToSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return;

    const heading = document.getElementById(`${sectionId}-heading`);
    const scrollTarget = preparePracticeMeterNavigation(sectionId) || section;
    scrollAndFocus(scrollTarget, heading || section);
}

// The practice anchor is fixed: entering the intro stays in the intro, and after the start we scroll to the meter before the task heading
function preparePracticeMeterNavigation(sectionId) {
    practiceMeterNavigationTarget = null;
    if (getDesktopQuery().matches) return null;
    if (sectionId === 'practice' || sectionId === 'practice-task') {
        practiceMeterNavigationTarget = sectionId;
        syncPracticeMeterPlacement();
        return sectionId === 'practice-task' ? document.getElementById('practice-meter-mobile-slot') : null;
    }
    syncPracticeMeterPlacement();
    return null;
}

// Revealing a hidden section, opening the links to it and updating the practice meter, without moving to the section
// (also used by the track choice, the examples and the restore). Returns false if there is no such section.
function unlockSection(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section) return false;

    section.removeAttribute('hidden');
    unlockNavLinks(sectionId);

    // The practice meter (sections 4-5) no longer appears together with section 4, but only after "להצגת השאלות" (showQuestionsArea)
    if (sectionId === 'check' || sectionId === 'practice') {
        updatePracticeProgress();
    }

    refreshScrollSpy();
    return true;
}

// Revealing a hidden section, opening the links to it, updating the practice meter and moving to the section
function unlockAndNavigateToSection(sectionId) {
    if (!unlockSection(sectionId)) return;
    navigateToSection(sectionId);
}

// "להמשך" buttons: from section 3 to section 4, and from section 4 to section 5
function initSectionUnlocking() {
    const continueButtons = [
        { buttonId: 'continue-btn', sectionId: 'check' },
        { buttonId: 'practice-continue-btn', sectionId: 'practice' }
    ];

    continueButtons.forEach(item => {
        document.getElementById(item.buttonId)?.addEventListener('click', () => {
            unlockAndNavigateToSection(item.sectionId);
            saveProgress();   // the opened section is saved in suspend_data (no interactions)
        });
    });
}

// The menu and footer links are locked in the HTML from the start (aria-disabled="true"): "למה לי?" and the track sections
// until a track is chosen, and #check / #practice until the previous step. A hidden note tells the screen reader when they will open
// (in #check: until the choice "אחרי שתבחרו מסלול", and after it the track's note – applyTrack);
// clicking a locked link does nothing. After opening: #check / #practice move to the heading (navigateToSection),
// and the other links work as a regular link.
function initLockedNavLinks() {
    const lockedSections = [
        ...[...TRACK_SHARED_GATED_SECTIONS, ...getTrackSectionIds()]
            .map(id => ({ id: id, note: unitData.ui.trackLinkLockedNote, focusHeading: false })),
        { id: 'check', note: unitData.ui.trackLinkLockedNote, focusHeading: true },
        { id: 'practice', note: unitData.ui.practiceLinkLockedNote, focusHeading: true }
    ];

    lockedSections.forEach(item => {
        document.querySelectorAll(`nav a[href="#${item.id}"]`).forEach(link => {
            const note = document.createElement('span');
            note.className = 'visually-hidden locked-link-note';
            note.textContent = ' ' + item.note;
            link.appendChild(note);

            link.addEventListener('click', e => {
                const isLocked = link.getAttribute('aria-disabled') === 'true';
                if (!isLocked && !item.focusHeading) return;
                e.preventDefault();
                if (!isLocked) navigateToSection(item.id);
            });
        });
    });
}

// Opening a section's links: removing aria-disabled, the lock class and the hidden note
function unlockNavLinks(sectionId) {
    document.querySelectorAll(`a[href="#${sectionId}"]`).forEach(link => {
        link.removeAttribute('aria-disabled');
        link.classList.remove('nav-link-locked');
        link.querySelector('.locked-link-note')?.remove();
    });
}


/* =========================================
   5. Progress meters
   ========================================= */

// Updating one meter: width only in the local horizontal mode, otherwise height; clearing the previous dimension and updating ARIA and the counter
function updateProgressMeter(meterKey, done, total, ariaLabelTemplate, textTemplate) {
    const meter = document.querySelector(`[data-progress-meter="${meterKey}"]`);
    if (!meter) return;

    const percentage = total > 0 ? Math.round((done / total) * 100) : 0;
    const values = { done: done, total: total };

    const bar = meter.querySelector('.progress-bar');
    if (bar) {
        const horizontal = meter.classList.contains('merhav-progress-horizontal');
        bar.style.removeProperty(horizontal ? 'height' : 'width');
        bar.style[horizontal ? 'width' : 'height'] = percentage + '%';
    }

    meter.setAttribute('aria-valuenow', String(done));
    meter.setAttribute('aria-label', fillTemplate(ariaLabelTemplate, values));

    const counterText = meter.parentElement?.querySelector('.progress-counter-text');
    if (counterText) counterText.textContent = fillTemplate(textTemplate, values);
}

// The 5-step practice meter (sections 4-5). A step counts only after the previous step is completed:
// 1. question 1 answered  2. question 2 answered  3. sent for approval  4. the manager approved  5. purchasing approved
// (a question is "answered" = its only answer attempt was checked, regardless of the result)
function updatePracticeProgress() {
    const { stage1, stage2 } = unitState.practice;
    let step = 0;
    if (isQuestionAnswered('q1')) step = 1;
    if (step >= 1 && isQuestionAnswered('q2')) step = 2;
    if (step >= 2 && stage1.attempts.length > 0) step = 3;
    if (step >= 3 && stage1.isApproved) step = 4;
    if (step >= 4 && stage2.isApproved) step = 5;

    updateProgressMeter('practice-progress', step, 5,
        unitData.ui.practiceProgressAriaLabel,
        getDesktopQuery().matches || document.getElementById('practice-progress')?.classList.contains('merhav-progress-horizontal')
            ? unitData.ui.practiceProgressCompactText : unitData.ui.practiceProgressText);
}

// On desktop a fixed shared anchor; on mobile a move happens only on a target change, without focus or reset
function syncPracticeMeterPlacement() {
    const meter = document.getElementById('practice-meter');
    const target = document.getElementById(getPracticeMeterTargetId());
    if (!meter || !target) return;
    const horizontal = target.id !== 'practice-meter-home';
    const changed = meter.parentElement !== target
        || document.getElementById('practice-progress').classList.contains('merhav-progress-horizontal') !== horizontal;
    syncPracticeMeterAppearance(horizontal);
    if (!changed) return;
    if (meter.parentElement !== target) target.appendChild(meter);
    updatePracticeProgress();
}

// A stable decision when sections overlap, by a boundary inside the screen, or the initiated navigation target until the scrolling ends
function getPracticeMeterTargetId() {
    // Before "להצגת השאלות" the meter stays in the home anchor, inside the hidden track – on mobile too, so it is not shown on the intro screen
    if (getDesktopQuery().matches || document.getElementById('check-questions')?.hidden) return 'practice-meter-home';
    if (practiceMeterNavigationTarget || isPracticeMeterSectionActive()) return 'practice-meter-mobile-slot';
    if (isOrderQuestionInView()) return 'check-order-meter-slot';
    if (isSectionInView('check')) return 'check-meter-slot';
    return 'practice-meter-home';
}

// A boundary that does not depend on the meter height: the middle of the area below the navigation bar
function getPracticeMeterBoundary() {
    const top = document.querySelector('.navbar')?.getBoundingClientRect().bottom || 0;
    return top + (window.innerHeight - top) / 2;
}

// The same decision in both tracks: the practice is active by the section boundary, and in any case when the fixed row is visible
function isPracticeMeterSectionActive() {
    const section = document.getElementById('practice');
    return section && !section.hidden && isSectionInView('practice')
        && (section.getBoundingClientRect().top <= getPracticeMeterBoundary()
            || isSectionInView('practice-meter-mobile-slot'));
}

// Bootstrap classes change only the display; the same horizontal look in all mobile anchors, with no change to an answer or focus
function syncPracticeMeterAppearance(horizontal) {
    const wrapper = document.getElementById('practice-meter');
    const progress = document.getElementById('practice-progress');
    ['sticky-top', 'below-navbar', 'flex-column'].forEach(name => wrapper.classList.toggle(name, !horizontal));
    ['flex-row', 'gap-2', 'w-100'].forEach(name => wrapper.classList.toggle(name, horizontal));
    progress.classList.toggle('progress-vertical', !horizontal);
    progress.classList.toggle('merhav-progress-horizontal', horizontal);
    progress.classList.toggle('flex-grow-1', horizontal);
    progress.querySelector('.progress-bar').classList.toggle('h-100', horizontal);
    document.getElementById('practice-progress-text').classList.toggle('mt-1', !horizontal);
    const mobileOrder = !getDesktopQuery().matches
        && document.getElementById('check').classList.contains('merhav-check-order');
    ['#form-q2 .check-btn', '#practice-continue-btn'].forEach(selector => {
        document.querySelector(selector).classList.toggle('w-100', mobileOrder);
    });
}

// On mobile only, the question state and the visible area decide the anchor; on desktop the meter stays in the shared anchor
function isOrderQuestionInView() {
    if (getDesktopQuery().matches) return false;
    const section = document.getElementById('check');
    const card = document.getElementById('card-q2');
    if (!section || section.hidden || !section.classList.contains('merhav-check-order') || !card || card.hidden) return false;
    return isSectionInView('check');
}

// Shared viewing boundaries for choosing the meter anchor; independent of the track or the menu marking
function isSectionInView(sectionId) {
    const section = document.getElementById(sectionId);
    if (!section || section.hidden) return false;
    const rect = section.getBoundingClientRect();
    const navbarBottom = document.querySelector('.navbar')?.getBoundingClientRect().bottom || 0;
    return rect.top < window.innerHeight && rect.bottom > navbarBottom;
}

// Viewing tracking for mobile only; when crossing the breakpoint the wording is updated too, even if the anchor stays the same
function initPracticeMeterPlacement() {
    let frame = null;
    // One update of the meter position in the next frame: on mobile only, and not twice before the frame runs
    const schedule = () => {
        if (getDesktopQuery().matches || frame !== null) return;
        frame = requestAnimationFrame(() => {
            frame = null;
            syncPracticeMeterPlacement();
        });
    };
    window.addEventListener('scroll', schedule, { passive: true });
    initPracticeMeterNavigationRelease(schedule);
    window.addEventListener('resize', schedule);
    getDesktopQuery().addEventListener('change', () => {
        practiceMeterNavigationTarget = null;
        if (frame !== null) cancelAnimationFrame(frame);
        frame = null;
        syncPracticeMeterPlacement();
        updatePracticeProgress();
    });
    if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(schedule);
        ['check', 'practice'].forEach(id => {
            const section = document.getElementById(id);
            if (section) observer.observe(section);
        });
    }
    syncPracticeMeterPlacement();
}

// Manual input or the end of scrolling releases the navigation priority; the smooth events on the way do not release it
function initPracticeMeterNavigationRelease(schedule) {
    // Cancelling the initiated navigation target and scheduling an update of the meter position
    const releaseNavigation = () => {
        practiceMeterNavigationTarget = null;
        schedule();
    };
    window.addEventListener('scrollend', releaseNavigation);
    window.addEventListener('wheel', releaseNavigation, { passive: true });
    window.addEventListener('touchstart', releaseNavigation, { passive: true });
    window.addEventListener('pointerdown', releaseNavigation, { passive: true });
    window.addEventListener('keydown', event => {
        if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)) releaseNavigation();
    });
}


/* =========================================
   6. Section 3: getting to know the form parts
   ========================================= */

// Section 3 (V3): one explanation card. It shows the opening state, or the explanation of one part (unitData.formParts).
// Two button groups run the same function (showFormPart) and the same state (unitState.activeFormPart):
// the 1·2·3 "key" buttons on the form (from 992px) and the mobile button row (below 992px, built from unitData.formParts).
// The "מבנה הטופס" link in the menu returns to the opening state. The on-screen order on mobile comes from the CSS (grid-template-areas), not from moving in the DOM.
// The spec: spec-merhav.md, "מבנה הטופס – עדכון V3".

// All the form part buttons in section 3: the "key" buttons and the mobile row (data-form-part = the index in unitData.formParts)
function getFormPartButtons() {
    return Array.from(document.querySelectorAll('#form [data-form-part]'));
}

// The index of the part the button opens. Taken from data-form-part and not from the position in the list, because there are two button groups
function getFormPartIndex(button) {
    return Number(button.dataset.formPart);
}

// Building the mobile button row from the #form-tab-template template: a button for each part in unitData.formParts.
// The aria-label is copied from the "key" button of the same part (one source for the label). Called before "(נפתח)" is added.
function buildFormPartTabs() {
    const template = document.getElementById('form-tab-template');
    const row = document.getElementById('form-tabs');
    if (!template || !row) return;

    unitData.formParts.forEach((part, index) => {
        const item = template.content.firstElementChild.cloneNode(true);
        const button = item.querySelector('button');
        const keyButton = document.querySelector(`#form-doc [data-form-part="${index}"]`);
        button.dataset.formPart = String(index);
        if (keyButton) button.setAttribute('aria-label', keyButton.getAttribute('aria-label'));
        item.querySelector('[data-form-tab="number"]').textContent = String(index + 1);
        item.querySelector('[data-form-tab="name"]').textContent = part.name;
        row.appendChild(item);
    });
}

// Building the mobile row, wiring all the part buttons, the "מבנה הטופס" links (the top menu and the site map – both in nav)
// for reset, and the meter's start state.
// The link does not prevent the default: scrolling to the section stays with the browser. A locked link (aria-disabled) does not reset.
function initFormStructure() {
    buildFormPartTabs();
    getFormPartButtons().forEach(button => {
        button.addEventListener('click', () => showFormPart(getFormPartIndex(button)));
    });
    document.querySelectorAll('nav a[href="#form"]').forEach(link => {
        link.addEventListener('click', () => {
            if (link.getAttribute('aria-disabled') !== 'true') showFormIntro();
        });
    });
    updateFormStructureProgress();
}

// Showing a part's explanation in the card, and counting the part in the meter on its first opening.
// Clicking the part that is already open changes nothing.
function showFormPart(index) {
    const part = unitData.formParts[index];
    if (!part || index === unitState.activeFormPart) return;

    unitState.activeFormPart = index;
    updateFormPartStates();
    fillFormCard(part);
    setFormCardView('part');
    markFormPartOpened(index);
}

// Back to the opening state (clicking "מבנה הטופס" in the top menu or in the site map). If no part is open – does nothing.
// The progress is kept: openedFormParts, the meter, the ✓, "(נפתח)" and "להמשך" do not change, and nothing is counted again.
function showFormIntro() {
    if (unitState.activeFormPart === null) return;

    unitState.activeFormPart = null;
    updateFormPartStates();   // aria-expanded="false", no is-active and no dimming; on mobile the form is hidden (CSS)
    setFormCardView('intro');
}

// Filling the explanation in the card from unitData.formParts (textContent only)
function fillFormCard(part) {
    ['title', 'body', 'example', 'missing'].forEach(key => {
        const slot = document.querySelector(`#form-card [data-form-card="${key}"]`);
        if (slot) slot.textContent = part[key];
    });
}

// Switching between the opening state ('intro') and a part's explanation ('part').
// The h2 is outside the card and visible in all states (step 2), so it does not change here.
function setFormCardView(view) {
    document.querySelectorAll('#form-card [data-form-card-view]').forEach(element => {
        element.hidden = element.dataset.formCardView !== view;
    });
}

// aria-expanded of all the part buttons (only the open part is true, in both groups), the frame of the open part,
// and has-active-part on the form: from 992px dimming the fields of the other parts, and below 992px showing only the open part.
// In the opening state no part is open (on mobile the form is hidden)
function updateFormPartStates() {
    const active = unitState.activeFormPart;
    getFormPartButtons().forEach(button => {
        const isActive = getFormPartIndex(button) === active;
        button.setAttribute('aria-expanded', String(isActive));
        button.closest('.hotspot-part')?.classList.toggle('is-active', isActive);   // only the "key" buttons have a part around them
    });
    document.getElementById('form-doc')?.classList.toggle('has-active-part', active !== null);
}

// A part is counted once, on its first opening
function markFormPartOpened(index) {
    if (unitState.openedFormParts.has(index)) return;
    unitState.openedFormParts.add(index);
    updateFormStructureProgress();
}

// Updating the meter, marking the buttons of opened parts in both groups (✓ + the "(נפתח)" suffix in aria-label),
// and showing "להמשך" after all 3 parts were opened
function updateFormStructureProgress() {
    const total = unitData.formParts.length;
    const opened = unitState.openedFormParts.size;

    updateProgressMeter('form-structure-progress', opened, total,
        unitData.ui.progressAriaLabel, unitData.ui.progressText);

    getFormPartButtons().forEach(button => {
        if (!unitState.openedFormParts.has(getFormPartIndex(button))) return;

        button.classList.add('is-completed');
        const label = button.getAttribute('aria-label') || '';
        const suffix = unitData.ui.partOpenedSuffix;
        if (!label.includes(suffix)) button.setAttribute('aria-label', `${label} ${suffix}`);
    });

    if (opened === total && !unitState.isFormStructureComplete) {
        unitState.isFormStructureComplete = true;

        const continueBtn = document.getElementById('continue-btn');
        if (continueBtn) continueBtn.hidden = false;
    }
}


/* =========================================
   6a. Veteran track: examples of requests returned for completion
   The examples are built from the template in index.html and the texts in unitData.examples. Revealed in order:
   example 2 appears after example 1 is revealed, and section 4 opens after example 2 is revealed (spec-merhav.md, part C)
   ========================================= */

// Running a callback on the first opening only of a Collapse panel (after the animation ended).
// Used by the examples. The form structure (section 3) does not use Collapse since V3, but shares the principle:
// a first opening is counted once, and on restore everything is marked as revealed.
function onFirstShown(collapseEl, callback) {
    collapseEl?.addEventListener('shown.bs.collapse', callback, { once: true });
}

// Building the examples, wiring "לצפייה בדוגמאות" in the intro to example 1, and wiring the reveal of each example (on the first opening of its panel).
// "לצפייה בדוגמאות": first the list is revealed (showExamplesList), then the move (linkToSection) – the listeners run in wiring order.
// A repeated click only scrolls.
function initExamples() {
    buildExamples();
    const startLink = document.getElementById('examples-start-link');
    if (startLink) {
        startLink.addEventListener('click', showExamplesList);
        linkToSection(startLink, 'example-1');
    }
    getExampleItems().forEach((item, index) => {
        onFirstShown(getExamplePart(item, 'panel'), () => revealExample(index));
    });
}

// Revealing the examples list (#examples-list), which is hidden until "לצפייה בדוגמאות". Also called from revealExample,
// so on restore (at least one example revealed) the list is visible. A repeated call changes nothing.
function showExamplesList() {
    const list = document.getElementById('examples-list');
    if (list) list.hidden = false;
}

// The built examples (li in #examples-list), in order
function getExampleItems() {
    return Array.from(document.querySelectorAll('#examples-list > li'));
}

// One part inside an example, by data-example in the template (example-template). Also before the example was added to the page.
function getExamplePart(item, name) {
    return item.querySelector(`[data-example="${name}"]`);
}

// One example for each item in unitData.examples, from the template <template id="example-template">
function buildExamples() {
    const list = document.getElementById('examples-list');
    const template = document.getElementById('example-template');
    if (!list || !template) return;

    unitData.examples.forEach((example, index) => {
        list.appendChild(createExampleItem(template, example, index));
    });
}

// A copy of the template with the example's texts (textContent only): the heading in two lines,
// the opening, the rule surface, the instruction strip, the mistake fields (✗ + "(שגוי)") and the panel with the correct wording (✓ before its heading).
// The li and the h3 get an id (example-N, example-N-heading) so the yellow button of the previous example can reach them.
// Only the first example is visible at the start.
function createExampleItem(template, example, index) {
    const item = template.content.firstElementChild.cloneNode(true);

    item.id = `example-${index + 1}`;
    getExamplePart(item, 'heading').id = `${item.id}-heading`;
    getExamplePart(item, 'title').textContent = example.title;
    getExamplePart(item, 'topic').textContent = example.topic;
    getExamplePart(item, 'intro').textContent = example.intro;
    getExamplePart(item, 'rule').textContent = example.rule;
    getExamplePart(item, 'guide-text').textContent = example.guide;
    getExamplePart(item, 'legend').textContent = example.legend;
    fillExampleFields(getExamplePart(item, 'field'), example.fields);
    getExamplePart(item, 'correct-heading').textContent = example.correctHeading;
    getExamplePart(item, 'correct-heading').prepend(createMarkSymbol('correct'));
    getExamplePart(item, 'correct').textContent = example.correctText;
    setExampleNextLink(getExamplePart(item, 'next'), example.nextText, index);

    const panelId = `${item.id}-panel`;
    getExamplePart(item, 'panel').id = panelId;
    const button = getExamplePart(item, 'button');
    button.setAttribute('data-bs-target', `#${panelId}`);
    button.setAttribute('aria-controls', panelId);
    button.setAttribute('aria-label', example.wrongAriaLabel);

    item.hidden = index > 0;
    return item;
}

// The yellow button that replaces the instruction strip after the reveal: leads to the next example, and after the last one to section 4 (request check)
function setExampleNextLink(link, text, index) {
    const isLast = index === unitData.examples.length - 1;
    const targetId = isLast ? 'check' : `example-${index + 2}`;

    link.querySelector('[data-example="next-text"]').textContent = text;
    linkToSection(link, targetId);
}

// An in-page link (href="#targetId") that goes through navigateToSection: scrolling and focus to the target heading (<id>-heading).
// Used by "לצפייה בדוגמאות" in the intro and by the yellow button in each example.
function linkToSection(link, targetId) {
    link.href = `#${targetId}`;
    link.addEventListener('click', event => {
        event.preventDefault();
        navigateToSection(targetId);
    });
}

// The mistake fields inside the example button: the field row from the template for the first field, and a copy of it for each extra field.
// In each field: the label, the value (empty = not filled), and next to it – outside the red frame – ✗ in a circle and a visible "(שגוי)".
function fillExampleFields(fieldRow, fields) {
    const rows = fields.map((field, i) => (i === 0 ? fieldRow : fieldRow.cloneNode(true)));
    rows.forEach((row, i) => {
        row.querySelector('[data-example="field-label"]').textContent = fields[i].label;
        row.querySelector('[data-example="field-value"]').textContent = fields[i].value;
        row.querySelector('[data-example="field-row"]').appendChild(createChoiceMark('wrong', true));
    });
    fieldRow.after(...rows.slice(1));
}

// Revealing an example (once): the display switches to the "after the click" state (showExampleRevealed), and the next example appears.
// After the last example: section 4 opens (including the link and the practice meter) and the state is saved – no scrolling; the yellow button leads to it.
function revealExample(index) {
    if (index < unitState.revealedExamples) return;   // already revealed (for example after a restore)

    const items = getExampleItems();
    unitState.revealedExamples = index + 1;
    showExamplesList();   // on restore the list is still hidden
    showExampleRevealed(items[index]);

    const nextItem = items[index + 1];
    if (nextItem) {
        nextItem.hidden = false;
        return;
    }
    unlockSection('check');
    saveProgress();   // the opened section is saved in suspend_data (no interactions)
}

// The "after the click" state of an example: the instruction strip disappears, the yellow button appears
// (after the form; from 992px below the text column, in CSS), and the mistake button loses its "clickable" cue (is-revealed in style.css).
// The heading, the opening and the rule surface do not change. Also used by the restore (through revealExample).
function showExampleRevealed(item) {
    if (!item) return;

    item.classList.add('is-revealed');
    getExamplePart(item, 'guide').hidden = true;
    getExamplePart(item, 'next').hidden = false;
}

// Restore: all the examples are revealed and their panels are open, with no animation. revealExample does not save during the restore (isRestoring).
// Bootstrap reads the panel state (.show) on the first click, so a click after the restore closes it as usual.
function restoreExamples() {
    getExampleItems().forEach((item, index) => {
        item.querySelector('[data-example="panel"]')?.classList.add('show');
        item.querySelector('[data-example="button"]')?.setAttribute('aria-expanded', 'true');
        revealExample(index);
    });
}


/* =========================================
   7. Section 4: check questions
   Before "להצגת השאלות" only the heading, the intro, the button and Noa's form are shown. The questions are shown one by one:
   after the check in question 1 "לשאלה הבאה" appears, and question 2 (by track) replaces it on the screen.
   From 992px the questions column is sticky (index.html). The spec: spec-merhav.md and scorm-spec-merhav.md, part 9
   ========================================= */

// The definition in data.js of a question slot: q1 – shared, q2 – the track's question (tracks[].question2).
// trackId is needed in the suspend_data check, which runs before the track is set in unitState.
function getQuestionData(slotId, trackId = unitState.track) {
    const questionId = slotId === 'q2' ? getTrackData(trackId)?.question2 : slotId;
    return unitData.questions.find(question => question.id === questionId);
}

// Section 4: Noa's form values, the "להצגת השאלות" and "לשאלה הבאה" buttons, and tracking the height of the questions column
// against the screen height (its sticking from 992px): when its content changes, and when the window resizes
function initCheckSection() {
    fillCheckForm({});

    document.getElementById('show-questions-btn')?.addEventListener('click', () => {
        showQuestionsArea();
        document.getElementById('q1-legend')?.focus();
    });
    document.getElementById('next-question-btn')?.addEventListener('click', () => {
        showQuestion2();
        document.getElementById('q2-legend')?.focus();
    });

    initCorrectOrderPlacement();
    initPracticeMeterPlacement();
    getDesktopQuery().addEventListener('change', syncQuestion1Layout);
    document.getElementById('q2-options')?.addEventListener('keydown', handleSequenceKey);
    initSequencePointerEvents();
    window.addEventListener('resize', updateQuestionsSticky);
    const column = document.getElementById('check-questions-column');
    if (column && 'ResizeObserver' in window) {
        const observer = new ResizeObserver(updateQuestionsSticky);
        observer.observe(column);
        const questions = document.getElementById('check-questions');
        if (questions) observer.observe(questions);
    }
}

// The form in section 4: Noa's values from data.js, and over them the values the question replaces (checkFormValues)
function fillCheckForm(overrides) {
    const values = { ...unitData.checkForm.values, ...overrides };
    document.querySelectorAll('[data-check-field]').forEach(control => {
        control.value = values[control.dataset.checkField] ?? '';
    });
}

// The questions column sticks (Bootstrap sticky-lg-top, active only from 992px) only as long as it fits in the screen height
// below the navigation bar. Taller (for example after feedback) – the sticking is cancelled and the page scrolls as usual, with no inner scrolling.
// The bar height is taken from the computed top of the column (.below-navbar), so there is no hard-coded value here.
function updateQuestionsSticky() {
    const column = document.getElementById('check-questions-column');
    if (!column) return;
    const section = document.getElementById('check');
    if (section.classList.contains('merhav-check-order')
        || section.classList.contains('merhav-check-q1')) {
        column.classList.remove('sticky-lg-top');
        return;
    }

    const stickyTop = parseFloat(getComputedStyle(column).top) || 0;
    const fitsScreen = column.offsetHeight <= window.innerHeight - stickyTop;
    column.classList.toggle('sticky-lg-top', fitsScreen);
}

// After "בדיקה": first the sticking is recalculated (the feedback made the column taller; the ResizeObserver runs only after painting),
// and then the view scrolls – in question 2 after an attempt to "להמשך לתרגול" (so both the feedback and the button are visible),
// and in any other case to the feedback. Also when the "הסדר הנכון" diagram is shown inside the questions column (below 992px) – to the feedback,
// because the diagram is between the feedback and the button. block: 'nearest' – what is already visible does not move.
function revealCheckResult(questionId, isAttempt) {
    updateQuestionsSticky();
    if (questionId === 'q2' && getQuestionData(questionId)?.type === 'sequence') return;

    const order = document.getElementById('correct-order');
    const isOrderInQuestions = Boolean(order) && !order.hidden && Boolean(order.closest('#check-questions-column'));
    const toContinue = questionId === 'q2' && isAttempt && !isOrderInQuestions;
    const targetId = toContinue ? 'practice-continue' : `feedback-${questionId}`;
    document.getElementById(targetId)?.scrollIntoView({
        block: 'nearest',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth'
    });
}

// Reveal once: the illustration and the intro are hidden, Noa's form and question 1 are shown; also on restore, without focus.
// The practice meter is revealed here (and not when section 4 opens), and on mobile it is moved to the comprehension questions anchor
function showQuestionsArea() {
    const questions = document.getElementById('check-questions');
    if (!questions || !questions.hidden) return;
    questions.hidden = false;
    document.getElementById('check-standard-layout').hidden = false;
    document.getElementById('check-intro-text').classList.remove('col-lg-6');
    setCheckFormVisible(true);
    ['check-intro', 'show-questions-btn', 'check-intro-art'].forEach(id => {
        const element = document.getElementById(id);
        if (element) element.hidden = true;
    });
    syncQuestion1Layout();
    document.querySelector('.practice-meter-track')?.removeAttribute('hidden');
    syncPracticeMeterPlacement();
}

// Question 1 layout only; the form compactness is shared with veteran question 2 on desktop too, and removed on mobile
function syncQuestion1Layout() {
    const section = document.getElementById('check');
    const card = document.getElementById('card-q1');
    const active = getDesktopQuery().matches && !card.hidden
        && !document.getElementById('check-questions').hidden;
    section.classList.toggle('merhav-check-q1', active);
    const content = section.querySelector('.practice-stage-content');
    ['d-grid', 'gap-4', 'align-items-start'].forEach(name => content.classList.toggle(name, active));
    ['check-form-column', 'check-questions-column'].forEach(id => {
        const column = document.getElementById(id);
        ['w-100', 'px-0', 'mt-0'].forEach(name => column.classList.toggle(name, active));
    });
    card.classList.toggle('mb-4', !active);
    document.getElementById('check-heading').classList.toggle('mb-0', active);
    const compact = active || (getDesktopQuery().matches && unitState.track === 'veteran'
        && !document.getElementById('card-q2').hidden);
    syncCheckFormCompact(compact);
    updateQuestionsSticky();
}

// The same form view in both choice questions on desktop; no change to the form values or the question layout
function syncCheckFormCompact(active) {
    document.getElementById('check-form-doc').classList.toggle('merhav-form-compact', active);
    document.querySelector('#check-form-doc .merhav-form-doc-body').classList.toggle('gap-4', !active);
    syncCheckFormFieldColumns(active);
}

// Temporary column classes only; the order, the ids, the values and the two rows of the need explanation do not change
function syncCheckFormFieldColumns(active) {
    ['fullName', 'role', 'branch', 'requestDate'].forEach(id => {
        document.getElementById(`check-${id}`).parentElement.classList.toggle('col-xl-4', active);
    });
    document.getElementById('check-need').parentElement.classList.toggle('col-xl-8', active);
}

// Building the track's question 2 from data.js: the wording, the instruction, the answers / steps from the template, the line about the form and the counter.
// Called from applyTrack ("המשך" and restore). A question with no definition – is not built.
function buildQuestion2(trackId) {
    const question = getQuestionData('q2', trackId);
    const optionsList = document.getElementById('q2-options');
    if (!question || !optionsList) return;

    setTextById('q2-text', question.text);
    setTextById('q2-instruction', question.instruction);
    document.getElementById('q2-instruction').hidden = !question.instruction;
    buildQuestionOptions(optionsList, question);
    const isSequence = question.type === 'sequence';
    const help = document.getElementById('q2-order-help');
    const hint = document.getElementById('q2-order-check-hint');
    help.textContent = question.ordering?.help || '';
    hint.textContent = question.ordering?.checkHint || '';
    help.hidden = !isSequence;
    hint.hidden = !isSequence;
    if (isSequence) {
        refreshSequenceLabels();
        syncSequenceCheckButton();
    }

    const note = document.getElementById('q2-form-note');
    if (note) {
        note.textContent = question.formNote || '';
        note.hidden = !question.formNote;
    }
    const legend = document.getElementById('q2-legend');
    // In the ordering question the instruction after the legend is hidden, so it does not clear the Bootstrap RTL float
    legend?.classList.toggle('float-none', question.type === 'sequence');
    if (legend) setDescribedBy(legend, 'q2-form-note', Boolean(question.formNote));

    const counter = document.getElementById('q2-counter');
    if (counter) counter.hidden = !question.selectionCounter;
    updateSelectionCounter('q2', question, 0);
}

// Building the options list: checkboxes with no change, or fixed places in a semantic list
function buildQuestionOptions(optionsList, question) {
    const isSequence = question.type === 'sequence';
    const template = document.getElementById(isSequence ? 'sequence-step-template' : 'choice-option-template');
    if (!template) return;
    const rows = question.options.map((option, index) => isSequence
        ? createSequenceSlot(template, option, index, question) : createQuestionOption(template, question, option));
    if (!isSequence) {
        optionsList.replaceChildren(...rows);
        return;
    }
    const list = document.createElement('ol');
    list.className = 'list-unstyled d-flex flex-column gap-2 merhav-sequence mb-3';
    list.setAttribute('role', 'list');
    list.setAttribute('aria-labelledby', 'q2-legend');
    list.append(...rows);
    optionsList.replaceChildren(list);
}

// One row from the choice template for veterans; data-option-id for the feedback marks. textContent only.
function createQuestionOption(template, question, option) {
    const row = template.content.firstElementChild.cloneNode(true);
    const control = row.querySelector('input, select');
    const label = row.querySelector('label');
    const controlId = `q2-opt-${option.id}`;

    row.dataset.optionId = option.id;
    control.id = controlId;
    label.htmlFor = controlId;
    label.textContent = option.text;

    control.value = option.id;
    return row;
}

// A fixed place with a number and a step card that can be moved between the places. question: the question definition from buildQuestionOptions
function createSequenceSlot(template, option, index, question) {
    const slot = template.content.firstElementChild.cloneNode(true);
    slot.querySelector('[data-sequence-number]').textContent = String(index + 1);
    const button = slot.querySelector('button');
    button.dataset.optionId = option.id;
    button.setAttribute('aria-pressed', 'false');
    button.querySelector('[data-sequence-text]').textContent = option.text;
    button.querySelector('.merhav-order-drag-label').textContent = question.ordering.dragging;
    return slot;
}

// The ordering cards by the current order of the places, with no numbers or feedback texts
function getSequenceCards() {
    return Array.from(document.querySelectorAll('#q2-options .merhav-step'));
}

// The step name and the current place, for a label and an announcement, from the data only.
// cards (optional): the list of cards already fetched, so it is not fetched again for each card
function sequenceMessage(card, event, cards = getSequenceCards()) {
    const question = getQuestionData('q2');
    return fillTemplate(question.ordering[event], {
        text: question.options.find(option => option.id === card.dataset.optionId).text,
        position: cards.indexOf(card) + 1,
        total: cards.length
    });
}

// Updating the accessible name of each card after the order changes, with no saving or reporting
function refreshSequenceLabels() {
    const cards = getSequenceCards();
    cards.forEach(card => card.setAttribute('aria-label', sequenceMessage(card, 'position', cards)));
}

// An announcement in a region separate from the check feedback, without changing the answer state
function announceSequence(card, event) {
    document.getElementById('q2-order-status').textContent = sequenceMessage(card, event);
}

// Lifting a card: a snapshot of the order for cancelling, and blocking submission until the drop
function liftSequenceCard(card) {
    sequenceState.original = getSequenceCards();
    sequenceState.lifted = card;
    card.classList.add('is-lifted');
    card.setAttribute('aria-pressed', 'true');
    syncSequenceCheckButton();
    announceSequence(card, 'lifted');
}

// "בדיקה" in the ordering question: off during a lift and until the first drop that moved a card to another place (hasMoved).
// Until then the screen reader instruction is linked to each card (aria-describedby), and afterwards it is removed from the link. Not saved and not reported.
function syncSequenceCheckButton() {
    const waiting = !sequenceState.hasMoved;
    document.querySelector('#form-q2 .check-btn').disabled = waiting || Boolean(sequenceState.lifted);
    getSequenceCards().forEach(card => setDescribedBy(card, 'q2-order-check-hint', waiting));
}

// Placing the cards in the fixed places by a given order; the numbers themselves do not move.
// arranging: moving a focused card in the DOM may send focusout, which should not cancel the lift
function arrangeSequenceCards(cards) {
    const slots = document.querySelectorAll('#q2-options .merhav-sequence > li');
    sequenceState.arranging = true;
    cards.forEach((card, index) => slots[index].appendChild(card));
    sequenceState.arranging = false;
    refreshSequenceLabels();
}

// The same card insertion into a place for keyboard and pointer; touch does not cause extra focus scrolling
function moveSequenceTo(target) {
    const card = sequenceState.lifted;
    const cards = getSequenceCards();
    const index = cards.indexOf(card);
    if (!card || target === index || target < 0 || target >= cards.length) return;
    cards.splice(index, 1);
    cards.splice(target, 0, card);
    arrangeSequenceCards(cards);
    card.focus({ preventScroll: sequenceState.pointerId !== null });
    announceSequence(card, 'moved');
}

// Dropping or cancelling a lift; only cancelling restores the order from the start of the action. A drop at another place enables "בדיקה" (hasMoved).
// keepFocus = false only when focus leaves (focusout), so focus is not returned to the card
function finishSequenceCard(cancelled, keepFocus = true) {
    const card = sequenceState.lifted;
    if (!card) return;
    stopSequencePointer();
    if (cancelled) arrangeSequenceCards(sequenceState.original);
    else if (getSequenceCards().indexOf(card) !== sequenceState.original.indexOf(card)) sequenceState.hasMoved = true;
    card.classList.remove('is-lifted');
    card.setAttribute('aria-pressed', 'false');
    sequenceState.lifted = null;
    sequenceState.original = [];
    syncSequenceCheckButton();
    if (keepFocus) card.focus({ preventScroll: true });
    announceSequence(card, cancelled ? 'cancelled' : 'dropped');
}

// Keyboard: moving with the arrows and cancelling with Escape. Space and Enter go through the button's native click (handleSequenceClick),
// and a held press does not repeat. During a pointer drag only Escape and Tab are allowed (leaving cancels through focusout)
function handleSequenceKey(event) {
    const card = event.target.closest('.merhav-step');
    if (!card || isQuestionAnswered('q2')) return;
    if (sequenceState.pointerId !== null && !['Escape', 'Tab'].includes(event.key)) {
        event.preventDefault();
        return;
    }
    if (event.key === ' ' || event.key === 'Enter') {
        sequenceState.suppressClick = false;
        if (event.repeat) event.preventDefault();
        return;
    }
    if (!sequenceState.lifted || !['ArrowUp', 'ArrowDown', 'Escape'].includes(event.key)) return;
    event.preventDefault();
    if (event.key === 'Escape') finishSequenceCard(true);
    else moveSequenceTo(getSequenceCards().indexOf(sequenceState.lifted) + (event.key === 'ArrowUp' ? -1 : 1));
}

// One tap (click from a mouse, touch, keyboard or screen reader): lift, insert at another card's place and drop, or drop on the same card
function handleSequenceClick(event) {
    if (sequenceState.suppressClick) {
        sequenceState.suppressClick = false;
        return;
    }
    const card = event.target.closest('.merhav-step');
    if (!card || isQuestionAnswered('q2') || sequenceState.pointerId !== null) return;
    const lifted = sequenceState.lifted;
    if (!lifted) {
        liftSequenceCard(card);
        card.focus({ preventScroll: true });
        return;
    }
    if (card !== lifted) moveSequenceTo(getSequenceCards().indexOf(card));
    finishSequenceCard(false);
}

// Cancelling a lift when focus leaves the steps list (Tab, a tap outside the list); not while moving in the DOM and not when switching to another window
function handleSequenceFocusOut(event) {
    const list = document.getElementById('q2-options');
    if (!sequenceState.lifted || sequenceState.arranging || !document.hasFocus()) return;
    if (event.relatedTarget && list.contains(event.relatedTarget)) return;
    finishSequenceCard(true, false);
}

// Capture on a container that does not move with the card; every end, including window loss, goes through the same cleanup.
// After a drag the next click does not count as a tap; a pending press is cancelled on every release, also outside the list
function initSequencePointerEvents() {
    const list = document.getElementById('q2-options');
    if (!list) return;
    list.addEventListener('click', handleSequenceClick);
    list.addEventListener('focusout', handleSequenceFocusOut);
    list.addEventListener('pointerdown', startSequencePointer);
    list.addEventListener('pointermove', updateSequencePointer);
    list.addEventListener('pointerup', event => {
        if (event.pointerId !== sequenceState.pointerId) return;
        updateSequencePointer(event);
        finishSequenceCard(false);
        sequenceState.suppressClick = true;
    });
    ['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, () => {
        sequenceState.pending = null;
    }));
    list.addEventListener('pointercancel', event => {
        if (event.pointerId === sequenceState.pointerId) finishSequenceCard(true);
    });
    list.addEventListener('lostpointercapture', event => {
        if (event.target === list && event.pointerId === sequenceState.pointerId
            && !list.hasPointerCapture(event.pointerId)) finishSequenceCard(true);
    });
    window.addEventListener('blur', cancelSequencePointer);
    window.addEventListener('resize', cancelSequencePointer);
    document.addEventListener('visibilitychange', () => {
        if (document.hidden) cancelSequencePointer();
    });
}

// A primary press on a card is recorded as pending; the drag starts only after a movement beyond the threshold (updateSequencePointer).
// With a mouse and with touch from the whole card; with touch, scrolling only outside the cards (touch-action in CSS). No submission or saving.
// preventDefault on every card: the press does not move focus (in Safari this would cancel a lift through focusout); the click and the scrolling are kept
function startSequencePointer(event) {
    const card = event.target.closest('.merhav-step');
    sequenceState.suppressClick = false;
    if (!card || card.matches(':disabled') || event.button !== 0 || !event.isPrimary
        || isQuestionAnswered('q2')) return;
    event.preventDefault();
    if (sequenceState.lifted) return;
    sequenceState.pending = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, card: card };
}

// Starting a drag after the threshold: lift, capture on the container and edge scrolling
function beginSequenceDrag(card, event) {
    sequenceState.pending = null;
    liftSequenceCard(card);
    sequenceState.pointerId = event.pointerId;
    sequenceState.pointerY = event.clientY;
    const capture = document.getElementById('q2-options');
    try {
        capture.setPointerCapture(event.pointerId);
    } catch {
        finishSequenceCard(true);
        return;
    }
    document.documentElement.classList.add('merhav-order-pointer-dragging');
    card.focus({ preventScroll: true });
    sequenceState.frame = requestAnimationFrame(scrollSequencePointer);
}

// A pending press that passed the threshold becomes a drag; during a drag the target is the place whose center is closest to the pointer
function updateSequencePointer(event) {
    const pending = sequenceState.pending;
    if (pending && event.pointerId === pending.pointerId && Math.hypot(event.clientX - pending.x,
        event.clientY - pending.y) >= SEQUENCE_DRAG.startDistance) beginSequenceDrag(pending.card, event);
    if (event.pointerId !== sequenceState.pointerId) return;
    event.preventDefault();
    sequenceState.pointerY = event.clientY;
    updateSequenceDestination();
}

// Insertion into a place from live measurements of the fixed places, without setting visual values in JS.
// slots (optional): the places already fetched in the current frame (scrollSequencePointer)
function updateSequenceDestination(slots = Array.from(document.querySelectorAll('#q2-options .merhav-sequence > li'))) {
    let target = 0;
    let distance = Infinity;
    slots.forEach((slot, index) => {
        const rect = slot.getBoundingClientRect();
        const delta = Math.abs(sequenceState.pointerY - (rect.top + rect.height / 2));
        if (delta < distance) {
            target = index;
            distance = delta;
        }
    });
    moveSequenceTo(target);
}

// Edge scrolling distance per frame from a row height and the screen/navigation bar boundaries, with no new design sizes.
// slots: the fixed places, fetched once in each frame in scrollSequencePointer
function sequenceScrollDelta(elapsed, slots) {
    const first = slots[0]?.getBoundingClientRect();
    const last = slots[slots.length - 1]?.getBoundingClientRect();
    if (!first || !last) return 0;
    const top = document.querySelector('.navbar')?.getBoundingClientRect().bottom || 0;
    const bottom = window.innerHeight;
    const band = Math.min(first.height, (bottom - top) / 4);
    if (band <= 0) return 0;
    const y = sequenceState.pointerY;
    const up = first.top < top ? Math.max(0, Math.min(1, (top + band - y) / band)) : 0;
    const down = last.bottom > bottom ? Math.max(0, Math.min(1, (y - bottom + band) / band)) : 0;
    return (down - up) * band * elapsed / SEQUENCE_SCROLL.travelMs;
}

// Immediate and controlled scrolling only during capture; a release cancels the next frame and no animation is pending.
// The places are fetched once and used both for the edge scrolling and for choosing the place
function scrollSequencePointer(time) {
    if (sequenceState.pointerId === null) return;
    const elapsed = Math.min(time - (sequenceState.frameTime ?? time), SEQUENCE_SCROLL.maxFrameMs);
    sequenceState.frameTime = time;
    const slots = Array.from(document.querySelectorAll('#q2-options .merhav-sequence > li'));
    const delta = sequenceScrollDelta(elapsed, slots);
    if (delta) {
        window.scrollBy({ top: delta, behavior: 'instant' });
        updateSequenceDestination(slots);
    }
    sequenceState.frame = requestAnimationFrame(scrollSequencePointer);
}

// Cancelling the pointer only when the window/geometry changes; a keyboard lift stays independent
function cancelSequencePointer() {
    sequenceState.pending = null;
    if (sequenceState.pointerId !== null) finishSequenceCard(true);
}

// Resetting the state before release so the expected lostpointercapture does not cancel a valid drop
function stopSequencePointer() {
    const id = sequenceState.pointerId;
    sequenceState.pointerId = null;
    if (sequenceState.frame !== null) cancelAnimationFrame(sequenceState.frame);
    sequenceState.frame = null;
    sequenceState.frameTime = null;
    document.documentElement.classList.remove('merhav-order-pointer-dragging');
    const capture = document.getElementById('q2-options');
    if (id !== null && capture?.hasPointerCapture(id)) capture.releasePointerCapture(id);
}

// Filling "שאלה X מתוך Y" at the start of the heading (legend) of each question. Y = the number of slots (2), in both tracks.
function initQuestionCounters() {
    const total = QUESTION_SLOTS.length;

    document.querySelectorAll('[data-question-number]').forEach(label => {
        label.textContent = fillTemplate(unitData.ui.questionCounter, {
            current: label.dataset.questionNumber,
            total: total
        });
    });
}

// One submit listener for each question form ("בדיקה" or Enter).
// Changing an answer (before the attempt) clears the "יש לבחור..." message and keeps the selection limit.
// After the attempt the question is locked, so a change event no longer happens.
function initQuestionHandlers() {
    document.querySelectorAll('form[data-question-id]').forEach(form => {
        const questionId = form.dataset.questionId;

        form.addEventListener('submit', e => {
            e.preventDefault();
            handleQuestionCheck(questionId);
        });

        form.addEventListener('change', () => {
            clearQuestionHighlights(questionId);
            const feedbackArea = document.getElementById(`feedback-${questionId}`);
            if (feedbackArea) feedbackArea.innerHTML = '';
            enforceSelectionRules(questionId);
        });
    });
}

// Checking a question and showing feedback. Each question has one answer attempt:
// - A "בדיקה" that does not meet the condition (empty: no answer or fewer than 3 selections; in ordering all the steps are always in the list) is not an attempt:
//   a message is shown, and nothing is locked or opened.
// - After an attempt (correct / partial / wrong) the question is locked, and after question 1 "לשאלה הבאה" appears for every result.
function handleQuestionCheck(questionId) {
    if (isQuestionAnswered(questionId)) return;   // guard: a question already answered is not checked again
    if (questionId === 'q2' && sequenceState.lifted) return;

    const evaluation = checkQuestion(questionId);
    if (!evaluation) return;

    displayFeedback(questionId, evaluation);
    if (evaluation.status === 'empty') {
        revealCheckResult(questionId, false);
        return;
    }

    lockQuestion(questionId);
    renderCorrectOrder(questionId, evaluation);
    reportQuestionInteraction(questionId, evaluation);   // reporting to the LMS (outside the LMS and in review mode nothing is sent)

    if (questionId === 'q1') showNextQuestionButton();

    updatePracticeProgress();
    updatePracticeContinueButton();
    revealCheckResult(questionId, true);   // last: after the "להמשך לתרגול" button appeared
}

// true after the question's only answer attempt (correct / partial / wrong). null and empty = not answered yet
function isQuestionAnswered(questionId) {
    const status = unitState.questions[questionId]?.status;
    return status === 'correct' || status === 'partial' || status === 'wrong';
}

// Locking a question after the attempt through the fieldset; in ordering only, the check is hidden and the feedback gets focus
// The selection, the ✓ / ✗ marks and the feedback stay on the screen.
function lockQuestion(questionId) {
    const form = document.getElementById(`form-${questionId}`);
    if (!form) return;

    const fieldset = form.querySelector('fieldset');
    if (fieldset) fieldset.disabled = true;

    const checkBtn = form.querySelector('.check-btn');
    if (checkBtn) checkBtn.disabled = true;
    if (getQuestionData(questionId)?.type === 'sequence') {
        const feedbackArea = form.querySelector('.feedback-area');
        checkBtn.hidden = true;
        feedbackArea.setAttribute('role', 'status');
        feedbackArea.setAttribute('tabindex', '-1');
        getSequenceCards().forEach(card => {
            card.removeAttribute('aria-label');
            card.removeAttribute('aria-pressed');
            card.removeAttribute('aria-describedby');
            card.parentElement.querySelector('[data-sequence-number]').removeAttribute('aria-hidden');
        });
        if (!lmsState.isRestoring) feedbackArea.focus({ preventScroll: true });
    }
}

// Selection limit before the check in multiple choice; in ordering all the places are always full. A question already answered is locked.
function enforceSelectionRules(questionId) {
    const question = getQuestionData(questionId);
    if (!question || isQuestionAnswered(questionId)) return;

    if (question.requiredSelections) enforceMaxSelections(questionId, question);
}

// Selection limit (requiredSelections in data.js, in veteran question 2: 3). When the maximum is reached,
// the unchecked boxes are locked, and unchecking opens them. The "נבחרו X מתוך 3" counter is updated (aria-live).
function enforceMaxSelections(questionId, question) {
    const inputs = Array.from(document.querySelectorAll(`input[name="${questionId}"]`));
    const checkedCount = inputs.filter(input => input.checked).length;
    const isFull = checkedCount >= question.requiredSelections;

    inputs.forEach(input => {
        input.disabled = isFull && !input.checked;
    });
    updateSelectionCounter(questionId, question, checkedCount);
}

// "נבחרו X מתוך Y" below the answers (only in a question with selectionCounter in data.js)
function updateSelectionCounter(questionId, question, count) {
    const counter = document.getElementById(`${questionId}-counter`);
    if (!counter || !question.selectionCounter) return;

    counter.textContent = fillTemplate(question.selectionCounter, {
        count: count,
        max: question.requiredSelections
    });
}

// The selected answers (radio / checkbox): their values, in display order
function readCheckedAnswer(questionId) {
    return Array.from(document.querySelectorAll(`input[name="${questionId}"]:checked`)).map(input => input.value);
}

// Order question: the same answer structure as the old interface, now by the card's place in the DOM
function readSequenceAnswer(questionId, question) {
    return Array.from(document.querySelectorAll(`#form-${questionId} .merhav-step`))
        .map(card => card.dataset.optionId);
}

// Comparing the answer to the answer in data.js (the definition by track, getQuestionData).
// Status: empty (does not meet the check condition) / correct / partial / wrong.
// Radio and checkboxes – evaluateChoices; order question – evaluateSequence.
function checkQuestion(questionId) {
    const question = getQuestionData(questionId);
    if (!question) return null;

    const evaluation = question.type === 'sequence'
        ? evaluateSequence(question, readSequenceAnswer(questionId, question))
        : evaluateChoices(question, readCheckedAnswer(questionId));

    // Saving the result in the state (the progress meter, "להמשך לתרגול", and in G6 – the score by correctCount)
    const state = unitState.questions[questionId];
    if (state) {
        state.status = evaluation.status;
        state.selected = evaluation.selected;
        state.correctCount = evaluation.correctSelected.length;
    }

    evaluation.feedbackText = question.feedback[evaluation.status] || '';
    return evaluation;
}

// Radio / checkboxes. empty: no answer, or fewer than requiredSelections selections (in veteran question 2: 3).
// correct: all the correct answers and no wrong one. wrong: no correct answer. Otherwise partial.
function evaluateChoices(question, selected) {
    const correctSelected = selected.filter(val => question.correct.includes(val));
    const wrongSelected = selected.filter(val => !question.correct.includes(val));

    let status = 'empty';
    if (selected.length >= (question.requiredSelections || 1)) {
        const isFullyCorrect = correctSelected.length === question.correct.length && wrongSelected.length === 0;
        if (isFullyCorrect) status = 'correct';
        else if (correctSelected.length === 0) status = 'wrong';
        else status = 'partial';
    }

    return {
        status: status,
        selected: selected,
        correctSelected: correctSelected,
        wrongSelected: wrongSelected,
        // Correct answers the learner did not choose (used only for display: displayFeedback marks them with ✓)
        correctMissed: question.correct.filter(val => !selected.includes(val))
    };
}

// Order question (new track). selected = the step ids by the order of the cards in places 1–5 (readSequenceAnswer).
// empty: a step is missing (a guard only – in ordering all the steps are always in the list). A "correct" step = in its place in question.correct.
// correct: all the steps in place. wrong: no step in place. Otherwise partial. There is no "correct not chosen" (correctMissed is empty).
function evaluateSequence(question, selected) {
    const isComplete = selected.length === question.correct.length && selected.every(Boolean);
    const correctSelected = isComplete ? selected.filter((id, index) => question.correct[index] === id) : [];
    const wrongSelected = isComplete ? selected.filter((id, index) => question.correct[index] !== id) : [];

    let status = 'empty';
    if (isComplete) {
        if (correctSelected.length === question.correct.length) status = 'correct';
        else if (correctSelected.length === 0) status = 'wrong';
        else status = 'partial';
    }

    return {
        status: status,
        selected: selected,
        correctSelected: correctSelected,
        wrongSelected: wrongSelected,
        correctMissed: []
    };
}

// Showing the feedback alert, and for every result (except empty) marking ✓ / ✗:
// ✓ on every correct answer – both chosen and not chosen (correctMissed, in wrong and in partial), ✗ on a chosen wrong answer.
// A correct answer that was not chosen gets the same class (choice-correct) and the 'missed' mark from unitData.ui.choiceMarks:
// ✓ with "(זו התשובה הנכונה)" instead of "(נכון)". The color difference is in CSS only: a chosen tile gets a full fill,
// and a tile that was not chosen only a thick green frame (:has(:checked), 12.12.2026). In the ordering question correctMissed is empty.
// Found by data-option-id; in choice the mark is in the label, and in ordering it is a separate sibling with a description hidden for the screen reader
function displayFeedback(questionId, evaluation) {
    const feedbackArea = document.getElementById(`feedback-${questionId}`);
    if (!feedbackArea || !evaluation) return;

    clearQuestionHighlights(questionId);
    renderFeedbackAlert(feedbackArea, evaluation.status, evaluation.feedbackText);

    if (evaluation.status === 'empty') return;

    const markGroups = [
        { type: 'correct', values: evaluation.correctSelected },
        { type: 'wrong', values: evaluation.wrongSelected },
        { type: 'correct', mark: 'missed', values: evaluation.correctMissed || [] }   // mark: the mark text, if different from type
    ];

    markGroups.forEach(group => {
        group.values.forEach(val => {
            const row = document.querySelector(`#form-${questionId} [data-option-id="${val}"]`);
            const label = row?.querySelector('label, [data-sequence-text]');
            if (!label) return;

            row.classList.add(`choice-${group.type}`);
            const mark = createChoiceMark(group.mark || group.type);
            if (row.matches('.merhav-step')) mark.classList.remove('ms-1');
            (row.matches('.merhav-step') ? row : label).appendChild(mark);
        });
    });
}

// Removing the green/red frames and the ✓ / ✗ marks from a question
function clearQuestionHighlights(questionId) {
    const form = document.getElementById(`form-${questionId}`);
    if (!form) return;

    form.querySelectorAll('[data-option-id]').forEach(el => el.classList.remove('choice-correct', 'choice-wrong'));
    form.querySelectorAll('.choice-mark').forEach(el => el.remove());
}

// "לשאלה הבאה" appears after the answer attempt in question 1 (for every result).
// Focus does not move, so the screen reader finishes reading the feedback.
function showNextQuestionButton() {
    const nextBtn = document.getElementById('next-question-btn');
    if (nextBtn) nextBtn.hidden = false;
}

// "לשאלה הבאה": question 2 replaces question 1 on the screen, and the form changes if the question has its own values
// (veterans: the SKU) or is hidden (new: hideCheckForm). Also used by the restore; the focus is set in the button's listener.
function showQuestion2() {
    const question = getQuestionData('q2');
    const cardQ2 = document.getElementById('card-q2');
    if (!question || !cardQ2) return;

    fillCheckForm(question.checkFormValues || {});
    setCheckFormVisible(!question.hideCheckForm);
    setSequenceLayout(question.type === 'sequence');
    const cardQ1 = document.getElementById('card-q1');
    if (cardQ1) cardQ1.hidden = true;
    cardQ2.hidden = false;
    syncQuestion1Layout();
    syncPracticeMeterPlacement();
}

// A dedicated Grid for the ordering question only; the same components move once and the DOM order stays the reading order on mobile
function setSequenceLayout(isSequence) {
    const section = document.getElementById('check');
    section.classList.toggle('merhav-check-order', isSequence);
    if (!isSequence) return;
    const layout = document.getElementById('check-order-layout');
    layout.hidden = false;
    ['check-intro-row', 'check-meter-slot', 'check-standard-layout'].forEach(id => {
        document.getElementById(id).hidden = true;
    });
    ['check-heading', 'card-q2', 'correct-order', 'practice-continue'].forEach(id => {
        const element = document.getElementById(id);
        if (element.parentElement !== layout) layout.appendChild(element);
    });
    document.getElementById('check-heading').after(document.getElementById('check-order-meter-slot'));
    ['card-q2', 'correct-order'].forEach(id => {
        document.getElementById(id).classList.add('p-3', 'p-lg-4');
    });
    // The spacing in the Grid comes from gap; Bootstrap's mt-4 is removed here, instead of an override in CSS
    ['practice-continue', 'correct-order'].forEach(id => {
        document.getElementById(id).classList.remove('mt-4');
    });
    updateQuestionsSticky();
}

// Noa's form is shown or hidden. When it is hidden, its column is hidden too – on mobile only (Bootstrap d-none d-lg-block),
// because on mobile an empty column adds space above the question. Today only the ordering question (hideCheckForm) hides the form,
// and then setSequenceLayout hides the whole regular layout and moves the diagram to its own Grid.
// The values in the form stay (fillCheckForm), only the display changes.
function setCheckFormVisible(isVisible) {
    const formDoc = document.getElementById('check-form-doc');
    if (formDoc) formDoc.hidden = !isVisible;

    const column = document.getElementById('check-form-column');
    column?.classList.toggle('d-none', !isVisible);
    column?.classList.toggle('d-lg-block', !isVisible);
}

// The "הסדר הנכון" diagram (correctOrder in the question definition in data.js): shown only for the showOn results (new: partial / wrong).
// The steps by question.correct, and the names from question.options – without writing them again. A question with no correctOrder – the diagram is hidden.
// Called after the check (handleQuestionCheck) and on restore / review mode (restoreQuestion). No aria-live: the feedback announces the order.
function renderCorrectOrder(questionId, evaluation) {
    const card = document.getElementById('correct-order');
    const list = document.getElementById('correct-order-list');
    const template = document.getElementById('order-step-template');
    if (!card || !list || !template) return;

    const question = getQuestionData(questionId);
    const settings = question?.correctOrder;
    const isShown = Boolean(settings) && settings.showOn.includes(evaluation.status);
    card.hidden = !isShown;
    if (!isShown) return;

    setTextById('correct-order-title', settings.title);
    list.replaceChildren(...question.correct.map((optionId, index) => {
        const option = question.options.find(item => item.id === optionId);
        return createOrderStep(template, index + 1, option?.text || '');
    }));
}

// One step in the diagram from the template: the visible number and the step name. textContent only.
function createOrderStep(template, number, text) {
    const step = template.content.firstElementChild.cloneNode(true);
    const [numberElement, textElement] = step.querySelectorAll('span');
    numberElement.textContent = String(number);
    textElement.textContent = text;
    return step;
}

// The diagram position by the screen width (getDesktopQuery).
// Updated when the width crosses the breakpoint value (window resize, zoom, rotation).
function initCorrectOrderPlacement() {
    const desktopQuery = getDesktopQuery();
    placeCorrectOrder(desktopQuery.matches);
    desktopQuery.addEventListener('change', event => placeCorrectOrder(event.matches));
}

// Before the ordering question opens, the default position is by width; after it opens the component stays in the Grid at all widths
function placeCorrectOrder(isDesktop) {
    const card = document.getElementById('correct-order');
    const column = document.getElementById('check-form-column');
    const continueWrapper = document.getElementById('practice-continue');
    if (!card || !column || !continueWrapper) return;
    if (document.getElementById('check').classList.contains('merhav-check-order')) return;

    if (isDesktop) column.appendChild(card);
    else continueWrapper.before(card);
}

// "להמשך לתרגול" is hidden until both questions were answered (regardless of the result). Also called on restore.
// The wrapper is hidden, and not only the button, so no empty space is left below the question.
function updatePracticeContinueButton() {
    const wrapper = document.getElementById('practice-continue');
    if (!wrapper) return;

    wrapper.hidden = !(isQuestionAnswered('q1') && isQuestionAnswered('q2'));
}


/* =========================================
   8. Section 5: the practice form (sending, manager email, passing to purchasing)
      and section 6: ending
   ========================================= */

// Preparing the practice form: today's date, "התחלה", submit (= passing to purchasing), sending, and clearing marks on edit
function initPracticeForm() {
    const practiceForm = document.getElementById('practice-form');
    if (!practiceForm) return;

    // Fields defined in data.js with autoFill: "today" get today's date
    unitData.practiceForm.fields.forEach(field => {
        const input = getPracticeInput(field.id);
        if (input && field.autoFill === 'today') input.value = getTodayIso();
    });

    const partCNote = document.getElementById('practice-partC-note');
    if (partCNote) partCNote.textContent = unitData.practiceForm.partCLockedNote;

    // "התחלה": shows the task, hides the button and moves to the task heading
    const startBtn = document.getElementById('practice-start-btn');
    const practiceTask = document.getElementById('practice-task');
    if (startBtn && practiceTask) {
        startBtn.addEventListener('click', () => {
            practiceTask.hidden = false;
            startBtn.hidden = true;
            updatePracticeProgress();
            refreshScrollSpy();
            navigateToSection('practice-task');
            saveProgress();   // "התחלה" is saved in suspend_data (no interactions)
        });
    }

    // "העברה לרכש" is the only submit button in the form (a click or Enter inside a field)
    const transferBtn = document.getElementById('practice-transfer-btn');
    practiceForm.addEventListener('submit', e => {
        e.preventDefault();
        if (transferBtn && transferBtn.disabled) return;
        transferToPurchasing();
    });

    // Editing a marked field removes its mark, and opens its stage button after a return
    practiceForm.addEventListener('input', e => {
        if (e.target.matches('.is-valid, .is-invalid')) clearFieldMark(e.target);
        unlockStageAfterEdit(e.target);
    });

    // "שליחה לאישור מנהל סניף" is type="button" with its own listener
    document.getElementById('practice-send-btn')?.addEventListener('click', sendForApproval);

    initCharCounter();
}

// The character counter in the "הסבר הצורך" field: "X/255" next to the label (aria-hidden), and the fixed text "עד 255 תווים"
// for the screen reader (visually-hidden, linked with aria-describedby in index.html). The maximum is taken from the field's maxlength.
// Updated on every input, and also when the value is set from the code (restorePracticeForm calls updateCharCounter).
function initCharCounter() {
    const input = getPracticeInput(CHAR_COUNTER_FIELD_ID);
    if (!input) return;

    const limitEl = document.getElementById(`${input.id}-limit`);
    if (limitEl) limitEl.textContent = fillTemplate(unitData.ui.charCounter.srLimit, { max: input.maxLength });

    input.addEventListener('input', updateCharCounter);
    updateCharCounter();   // also a value the browser restored by itself on reload (with no input event)
}

// Updating the counter from the field's current value. From warnAt characters and up the counter is emphasized (the is-near-limit class in style.css).
function updateCharCounter() {
    const input = getPracticeInput(CHAR_COUNTER_FIELD_ID);
    const counter = input && document.getElementById(`${input.id}-counter`);
    if (!counter) return;

    const { text, warnAt } = unitData.ui.charCounter;
    const count = input.value.length;   // the same count as maxlength
    counter.textContent = fillTemplate(text, { count: count, max: input.maxLength });
    counter.classList.toggle('is-near-limit', count >= warnAt);
}

// After a return, the stage button stays locked until an open field in its parts is changed (A-B for sending, A-C for passing),
// so that sending again without a fix does not count as an attempt
function unlockStageAfterEdit(input) {
    const field = unitData.practiceForm.fields.find(f => getPracticeInput(f.id) === input);
    if (!field) return;

    const { stage1, stage2, isSending } = unitState.practice;
    let buttonId = null;
    if (PRACTICE_STAGES.send.parts.includes(field.part) && !stage1.isApproved && !isSending) {
        buttonId = PRACTICE_STAGES.send.buttonId;
    } else if (PRACTICE_STAGES.transfer.parts.includes(field.part) && stage1.isApproved && !stage2.isApproved) {
        buttonId = PRACTICE_STAGES.transfer.buttonId;
    }

    const button = buttonId && document.getElementById(buttonId);
    if (button) button.disabled = false;
}

// Recording an attempt in a stage (stage1 / stage2): the result, and for each field the value as typed and the status.
// Called at the moment of the click. The data is used by the reporting to the LMS (spec, part 4).
function recordPracticeAttempt(evaluation) {
    const stageState = unitState.practice[PRACTICE_STAGES[evaluation.stage].stateKey];
    stageState.attempts.push({
        outcome: evaluation.status,
        fields: evaluation.results.map(r => ({ id: r.field.id, value: r.input.value, status: r.status }))
    });
}

// "שליחה לאישור מנהל סניף": checking the filling of parts A-B (no match to the scenario), recording the attempt,
// waiting with a spinner, and then the manager's email. After a return the button stays locked until a field in A-B is changed.
// try/finally makes sure the fields do not stay locked if something fails.
function sendForApproval() {
    if (unitState.practice.isSending || unitState.practice.stage1.isApproved) return;

    const evaluation = checkPracticeFields('send');
    // The approval date is set at the moment of the click, so it is saved in suspend_data together with the attempt.
    // This is the date that will be shown in the email and checked in part C.
    const approvalDateIso = evaluation.status === 'approved' ? getTodayIso() : null;
    if (approvalDateIso) unitState.practice.approvalDateIso = approvalDateIso;
    recordPracticeAttempt(evaluation);         // the attempt is recorded at the moment of the click, before the waiting
    reportPracticeAttempt('stage1');           // and sent to the LMS at the same moment (first mistakes + the manager's decision)
    updatePracticeProgress();                  // step 3 in the progress meter

    try {
        setSendingState(true);

        setTimeout(() => {
            try {
                displayPracticeFeedback(evaluation);

                const emailCard = showManagerEmail(evaluation.status, approvalDateIso);
                if (!emailCard) return;

                if (evaluation.status === 'approved') approveRequest(approvalDateIso);
                scrollAndFocus(emailCard, emailCard);
            } finally {
                setSendingState(false);
            }
        }, unitData.practiceForm.managerReplyDelayMs);
    } catch (error) {
        setSendingState(false);
        const sendBtn = document.getElementById('practice-send-btn');
        if (sendBtn) sendBtn.disabled = false;
        throw error;
    }
}

// Turning the spinner on/off: during the sending, the send button and the editable fields in parts A-B are locked.
// At the end the button is not opened: it opens only after an edit (unlockStageAfterEdit), and after approval it is hidden.
// Opening the fields at the end does not open A-B after approval, because approveRequest locks their fieldset
// (a fieldset with disabled locks all the fields inside it, regardless of each field's disabled).
function setSendingState(isSending) {
    unitState.practice.isSending = isSending;

    const sendBtn = document.getElementById('practice-send-btn');
    if (sendBtn && isSending) sendBtn.disabled = true;

    unitData.practiceForm.fields.forEach(field => {
        if ((field.part !== 'A' && field.part !== 'B') || field.autoFill) return;
        const input = getPracticeInput(field.id);
        if (input) input.disabled = isSending;
    });

    const statusArea = document.getElementById('practice-send-status');
    if (!statusArea) return;

    statusArea.innerHTML = '';
    if (!isSending) return;

    const spinner = document.createElement('span');
    spinner.className = 'spinner-border spinner-border-sm flex-shrink-0';
    spinner.setAttribute('aria-hidden', 'true');

    const text = document.createElement('span');
    text.textContent = unitData.practiceForm.loadingText;

    statusArea.append(spinner, text);
}

// Building the manager's email card and showing it ("returned" - returned, or "approved" - approved).
// The card stays on the screen, so the name and the date can be copied from it to part C.
function showManagerEmail(type, approvalDateIso) {
    const emailCard = document.getElementById('practice-email');
    if (!emailCard) return null;

    const emails = unitData.practiceForm.managerEmails;
    const email = emails[type];
    const isApproved = type === 'approved';

    emailCard.innerHTML = '';
    emailCard.classList.remove('merhav-tone-primary', 'merhav-tone-accent');
    emailCard.classList.add(isApproved ? 'merhav-tone-primary' : 'merhav-tone-accent');

    // Header: icon tile + "מאת:" + subject (the subject is the card's accessible name)
    const header = document.createElement('div');
    header.className = 'practice-email-header d-flex gap-3 align-items-start';

    const iconTile = document.createElement('span');
    iconTile.className = 'merhav-icon-tile flex-shrink-0';
    iconTile.appendChild(createSpriteIcon(isApproved ? 'icon-mail' : 'icon-return'));

    const fromLine = document.createElement('p');
    fromLine.className = 'small mb-1';
    const fromLabel = document.createElement('span');
    fromLabel.className = 'fw-bold';
    fromLabel.textContent = unitData.ui.emailFromLabel;
    fromLine.append(fromLabel, ` ${emails.from}`);

    const subject = document.createElement('h5');
    subject.className = 'h3 mb-0';
    subject.id = 'practice-email-subject';
    subject.textContent = `${unitData.ui.emailSubjectLabel} ${email.subject}`;

    const headerText = document.createElement('div');
    headerText.append(fromLine, subject);
    header.append(iconTile, headerText);

    // Email body + signature (+ approval date)
    const body = document.createElement('p');
    body.textContent = email.body;

    const signature = document.createElement('p');
    signature.className = 'mb-0';
    signature.textContent = email.signature;

    emailCard.append(header, body, signature);

    if (isApproved) {
        const dateLine = document.createElement('p');
        dateLine.className = 'mb-0';
        dateLine.textContent = fillTemplate(email.dateLine, { date: formatDisplayDate(approvalDateIso) });
        emailCard.appendChild(dateLine);
    }

    emailCard.hidden = false;
    return emailCard;
}

// The manager approved: saving the date, locking parts A-B, opening part C and "העברה לרכש", hiding the send button
function approveRequest(approvalDateIso) {
    unitState.practice.approvalDateIso = approvalDateIso;
    unitState.practice.stage1.isApproved = true;   // step 4 in the progress meter
    updatePracticeProgress();

    // Approval date: the date picker does not offer dates before the date in the email (not "today": on a restore on another day
    // the correct answer is still the email date). The form is novalidate, so an early date typed manually
    // is not blocked here – it falls into the existing mismatch in the purchasing check.
    const approvalDateInput = getPracticeInput('approvalDate');
    if (approvalDateInput && approvalDateIso) approvalDateInput.min = approvalDateIso;

    // Parts A-B are locked (also the request date, which was readonly). The ✓ marks stay on the screen.
    setPracticePartsDisabled(['practice-partA', 'practice-partB'], true);
    setPracticePartsDisabled(['practice-partC'], false);

    const partCNote = document.getElementById('practice-partC-note');
    if (partCNote) partCNote.textContent = unitData.practiceForm.partCOpenNote;

    const transferBtn = document.getElementById('practice-transfer-btn');
    if (transferBtn) transferBtn.disabled = false;

    const sendBtn = document.getElementById('practice-send-btn');
    if (sendBtn) sendBtn.hidden = true;
}

// Locking or opening parts of the practice form (practice-partA / B / C)
function setPracticePartsDisabled(partIds, isDisabled) {
    partIds.forEach(id => {
        const fieldset = document.getElementById(id);
        if (fieldset) fieldset.disabled = isDisabled;
    });
}

// After a return from purchasing: reopening only the wrong fields (including in parts A-B).
// A fieldset with disabled locks all the fields inside it, so A-B are released and each correct field is locked separately.
// autoFill fields (the request date) stay locked.
function reopenWrongFields(evaluation) {
    setPracticePartsDisabled(['practice-partA', 'practice-partB'], false);

    unitData.practiceForm.fields.forEach(field => {
        if (!field.autoFill) return;
        const input = getPracticeInput(field.id);
        if (input) input.disabled = true;
    });

    evaluation.results.forEach(result => {
        result.input.disabled = result.status === 'correct';
    });
}

// After a return from purchasing: scrolling and moving focus to the first wrong field.
// Called after reopenWrongFields and showing the feedback, so the field can get focus and the screen reader reads the error.
function focusFirstWrongField(evaluation) {
    const firstWrong = evaluation.results.find(r => r.status !== 'correct');
    if (firstWrong) scrollAndFocus(firstWrong.input, firstWrong.input, 'center');
}

// "העברה לרכש": checking parts A-C (including the match to the scenario and the email), recording the attempt and showing feedback.
// The button is locked already on the click, so a double click does not create a second attempt.
// Purchasing approval: all the parts are locked, "העברה לרכש" is hidden, and "סיימתי!" appears in the feedback – only it opens section 6
// (the reporting to the LMS did not change: it happens here, before the feedback, as before). A return: only the wrong fields open, and the button is locked until an edit.
function transferToPurchasing() {
    const { stage1, stage2 } = unitState.practice;
    if (!stage1.isApproved || stage2.isApproved) return;

    const transferBtn = document.getElementById('practice-transfer-btn');
    if (transferBtn) transferBtn.disabled = true;

    const evaluation = checkPracticeFields('transfer');
    recordPracticeAttempt(evaluation);
    reportPracticeAttempt('stage2');
    displayPracticeFeedback(evaluation);

    if (evaluation.status !== 'approved') {
        reopenWrongFields(evaluation);
        focusFirstWrongField(evaluation);
        return;
    }

    applyPurchasingApproval();
    showFinishButton();
}

// Purchasing approved: marking the stage, locking all the form parts, hiding "העברה לרכש" and updating the meter (also used by the restore)
function applyPurchasingApproval() {
    unitState.practice.stage2.isApproved = true;   // step 5 in the progress meter
    setPracticePartsDisabled(['practice-partA', 'practice-partB', 'practice-partC'], true);
    const transferBtn = document.getElementById(PRACTICE_STAGES.transfer.buttonId);
    if (transferBtn) transferBtn.hidden = true;

    updatePracticeProgress();
}

// After purchasing approval (not on restore): the feedback frame is enlarged (feedback-alert-lg), and at its bottom a Bootstrap "סיימתי!" button.
// Focus moves to it, because "העברה לרכש", which had focus, was hidden. On click: opening section 6, moving to it and confetti.
function showFinishButton() {
    const alert = document.querySelector('#feedback-practice .feedback-alert');
    if (!alert) return;
    alert.classList.add('feedback-alert-lg');

    const finishBtn = document.createElement('button');
    finishBtn.type = 'button';
    finishBtn.className = 'btn btn-primary px-4 mt-3 d-block';
    finishBtn.textContent = unitData.practiceForm.finishButton;
    finishBtn.addEventListener('click', () => {
        unlockAndNavigateToSection('finish');
        launchConfetti();
    });
    alert.appendChild(finishBtn);
    finishBtn.focus();
}

// Confetti in section 6: a decorative container (aria-hidden) with pieces that fall in a CSS animation (.merhav-confetti, no external library).
// All the visual values are in tokens; only random fractions for each piece are set here. Does not run under prefers-reduced-motion,
// is not created twice in parallel, and the container is removed when all the pieces finished falling.
function launchConfetti() {
    const section = document.getElementById('finish');
    if (!section || prefersReducedMotion() || section.querySelector('.merhav-confetti')) return;

    const container = document.createElement('div');
    container.className = 'merhav-confetti';
    container.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < CONFETTI_PIECE_COUNT; i++) {
        const piece = document.createElement('span');
        piece.className = 'merhav-confetti-piece';
        piece.style.setProperty('--confetti-x', `${Math.random() * 100}%`);
        piece.style.setProperty('--confetti-delay-factor', String(Math.random()));
        container.appendChild(piece);
    }

    let finished = 0;
    container.addEventListener('animationend', () => {
        finished++;
        if (finished === CONFETTI_PIECE_COUNT) container.remove();
    });
    section.appendChild(container);
}

// Checking the practice fields (the definitions are in unitData.practiceForm.fields).
// "send" checks filling in parts A-B only; "transfer" checks parts A-C including the match (PRACTICE_STAGES).
// For each field, in order: empty, too short (field.minLength), format, and a match to the scenario/email (only when checksMatch).
// A field with managerChecksEmptyOnly (the need explanation, 12.12.2026): in the manager stage (no checksMatch) only whether it is empty is checked;
// in the purchasing stage the full check, as before the round.
// Both stages return approved (all the fields passed) or returned (at least one field did not).
function checkPracticeFields(stage) {
    const { parts, checksMatch } = PRACTICE_STAGES[stage];
    const results = [];

    unitData.practiceForm.fields.forEach(field => {
        // Fields with no messages (for example the date that is filled automatically) are not checked
        if (!field.messages || !parts.includes(field.part)) return;

        const input = getPracticeInput(field.id);
        if (!input) return;

        const value = normalizeAnswer(input.value);
        const checksLength = checksMatch || !field.managerChecksEmptyOnly;   // length and format – not at the manager stage for such a field
        let status = 'correct';

        if (input.validity?.badInput) status = 'format';   // a number field with typed text the browser cannot read
        else if (value === '') status = 'empty';
        else if (checksLength && field.minLength && value.length < field.minLength) status = 'tooShort';   // after trimming spaces
        else if (checksLength && !matchesFormat(field, value)) status = 'format';
        else if (checksMatch && !matchesExpected(field, value)) status = 'mismatch';

        results.push({ field: field, input: input, status: status });
    });

    const hasProblem = results.some(r => r.status !== 'correct');
    return { stage: stage, status: hasProblem ? 'returned' : 'approved', results: results };
}

// The format rule of a field (field.format in data.js): minWords / digits / positiveInteger
function matchesFormat(field, value) {
    switch (field.format) {
        case 'minWords':
            return value.split(' ').filter(Boolean).length >= (field.minWords || 1);
        case 'digits':
            return /^\d+$/.test(value);
        case 'positiveInteger':
            return /^\d+$/.test(value) && Number(value) > 0;
        default:
            return true;
    }
}

// Does the value match the scenario? (the rules for each field are in data.js)
// - matchesApprovalDate: the same date as in the manager's email
// - keywordGroups: contains at least one keyword from each group
// - requiredKeywords: contains all the keywords
// - accepted: identical to one of the accepted answers (leniently with ignoreWords / ignoreChars;
//   positive integers are compared as numbers, that is "02" = "2")
// - none of these: any non-empty value is accepted
function matchesExpected(field, value) {
    if (field.matchesApprovalDate) {
        return value === unitState.practice.approvalDateIso;
    }

    if (field.keywordGroups) {
        const groups = Object.values(field.keywordGroups);
        const hasAllGroups = groups.every(group =>
            group.some(kw => value.includes(normalizeAnswer(kw))));
        if (!hasAllGroups) return false;
    }

    if (Array.isArray(field.requiredKeywords) && field.requiredKeywords.length > 0) {
        const hasAllKeywords = field.requiredKeywords.every(kw => value.includes(normalizeAnswer(kw)));
        if (!hasAllKeywords) return false;
    }

    if (!Array.isArray(field.accepted)) return true;

    if (field.ignoreWords || field.ignoreChars) {
        const target = canonicalizeForComparison(value, field);
        return field.accepted.some(expected => canonicalizeForComparison(expected, field) === target);
    }

    const comparable = field.format === 'positiveInteger' ? String(Number(value)) : value;
    return field.accepted.map(normalizeAnswer).includes(comparable);
}

// Lenient comparison: removing ignoreChars, omitting ignoreWords and all the spaces, and lowercase
function canonicalizeForComparison(text, field) {
    let s = String(text).trim().toLowerCase();

    if (field.ignoreChars) {
        const chars = Array.isArray(field.ignoreChars) ? field.ignoreChars : String(field.ignoreChars).split('');
        chars.forEach(char => {
            s = s.replaceAll(char, ' ');
        });
    }

    let words = s.split(/\s+/).filter(Boolean);
    if (Array.isArray(field.ignoreWords)) {
        const ignore = field.ignoreWords.map(w => String(w).trim().toLowerCase());
        words = words.filter(w => !ignore.includes(w));
    }
    return words.join('');
}

// Marking the fields after a check, in both stages: a wrong field gets ✗ and a message, a correct field gets ✓.
// When sending for approval the general feedback is the manager's email. When passing to purchasing there is a feedback message (approved / returned),
// in the color of correct / wrong feedback (the feedback-alert-correct / feedback-alert-wrong classes).
function displayPracticeFeedback(evaluation) {
    evaluation.results.forEach(result => {
        if (result.status !== 'correct') {
            markField(result.input, 'wrong', result.field.messages[result.status]);
        } else {
            markField(result.input, 'correct');
        }
    });

    if (evaluation.stage !== 'transfer') return;

    const feedbackArea = document.getElementById('feedback-practice');
    if (feedbackArea) {
        const tone = evaluation.status === 'approved' ? 'correct' : 'wrong';
        renderFeedbackAlert(feedbackArea, tone, unitData.practiceForm.feedback[evaluation.status]);
    }
}

// Marking one field: a green/red frame, ✓ / ✗ next to the label,
// and in a wrong field also aria-invalid and a message linked with aria-describedby
function markField(input, type, message) {
    clearFieldMark(input);
    input.classList.add(type === 'correct' ? 'is-valid' : 'is-invalid');

    if (type === 'wrong') {
        const feedbackEl = document.getElementById(`${input.id}-feedback`);
        if (feedbackEl) {
            feedbackEl.textContent = message;
            setDescribedBy(input, feedbackEl.id, true);
        }
        input.setAttribute('aria-invalid', 'true');
    }

    document.querySelector(`label[for="${input.id}"]`)?.appendChild(createChoiceMark(type));
}

// Removing all the marks from one field. From aria-describedby only the field's message is removed,
// to keep fixed links (for example "עד 255 תווים" in the need explanation field).
function clearFieldMark(input) {
    input.classList.remove('is-valid', 'is-invalid');
    input.removeAttribute('aria-invalid');

    const feedbackEl = document.getElementById(`${input.id}-feedback`);
    setDescribedBy(input, `${input.id}-feedback`, false);
    if (feedbackEl) feedbackEl.textContent = '';

    document.querySelector(`label[for="${input.id}"]`)?.querySelector('.choice-mark')?.remove();
}


/* =========================================
   9. Helper functions
   ========================================= */

// The desktop media query (from 992px), one for the whole page: the practice meter position, the section 4 layout (question 1 and the compact form)
// and the "הסדר הנכון" diagram. The form structure (section 3) does not need it – mobile is in CSS.
// The breakpoint value is from Bootstrap's --bs-breakpoint-lg, with no hard-coded value here. Created once and kept,
// so the change listeners stay on the same object.
function getDesktopQuery() {
    if (!getDesktopQuery.query) {
        const breakpoint = getComputedStyle(document.documentElement).getPropertyValue('--bs-breakpoint-lg').trim();
        getDesktopQuery.query = window.matchMedia(`(min-width: ${breakpoint})`);
    }
    return getDesktopQuery.query;
}

// Adding or removing one id in aria-describedby, without touching the other ids.
// An added id goes first (the error message is read before a fixed text). Empty list ← the attribute is removed.
function setDescribedBy(element, id, shouldAdd) {
    const ids = (element.getAttribute('aria-describedby') || '').split(/\s+/).filter(token => token && token !== id);
    if (shouldAdd) ids.unshift(id);

    if (ids.length > 0) element.setAttribute('aria-describedby', ids.join(' '));
    else element.removeAttribute('aria-describedby');
}

// Writing text (from data.js) to an element by id, as text only (textContent). An element that does not exist – nothing happens.
function setTextById(id, text) {
    const element = document.getElementById(id);
    if (element) element.textContent = text;
}

// Filling a text template from data.js: fillTemplate('{done} מתוך {total}', { done: 1, total: 3 }) returns '1 מתוך 3'
function fillTemplate(template, values) {
    return template.replace(/\{(\w+)\}/g, (match, key) =>
        values[key] !== undefined ? String(values[key]) : match);
}

// Replacing the content of a feedback region with one alert (the region itself is set aria-live="polite")
function renderFeedbackAlert(feedbackArea, status, text) {
    feedbackArea.innerHTML = '';
    const alert = document.createElement('div');
    alert.className = `alert feedback-alert feedback-alert-${status} mb-0`;
    alert.textContent = text;
    feedbackArea.appendChild(alert);
}

// A ✓ / ✗ mark with the text "(נכון)" / "(שגוי)" visible next to it, so color is not the only cue (spec-merhav.md, 11.12.2026).
// isLabeled = true (the examples in the veteran track): ✗ in a red circle; no ms-1, because the position is set in the field row.
function createChoiceMark(type, isLabeled = false) {
    const markText = unitData.ui.choiceMarks[type];

    const mark = document.createElement('span');
    mark.className = isLabeled ? 'choice-mark choice-mark-labeled' : 'choice-mark ms-1';

    const text = document.createElement('span');
    text.textContent = markText.srText;

    mark.append(createMarkSymbol(type), text);
    return mark;
}

// The mark itself (✓ / ✗) from unitData.ui.choiceMarks, hidden from the screen reader: the meaning is read from the text next to it
function createMarkSymbol(type) {
    const symbol = document.createElement('span');
    symbol.className = 'choice-mark-symbol';
    symbol.setAttribute('aria-hidden', 'true');
    symbol.textContent = unitData.ui.choiceMarks[type].symbol;
    return symbol;
}

// A line icon from the SVG sprite in index.html (<use href="#icon-...">), hidden from the screen reader
function createSpriteIcon(iconId) {
    const svgNs = 'http://www.w3.org/2000/svg';

    const svg = document.createElementNS(svgNs, 'svg');
    svg.setAttribute('class', 'merhav-icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');

    const use = document.createElementNS(svgNs, 'use');
    use.setAttribute('href', `#${iconId}`);
    svg.appendChild(use);
    return svg;
}

// The id of a field in the practice form: "practice-<fieldId>"
function getPracticeInput(fieldId) {
    return document.getElementById(`practice-${fieldId}`);
}

// Trimming spaces at the start and the end, collapsing double spaces and lowercase before comparing (r11 = R11)
function normalizeAnswer(text) {
    return String(text).trim().replace(/\s+/g, ' ').toLowerCase();
}

// Today's local date in yyyy-mm-dd format (not toISOString, which works in UTC and can return a one-day difference)
function getTodayIso() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
}

// Converting a date from yyyy-mm-dd to dd.mm.yyyy (the date format shown in the unit's texts)
function formatDisplayDate(isoDate) {
    const [year, month, day] = isoDate.split('-');
    return `${day}.${month}.${year}`;
}


/* =========================================
   10. LMS connection (SCORM 1.2, through pipwerks)
   The spec: docs/scorm-spec-merhav.md, parts 3, 4, 5, 6 and 7
   ========================================= */

// Opening the connection, getting the learner name and the lesson mode, and a message at the top of the page when needed.
// Outside the LMS the init fails: a message is shown, get is not called, and the unit works as usual.
// pipwerks sets incomplete by itself on the first entry (handleCompletionStatus).
// We write cmi.core.exit ourselves in quitLmsConnection (handleExitMode off – a setting, not a change in the wrapper file),
// because pipwerks gives logout only after passed / completed, and for us failed is also a finished attempt (spec, part 5).
function initLmsConnection() {
    // Guard in case the wrapper file did not load
    if (typeof pipwerks === 'undefined') {
        showLmsNotice(unitData.ui.lmsNotices.offline);
        return;
    }

    pipwerks.SCORM.version = '1.2';
    pipwerks.SCORM.handleExitMode = false;
    lmsState.isConnected = pipwerks.SCORM.init();

    if (!lmsState.isConnected) {
        showLmsNotice(unitData.ui.lmsNotices.offline);
        return;
    }

    lmsState.sessionStartMs = Date.now();

    displayLearnerName(getFirstName(pipwerks.SCORM.get('cmi.core.student_name')));

    // review (viewing after finishing) and browse (preview): a message only.
    // The next milestones check lmsState.lessonMode before each send.
    lmsState.lessonMode = pipwerks.SCORM.get('cmi.core.lesson_mode');
    if (lmsState.lessonMode === 'review' || lmsState.lessonMode === 'browse') {
        showLmsNotice(unitData.ui.lmsNotices.review);
    }

    // The saved state is read and checked here, and applied at the end of the load (restoreProgress), after all the components are ready
    lmsState.savedProgress = readSavedProgress();

    // Closing the connection when the page is closed or refreshed, and a message if the page comes back from the browser memory after the closing
    window.addEventListener('pagehide', quitLmsConnection);
    window.addEventListener('pageshow', handlePageShow);
}

// Returning to the page from the browser memory ("back", bfcache) after the connection was closed in pagehide.
// By the standard the connection cannot be reopened after LMSFinish, so we only notify the learner (spec, part 7).
// The sends themselves are not sent (canReportToLms) and do not throw errors.
function handlePageShow(event) {
    if (event.persisted && lmsState.isClosed) {
        showLmsNotice(unitData.ui.lmsNotices.connectionClosed);
    }
}

// "Last, First" returns "First" (by the first comma). A name with no comma is returned as is.
// An empty name, or "Last," with no first name, returns an empty string.
function getFirstName(rawName) {
    const name = String(rawName || '').trim();
    const commaIndex = name.indexOf(',');
    if (commaIndex === -1) return name;
    return name.slice(commaIndex + 1).trim();
}

// The span is right after "שלום" with no space, so we write a space and then the name ("שלום דנה, ...").
// When there is no name nothing is written, and the sentence stays "שלום, איזה כיף לראות אותך!" (the texts: unitData.trackChoice).
function displayLearnerName(firstName) {
    const nameEl = document.getElementById('learnerName');
    if (!nameEl || !firstName) return;
    nameEl.textContent = ' ' + firstName;
}

// Showing the yellow message at the top of the page (Bootstrap Alert, role="status").
// Also used for messages about a saving or a restore that failed (milestones 3-4).
function showLmsNotice(text) {
    const wrapper = document.getElementById('lms-notice');
    const textEl = document.getElementById('lms-notice-text');
    if (!wrapper || !textEl) return;

    textEl.textContent = text;
    wrapper.hidden = false;
}

// --- Reporting to the LMS (milestone 2a) ---

// true only when there is an active connection and the lesson mode is not review or preview (browse).
// Outside the LMS, after quit, in review mode and during the restore nothing is sent (spec, part 5).
function canReportToLms() {
    if (!lmsState.isConnected || lmsState.isRestoring) return false;   // nothing is sent during the restore
    return lmsState.lessonMode !== 'review' && lmsState.lessonMode !== 'browse';
}

// Writing one field to the LMS. When the writing fails: a console log with the field name and the error code (spec, part 7).
// Returns true / false.
function setLmsValue(field, value) {
    if (!canReportToLms()) return false;

    const success = pipwerks.SCORM.set(field, String(value));
    if (!success) {
        const errorCode = pipwerks.SCORM.debug.getCode();
        console.error(`LMS set failed: ${field} = "${value}". Error code: ${errorCode} (${pipwerks.SCORM.debug.getInfo(errorCode)})`);
    }
    return success;
}

// Saving (LMSCommit). When the saving fails: a console log with the error code, and a message to the learner at the top of the page
// (spec, part 7). The unit keeps working. Returns true / false.
function saveLmsData() {
    if (!canReportToLms()) return false;

    const success = pipwerks.SCORM.save();
    if (!success) {
        const errorCode = pipwerks.SCORM.debug.getCode();
        console.error(`LMS save failed. Error code: ${errorCode} (${pipwerks.SCORM.debug.getInfo(errorCode)})`);
        showLmsNotice(unitData.ui.lmsNotices.saveFailed);
    }
    return success;
}

// The index of the next interaction = cmi.interactions._count, read again on every reporting.
// So a new interaction is always written after the previous ones (also from a previous session) and does not overwrite them.
// A value that is not an integer (for example "" when the get failed) returns null, so index 0 is not written by mistake.
function getNextInteractionIndex() {
    const rawCount = pipwerks.SCORM.get('cmi.interactions._count');
    const count = Number(rawCount);
    if (rawCount === '' || !Number.isInteger(count) || count < 0) {
        console.error(`LMS get failed: cmi.interactions._count = "${rawCount}". Error code: ${pipwerks.SCORM.debug.getCode()}`);
        return null;
    }
    return count;
}

// The current time in the SCORM 1.2 CMITime format: HH:MM:SS (24-hour clock, with a leading zero)
function getLmsTimeOfDay() {
    const now = new Date();
    return [now.getHours(), now.getMinutes(), now.getSeconds()]
        .map(part => String(part).padStart(2, '0'))
        .join(':');
}

// Position ← letter in the interactions report (spec, appendix): 0 ← a, 1 ← b...
function indexToLetter(index) {
    return String.fromCharCode(97 + index);   // 97 = 'a'
}

// Converting the options' code values to letters (spec, appendix): the letter by the position in options in data.js
// (the first a, the second b...), separated by a comma with no space. In a choice question the letters are sorted, regardless of the selection order
// (veterans: ['need', 'managerApproval', 'approverDetails'] ← 'b,c,e'). In an order question the order is the answer, so
// no sorting (new: ['requester', 'item', ...] ← 'c,e,...').
function toChoiceLetters(questionId, optionIds) {
    const question = getQuestionData(questionId);
    if (!question) return '';

    const letters = optionIds
        .map(optionId => question.options.findIndex(option => option.id === optionId))
        .filter(index => index !== -1)
        .map(index => indexToLetter(index));
    if (question.type !== 'sequence') letters.sort();
    return letters.join(',');
}

// The result of checkQuestion() ← SCORM result: correct stays correct, partial and wrong ← wrong
function toLmsResult(status) {
    return status === 'correct' ? 'correct' : 'wrong';
}

// Writing one interaction at the next index (cmi.interactions._count), with no save.
// record: { id, type, result, pattern (optional), studentResponse (optional) }.
// pattern / studentResponse that are null are not written (a field with no single correct answer / a field left empty).
// Writing order: id, type, time, pattern, student_response, result.
// If writing the id fails we stop: the other fields would be written to an index that was not created. Returns true / false.
function writeInteraction(record) {
    const n = getNextInteractionIndex();
    if (n === null) return false;

    const prefix = `cmi.interactions.${n}`;
    if (!setLmsValue(`${prefix}.id`, record.id)) return false;

    setLmsValue(`${prefix}.type`, record.type);
    setLmsValue(`${prefix}.time`, getLmsTimeOfDay());
    if (record.pattern != null) setLmsValue(`${prefix}.correct_responses.0.pattern`, record.pattern);
    if (record.studentResponse != null) setLmsValue(`${prefix}.student_response`, record.studentResponse);
    setLmsValue(`${prefix}.result`, record.result);
    return true;
}

// Reporting the track choice on "המשך" – the first interaction in the report, and then suspend_data and save (spec, part 9).
// The letter by the order in unitData.trackChoice.tracks (a = the first). There is no correct answer, so there is no pattern.
// Not called on restore, and does not send outside the LMS or in review mode (canReportToLms).
function reportTrackSelection(trackId) {
    if (!canReportToLms()) return;

    const index = unitData.trackChoice.tracks.findIndex(track => track.id === trackId);
    if (index === -1) return;

    writeInteraction({
        id: LMS_TRACK_INTERACTION_ID,
        type: 'choice',
        studentResponse: indexToLetter(index),
        result: 'neutral'
    });

    saveProgress();
}

// Reporting a comprehension question as one interaction, and then save (spec, parts 4-5 and 9).
// Called from handleQuestionCheck only after a real attempt (not empty), once for each question.
// The id and the type by the slot's definition: Q1_request_ready, and in question 2 – Q2_new_check_order (sequencing)
// or Q2_veteran_missing_details (choice).
function reportQuestionInteraction(questionId, evaluation) {
    if (!canReportToLms()) return;

    const question = getQuestionData(questionId);
    const interactionId = question && LMS_QUESTION_IDS[question.id];
    if (!interactionId) return;

    writeInteraction({
        id: interactionId,
        type: LMS_QUESTION_TYPES[question.type],
        pattern: toChoiceLetters(questionId, question.correct),
        studentResponse: toChoiceLetters(questionId, evaluation.selected),
        result: toLmsResult(evaluation.status)
    });

    saveProgress();   // suspend_data and then save
}

// --- Reporting the practice form (milestone 2b) ---

// A value the learner typed, as is (commas, quotes, Hebrew and emoji are sent with no change).
// Safety net: cutting to 255 characters (the student_response limit). maxlength in the HTML already prevents this,
// and the cut is by real characters (Array.from), so an emoji is not split in the middle.
function toLmsText(value) {
    return Array.from(String(value ?? '')).slice(0, 255).join('');
}

// Branch name ← letter (spec, appendix): the order by the options in <select id="practice-branch"> in index.html,
// without the "בחרו סניף..." row (empty value). "חיפה" a, "אשדוד" b, "תל אביב" c, "ירושלים" d. Not found ← ''.
function getBranchLetter(branchValue) {
    const select = getPracticeInput('branch');
    if (!select) return '';

    const branches = Array.from(select.options).map(option => option.value).filter(Boolean);
    const index = branches.indexOf(branchValue);
    return index === -1 ? '' : indexToLetter(index);
}

// correct_responses.0.pattern of a form field (spec, part 4). Derived from data.js, so it always matches the check:
// branch ← the letter of accepted[0], approval date ← the date in the email, a field with accepted ← accepted[0].
// A field with no single correct answer (fullName, role, need) ← null (not written).
function getFormFieldPattern(fieldId) {
    if (fieldId === 'approvalDate') return unitState.practice.approvalDateIso;

    const field = unitData.practiceForm.fields.find(f => f.id === fieldId);
    if (!field?.accepted?.length) return null;

    return fieldId === 'branch' ? getBranchLetter(field.accepted[0]) : field.accepted[0];
}

// Reporting the last attempt in a stage (stage1 / stage2), at the moment of the click, after recordPracticeAttempt (spec, part 4):
// the fields found wrong for the first time (Form_<field>_<type>), and then the decision (Manager_review_tryN /
// Purchasing_review_tryN) with approved / returned only. When purchasing approved: Form_need_final, the attempt counters,
// the score and the status. At the end one save for the whole click.
function reportPracticeAttempt(stageKey) {
    if (!canReportToLms()) return;

    const stageState = unitState.practice[stageKey];
    const tryNumber = stageState.attempts.length;   // the current attempt number in the stage, starts at 1
    const attempt = stageState.attempts[tryNumber - 1];
    if (!attempt) return;

    reportFirstFieldErrors(attempt);

    const isApproved = attempt.outcome === 'approved';
    writeInteraction({
        id: `${LMS_STAGE_REVIEW_IDS[stageKey]}_try${tryNumber}`,
        type: 'performance',
        studentResponse: isApproved ? 'approved' : 'returned',
        result: isApproved ? 'correct' : 'wrong'
    });

    // Purchasing approval = the end of the unit: the final wording of the need, the number of attempts, and then the score and the status – before the save
    if (stageKey === 'stage2' && isApproved) {
        reportNeedFinal(attempt);
        reportAttemptsSummary();
        reportScoreAndStatus();
    }

    saveProgress();   // suspend_data and then save (after the interactions, the score and the status)
}

// Fields found wrong for the first time in the whole practice: a Form_<field>_<type> interaction for each one (result = wrong).
// A field already in reportedFields is not reported again – also in another stage and also with another mistake type (spec, part 4: the known limitation).
// A field enters the list only after writing the id succeeded, so a failed writing is retried on the next click.
function reportFirstFieldErrors(attempt) {
    const reported = unitState.practice.reportedFields;

    attempt.fields.forEach(fieldResult => {
        const lmsField = LMS_FORM_FIELDS[fieldResult.id];
        if (!lmsField || fieldResult.status === 'correct' || reported.includes(fieldResult.id)) return;

        const isWritten = writeInteraction({
            id: `${lmsField.id}_${fieldResult.status}`,
            type: lmsField.type,
            pattern: getFormFieldPattern(fieldResult.id),
            studentResponse: toFormFieldResponse(fieldResult),
            result: 'wrong'
        });
        if (isWritten) reported.push(fieldResult.id);
    });
}

// A field's answer in the report: for the branch the letter, for the other fields the text (up to 255 characters).
// A field left empty (or that the browser could not read, for example text in a number field) ← null, with no student_response.
function toFormFieldResponse(fieldResult) {
    const response = fieldResult.id === 'branch'
        ? getBranchLetter(fieldResult.value)
        : toLmsText(fieldResult.value);
    return fieldResult.status === 'empty' || response === '' ? null : response;
}

// The final wording of the need explanation, from the attempt purchasing approved: Form_need_final (correct, no pattern)
function reportNeedFinal(attempt) {
    const needResult = attempt.fields.find(f => f.id === LMS_NEED_FINAL.fieldId);
    if (!needResult) return;

    writeInteraction({
        id: LMS_NEED_FINAL.id,
        type: LMS_FORM_FIELDS[LMS_NEED_FINAL.fieldId].type,
        studentResponse: toLmsText(needResult.value),
        result: 'correct'
    });
}

// The number of attempts in each stage until the approval (Manager_attempts / Purchasing_attempts).
// Sent when purchasing approves, with no save – reportPracticeAttempt saves.
function reportAttemptsSummary() {
    if (!canReportToLms()) return;

    Object.entries(LMS_ATTEMPTS_IDS).forEach(([stageKey, id]) => {
        writeInteraction({
            id: id,
            type: 'numeric',
            studentResponse: unitState.practice[stageKey].attempts.length,
            result: 'neutral'
        });
    });
}

// --- Score, status and exit (milestone 3) ---

// The learner's score (0-100) by unitData.scoring (G6, grading-g6-merhav.md part 8).
// A pure function: reads only from unitState and data.js. The score is never shown to the learner (spec, part 6).
function calculateScore() {
    const { questions, practice } = unitState;
    const { scoring } = unitData;

    const score = {
        q1: scoring.q1[questions.q1.status] ?? 0,
        q2: q2Score(),
        stage1: stageScore(scoring.stages.stage1, practice.stage1.attempts.length),
        stage2: stageScore(scoring.stages.stage2, practice.stage2.attempts.length)
    };
    score.total = score.q1 + score.q2 + score.stage1 + score.stage2;
    return score;
}

// Question 2 points by track and by correctCount (veterans: correct answers; new: steps in the correct place).
// A value with no points in the map (for example 4 for new) or a missing track – 0, so the sum does not become NaN.
function q2Score() {
    const scale = unitData.scoring.q2ByCorrectCount[unitState.track];
    return scale?.[unitState.questions.q2.correctCount] ?? 0;
}

// Stage points (manager / purchasing): max minus a growing deduction for each return, and not less than 0.
// The returns = all the attempts except the last one (the approval). From the fourth on – the last deduction in returnPenalties.
function stageScore(rule, attemptCount) {
    const steps = rule.returnPenalties;
    let penalty = 0;
    for (let index = 0; index < attemptCount - 1; index++) {
        penalty += steps[Math.min(index, steps.length - 1)];
    }
    return Math.max(0, rule.max - penalty);
}

// Sending the score and the final status, with no save (reportPracticeAttempt saves after it).
// First the score and then the status, so the attempt is marked as finished only when it has a score. The score is not shown to the learner.
function reportScoreAndStatus() {
    if (!canReportToLms()) return;

    const total = calculateScore().total;
    setLmsValue('cmi.core.score.min', 0);
    setLmsValue('cmi.core.score.max', 100);
    setLmsValue('cmi.core.score.raw', total);

    const status = total >= unitData.scoring.passingScore ? 'passed' : 'failed';
    if (setLmsValue('cmi.core.lesson_status', status)) lmsState.isFinalStatusSent = true;
}

// Duration in milliseconds ← SCORM 1.2 CMITimespan: HHHH:MM:SS (2 to 4 hour digits, up to 9999:59:59)
function formatSessionTime(ms) {
    const totalSeconds = Math.min(Math.floor(Math.max(0, ms) / 1000), 9999 * 3600 + 59 * 60 + 59);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map(part => String(part).padStart(2, '0')).join(':');
}

// --- Saving and restore: suspend_data (milestone 4) ---

// The furthest section opened (by the sections' hidden): form / check / practice / finish
function getFurthestSection() {
    for (let i = SECTION_ORDER.length - 1; i > 0; i--) {
        const section = document.getElementById(SECTION_ORDER[i]);
        if (section && !section.hidden) return SECTION_ORDER[i];
    }
    return SECTION_ORDER[0];
}

// The unit state as an object for suspend_data (spec, part 5). Not the whole attempts history, so as not to pass 4,096 characters:
// for each stage the number of attempts and the last result, and the field values once. The marks are recalculated on restore.
// The last result is taken from the attempt recorded at the moment of the click, so it is correct even before the email / feedback was shown.
function buildSuspendData() {
    const { questions, practice } = unitState;
    // For each stage: the number of attempts and the result of the last one (null when there are no attempts)
    const stageData = stage => ({
        attempts: stage.attempts.length,
        lastOutcome: stage.attempts.length > 0 ? stage.attempts[stage.attempts.length - 1].outcome : null
    });

    // Only non-empty fields, to save space
    const values = {};
    unitData.practiceForm.fields.forEach(field => {
        const input = getPracticeInput(field.id);
        if (input && input.value !== '') values[field.id] = input.value;
    });

    return {
        v: SUSPEND_DATA_VERSION,
        track: unitState.track,
        section: getFurthestSection(),
        practiceStarted: document.getElementById('practice-task')?.hidden === false,
        questions: {
            q1: isQuestionAnswered('q1') ? questions.q1.selected : [],
            q2: isQuestionAnswered('q2') ? questions.q2.selected : []
        },
        practice: {
            stage1: stageData(practice.stage1),
            stage2: stageData(practice.stage2),
            approvalDateIso: practice.approvalDateIso,
            values: values,
            reportedFields: practice.reportedFields   // G5: fields already reported, so they are not reported again after a restore
        }
    };
}

// Saving the unit state in suspend_data and then save – at the end of each event, after the interactions (spec, part 5).
// JSON longer than 4,096 characters (should not happen, because of maxlength="255") is not written: a console log and a message to the learner.
// exit = suspend is written here before the save, as long as there is no final status: so it is already saved in Moodle on the first entry,
// even if on F5 the quitLmsConnection request does not arrive (SCORM spec, part 5 and part 7). quit still sets logout / suspend.
function saveProgress() {
    if (!canReportToLms()) return false;

    if (!lmsState.isFinalStatusSent) setLmsValue('cmi.core.exit', 'suspend');

    const json = JSON.stringify(buildSuspendData());
    if (json.length > SUSPEND_DATA_MAX_LENGTH) {
        console.error(`LMS suspend_data not saved: ${json.length} characters (max ${SUSPEND_DATA_MAX_LENGTH}).`);
        showLmsNotice(unitData.ui.lmsNotices.saveFailed);
    } else {
        setLmsValue('cmi.suspend_data', json);
    }
    return saveLmsData();
}

// Reading the saved state on init. We restore only when there is suspend_data, and also entry = resume or review mode.
// browse, a new attempt (ab-initio) and an empty suspend_data: starting from zero with no message.
// Broken JSON or an invalid structure: a console log, the restoreFailed message, and starting from zero (spec, part 7).
function readSavedProgress() {
    if (lmsState.lessonMode === 'browse') return null;

    const entry = pipwerks.SCORM.get('cmi.core.entry');
    if (entry !== 'resume' && lmsState.lessonMode !== 'review') return null;

    const raw = pipwerks.SCORM.get('cmi.suspend_data');
    if (!raw) return null;

    try {
        const data = JSON.parse(raw);
        if (!isValidSuspendData(data)) throw new Error('unexpected structure');
        return data;
    } catch (error) {
        console.error(`LMS restore failed: cmi.suspend_data is not valid (${error.message}). Starting from the beginning.`);
        showLmsNotice(unitData.ui.lmsNotices.restoreFailed);
        return null;
    }
}

// A plain object (not null and not an array) – for checking the suspend_data structure
function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Checking the suspend_data structure before the restore: version, known values only, and possible combinations
// (for example: no purchasing attempt without the manager's approval, and no manager approval without an approval date)
function isValidSuspendData(data) {
    if (!isPlainObject(data) || data.v !== SUSPEND_DATA_VERSION) return false;   // also versions 1–3
    if (!getTrackData(data.track)) return false;
    if (!SECTION_ORDER.includes(data.section) || typeof data.practiceStarted !== 'boolean') return false;

    // Questions: for each slot an answer that matches the track's question (isValidSavedAnswer)
    if (!isPlainObject(data.questions)) return false;
    const questionsOk = QUESTION_SLOTS.every(slotId =>
        isValidSavedAnswer(getQuestionData(slotId, data.track), data.questions[slotId]));
    return questionsOk && isValidPracticeData(data.practice);
}

// Checking the form part of suspend_data: the number of attempts and the last result in each stage, possible combinations,
// known field values, and reportedFields (G5) – ids of fields reported to the LMS, with no duplicates
function isValidPracticeData(practice) {
    if (!isPlainObject(practice)) return false;
    // A valid stage: a whole, non-negative number of attempts, and a last result that matches it
    const isValidStage = stage => isPlainObject(stage)
        && Number.isInteger(stage.attempts) && stage.attempts >= 0
        && (stage.attempts === 0
            ? stage.lastOutcome === null
            : stage.lastOutcome === 'approved' || stage.lastOutcome === 'returned');
    if (!isValidStage(practice.stage1) || !isValidStage(practice.stage2)) return false;
    if (practice.stage2.attempts > 0 && practice.stage1.lastOutcome !== 'approved') return false;

    // A string in yyyy-mm-dd format
    const isIsoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    if (practice.approvalDateIso !== null && !isIsoDate(practice.approvalDateIso)) return false;
    if (practice.stage1.lastOutcome === 'approved' && practice.approvalDateIso === null) return false;

    // The field values: only known fields, and each value a string
    if (!isPlainObject(practice.values)) return false;
    const valuesOk = Object.entries(practice.values).every(([fieldId, value]) =>
        typeof value === 'string' && unitData.practiceForm.fields.some(field => field.id === fieldId));

    const reported = practice.reportedFields;
    return valuesOk && Array.isArray(reported)
        && new Set(reported).size === reported.length
        && reported.every(fieldId => Object.keys(LMS_FORM_FIELDS).includes(fieldId));
}

// A saved answer of a question (suspend_data, from version 3): an empty array (not answered), or existing ids that differ from each other
// in the exact number the check requires: radio – 1, checkboxes – requiredSelections (veterans: 3),
// order question – all the steps (new: 5, by the order of the cards).
function isValidSavedAnswer(question, selected) {
    if (!question || !Array.isArray(selected)) return false;
    if (selected.length === 0) return true;

    const optionIds = question.options.map(option => option.id);
    const expectedLength = question.type === 'sequence' ? optionIds.length : (question.requiredSelections || 1);
    return selected.length === expectedLength
        && new Set(selected).size === selected.length
        && selected.every(id => optionIds.includes(id));
}

// Restoring the unit from the saved state (re-entry or review), using the unit's existing functions.
// The restore does not call the functions that report (handleQuestionCheck / sendForApproval / transferToPurchasing),
// and in addition isRestoring blocks any send to the LMS until the end. At the end: scrolling to the furthest section.
function restoreProgress() {
    const saved = lmsState.savedProgress;
    if (!saved) return;

    lmsState.isRestoring = true;
    try {
        applyTrack(saved.track);   // first: sections 1-3 open before the rest of the restore

        const { stage1 } = saved.practice;
        const reached = SECTION_ORDER.indexOf(saved.section);
        const hasAnswers = saved.questions.q1.length > 0 || saved.questions.q2.length > 0;
        const isPracticeStarted = saved.practiceStarted || stage1.attempts > 0;

        // The track section was completed (the form structure / the examples) and section 4 opened
        if (reached >= 1 || hasAnswers || isPracticeStarted) {
            restoreTrackContent();
            unlockSection('check');
        }

        restoreQuestion('q1', saved.questions.q1);
        restoreQuestion('q2', saved.questions.q2);
        updatePracticeContinueButton();

        if (reached >= 2 || isPracticeStarted) {
            unlockSection('practice');
        }

        restorePracticeForm(saved.practice, isPracticeStarted);
        updatePracticeProgress();
        refreshScrollSpy();

        // Continuing from where they stopped: the furthest section (or staying in the Hero, when only a track was saved)
        const target = getRestoreTarget(saved, hasAnswers, isPracticeStarted);
        if (target) navigateToSection(target);
    } catch (error) {
        console.error('LMS restore failed while applying the saved progress.', error);
        showLmsNotice(unitData.ui.lmsNotices.restoreFailed);
    } finally {
        lmsState.isRestoring = false;
        lmsState.savedProgress = null;
    }
}

// Restoring the track section before section 4 as completed: the 3 form structure parts (new) or the two examples (veterans).
// Form structure: the card stays in the opening state, the three buttons with ✓, the meter 3/3 and "להמשך" visible.
function restoreTrackContent() {
    if (isTrackSection('form')) {
        unitData.formParts.forEach((part, index) => unitState.openedFormParts.add(index));
        updateFormStructureProgress();
    }
    if (isTrackSection('examples')) restoreExamples();
}

// Where to scroll at the end of the restore: finish / the practice task / the furthest section.
// null = only a track was saved (the learner left after "המשך" and before any other progress): staying in the track's Hero
// with "מתחילים", with no scrolling (spec, part 9 – overrides "the furthest section" in part 5).
function getRestoreTarget(saved, hasAnswers, isPracticeStarted) {
    const reached = SECTION_ORDER.indexOf(saved.section);
    if (saved.practice.stage2.lastOutcome === 'approved') return 'finish';
    if (isPracticeStarted) return 'practice-task';
    if (reached >= 1) return SECTION_ORDER[reached];
    return hasAnswers ? 'check' : null;
}

// Restoring a comprehension question: the questions are shown, question 2 replaces question 1 (with its form), the selection is placed,
// and then the existing check, feedback and locking – without handleQuestionCheck, so with no reporting.
// The status and correctCount are recalculated from the selection and data.js. Question 1 without question 2 – with "לשאלה הבאה",
// as in the regular flow (even if the learner already clicked it before leaving; spec, part 9).
function restoreQuestion(questionId, selected) {
    if (selected.length === 0) return;

    showQuestionsArea();
    if (questionId === 'q2') showQuestion2();
    applySavedAnswer(questionId, selected);
    enforceSelectionRules(questionId);   // the counter and the locks as before the check

    const evaluation = checkQuestion(questionId);
    if (!evaluation || evaluation.status === 'empty') return;

    displayFeedback(questionId, evaluation);
    lockQuestion(questionId);
    renderCorrectOrder(questionId, evaluation);
    if (questionId === 'q1') showNextQuestionButton();
}

// Placing a saved answer in the question form: checking the boxes / the radio, or in an order question – arranging the cards
// in the places by the saved order. Setting from the code does not fire a change event.
function applySavedAnswer(questionId, selected) {
    const form = document.getElementById(`form-${questionId}`);
    if (!form) return;

    if (getQuestionData(questionId)?.type === 'sequence') {
        const cards = getSequenceCards();
        arrangeSequenceCards(selected.map(id => cards.find(card => card.dataset.optionId === id)));
        return;
    }

    selected.forEach(optionId => {
        const control = form.querySelector(`[data-option-id="${optionId}"] input`);
        if (control) control.checked = true;
    });
}

// The attempt counters are restored (so _tryN and the score continue correctly): N attempts, the last one with the saved result.
// Before the last one all the attempts were returned (otherwise there would be no further attempt). The values of earlier attempts are not saved.
function rebuildAttempts(stage) {
    return Array.from({ length: stage.attempts }, (_, index) => ({
        outcome: index === stage.attempts - 1 ? stage.lastOutcome : 'returned',
        fields: []
    }));
}

// Restoring the practice form: the field values, the attempt counters, and then the check and the marks, the email, the approval and the feedback
// using the existing functions. After a return the stage button stays locked until a field is changed (as in the regular flow).
// The approval date and the date in the request are the saved ones, even when coming back on another day.
function restorePracticeForm(savedPractice, isPracticeStarted) {
    const { stage1, stage2, approvalDateIso, values, reportedFields } = savedPractice;

    if (isPracticeStarted) {
        const practiceTask = document.getElementById('practice-task');
        if (practiceTask) practiceTask.hidden = false;
        const startBtn = document.getElementById('practice-start-btn');
        if (startBtn) startBtn.hidden = true;
    }

    // Setting from the code does not fire an input event, so it does not open buttons
    Object.entries(values).forEach(([fieldId, value]) => {
        const input = getPracticeInput(fieldId);
        if (input) input.value = value;
    });
    updateCharCounter();   // the value was set from the code, with no input event

    unitState.practice.approvalDateIso = approvalDateIso;
    unitState.practice.stage1.attempts = rebuildAttempts(stage1);
    unitState.practice.stage2.attempts = rebuildAttempts(stage2);
    unitState.practice.reportedFields = [...reportedFields];   // G5: a field already reported will not be reported again

    // Stage 1 (the manager)
    if (stage1.attempts === 0) return;
    displayPracticeFeedback(checkPracticeFields('send'));
    if (stage1.lastOutcome === 'approved') {
        showManagerEmail('approved', approvalDateIso);
        approveRequest(approvalDateIso);
    } else {
        showManagerEmail('returned', null);
        const sendBtn = document.getElementById(PRACTICE_STAGES.send.buttonId);
        if (sendBtn) sendBtn.disabled = true;
    }

    // Stage 2 (purchasing)
    if (stage2.attempts > 0) restorePurchasingStage(stage2);
}

// Restoring stage 2 (purchasing): checking all the fields, showing the feedback, and reopening the wrong fields or locking everything on approval
function restorePurchasingStage(stage2) {
    const evaluation = checkPracticeFields('transfer');
    displayPracticeFeedback(evaluation);
    if (stage2.lastOutcome === 'approved') {
        applyPurchasingApproval();
        unlockSection('finish');
        lmsState.isFinalStatusSent = true;   // the final status was already sent in the previous session ← exit = logout
    } else {
        reopenWrongFields(evaluation);
        const transferBtn = document.getElementById(PRACTICE_STAGES.transfer.buttonId);
        if (transferBtn) transferBtn.disabled = true;
    }
}

// Closing the connection once: exit and session_time, and then quit (which does save and LMSFinish).
// exit: suspend as long as no final status was sent (the learner will come back to continue), logout after passed / failed.
// In review / browse mode exit and session_time are not written (setLmsValue checks canReportToLms),
// but quit still does save and LMSFinish (spec, part 5).
function quitLmsConnection() {
    if (!lmsState.isConnected) return;

    setLmsValue('cmi.core.exit', lmsState.isFinalStatusSent ? 'logout' : 'suspend');
    setLmsValue('cmi.core.session_time', formatSessionTime(Date.now() - lmsState.sessionStartMs));

    pipwerks.SCORM.quit();
    lmsState.isConnected = false;
    lmsState.isClosed = true;
}

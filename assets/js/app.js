// JLPT N3 Interactive Self-Learning Exam Simulator (100% Offline Ready)
// Supports file:// via window.JLPT_OFFLINE_DATA and live JSON fetch over http(s)://.

const TYPE_MAP = {
  '漢字読み': 'Kanji Reading',
  '表記': 'Kanji Writing',
  '文脈規定': 'Context & Meaning',
  '言い換え類義': 'Paraphrase / Synonym',
  '用法': 'Word Usage',
  '文の文法1': 'Sentence Grammar',
  '文の文法2': 'Star ★ Ordering',
  '文章の文法': 'Text Grammar Cloze',
  '内容理解・短文': 'Short Passage',
  '内容理解・中文': 'Medium Passage',
  '内容理解・長文': 'Long Passage',
  '情報検索': 'Information Retrieval'
};

const GROUP_INSTRUCTION_MAP = {
  V_M1: '問題1 [Q1–Q8] Choose the best reading for the underlined kanji.',
  V_M2: '問題2 [Q9–Q14] Choose the best kanji for the underlined hiragana.',
  V_M3: '問題3 [Q15–Q25] Choose the best word to fill in the blank ( ).',
  V_M4: '問題4 [Q26–Q30] Choose the expression closest in meaning to the underlined word.',
  V_M5: '問題5 [Q31–Q35] Choose the sentence that uses the target word most appropriately.',
  G_M1: '問題1 [Q1–Q13] Choose the best grammar item to fill in the blank ( ).',
  G_M2: '問題2 [Q14–Q18] Arrange the 4 choices and choose the one that goes in ★.',
  G_M3: '問題3 [Q19–Q22] Read the passage and choose the best item for [19]–[22].',
  R_M4: '問題4 [Q23–Q26] Read the short passages (1)–(4) and answer the questions.',
  R_M5: '問題5 [Q27–Q32] Read the medium passages (1)–(2) and answer the questions.',
  R_M6: '問題6 [Q33–Q36] Read the long passage and answer the questions.',
  R_M7: '問題7 [Q37–Q38] Read the information flyer and answer the questions.'
};

const SECTION_META = {
  vocabulary: {
    label: 'Vocabulary (文字・語彙)',
    short: '文字・語彙',
    desc: 'Vocabulary (Q1–Q35 · 35 Questions)',
    badgeClass: 'badge--indigo',
    iconClass: 'mondai-icon--vocab',
    icon: '語'
  },
  grammar: {
    label: 'Grammar (文法)',
    short: '文法',
    desc: 'Grammar (Q1–Q22 · 22 Questions)',
    badgeClass: 'badge--purple',
    iconClass: 'mondai-icon--grammar',
    icon: '文'
  },
  reading: {
    label: 'Reading (読解)',
    short: '読解',
    desc: 'Reading (Q23–Q38 · 16 Questions)',
    badgeClass: 'badge--emerald',
    iconClass: 'mondai-icon--reading',
    icon: '読'
  }
};

const state = {
  manifest: null,
  examsData: {},
  currentExamId: '2024-07',
  activeSection: 'vocabulary', // 'vocabulary' | 'grammar' | 'reading' | 'all'
  userAnswers: {},             // { [questionId]: 1 | 2 | 3 | 4 }
  flagged: new Set(),
  revealed: new Set(),
  collapsedPassages: new Set(),
  showAnswers: false,
  hideChoices: false,
  filter: 'all',               // 'all' | 'unanswered' | 'answered' | 'flagged' | 'incorrect'
  examSubmitted: false
};

const ACTIVE_EXAM_STORAGE_KEY = 'jlpt_n3_active_exam';

function getStorageKey(examId) {
  return `jlpt_n3_state_${examId || state.currentExamId}`;
}

function getCurrentExam() {
  return state.examsData[state.currentExamId] || null;
}

function getAllQuestions() {
  const exam = getCurrentExam();
  return exam && exam.questions ? (exam.questions.questions || []) : [];
}

function getPassagesMap() {
  const exam = getCurrentExam();
  return exam && exam.questions ? (exam.questions.passages || {}) : {};
}

function getAnswerKeyObj() {
  const exam = getCurrentExam();
  return exam && exam.answer_key ? exam.answer_key : { answers: {}, passage_translations: {} };
}

function getAnswerFor(questionId) {
  const ak = getAnswerKeyObj();
  return (ak.answers && ak.answers[questionId]) ? ak.answers[questionId] : null;
}

function getActiveQuestions() {
  const all = getAllQuestions();
  if (state.activeSection === 'all') return all;
  return all.filter(q => q.section === state.activeSection);
}

// ==========================================================================
// Data Loading (Offline file:// bundle + Optional http(s):// fresh JSON)
// ==========================================================================
async function loadAppData() {
  const offline = window.JLPT_OFFLINE_DATA;
  if (offline && offline.manifest && offline.exams) {
    state.manifest = offline.manifest;
    state.examsData = JSON.parse(JSON.stringify(offline.exams));
  }

  // If served over http/https, attempt live JSON fetch so edits to JSON reflect immediately
  if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
    try {
      const mResp = await fetch('data/manifest.json', { cache: 'no-store' });
      if (mResp.ok) {
        const liveManifest = await mResp.json();
        state.manifest = liveManifest;
        for (const entry of (liveManifest.exams || [])) {
          try {
            const [qRes, aRes] = await Promise.all([
              fetch(entry.questions_path, { cache: 'no-store' }),
              fetch(entry.answer_key_path, { cache: 'no-store' })
            ]);
            if (qRes.ok && aRes.ok) {
              state.examsData[entry.id] = {
                meta: entry,
                questions: await qRes.json(),
                answer_key: await aRes.json()
              };
            }
          } catch (innerErr) {
            console.warn(`Using bundled data for ${entry.id}:`, innerErr);
          }
        }
      }
    } catch (err) {
      console.warn('Live JSON fetch skipped, using bundled offline data:', err);
    }
  }

  if (!state.manifest || !Object.keys(state.examsData).length) {
    throw new Error('No JLPT N3 exam data available. Run python scripts/build_bundle.py.');
  }
}

// ==========================================================================
// Persistence & Query Params
// ==========================================================================
function loadSavedState() {
  const urlParams = new URLSearchParams(window.location.search);
  const reqExam = urlParams.get('exam');
  let savedExam = null;
  try {
    savedExam = localStorage.getItem(ACTIVE_EXAM_STORAGE_KEY);
  } catch (e) {
    console.warn('Could not read active exam from localStorage:', e);
  }

  if (reqExam && state.examsData[reqExam]) {
    state.currentExamId = reqExam;
  } else if (savedExam && state.examsData[savedExam]) {
    state.currentExamId = savedExam;
  } else if (state.manifest && state.manifest.default_exam && state.examsData[state.manifest.default_exam]) {
    state.currentExamId = state.manifest.default_exam;
  } else {
    state.currentExamId = Object.keys(state.examsData)[0];
  }

  restoreExamStateFromStorage(state.currentExamId);

  const reqSec = urlParams.get('section');
  if (reqSec && ['vocabulary', 'grammar', 'reading', 'all'].includes(reqSec.toLowerCase())) {
    state.activeSection = reqSec.toLowerCase();
  }
  if (urlParams.get('showAnswers') === '1' || urlParams.get('showAnswers') === 'true') {
    state.showAnswers = true;
  }
  const reqFilter = urlParams.get('filter');
  if (reqFilter && ['all', 'unanswered', 'answered', 'flagged', 'incorrect'].includes(reqFilter)) {
    state.filter = reqFilter;
  }
}

function restoreExamStateFromStorage(examId) {
  state.userAnswers = {};
  state.flagged = new Set();
  state.revealed = new Set();
  state.collapsedPassages = new Set();
  state.showAnswers = false;
  state.hideChoices = false;
  state.examSubmitted = false;
  state.activeSection = 'vocabulary';
  state.filter = 'all';

  try {
    const raw = localStorage.getItem(getStorageKey(examId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.activeSection && ['vocabulary', 'grammar', 'reading', 'all'].includes(parsed.activeSection)) {
        state.activeSection = parsed.activeSection;
      }
      if (parsed.userAnswers) state.userAnswers = parsed.userAnswers;
      if (Array.isArray(parsed.flagged)) state.flagged = new Set(parsed.flagged);
      if (typeof parsed.showAnswers === 'boolean') state.showAnswers = parsed.showAnswers;
      if (typeof parsed.hideChoices === 'boolean') state.hideChoices = parsed.hideChoices;
      if (typeof parsed.examSubmitted === 'boolean') state.examSubmitted = parsed.examSubmitted;
    }
  } catch (e) {
    console.warn('Could not read localStorage state:', e);
  }
}

function persistState() {
  try {
    const payload = {
      activeSection: state.activeSection,
      userAnswers: state.userAnswers,
      flagged: Array.from(state.flagged),
      showAnswers: state.showAnswers,
      hideChoices: state.hideChoices,
      examSubmitted: state.examSubmitted
    };
    localStorage.setItem(getStorageKey(state.currentExamId), JSON.stringify(payload));
  } catch (e) {
    console.warn('Could not save localStorage state:', e);
  }
}

// ==========================================================================
// Initialization
// ==========================================================================
document.addEventListener('DOMContentLoaded', async () => {
  try {
    await loadAppData();
    loadSavedState();
    renderExamVersionBar();
    initUI();
    syncControlsToState();
    updateSectionHeader();
    renderApp();

    if (window.location.hash) {
      const id = window.location.hash.replace('#question-', '');
      if (id) {
        setTimeout(() => scrollToQuestion(id), 150);
      }
    }
  } catch (err) {
    const container = document.getElementById('questions-container');
    if (container) {
      container.innerHTML = `
        <div class="empty-state">
          <h3 style="margin:0 0 0.5rem; color:var(--rose-600);">Failed to load JLPT N3 data</h3>
          <p style="margin:0; font-size:0.85rem; color:var(--slate-600);">${escapeHtml(err.message)}</p>
        </div>
      `;
    }
    console.error(err);
  }
});

function getSavedAnsweredCount(examId) {
  if (examId === state.currentExamId) {
    return Object.keys(state.userAnswers).length;
  }
  try {
    const raw = localStorage.getItem(getStorageKey(examId));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.userAnswers) {
        return Object.keys(parsed.userAnswers).length;
      }
    }
  } catch (e) {
    return 0;
  }
  return 0;
}

function renderExamVersionBar() {
  const container = document.getElementById('exam-version-buttons');
  if (!container || !state.manifest) return;

  const exams = state.manifest.exams || [];
  container.innerHTML = exams.map(ex => {
    const isActive = ex.id === state.currentExamId;
    const total = ex.total_questions || 73;
    const answered = getSavedAnsweredCount(ex.id);
    const shortLabel = ex.short_label || ex.id;
    const periodLabel = ex.period_label || ex.title;
    return `
      <button type="button" onclick="switchExam('${escapeJsString(ex.id)}')" class="exam-version-btn ${isActive ? 'is-active' : ''}">
        <span>📅</span>
        <span>${escapeHtml(shortLabel)} · ${escapeHtml(periodLabel)}</span>
        <span class="exam-version-progress">${answered}/${total}</span>
      </button>
    `;
  }).join('');
}

function switchExam(examId) {
  if (!examId || !state.examsData[examId] || examId === state.currentExamId) return;
  state.currentExamId = examId;
  try {
    localStorage.setItem(ACTIVE_EXAM_STORAGE_KEY, examId);
  } catch (e) {
    console.warn('Could not save active exam:', e);
  }
  restoreExamStateFromStorage(examId);
  syncControlsToState();
  updateSectionHeader();
  renderApp();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function syncControlsToState() {
  const toggleShow = document.getElementById('toggle-show-answers');
  if (toggleShow) toggleShow.checked = state.showAnswers;

  const toggleHide = document.getElementById('toggle-hide-choices');
  if (toggleHide) toggleHide.checked = state.hideChoices;
}

function initUI() {

  document.getElementById('toggle-show-answers')?.addEventListener('change', (e) => {
    state.showAnswers = e.target.checked;
    persistState();
    renderApp();
  });

  document.getElementById('toggle-hide-choices')?.addEventListener('change', (e) => {
    state.hideChoices = e.target.checked;
    persistState();
    renderApp();
  });

  document.querySelectorAll('.section-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sec = btn.dataset.section;
      if (sec && sec !== state.activeSection) {
        setSection(sec);
      }
    });
  });

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      setFilter(btn.dataset.filter);
    });
  });

  document.getElementById('btn-reset')?.addEventListener('click', () => {
    const label = state.activeSection === 'all'
      ? 'all non-listening sections'
      : (SECTION_META[state.activeSection]?.label || state.activeSection);
    if (confirm(`Reset your answers and bookmarks for ${label}?`)) {
      getActiveQuestions().forEach(q => {
        delete state.userAnswers[q.id];
        state.flagged.delete(q.id);
        state.revealed.delete(q.id);
      });
      if (state.activeSection === 'all') {
        state.examSubmitted = false;
      }
      persistState();
      renderApp();
    }
  });

  document.getElementById('btn-submit-exam')?.addEventListener('click', submitExam);

  document.querySelectorAll('.close-modal-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      btn.closest('.modal-overlay')?.classList.add('hidden');
    });
  });

  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.classList.add('hidden');
    });
  });

  document.getElementById('modal-btn-next-section')?.addEventListener('click', () => {
    document.getElementById('modal-result')?.classList.add('hidden');
    if (state.activeSection === 'vocabulary') setSection('grammar');
    else if (state.activeSection === 'grammar') setSection('reading');
    else if (state.activeSection === 'reading') setSection('all');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  // Keyboard shortcuts
  document.addEventListener('keydown', handleKeydown);
}

function handleKeydown(e) {
  const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
  if (tag === 'input' || tag === 'select' || tag === 'textarea') return;

  const resultModal = document.getElementById('modal-result');

  if (e.key === 'Escape') {
    resultModal?.classList.add('hidden');
    return;
  }

  // Press 1-4 to answer the question card closest to viewport center
  if (['1', '2', '3', '4'].includes(e.key)) {
    if (resultModal && !resultModal.classList.contains('hidden')) return;
    const targetCard = findCenterQuestionCard();
    if (targetCard) {
      const qid = targetCard.dataset.qid;
      if (qid) selectAnswer(qid, parseInt(e.key, 10));
    }
  }
}

function findCenterQuestionCard() {
  const cards = Array.from(document.querySelectorAll('.question-card'));
  if (!cards.length) return null;
  const centerY = window.innerHeight / 2;
  let best = null;
  let bestDist = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) continue;
    const cardCenter = (rect.top + rect.bottom) / 2;
    const dist = Math.abs(cardCenter - centerY);
    if (dist < bestDist) {
      bestDist = dist;
      best = card;
    }
  }
  return best;
}

// ==========================================================================
// Section Switching & Header Updates
// ==========================================================================
function setSection(sectionName) {
  state.activeSection = sectionName;
  persistState();
  updateSectionHeader();
  renderApp();
}

function updateSectionHeader() {
  document.querySelectorAll('.section-tab-btn').forEach(btn => {
    btn.classList.toggle('is-active', btn.dataset.section === state.activeSection);
  });

  const exam = getCurrentExam();
  const examTitle = exam?.meta?.title || 'JLPT N3';
  const mainTitle = document.getElementById('header-main-title');
  const subTitle = document.getElementById('header-subtitle');
  const descPill = document.getElementById('active-section-desc');
  const navRange = document.getElementById('grid-nav-range');
  const activeQs = getActiveQuestions();

  if (state.activeSection === 'all') {
    if (mainTitle) mainTitle.textContent = `${examTitle} · Full Non-Listening Exam`;
    if (subTitle) subTitle.textContent = `${activeQs.length} Questions (Vocabulary + Grammar + Reading) · Choukai Excluded`;
    if (descPill) descPill.textContent = `Active: All Non-Listening (${activeQs.length} Qs)`;
    if (navRange) navRange.textContent = `${activeQs.length} Questions`;
  } else {
    const meta = SECTION_META[state.activeSection];
    const maxPts = activeQs.reduce((s, q) => s + q.points, 0);
    if (mainTitle) mainTitle.textContent = `${examTitle} · ${meta.label}`;
    if (subTitle) subTitle.textContent = `${meta.desc} · Max Raw Score: ${maxPts} pts · Choukai Excluded`;
    if (descPill) descPill.textContent = `Active: ${meta.desc}`;
    if (navRange) navRange.textContent = activeQs.length ? `${activeQs[0].id}–${activeQs[activeQs.length - 1].id}` : '';
  }
}

// ==========================================================================
// Main Rendering
// ==========================================================================
function renderApp() {
  renderExamVersionBar();
  renderQuestionList();
  renderGridNav();
  updateStats();
  updateFilterButtons();
}

function renderQuestionList() {
  const container = document.getElementById('questions-container');
  if (!container) return;

  const activeQuestions = getActiveQuestions();
  const passagesMap = getPassagesMap();
  const passageTranslations = getAnswerKeyObj().passage_translations || {};

  const filtered = activeQuestions.filter(q => {
    const ansObj = getAnswerFor(q.id);
    const userAns = state.userAnswers[q.id];
    const isAnswered = userAns !== undefined;
    const isCorrect = isAnswered && ansObj && userAns === ansObj.answer;
    const isFlagged = state.flagged.has(q.id);

    if (state.filter === 'unanswered') return !isAnswered;
    if (state.filter === 'answered') return isAnswered;
    if (state.filter === 'flagged') return isFlagged;
    if (state.filter === 'incorrect') return isAnswered && !isCorrect;
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div style="font-size:2rem; margin-bottom:0.65rem;">🔍</div>
        <h3 style="margin:0 0 0.35rem; font-size:1.05rem; color:var(--slate-800);">No questions match this filter</h3>
        <p style="margin:0 0 1rem; font-size:0.85rem; color:var(--slate-500);">Switch back to All Questions to continue practicing.</p>
        <button type="button" onclick="setFilter('all')" class="btn-submit">
          View All Questions (${activeQuestions.length})
        </button>
      </div>
    `;
    return;
  }

  let html = '';
  let currentGroup = null;
  const renderedPassages = new Set();

  filtered.forEach(q => {
    if (q.group !== currentGroup) {
      currentGroup = q.group;
      const bannerText = GROUP_INSTRUCTION_MAP[q.group] || q.group_title;
      const secMeta = SECTION_META[q.section] || SECTION_META.vocabulary;
      html += `
        <div class="mondai-banner">
          <div class="mondai-banner-left">
            <span class="mondai-icon ${secMeta.iconClass}">${secMeta.icon}</span>
            <span class="mondai-title-text">${escapeHtml(bannerText)}</span>
          </div>
        </div>
      `;
    }

    // Render shared passage once before the first question referencing it
    if (q.passage_ref && !renderedPassages.has(q.passage_ref)) {
      renderedPassages.add(q.passage_ref);
      const passage = passagesMap[q.passage_ref];
      if (passage) {
        const linkedQs = filtered.filter(item => item.passage_ref === q.passage_ref);
        const anyRevealedInPassage = state.showAnswers || state.examSubmitted ||
          linkedQs.some(item => state.revealed.has(item.id));
        const pTrans = passageTranslations[q.passage_ref];
        html += renderPassageCard(passage, pTrans, anyRevealedInPassage);
      }
    }

    html += renderQuestionCard(q);
  });

  container.innerHTML = html;
}

function renderPassageCard(passage, translationId, showTranslation) {
  const secMeta = SECTION_META[passage.section] || SECTION_META.reading;
  const isCollapsed = state.collapsedPassages.has(passage.id);

  return `
    <div id="passage-${escapeHtml(passage.id)}" class="passage-card">
      <div class="passage-card-header">
        <div>
          <div class="passage-meta-badges">
            <span class="badge ${secMeta.badgeClass}">Shared Passage · 問題${passage.mondai}</span>
          </div>
          ${passage.intro ? `<p class="passage-intro">${escapeHtml(passage.intro)}</p>` : ''}
        </div>
        <div class="passage-actions">
          <button type="button" onclick="speakJapanese('${escapeJsString(passage.content)}')" title="Listen to Japanese TTS (ja-JP)" class="icon-btn">
            🔊
          </button>
          <button type="button" onclick="togglePassageCollapse('${escapeJsString(passage.id)}')" class="btn-outline-sm">
            ${isCollapsed ? 'Expand Passage' : 'Collapse'}
          </button>
        </div>
      </div>

      ${isCollapsed ? '' : `
        ${(passage.title || passage.author) ? `
          <div class="passage-title-block">
            ${passage.title ? `<h4 class="passage-title-jp">${escapeHtml(passage.title)}</h4>` : ''}
            ${passage.author ? `<p class="passage-author-jp">${escapeHtml(passage.author)}</p>` : ''}
          </div>
        ` : ''}

        <div class="passage-body-box ${passage.is_notice ? 'passage-body-box--notice' : ''}">
          ${formatJapaneseRichText(passage.content)}
        </div>

        ${Array.isArray(passage.tables) && passage.tables.length ? `
          <div class="passage-tables-wrap">
            ${passage.tables.map(tbl => `
              <div>
                ${tbl.caption ? `<p class="passage-table-caption">${escapeHtml(tbl.caption)}</p>` : ''}
                ${renderQuestionTable(tbl)}
              </div>
            `).join('')}
          </div>
        ` : ''}

        ${showTranslation && translationId ? `
          <div class="indo-translation-box" style="margin-top:0.9rem;">
            <div class="indo-box-title">
              <span>🇮🇩</span>
              <span>Terjemahan Bacaan (Indonesian Translation):</span>
            </div>
            <p class="indo-translation-text">${escapeHtml(translationId)}</p>
          </div>
        ` : ''}
      `}
    </div>
  `;
}

function renderQuestionCard(q) {
  const ansObj = getAnswerFor(q.id);
  const correctAns = ansObj ? ansObj.answer : null;
  const userAns = state.userAnswers[q.id];
  const isAnswered = userAns !== undefined;
  const isCorrect = isAnswered && correctAns !== null && userAns === correctAns;
  const isFlagged = state.flagged.has(q.id);
  const isRevealed = state.showAnswers || state.revealed.has(q.id) || state.examSubmitted;

  let cardStateClass = '';
  let statusBadge = '';

  if (isRevealed) {
    if (isAnswered) {
      if (isCorrect) {
        cardStateClass = 'is-correct';
        statusBadge = `<span class="badge badge--emerald">✓ Correct (+${q.points} pt${q.points > 1 ? 's' : ''})</span>`;
      } else {
        cardStateClass = 'is-incorrect';
        statusBadge = `<span class="badge badge--rose">✕ Incorrect (0/${q.points} pt${q.points > 1 ? 's' : ''})</span>`;
      }
    } else {
      statusBadge = `<span class="badge badge--amber">Unanswered (${q.points} pt${q.points > 1 ? 's' : ''})</span>`;
    }
  } else if (isAnswered) {
    cardStateClass = 'is-answered';
    statusBadge = `<span class="badge badge--indigo">Answered</span>`;
  }

  const secMeta = SECTION_META[q.section] || SECTION_META.vocabulary;
  const typeEng = TYPE_MAP[q.type] || q.type;
  const singleColOptions = q.options.some(opt => opt.length > 26);

  const ttsText = q.target_word
    ? `${q.target_word}。${q.options.join('。')}`
    : q.prompt;

  return `
    <div id="question-${escapeHtml(q.id)}" data-qid="${escapeHtml(q.id)}" class="question-card ${cardStateClass}">
      <div class="q-header">
        <div class="q-header-left">
          <span class="q-num-badge">Q${q.number}</span>
          <div>
            <div class="q-badges-row">
              <span class="badge ${secMeta.badgeClass}">${secMeta.short}</span>
              <span class="badge badge--slate">${escapeHtml(typeEng)}</span>
              <span class="badge badge--amber">${q.points} pt${q.points > 1 ? 's' : ''}</span>
              ${statusBadge}
            </div>
            <p class="q-sheet-sub">${escapeHtml(q.id)} · 問題${q.mondai}</p>
          </div>
        </div>

        <div class="passage-actions">
          <button type="button" onclick="speakJapanese('${escapeJsString(ttsText)}')" title="Listen to Japanese TTS (ja-JP)" class="icon-btn">
            🔊
          </button>
          <button type="button" onclick="toggleFlag('${escapeJsString(q.id)}')" title="${isFlagged ? 'Remove bookmark' : 'Bookmark question'}" class="icon-btn ${isFlagged ? 'is-flagged' : ''}">
            ${isFlagged ? '★' : '☆'}
          </button>
        </div>
      </div>

      <div class="q-body">
        ${q.target_word ? `
          <div class="jlpt-target-box">
            <span class="jlpt-target-label">Target Word</span>
            <span>${escapeHtml(q.target_word)}</span>
          </div>
        ` : ''}

        <div class="q-prompt-box">
          ${formatJapaneseRichText(q.star_template || q.prompt)}
        </div>

        ${q.table ? renderQuestionTable(q.table) : ''}

        ${isRevealed && ansObj && (ansObj.prompt_id || ansObj.prompt_romaji) ? `
          <div class="indo-translation-box">
            ${ansObj.prompt_romaji ? `
              <div class="romaji-line">
                <strong>Romaji:</strong> ${escapeHtml(ansObj.prompt_romaji)}
              </div>
            ` : ''}
            ${ansObj.prompt_id ? `
              <div class="indo-box-title">
                <span>🇮🇩</span>
                <span>Arti Soal / Kalimat:</span>
              </div>
              <p class="indo-translation-text">${escapeHtml(ansObj.prompt_id)}</p>
            ` : ''}
          </div>
        ` : ''}
      </div>

      <div>
        ${state.hideChoices && !isRevealed ? `
          <div class="hidden-options-box">
            <p>Options hidden for active recall practice</p>
            <button type="button" onclick="revealChoicesSingle('${escapeJsString(q.id)}')" class="btn-submit">
              Reveal Options for Q${q.number}
            </button>
          </div>
        ` : `
          <div class="options-grid ${singleColOptions ? 'options-grid--single-col' : ''}">
            ${q.options.map((opt, idx) => renderOptionBtn(q, idx + 1, opt, ansObj, isRevealed, userAns)).join('')}
          </div>
        `}
      </div>

      ${isRevealed && ansObj ? renderExplanationBlock(ansObj) : ''}

      <div class="q-footer">
        <div>
          ${isAnswered ? `
            <button type="button" onclick="clearAnswer('${escapeJsString(q.id)}')" class="btn-link-clear">
              ✕ Clear Choice
            </button>
          ` : '<span style="color:var(--slate-400);">Not answered yet</span>'}
        </div>

        <div style="display:flex; align-items:center; gap:0.5rem; flex-wrap:wrap;">
          ${!state.showAnswers && !state.examSubmitted ? `
            <button type="button" onclick="toggleSingleReveal('${escapeJsString(q.id)}')" class="btn-outline-sm">
              ${state.revealed.has(q.id) ? 'Hide Answer' : 'Check Answer & Explanation'}
            </button>
          ` : ''}

          ${isRevealed && ansObj ? `
            <div class="answer-summary-pill ${isCorrect ? 'answer-summary-pill--correct' : ''}">
              <span>Correct Answer:</span>
              <strong>${['①', '②', '③', '④'][ansObj.answer - 1]} (${ansObj.answer})</strong>
              <span style="font-weight:400; color:var(--slate-600);">${formatJapaneseRichText(q.options[ansObj.answer - 1])}</span>
            </div>
          ` : ''}
        </div>
      </div>
    </div>
  `;
}

function renderQuestionTable(table) {
  return `
    <div class="jlpt-table-wrap">
      <table class="jlpt-table">
        <thead>
          <tr>${table.headers.map(h => `<th>${escapeHtml(h)}</th>`).join('')}</tr>
        </thead>
        <tbody>
          ${table.rows.map(row => `<tr>${row.map(cell => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderOptionBtn(q, optIndex, optText, ansObj, isRevealed, userAns) {
  const isSelected = userAns === optIndex;
  const isCorrectChoice = ansObj && ansObj.answer === optIndex;
  const optIndo = (ansObj && ansObj.options_id && ansObj.options_id[optIndex - 1]) ? ansObj.options_id[optIndex - 1] : null;
  const optRomaji = (ansObj && ansObj.options_romaji && ansObj.options_romaji[optIndex - 1]) ? ansObj.options_romaji[optIndex - 1] : null;

  let cls = '';
  let rightIcon = '<span class="radio-dot"></span>';

  if (isRevealed) {
    if (isCorrectChoice) {
      cls = 'is-correct-choice';
      rightIcon = '<span style="color:var(--emerald-700);">✓</span>';
    } else if (isSelected && !isCorrectChoice) {
      cls = 'is-wrong-choice';
      rightIcon = '<span style="color:var(--rose-600);">✕</span>';
    } else {
      cls = 'is-dimmed';
      rightIcon = '';
    }
  } else if (isSelected) {
    cls = 'is-selected';
  }

  return `
    <button type="button" onclick="selectAnswer('${escapeJsString(q.id)}', ${optIndex})" class="option-btn ${cls}">
      <div class="option-left">
        <span class="option-num-badge">${optIndex}</span>
        <div class="option-text-col">
          <span class="option-jp-text">${formatJapaneseRichText(optText)}</span>
          ${isRevealed && optRomaji ? `<span class="option-romaji-text">${escapeHtml(optRomaji)}</span>` : ''}
          ${isRevealed && optIndo ? `<span class="option-indo-text">(${escapeHtml(optIndo)})</span>` : ''}
        </div>
      </div>
      <div class="option-right-icon">${rightIcon}</div>
    </button>
  `;
}

function renderExplanationBlock(ansObj) {
  return `
    <div class="explanation-box">
      <div class="explanation-title">
        <span>💡</span>
        <span>Penjelasan &amp; Pembahasan (Indonesian Explanation):</span>
      </div>
      <p class="explanation-text">${escapeHtml(ansObj.explanation_id)}</p>
      ${ansObj.ordered_sentence ? `
        <div class="star-assembled-box">
          <span style="font-size:0.72rem; text-transform:uppercase; color:var(--indigo-700); display:block; margin-bottom:0.2rem;">
            Susunan Kalimat Lengkap (★ Order: ${ansObj.order_sequence.join(' → ')}):
          </span>
          ${escapeHtml(ansObj.ordered_sentence)}
          ${ansObj.ordered_sentence_romaji ? `<p class="romaji-line romaji-line--indigo">${escapeHtml(ansObj.ordered_sentence_romaji)}</p>` : ''}
        </div>
      ` : ''}
      ${Array.isArray(ansObj.key_notes) && ansObj.key_notes.length ? `
        <div class="key-notes-row">
          ${ansObj.key_notes.map(note => `<span class="jlpt-note-pill">📌 ${escapeHtml(note)}</span>`).join('')}
        </div>
      ` : ''}
    </div>
  `;
}

// ==========================================================================
// Japanese Rich Text Formatting
// ==========================================================================
function formatJapaneseRichText(raw) {
  if (!raw) return '';
  let text = escapeHtml(raw);

  // Convert underline markers [[u]]...[[/u]]
  text = text.replace(/\[\[u\]\]([\s\S]*?)\[\[\/u\]\]/g, '<span class="jlpt-underline">$1</span>');

  // Convert passage cloze markers [19]..[22]
  text = text.replace(/\[(\d+)\]/g, '<span class="blank-marker">$1</span>');

  // Convert Mondai 2 star template slots (__ __ ★ __ or ＿ ＿ ★ ＿)
  text = text.replace(/__|\uFF3F/g, '<span class="jlpt-blank-slot">&nbsp;</span>');
  text = text.replace(/★/g, '<span class="jlpt-star-slot">★</span>');

  // Highlight dialogue speaker prefixes at start of lines
  const lines = text.split('\n').map(line => (
    line.replace(
      /^([A-Za-z0-9\u3040-\u309F\u30A0-\u30FF\u4E00-\u9FAF]{1,10})「/,
      '<span class="jlpt-speaker-badge">$1</span>「'
    )
  ));

  return lines.join('<br/>');
}

// ==========================================================================
// OMR Grid Navigator & Stats
// ==========================================================================
function renderGridNav() {
  const container = document.getElementById('grid-nav-container');
  if (!container) return;

  const activeQuestions = getActiveQuestions();
  const sectionsToRender = state.activeSection === 'all'
    ? ['vocabulary', 'grammar', 'reading']
    : [state.activeSection];

  let html = '';
  sectionsToRender.forEach(secKey => {
    const groupQs = activeQuestions.filter(q => q.section === secKey);
    if (!groupQs.length) return;

    if (state.activeSection === 'all') {
      html += `<div class="omr-group-title">${SECTION_META[secKey].short} (${groupQs.length})</div>`;
    }

    html += '<div class="omr-grid">';
    groupQs.forEach(q => {
      const ansObj = getAnswerFor(q.id);
      const userAns = state.userAnswers[q.id];
      const isAnswered = userAns !== undefined;
      const isCorrect = isAnswered && ansObj && userAns === ansObj.answer;
      const isFlagged = state.flagged.has(q.id);
      const isRevealed = state.showAnswers || state.revealed.has(q.id) || state.examSubmitted;

      let stateClass = '';
      if (isRevealed) {
        if (isAnswered) stateClass = isCorrect ? 'is-correct' : 'is-incorrect';
        else stateClass = 'is-unanswered-revealed';
      } else if (isAnswered) {
        stateClass = 'is-answered';
      }

      html += `
        <button type="button" onclick="scrollToQuestion('${escapeJsString(q.id)}')" title="${escapeHtml(q.id)} (${q.points} pts)${isFlagged ? ' · Bookmarked' : ''}" class="omr-btn ${stateClass}">
          ${q.number}
          ${isFlagged ? '<span class="omr-flag-dot"></span>' : ''}
        </button>
      `;
    });
    html += '</div>';
  });

  container.innerHTML = html;
}

function updateStats() {
  const activeQuestions = getActiveQuestions();
  const totalQuestions = activeQuestions.length;
  let answeredCount = 0;
  let correctCount = 0;
  let totalScore = 0;
  const maxScore = activeQuestions.reduce((sum, q) => sum + q.points, 0);

  activeQuestions.forEach(q => {
    const ansObj = getAnswerFor(q.id);
    const choice = state.userAnswers[q.id];
    if (choice !== undefined) {
      answeredCount++;
      if (ansObj && choice === ansObj.answer) {
        correctCount++;
        totalScore += q.points;
      }
    }
  });

  const accuracyPct = answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;
  const progressPct = totalQuestions > 0 ? Math.round((answeredCount / totalQuestions) * 100) : 0;

  const elAnswered = document.getElementById('stat-answered');
  const elScore = document.getElementById('stat-score');
  const elCorrect = document.getElementById('stat-correct');
  const elAccuracy = document.getElementById('stat-accuracy');
  const elProgressBar = document.getElementById('stat-progress-bar');
  const elProgressLabel = document.getElementById('stat-progress-label');
  const elScoreBadge = document.getElementById('score-mode-badge');

  if (elAnswered) elAnswered.textContent = `${answeredCount} / ${totalQuestions}`;
  if (elProgressBar) elProgressBar.style.width = `${progressPct}%`;
  if (elProgressLabel) elProgressLabel.textContent = `${totalQuestions} Questions`;

  if (state.showAnswers || state.examSubmitted) {
    if (elScore) elScore.textContent = `${totalScore} / ${maxScore}`;
    if (elCorrect) elCorrect.textContent = `${correctCount} / ${totalQuestions}`;
    if (elAccuracy) elAccuracy.textContent = `${accuracyPct}%`;
    if (elScoreBadge) {
      elScoreBadge.textContent = 'Practice Mode (Answers Shown)';
      elScoreBadge.className = 'mode-badge mode-badge--practice';
    }
  } else {
    if (elScore) elScore.textContent = `? / ${maxScore}`;
    if (elCorrect) elCorrect.textContent = `? / ${totalQuestions}`;
    if (elAccuracy) elAccuracy.textContent = '--%';
    if (elScoreBadge) {
      elScoreBadge.textContent = 'Exam Mode (Answers Hidden)';
      elScoreBadge.className = 'mode-badge mode-badge--exam';
    }
  }
}

function updateFilterButtons() {
  const activeQuestions = getActiveQuestions();
  let countUnanswered = 0;
  let countAnswered = 0;
  let countFlagged = 0;
  let countIncorrect = 0;

  activeQuestions.forEach(q => {
    const ansObj = getAnswerFor(q.id);
    const isAns = state.userAnswers[q.id] !== undefined;
    const isCor = isAns && ansObj && state.userAnswers[q.id] === ansObj.answer;
    if (!isAns) countUnanswered++;
    if (isAns) countAnswered++;
    if (state.flagged.has(q.id)) countFlagged++;
    if (isAns && !isCor) countIncorrect++;
  });

  document.querySelectorAll('.filter-btn').forEach(btn => {
    const f = btn.dataset.filter;
    if (f === 'all') btn.textContent = `All (${activeQuestions.length})`;
    if (f === 'unanswered') btn.textContent = `Unanswered (${countUnanswered})`;
    if (f === 'answered') btn.textContent = `Answered (${countAnswered})`;
    if (f === 'flagged') btn.textContent = `★ Bookmarked (${countFlagged})`;
    if (f === 'incorrect') btn.textContent = `✕ Incorrect (${countIncorrect})`;
    btn.classList.toggle('is-active', f === state.filter);
  });
}

// ==========================================================================
// User Actions
// ==========================================================================
function selectAnswer(questionId, choiceIndex) {
  if (state.userAnswers[questionId] === choiceIndex) {
    delete state.userAnswers[questionId];
  } else {
    state.userAnswers[questionId] = choiceIndex;
  }
  persistState();
  renderApp();
}

function clearAnswer(questionId) {
  delete state.userAnswers[questionId];
  persistState();
  renderApp();
}

function toggleFlag(questionId) {
  if (state.flagged.has(questionId)) state.flagged.delete(questionId);
  else state.flagged.add(questionId);
  persistState();
  renderApp();
}

function toggleSingleReveal(questionId) {
  if (state.revealed.has(questionId)) state.revealed.delete(questionId);
  else state.revealed.add(questionId);
  renderApp();
}

function revealChoicesSingle(questionId) {
  state.revealed.add(questionId);
  renderQuestionList();
}

function togglePassageCollapse(passageId) {
  if (state.collapsedPassages.has(passageId)) state.collapsedPassages.delete(passageId);
  else state.collapsedPassages.add(passageId);
  renderQuestionList();
}

function setFilter(filterType) {
  state.filter = filterType;
  updateFilterButtons();
  renderQuestionList();
}

function scrollToQuestion(id) {
  let el = document.getElementById(`question-${id}`);
  if (!el) {
    const targetQ = getAllQuestions().find(q => q.id === id);
    if (targetQ && state.activeSection !== 'all' && state.activeSection !== targetQ.section) {
      setSection(targetQ.section);
    }
    setFilter('all');
    setTimeout(() => {
      el = document.getElementById(`question-${id}`);
      if (el) highlightAndScroll(el);
    }, 100);
    return;
  }
  highlightAndScroll(el);
}

function highlightAndScroll(el) {
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  el.classList.add('is-highlighted');
  setTimeout(() => el.classList.remove('is-highlighted'), 1400);
}

// ==========================================================================
// Exam Submission & Score Evaluation
// ==========================================================================
function submitExam() {
  const activeQuestions = getActiveQuestions();
  const allQuestions = getAllQuestions();

  let answered = 0;
  let correct = 0;
  let score = 0;
  const maxScore = activeQuestions.reduce((s, q) => s + q.points, 0);
  const mondaiBreakdown = {};

  activeQuestions.forEach(q => {
    const key = `${SECTION_META[q.section].short} 問題${q.mondai}`;
    mondaiBreakdown[key] = mondaiBreakdown[key] || { total: 0, correct: 0, pts: 0, maxPts: 0 };
    mondaiBreakdown[key].total++;
    mondaiBreakdown[key].maxPts += q.points;

    const ansObj = getAnswerFor(q.id);
    const choice = state.userAnswers[q.id];
    if (choice !== undefined) {
      answered++;
      if (ansObj && choice === ansObj.answer) {
        correct++;
        score += q.points;
        mondaiBreakdown[key].correct++;
        mondaiBreakdown[key].pts += q.points;
      }
    }
  });

  // Compute overall non-listening JLPT scaled estimates (/60 Language Knowledge, /60 Reading)
  const langQs = allQuestions.filter(q => q.section === 'vocabulary' || q.section === 'grammar');
  const readQs = allQuestions.filter(q => q.section === 'reading');

  const langEarned = langQs.reduce((s, q) => {
    const ansObj = getAnswerFor(q.id);
    return s + (ansObj && state.userAnswers[q.id] === ansObj.answer ? q.points : 0);
  }, 0);
  const langMax = langQs.reduce((s, q) => s + q.points, 0);
  const scaledLang = langMax > 0 ? Math.round((langEarned / langMax) * 60) : 0;

  const readEarned = readQs.reduce((s, q) => {
    const ansObj = getAnswerFor(q.id);
    return s + (ansObj && state.userAnswers[q.id] === ansObj.answer ? q.points : 0);
  }, 0);
  const readMax = readQs.reduce((s, q) => s + q.points, 0);
  const scaledRead = readMax > 0 ? Math.round((readEarned / readMax) * 60) : 0;

  state.examSubmitted = true;
  state.showAnswers = true;
  syncControlsToState();
  persistState();
  renderApp();

  document.getElementById('modal-score-total').textContent = `${score} / ${maxScore}`;
  document.getElementById('modal-score-correct').textContent = `${correct} / ${activeQuestions.length}`;
  document.getElementById('modal-score-unanswered').textContent = `${activeQuestions.length - answered}`;
  document.getElementById('modal-scaled-lang').textContent = `${scaledLang} / 60`;
  document.getElementById('modal-scaled-reading').textContent = `${scaledRead} / 60`;

  const breakdownHtml = Object.entries(mondaiBreakdown).map(([label, info]) => (
    `<div><strong>${escapeHtml(label)}</strong>: ${info.correct}/${info.total} correct (${info.pts}/${info.maxPts} pts)</div>`
  )).join('');
  document.getElementById('modal-score-breakdown').innerHTML = breakdownHtml;

  const levelEl = document.getElementById('modal-jlpt-level');
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  if (pct >= 75) {
    levelEl.innerHTML = '<span class="badge badge--emerald" style="font-size:0.82rem; padding:0.35rem 0.85rem;">🏆 Strong N3 Pass Track (75%+)</span>';
  } else if (pct >= 55) {
    levelEl.innerHTML = '<span class="badge badge--indigo" style="font-size:0.82rem; padding:0.35rem 0.85rem;">🎉 N3 Passing Pace (55%+)</span>';
  } else {
    levelEl.innerHTML = '<span class="badge badge--amber" style="font-size:0.82rem; padding:0.35rem 0.85rem;">📖 Needs Further Review (Below 55%)</span>';
  }

  const nextBtn = document.getElementById('modal-btn-next-section');
  const modalTitle = document.getElementById('modal-title');
  const examTitle = getCurrentExam()?.meta?.title || 'JLPT N3';

  if (state.activeSection === 'vocabulary') {
    if (modalTitle) modalTitle.textContent = `${examTitle} · Vocabulary Report`;
    if (nextBtn) {
      nextBtn.classList.remove('hidden');
      nextBtn.textContent = 'Proceed to Grammar (文法) ➔';
    }
  } else if (state.activeSection === 'grammar') {
    if (modalTitle) modalTitle.textContent = `${examTitle} · Grammar Report`;
    if (nextBtn) {
      nextBtn.classList.remove('hidden');
      nextBtn.textContent = 'Proceed to Reading (読解) ➔';
    }
  } else if (state.activeSection === 'reading') {
    if (modalTitle) modalTitle.textContent = `${examTitle} · Reading Report`;
    if (nextBtn) {
      nextBtn.classList.remove('hidden');
      nextBtn.textContent = 'View All 73 Questions ➔';
    }
  } else {
    if (modalTitle) modalTitle.textContent = `${examTitle} · Non-Listening Report`;
    if (nextBtn) nextBtn.classList.add('hidden');
  }

  document.getElementById('modal-result')?.classList.remove('hidden');
}

// ==========================================================================
// Japanese Text-to-Speech (ja-JP)
// ==========================================================================
function speakJapanese(text) {
  if (!('speechSynthesis' in window)) {
    alert('Your browser does not support Speech Synthesis.');
    return;
  }
  window.speechSynthesis.cancel();
  const clean = String(text || '')
    .replace(/\[\[u\]\]|\[\[\/u\]\]/g, '')
    .replace(/\[\d+\]/g, ' ')
    .replace(/＿|__|★|（　*）/g, ' ')
    .trim();
  const utterance = new SpeechSynthesisUtterance(clean);
  utterance.lang = 'ja-JP';
  utterance.rate = 0.92;
  window.speechSynthesis.speak(utterance);
}

// ==========================================================================
// Escaping Utilities
// ==========================================================================
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function escapeJsString(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\r?\n/g, ' ');
}

(() => {
  'use strict';

  const STORE_KEY = 'hmath_wrong_ids';
  const MATH_RE = /(\$\$[\s\S]*?\$\$|\$[^$\n]*?\$)/g;
  const RICH_RE = /(\*\*[\s\S]*?\*\*|\$\$[\s\S]*?\$\$|\$[^$\n]*?\$)/g;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const cnNumber = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
  const state = {
    questions: [],
    byId: new Map(),
    knowledgeLabels: new Map(),
    methodLabels: new Map(),
    knowledgeGroups: [],
    methodGroups: [],
    knowledgeCounts: new Map(),
    view: 'paper',
    wrongIds: new Set(),
    knowledge: new Set(),
    methods: new Set(),
    query: '',
    bookQuery: ''
  };

  function create(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function readWrongIds() {
    try {
      const value = JSON.parse(localStorage.getItem(STORE_KEY) || '[]');
      return new Set(Array.isArray(value) ? value.filter(v => typeof v === 'string') : []);
    } catch (_) {
      return new Set();
    }
  }

  function saveWrongIds() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(state.wrongIds)));
    } catch (_) {
      toast('浏览器不允许写入本地存储，错题本这次无法保存');
    }
  }

  let toastTimer = 0;
  function toast(message) {
    const node = $('#toast');
    if (!node) return;
    node.textContent = message;
    node.classList.add('show');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => node.classList.remove('show'), 1800);
  }

  // ---------- Text / math rendering ----------
  function appendText(container, text) {
    container.appendChild(document.createTextNode(text));
  }

  function appendMath(container, source, allowBold = true) {
    for (const part of source.split(allowBold ? RICH_RE : MATH_RE)) {
      if (!part) continue;
      if (allowBold && part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
        // A bold heading may itself contain inline math, e.g. **令 $x=0$**.
        const strong = document.createElement('strong');
        appendMath(strong, part.slice(2, -2), false);
        container.appendChild(strong);
        continue;
      }
      const isDisplay = part.startsWith('$$') && part.endsWith('$$') && part.length >= 4;
      const isInline = !isDisplay && part.startsWith('$') && part.endsWith('$') && part.length >= 2;
      if (!isDisplay && !isInline) {
        appendText(container, part);
        continue;
      }
      const tex = isDisplay ? part.slice(2, -2) : part.slice(1, -1);
      const span = create('span', isDisplay ? 'math-display' : 'math-inline');
      try {
        if (window.katex) {
          window.katex.render(tex, span, {
            displayMode: isDisplay,
            throwOnError: false,
            strict: 'ignore',
            trust: false,
            errorColor: '#a94335'
          });
        } else {
          span.textContent = part;
        }
      } catch (error) {
        span.textContent = part;
        span.classList.add('katex-error');
        console.warn('公式渲染失败：', tex, error);
      }
      container.appendChild(span);
    }
  }

  function compactSearchText(raw) {
    return String(raw)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/\\[a-zA-Z]+/g, command => ' ' + command.slice(1) + ' ')
      .replace(/[{}$^_\\]/g, ' ')
      .replace(/\s+/g, '');
  }

  function searchTokens(raw) {
    return String(raw)
      .normalize('NFKC')
      .toLowerCase()
      .split(/\s+/)
      .map(token => token.replace(/[\\${}^_]/g, ''))
      .filter(Boolean);
  }

  // ---------- Data loading ----------
  function showLoadError(detail) {
    const box = $('#loadError');
    box.hidden = false;
    box.textContent = '';
    box.appendChild(create('strong', '', '本地题库文件没有加载成功。'));
    box.appendChild(document.createTextNode(' 请在站点目录运行本地静态服务器，再从 http://localhost:8000 打开，不要直接双击 HTML 文件。'));
    box.appendChild(document.createElement('br'));
    box.appendChild(create('code', '', detail));
  }

  function makeSearchIndex(question) {
    const kLabels = question.knowledge_tag_ids.map(id => state.knowledgeLabels.get(id) || id);
    const mLabels = question.method_tag_ids.map(id => state.methodLabels.get(id) || id);
    const processText = question.process.map(p => p.content).join(' ');
    return compactSearchText([
      question.display_no, question.question_id, kLabels.join(' '), mLabels.join(' '),
      question.ocr_text, question.answer, processText
    ].join(' '));
  }

  async function loadData() {
    const [questionsResponse, tagsResponse] = await Promise.all([
      fetch('data/questions.json'), fetch('data/tags.json')
    ]);
    if (!questionsResponse.ok) throw new Error('data/questions.json HTTP ' + questionsResponse.status);
    if (!tagsResponse.ok) throw new Error('data/tags.json HTTP ' + tagsResponse.status);
    const [questionData, tagData] = await Promise.all([questionsResponse.json(), tagsResponse.json()]);
    if (!Array.isArray(questionData.questions)) throw new Error('questions.json 缺少 questions 数组');

    state.knowledgeGroups = tagData.knowledge_groups || [];
    state.methodGroups = tagData.method_groups || [];
    for (const group of state.knowledgeGroups) {
      for (const item of group.items) state.knowledgeLabels.set(item.id, item.label);
    }
    for (const group of state.methodGroups) {
      for (const item of group.items) state.methodLabels.set(item.id, item.label);
    }

    state.questions = questionData.questions.slice().sort((a, b) => a.paper_order - b.paper_order);
    for (const question of state.questions) {
      state.byId.set(question.question_id, question);
      question.__searchIndex = makeSearchIndex(question);
    }
    for (const question of state.questions) {
      for (const id of question.knowledge_tag_ids) {
        state.knowledgeCounts.set(id, (state.knowledgeCounts.get(id) || 0) + 1);
      }
    }

    state.wrongIds = readWrongIds();
    const validIds = new Set(state.questions.map(q => q.question_id));
    let changed = false;
    for (const id of Array.from(state.wrongIds)) {
      if (!validIds.has(id)) {
        state.wrongIds.delete(id);
        changed = true;
      }
    }
    if (changed) saveWrongIds();

    const pageCount = Math.max(...state.questions.map(q => q.source_page), 1);
    $('#statCount').textContent = String(state.questions.length);
    $('#statPages').textContent = pageCount + ' 页';
    document.documentElement.dataset.ready = '1';
  }

  // ---------- Cards ----------
  function makeWrongButton(question) {
    const btn = create('button', 'wrong-btn');
    btn.type = 'button';
    btn.dataset.wrongId = question.question_id;
    setWrongButtonState(btn, state.wrongIds.has(question.question_id));
    btn.addEventListener('click', () => toggleWrong(question.question_id));
    return btn;
  }

  function setWrongButtonState(button, pressed) {
    button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
    button.textContent = pressed ? '★ 已在错题本' : '＋ 加入错题本';
    const question = state.byId.get(button.dataset.wrongId);
    if (question) {
      button.setAttribute('aria-label', pressed
        ? `从错题本移出 ${question.display_no}`
        : `将 ${question.display_no} 加入错题本`);
    }
  }

  function populateAnswer(question, container) {
    if (container.dataset.loaded === '1') return;
    container.dataset.loaded = '1';
    container.textContent = '';

    const answerPart = create('section', 'answer-part');
    answerPart.appendChild(create('p', 'answer-label', '答案'));
    const answerText = create('div', 'tex-content');
    appendMath(answerText, question.answer);
    answerPart.appendChild(answerText);
    container.appendChild(answerPart);

    question.process.forEach((step, index) => {
      const solution = create('section', 'solution');
      const head = create('div', 'solution-head');
      const label = create('p', 'solution-label', question.process.length > 1
        ? `解法${cnNumber[index] || index + 1}`
        : '过程');
      head.appendChild(label);
      for (const methodId of step.method_tag_ids) {
        const chip = create('span', 'method-chip', state.methodLabels.get(methodId) || methodId);
        chip.title = '解题方法：' + chip.textContent;
        head.appendChild(chip);
      }
      solution.appendChild(head);
      const processText = create('div', 'tex-content');
      appendMath(processText, step.content);
      solution.appendChild(processText);
      container.appendChild(solution);
    });
  }

  function makeCard(question) {
    const article = create('article', 'question-card');
    article.dataset.qid = question.question_id;
    article.id = 'card-' + question.question_id;

    const visual = create('div', 'question-visual');
    const zoom = create('button', 'zoom-btn');
    zoom.type = 'button';
    zoom.setAttribute('aria-label', `放大查看第 ${question.display_no} 题图片`);
    const image = document.createElement('img');
    image.src = question.question_images[0];
    image.alt = `题目 ${question.display_no}`;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', () => {
      image.alt = `题目图片加载失败：请检查 images/questions/${question.question_id}.webp`;
    });
    zoom.appendChild(image);
    zoom.addEventListener('click', () => openLightbox(question, image));
    visual.appendChild(zoom);
    const hint = create('span', 'zoom-hint', '点击放大');
    hint.setAttribute('aria-hidden', 'true');
    visual.appendChild(hint);
    article.appendChild(visual);

    const toolbar = create('div', 'card-toolbar');
    const meta = create('div', 'card-meta');
    meta.appendChild(create('span', 'meta-id', question.question_id));
    meta.appendChild(create('span', 'meta-dot'));
    const page = create('span', '', '卷面第 ' + question.source_page + ' 页');
    meta.appendChild(page);
    toolbar.appendChild(meta);
    toolbar.appendChild(makeWrongButton(question));
    article.appendChild(toolbar);

    const details = document.createElement('details');
    details.className = 'answer-details';
    const summary = document.createElement('summary');
    const icon = create('span', 'summary-icon', '＋');
    icon.setAttribute('aria-hidden', 'true');
    summary.appendChild(icon);
    summary.appendChild(document.createTextNode('查看答案与过程'));
    const summaryHint = create('span', 'summary-hint', '先独立做一遍，再展开');
    summary.appendChild(summaryHint);
    details.appendChild(summary);
    const body = create('div', 'answer-body');
    details.appendChild(body);
    details.addEventListener('toggle', () => {
      if (details.open) populateAnswer(question, body);
    });
    article.appendChild(details);

    return article;
  }

  function renderQuestionList(container, questions) {
    const fragment = document.createDocumentFragment();
    for (const question of questions) fragment.appendChild(makeCard(question));
    container.replaceChildren(fragment);
  }

  // ---------- Wrong book ----------
  function updateWrongCount() {
    $('#wrongCount').textContent = String(state.wrongIds.size);
  }

  function toggleWrong(questionId) {
    const exists = state.wrongIds.has(questionId);
    if (exists) state.wrongIds.delete(questionId);
    else state.wrongIds.add(questionId);
    saveWrongIds();
    updateWrongCount();
    for (const btn of $$('[data-wrong-id="' + questionId + '"]')) setWrongButtonState(btn, !exists);
    toast(exists ? '已从错题本移出' : '已加入错题本');
    if (state.view === 'wrong') renderWrongView();
  }

  function renderWrongView() {
    const list = $('#wrongList');
    const empty = $('#wrongEmpty');
    const questions = state.questions.filter(q => state.wrongIds.has(q.question_id));
    if (questions.length === 0) {
      list.replaceChildren();
      list.hidden = true;
      empty.hidden = false;
      return;
    }
    empty.hidden = true;
    list.hidden = false;
    renderQuestionList(list, questions);
  }

  // ---------- Filter view ----------
  function addFilterGroup(container, title, items, counts, kind, selected) {
    if (items.length === 0) return;
    const group = create('div', 'filter-group');
    group.appendChild(create('h3', 'filter-group-title', title));
    const chips = create('div', 'chips');
    for (const item of items) {
      if (!counts.get(item.id)) continue;
      const label = create('label', 'filter-chip');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = item.id;
      input.dataset.filterKind = kind;
      input.checked = selected.has(item.id);
      const span = document.createElement('span');
      span.textContent = item.label;
      span.title = item.label + ' · ' + counts.get(item.id) + ' 道题';
      label.appendChild(input);
      label.appendChild(span);
      chips.appendChild(label);
    }
    if (chips.children.length === 0) return;
    group.appendChild(chips);
    container.appendChild(group);
  }

  function buildFilterPanel() {
    const knowledgeCounts = new Map();
    const methodCounts = new Map();
    for (const question of state.questions) {
      for (const id of question.knowledge_tag_ids) knowledgeCounts.set(id, (knowledgeCounts.get(id) || 0) + 1);
      for (const id of question.method_tag_ids) methodCounts.set(id, (methodCounts.get(id) || 0) + 1);
    }
    const kContainer = $('#knowledgeFilter');
    const mContainer = $('#methodFilter');
    kContainer.textContent = '';
    mContainer.textContent = '';
    for (const group of state.knowledgeGroups) {
      addFilterGroup(kContainer, group.label, group.items, knowledgeCounts, 'knowledge', state.knowledge);
    }
    for (const group of state.methodGroups) {
      addFilterGroup(mContainer, group.label, group.items, methodCounts, 'method', state.methods);
    }
    for (const container of [kContainer, mContainer]) {
      container.addEventListener('change', event => {
        const input = event.target.closest('input[data-filter-kind]');
        if (!input) return;
        const target = input.dataset.filterKind === 'knowledge' ? state.knowledge : state.methods;
        if (input.checked) target.add(input.value);
        else target.delete(input.value);
        updateFilterCounters();
        renderFilterResults();
      });
    }
    updateFilterCounters();
  }

  function updateFilterCounters() {
    const kCount = state.knowledge.size;
    const mCount = state.methods.size;
    const kNode = $('#knowledgePicked');
    const mNode = $('#methodPicked');
    kNode.textContent = kCount ? `已选 ${kCount} 项` : '未选';
    mNode.textContent = mCount ? `已选 ${mCount} 项` : '未选';
    kNode.classList.toggle('has-picks', kCount > 0);
    mNode.classList.toggle('has-picks', mCount > 0);
  }

  function getMatchedQuestions() {
    const tokens = searchTokens(state.query);
    return state.questions.filter(question => {
      if (state.knowledge.size && !question.knowledge_tag_ids.some(id => state.knowledge.has(id))) return false;
      if (state.methods.size && !question.method_tag_ids.some(id => state.methods.has(id))) return false;
      if (tokens.length && !tokens.every(token => question.__searchIndex.includes(token))) return false;
      return true;
    });
  }

  function renderFilterResults() {
    const matched = getMatchedQuestions();
    const list = $('#filterResults');
    const empty = $('#filterEmpty');
    const summary = $('#resultSummary');
    const hasFilter = state.knowledge.size || state.methods.size || state.query.trim();
    summary.textContent = '';
    if (hasFilter) {
      summary.appendChild(create('strong', '', String(matched.length)));
      let detail = ` 道题符合条件（题库共 ${state.questions.length} 道）`;
      const pieces = [];
      if (state.knowledge.size) pieces.push(`知识点 ${state.knowledge.size} 项`);
      if (state.methods.size) pieces.push(`方法 ${state.methods.size} 项`);
      if (state.query.trim()) pieces.push(`关键词“${state.query.trim()}”`);
      if (pieces.length) detail += ' · ' + pieces.join(' · ');
      summary.appendChild(document.createTextNode(detail));
    } else {
      summary.appendChild(document.createTextNode(`当前展示全部 `));
      summary.appendChild(create('strong', '', String(matched.length)));
      summary.appendChild(document.createTextNode(' 道题，按卷面顺序排列'));
    }
    if (matched.length === 0) {
      list.replaceChildren();
      list.hidden = true;
      empty.hidden = false;
    } else {
      empty.hidden = true;
      list.hidden = false;
      renderQuestionList(list, matched);
    }
  }

  function resetFilters() {
    state.knowledge.clear();
    state.methods.clear();
    state.query = '';
    $('#searchInput').value = '';
    for (const input of $$('#knowledgeFilter input, #methodFilter input')) input.checked = false;
    updateFilterCounters();
    renderFilterResults();
    $('#searchInput').focus();
  }

  // ---------- Knowledge handbook ----------
  function renderBookView() {
    const list = $('#bookList');
    const empty = $('#bookEmpty');
    const summary = $('#bookSummary');
    const tokens = searchTokens(state.bookQuery);
    const fragment = document.createDocumentFragment();
    let total = 0;
    let matched = 0;

    state.knowledgeGroups.forEach(group => {
      const items = group.items.filter(item => {
        total += 1;
        if (!tokens.length) return true;
        const hay = compactSearchText(item.label + ' ' + (item.plain_definition || '') + ' ' + (item.definition || ''));
        return tokens.every(token => hay.includes(token));
      });
      if (!items.length) return;
      matched += items.length;

      const chapter = document.createElement('details');
      chapter.className = 'book-chapter';
      chapter.open = true;
      const chapterSummary = document.createElement('summary');
      const arrow = create('span', 'chapter-arrow', '›');
      arrow.setAttribute('aria-hidden', 'true');
      chapterSummary.appendChild(arrow);
      chapterSummary.appendChild(create('h2', 'chapter-title', group.label));
      chapterSummary.appendChild(create('span', 'chapter-count', items.length + ' 个知识点'));
      chapter.appendChild(chapterSummary);

      const definitionList = create('div', 'definition-list');
      for (const item of items) {
        const count = state.knowledgeCounts.get(item.id) || 0;
        const card = create('article', 'definition-card');
        card.id = 'def-' + item.id;
        const head = create('div', 'definition-head');
        head.appendChild(create('span', 'definition-number', item.id));
        const title = create('h3', '', item.label);
        title.id = 'def-title-' + item.id;
        head.appendChild(title);
        const practice = create('button', 'practice-btn');
        practice.type = 'button';
        practice.textContent = count ? `看相关题 ${count}` : '暂无相关题';
        practice.disabled = count === 0;
        practice.setAttribute('aria-label', count
          ? `查看与“${item.label}”相关的 ${count} 道题`
          : `“${item.label}”暂无关联题目`);
        if (count) practice.addEventListener('click', () => practiceKnowledge(item.id));
        head.appendChild(practice);
        card.appendChild(head);
        card.setAttribute('aria-labelledby', title.id);
        const plainLabel = create('div', 'definition-label plain-label', '人话版');
        card.appendChild(plainLabel);
        const plainBody = create('div', 'definition-body plain-body');
        appendMath(plainBody, item.plain_definition || '这个人话版定义尚未收录。');
        card.appendChild(plainBody);
        const formal = document.createElement('details');
        formal.className = 'formal-definition';
        const formalSummary = document.createElement('summary');
        formalSummary.textContent = '严谨定义（教材式说法）';
        formal.appendChild(formalSummary);
        const formalBody = create('div', 'definition-body formal-body');
        appendMath(formalBody, item.definition || '这个知识点的严谨定义尚未收录。');
        formal.appendChild(formalBody);
        card.appendChild(formal);
        definitionList.appendChild(card);
      }
      chapter.appendChild(definitionList);
      fragment.appendChild(chapter);
    });

    list.replaceChildren(fragment);
    list.hidden = matched === 0;
    empty.hidden = matched !== 0;
    summary.textContent = tokens.length
      ? `显示 ${matched} / ${total} 个知识点`
      : `共 ${total} 个知识点 · 按教材章节排列`;
  }

  function practiceKnowledge(id) {
    state.knowledge = new Set([id]);
    state.methods.clear();
    state.query = '';
    $('#searchInput').value = '';
    for (const input of $$('#knowledgeFilter input, #methodFilter input')) {
      input.checked = input.dataset.filterKind === 'knowledge' && input.value === id;
    }
    updateFilterCounters();
    setView('filter');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const active = $('#knowledgeFilter input:checked');
    if (active) active.focus({ preventScroll: true });
  }

  // ---------- Navigation / lightbox / start ----------
  const VIEWS = ['paper', 'filter', 'book', 'wrong'];

  function setView(view, updateHash = true) {
    if (!VIEWS.includes(view)) view = 'paper';
    state.view = view;
    for (const panel of $$('[data-view-panel]')) panel.hidden = panel.dataset.viewPanel !== view;
    for (const button of $$('.nav-btn')) {
      if (button.dataset.view === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    if (view === 'filter') renderFilterResults();
    if (view === 'book') renderBookView();
    if (view === 'wrong') renderWrongView();
    if (updateHash && location.hash !== '#' + view) {
      history.replaceState(null, '', '#' + view);
    }
    if (!updateHash) window.scrollTo({ top: 0, behavior: 'auto' });
  }

  function initNavigation() {
    for (const button of $$('.nav-btn')) {
      button.addEventListener('click', () => {
        if (button.dataset.view === state.view) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        setView(button.dataset.view);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }
    window.addEventListener('hashchange', () => setView(location.hash.replace(/^#/, ''), false));
    const initial = location.hash.replace(/^#/, '');
    setView(VIEWS.includes(initial) ? initial : 'paper', false);
  }

  function openLightbox(question, image) {
    const dialog = $('#lightbox');
    const large = $('#lightboxImg');
    large.src = question.question_images[0];
    large.alt = `题目 ${question.display_no} 的放大图片`;
    $('#lightboxCaption').textContent = `题目 ${question.display_no} · ${question.question_id} · 卷面第 ${question.source_page} 页`;
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  function initLightbox() {
    const dialog = $('#lightbox');
    $('#lightboxClose').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', event => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
      $('#lightboxImg').removeAttribute('src');
    });
  }

  function initSearch() {
    let timer = 0;
    $('#searchInput').addEventListener('input', event => {
      state.query = event.target.value;
      window.clearTimeout(timer);
      timer = window.setTimeout(renderFilterResults, 90);
    });
    $('#resetFilters').addEventListener('click', resetFilters);
    let bookTimer = 0;
    $('#bookSearch').addEventListener('input', event => {
      state.bookQuery = event.target.value;
      window.clearTimeout(bookTimer);
      bookTimer = window.setTimeout(renderBookView, 90);
    });
    document.addEventListener('click', event => {
      const action = event.target.closest('[data-action]');
      if (!action) return;
      if (action.dataset.action === 'clear-filter') resetFilters();
      if (action.dataset.action === 'clear-book') {
        state.bookQuery = '';
        $('#bookSearch').value = '';
        renderBookView();
        $('#bookSearch').focus();
      }
      if (action.dataset.action === 'go-paper') {
        setView('paper');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    });
  }

  async function start() {
    $('#paperList').appendChild(create('div', 'loading', '正在加载本地题库…'));
    initLightbox();
    initSearch();
    initNavigation();
    try {
      await loadData();
      $('#paperList').replaceChildren();
      renderQuestionList($('#paperList'), state.questions);
      updateWrongCount();
      buildFilterPanel();
      renderFilterResults();
      renderBookView();
      renderWrongView();
      // Apply the hash again now that data is ready.
      const initial = location.hash.replace(/^#/, '');
      setView(VIEWS.includes(initial) ? initial : 'paper', false);
    } catch (error) {
      console.error(error);
      $('#paperList').replaceChildren();
      showLoadError(error.message || String(error));
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

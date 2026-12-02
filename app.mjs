import { DEFAULTS, SIZES, newState, queue, schedule, startQuiz, submitQuiz, advanceQuiz } from './engine.mjs';
import { icon, date, time, esc, empty, head, textLink, suffix } from './view.mjs';
import { home, cards, testScreen, dashboard, result, catalog, catalogList, settings, periodNames, cardEditor, editorOptions } from './screens.mjs';

import { mergeCards, nextCardId, prepareCard } from './editor.mjs';

const KEY = 'practice-1c-pdf-v1';
const EDITS_KEY = 'practice-1c-cards-v1';
const pages = [
  ['home','Обзор'], ['cards','Карточки'], ['test','Сборный тест'],
  ['stats','Статистика'], ['library','Каталог'], ['settings','Настройки'],
];
const content = document.querySelector('#content');
const nav = document.querySelector('#nav');
const notice = document.querySelector('#notice');
const prefersDark = matchMedia('(prefers-color-scheme: dark)');

let state = readState();
let bank;
let bankSource;
let editorPrevious;
let size = state.settings.testSize;
let period = 7;
let errorsOnly = false;
let noticeTimer;
let studyId;
let lastStudyId;
const study = { topic:'all', available:0, order:[], skipped:new Set(), revealed:false };
const filters = { topic:'all', query:'', limit:20 };

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.version === 1 && Array.isArray(saved.reviews) && Array.isArray(saved.quizzes)) {
      return { ...newState(), ...saved, settings:{ ...DEFAULTS, ...saved.settings } };
    }
  } catch {
    // The browser can disallow local storage or contain an unreadable old state.
  }
  return newState();
}

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    notify('Браузер не смог сохранить прогресс. Текущая сессия остаётся доступной до закрытия страницы.');
    return false;
  }
}

function notify(message) {
  notice.textContent = message;
  notice.hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => { notice.hidden = true; }, 3200);
}

function route() {
  const [routeName, id, from] = location.hash.slice(1).split('/');
  const valid = routeName === 'result' || routeName === 'editor' || pages.some(([page]) => page === routeName);
  return [valid ? routeName : 'home', id, from === 'library' ? 'library' : 'cards'];
}

function theme() {
  const pref = state.settings.theme;
  document.documentElement.dataset.theme = pref === 'system' ? (prefersDark.matches ? 'dark' : 'light') : pref;
}
prefersDark.addEventListener('change', theme);
theme();

function updateSidebar(page, from) {
  const active = page === 'result' ? 'test' : page === 'editor' ? from : page;
  for (const [key,label] of pages) {
    const element = nav.querySelector(`[data-page="${key}"]`);
    if (key === active) element.setAttribute('aria-current','page');
    else element.removeAttribute('aria-current');
    if (key === active) document.querySelector('#section-name').textContent = label;
  }
  document.querySelector('#today').innerHTML = icon('calendar') + date(Date.now(),{day:'numeric',month:'long',year:'numeric'});
}

function orderedStudy() {
  const matching = bank.cards.filter(card => study.topic === 'all' || card.topic === study.topic);
  const due = queue(matching,state);
  const freshSet = new Set(due.filter(id => !state.cards[id]));
  return due.filter(id => !freshSet.has(id)).concat(study.order.filter(id => freshSet.has(id)));
}

function selectStudy() {
  const ids = orderedStudy();
  study.available = ids.length;
  const eligible = ids.filter(id => !study.skipped.has(id));
  if (eligible.includes(studyId)) return;
  if (eligible.length > 1 && eligible[0] === lastStudyId) eligible.push(eligible.shift());
  studyId = eligible[0];
  if (studyId !== undefined) lastStudyId = studyId;
  study.revealed = false;
}

function render() {
  if (!bank) return;
  const [page,id,from] = route();
  updateSidebar(page,from);
  const title = page === 'result' ? 'Результат теста' : page === 'editor' ? 'Редактор карточки' : pages.find(([key]) => key === page)[1];
  document.title = page === 'home' ? 'Практикум 1С' : `${title} · Практикум 1С`;
  switch (page) {
    case 'cards':
      selectStudy();
      content.innerHTML = cards(bank,state,bank.byId.get(studyId),study);
      if (study.available <= 1) content.querySelector('[data-action="skip"]')?.setAttribute('hidden','');
      break;
    case 'test': content.innerHTML = testScreen(bank,state,size); break;
    case 'stats': content.innerHTML = dashboard(bank,state,period); break;
    case 'library': content.innerHTML = catalog(bank,filters); break;
    case 'settings': content.innerHTML = settings(state); break;
    case 'editor': {
      editorPrevious = bank.byId.get(Number(id));
      content.innerHTML = id === 'new' || editorPrevious
        ? cardEditor(bank,editorPrevious,`#${from}`,study.topic)
        : head('Карточка отсутствует','',textLink('К карточкам','#cards'));
      break;
    }
    case 'result': content.innerHTML = result(bank,state.quizzes.find(quiz => quiz.id === id),errorsOnly); break;
    default: content.innerHTML = home(bank,state,queue(bank.cards,state).length,size);
  }
}

function focusIn(selector, scroll = false) {
  if (scroll) window.scrollTo(0,0);
  content.querySelector(selector)?.focus({ preventScroll: !scroll });
}

function updateCatalog() {
  content.querySelector('#catalog-list').innerHTML = catalogList(bank,filters);
}

function resetStudy() {
  study.skipped.clear();
  studyId = undefined;
}

function confirmAction(title,message,actionLabel) {
  const dialog = document.createElement('dialog');
  dialog.setAttribute('aria-labelledby','confirm-heading');
  dialog.innerHTML = `<form method="dialog"><h2 id="confirm-heading">${esc(title)}</h2><p class="muted">${esc(message)}</p>
    <div class="button-row"><button type="submit" class="button secondary" value="cancel" autofocus>Отмена</button>
    <button type="submit" class="button danger" value="accept">${esc(actionLabel)}</button></div></form>`;
  document.body.append(dialog);
  return new Promise(resolve => {
    dialog.addEventListener('close', () => {
      const accepted = dialog.returnValue === 'accept';
      dialog.remove();
      resolve(accepted);
    }, { once:true });
    dialog.showModal();
  });
}

function readEdits() {
  const raw = localStorage.getItem(EDITS_KEY);
  if (!raw) return {};
  const cards = JSON.parse(raw);
  if (!cards || typeof cards !== 'object' || Array.isArray(cards)) throw new Error('Invalid card data');
  return cards;
}

function refreshBank() {
  let edits;
  try { edits = readEdits(); }
  catch {
    edits = {};
    notify('Не удалось прочитать изменения карточек.');
  }
  bank = mergeCards(bankSource,edits);
  const count = bank.cards.length;
  document.querySelector('#sidebar-foot').innerHTML = `<span class="status-dot"></span>${count} ${suffix(count,'карточка','карточки','карточек')} · локально`;
  const ordered = new Set(study.order);
  const newIds = queue(bank.cards,newState(),Date.now(),Math.random).filter(id => !ordered.has(id));
  study.order.push(...newIds);
}

function readEditor(form) {
  return {
    question:form.elements.question.value,
    topic:form.elements.topic.value,
    answer:form.elements.answer.value,
    options:[...form.querySelectorAll('[data-choice]')].map(row => ({
      text:row.querySelector('[data-option-text]').value,
      correct:row.querySelector('[data-option-correct]').checked,
    })),
  };
}

content.addEventListener('submit',async event => {
  const form = event.target;
  if (form.id !== 'card-editor') return;
  event.preventDefault();
  const [,id,from] = route();
  const creating = id === 'new';
  const draft = readEditor(form);
  const previous = editorPrevious;
  const submitter = form.querySelector('button[type="submit"]');
  const errorBox = form.querySelector('#editor-error');
  submitter.disabled = true;
  errorBox.hidden = true;

  const saveCard = () => {
    const edits = readEdits();
    const latest = mergeCards(bankSource,edits);
    const cardId = creating ? nextCardId(latest) : Number(id);
    const latestCard = latest.byId.get(cardId);
    if (!creating && (!latestCard || JSON.stringify(latestCard) !== JSON.stringify(previous))) {
      return {error:'Карточка уже изменилась в другой вкладке. Откройте редактор заново.'};
    }
    const result = prepareCard(draft,latestCard,cardId,latest.topics);
    if (result.card) localStorage.setItem(EDITS_KEY, JSON.stringify({...edits,[cardId]:result.card}));
    return result;
  };

  let result;
  try {
    result = navigator.locks?.request
      ? await navigator.locks.request(EDITS_KEY,saveCard)
      : saveCard();
  } catch {
    result = {error:'Браузер не смог сохранить карточку.'};
  }
  submitter.disabled = false;
  if (result.error) {
    errorBox.textContent = result.error;
    errorBox.hidden = false;
    errorBox.focus();
    return;
  }

  refreshBank();
  if (from === 'cards') {
    if (creating && study.topic !== 'all' && study.topic !== result.card.topic) study.topic = 'all';
    if (study.topic === 'all' || study.topic === result.card.topic) {
      studyId = result.card.id;
      study.skipped.delete(studyId);
      study.revealed = false;
    }
  }
  notify(creating ? 'Карточка добавлена.' : 'Карточка сохранена.');
  location.hash = from;
});

function selectSize(value) {
  size = value;
  for (const choice of content.querySelectorAll('[data-size]')) {
    choice.setAttribute('aria-pressed',String(Number(choice.dataset.size) === size));
  }
}

content.addEventListener('click', async event => {
  const control = event.target.closest('button[data-action]');
  if (!control || control.disabled || !bank) return;
  const page = route()[0];
  switch (control.dataset.action) {
    case 'size': selectSize(Number(control.dataset.size)); break;
    case 'add-option':
    case 'remove-option': {
      const current = readEditor(content.querySelector('#card-editor')).options;
      if (control.dataset.action === 'add-option') {
        current.push({text:'',correct:false});
      } else {
        current.splice(Number(control.dataset.index),1);
      }
      content.querySelector('#editor-options').innerHTML = editorOptions(current);
      const index = control.dataset.action === 'add-option' ? current.length - 1 : Math.min(Number(control.dataset.index),current.length - 1);
      content.querySelectorAll('[data-option-text]')[index]?.focus();
      break;
    }
    case 'reveal':
      study.revealed = true;
      render();
      focusIn('#card-solution');
      content.querySelector('#card-solution').scrollIntoView({block:'nearest'});
      break;
    case 'skip':
      study.skipped.add(studyId);
      studyId = undefined;
      render();
      focusIn('#question-title, .empty h3',true);
      break;
    case 'restart-cards':
      resetStudy();
      render();
      focusIn('#question-title',true);
      break;
    case 'rate-again':
    case 'rate-known': {
      if (!study.revealed || !studyId) return;
      const grade = control.dataset.action === 'rate-known' ? 'known' : 'again';
      schedule(state,studyId,grade);
      if (save()) notify(`Повторение назначено на ${time(state.cards[studyId].due)}.`);
      studyId = undefined;
      render();
      focusIn('#question-title, .empty h3',true);
      break;
    }
    case 'test-start':
      if (!state.activeQuiz) {
        state.activeQuiz = startQuiz(bank.cards,size,state.settings.shuffleChoices);
        save();
      }
      if (page !== 'test') location.hash = 'test';
      else {
        render();
        focusIn('#question-title',true);
      }
      break;
    case 'test-submit': {
      const selected = [...content.querySelectorAll('input[name=choice]:checked')].map(input => Number(input.value));
      if (submitQuiz(state,bank.baseCards,selected)) {
        save();
        render();
        focusIn('#feedback',true);
      }
      break;
    }
    case 'test-next': {
      const quiz = advanceQuiz(state);
      save();
      if (quiz) location.hash = `result/${quiz.id}`;
      else {
        render();
        focusIn('#question-title',true);
      }
      break;
    }
    case 'test-abort': {
      const sessionId = state.activeQuiz?.id;
      if (await confirmAction('Прервать тест?','Эта попытка и её ответы будут удалены.','Прервать тест')
        && state.activeQuiz?.id === sessionId && state.activeQuiz?.ended === undefined) {
        state.activeQuiz = null;
        save();
        render();
        focusIn('h1',true);
      }
      break;
    }
    case 'catalog-more': {
      const visible = filters.limit;
      filters.limit += 20;
      updateCatalog();
      content.querySelectorAll('.catalog-item summary')[visible]?.focus();
      break;
    }
    case 'reset':
      if (await confirmAction('Очистить прогресс?','Удалятся оценки карточек, результаты тестов и текущая попытка. Настройки сохранятся.','Очистить прогресс')) {
        state = { ...newState(), settings:state.settings };
        resetStudy();
        lastStudyId = undefined;
        if (save()) notify('Прогресс очищен.');
      }
      break;
  }
});

content.addEventListener('input', event => {
  if (event.target.id === 'catalog-search') {
    filters.query = event.target.value;
    filters.limit = 20;
    updateCatalog();
  }
});

content.addEventListener('change', event => {
  const input = event.target;
  if (input.name === 'choice' && state.activeQuiz) {
    const selected = [...content.querySelectorAll('input[name=choice]:checked')].map(choice => Number(choice.value));
    const item = state.activeQuiz.items[state.activeQuiz.position];
    if (item.at !== undefined) return;
    item.selected = selected;
    save();
    content.querySelector('[data-action="test-submit"]').disabled = !selected.length;
  } else if (input.id === 'period' && periodNames.has(Number(input.value))) {
    period = Number(input.value);
    render();
    focusIn('#period');
  } else if (input.id === 'errors-only') {
    errorsOnly = input.checked;
    render();
    focusIn('#errors-only');
  } else if (input.id === 'study-topic') {
    study.topic = input.value;
    resetStudy();
    render();
    focusIn('#study-topic');
  } else if (input.id === 'catalog-topic') {
    filters.topic = input.value;
    filters.limit = 20;
    updateCatalog();
  } else if (input.dataset.setting) {
    const key = input.dataset.setting;
    state.settings[key] = typeof DEFAULTS[key] === 'number' ? Number(input.value)
      : input.type === 'checkbox' ? input.checked : input.value;
    if (key === 'testSize') size = state.settings.testSize;
    if (key === 'theme') theme();
    if (save()) notify('Настройки сохранены.');
  }
});

document.querySelector('.skip').addEventListener('click', event => {
  event.preventDefault();
  content.focus();
});
window.addEventListener('hashchange', () => {
  const [page,id] = route();
  if (page === 'result' && state.activeQuiz?.ended !== undefined && state.activeQuiz.id === id) {
    advanceQuiz(state);
    save();
  }
  errorsOnly = false;
  render();
  focusIn('h1',true);
});
window.addEventListener('storage', event => {
  if (event.key === EDITS_KEY || event.key === null) {
    if (bankSource) refreshBank();
  }
  if (event.key === KEY || event.key === null) {
    state = readState();
    size = state.settings.testSize;
    theme();
  }
  if ([KEY, EDITS_KEY, null].includes(event.key) && route()[0] !== 'editor') render();
});
window.addEventListener('focus', () => {
  const [page] = route();
  if (page === 'home' || (page === 'cards' && !studyId) || page === 'stats') render();
});

try {
  const response = await fetch('bank.json');
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  bankSource = await response.json();
  refreshBank();
  nav.innerHTML = pages.map(([page,label]) =>
    `<a href="#${page}" class="nav-link" data-page="${page}">${icon(page)}<span>${label}</span></a>`).join('');
  render();
} catch (error) {
  content.innerHTML = empty('Банк вопросов не загрузился','Откройте приложение через 1C-Practice.exe.');
  console.error(error);
}

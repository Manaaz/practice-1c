import { SIZES, summarize } from './engine.mjs';
import { icon, esc, number, time, suffix, daysText, questionText, head, button, link, textLink, empty, sizes, original, metrics, chart, history } from './view.mjs';

export const periodNames = new Map([[7,'7 дней'], [30,'30 дней'], [90,'90 дней'], [0,'Всё время']]);

const chip = topic => `<span class="chip">${esc(topic)}</span>`;
const options = (values, active) => [...values].map(([value,label]) =>
  `<option value="${esc(value)}" ${value === active ? 'selected' : ''}>${esc(label)}</option>`).join('');
const totalCorrect = quiz => quiz.items.filter(item => item.ok).length;
const periodMetrics = (stats, total) => metrics([
  ['Повторы карточек',stats.reviews.length,'','cards'], ['Завершённые тесты',stats.tests.length,'','test'],
  ['Точность в тестах',stats.percent === null ? '—' : `${stats.percent}%`,'','target'],
  ['Изучено вопросов',stats.covered,`из ${total}`,'library'],
]);
const topicSelect = (bank, value, id) => `<label class="field">Тема<select id="${id}">
  ${options([['all','Все темы'], ...Object.entries(bank.topics)],value)}</select></label>`;

export function home(bank, state, count, size) {
  const overview = summarize(bank.baseCards, state, 7);
  const countText = count ? `Доступно ${count} ${suffix(count,'карточка','карточки','карточек')}.` : 'На сегодня очередь закрыта.';
  const active = state.activeQuiz;
  return `${head('Подготовка к собеседованию', 'Вопросы по 1С, интервальные повторения и практика в тестах.')}
    <div class="feature-grid">
      <section class="hero"><div>
        <span class="flag">${icon('clock')} Очередь повторения</span>
        <h2>Карточки 1С</h2><p>${countText} Вспомните ответ и сравните с образцом.</p>
        ${link('Открыть карточки','#cards','lime','arrow')}
      </div></section>
      <section class="panel quick">
        <span class="tile-icon">${icon('test')}</span>
        <h2>Сборный тест</h2>
        ${active ? `<p class="muted small">Попытка сохранена · вопрос ${active.position + 1} из ${active.items.length}</p>
          ${link('Продолжить','#test','primary','arrow')}` :
        `<p class="muted small">Случайные вопросы из всех тем. Выберите объём.</p>
        ${sizes(size,SIZES)}${button('Начать тест','test-start','primary','arrow')}`}
      </section>
    </div>
    <section class="overview" aria-labelledby="week-heading">
      <div class="section-head"><h2 id="week-heading">За последние 7 дней</h2>${textLink('Вся статистика','#stats')}</div>
      ${periodMetrics(overview,bank.cards.length)}
      <div class="dashboard-grid">
        <section class="panel section-panel"><h3>Активность</h3>${chart(overview.activity)}</section>
        <section class="panel section-panel"><h3>Последние тесты</h3>${history(overview.tests.slice().reverse().slice(0,3))}</section>
      </div>
    </section>`;
}

export function cards(bank, state, current, study) {
  const matching = bank.cards.filter(card => study.topic === 'all' || card.topic === study.topic);
  const next = matching.map(card => state.cards[card.id]?.due).filter(value => value > Date.now()).sort((a,b) => a - b)[0];
  const actions = `<div class="controls">${textLink('Открыть каталог','#library')}${link('Добавить','#editor/new','primary')}</div>`;
  const title = head('Карточки', 'Вспомните ответ, сравните с образцом и назначьте следующее повторение.', actions);
  const aside = `<aside class="panel aside-panel">
    <h3>Очередь повторения</h3>
    ${topicSelect(bank,study.topic,'study-topic')}
    <p class="count-line"><strong class="display">${study.available}</strong><span class="muted">доступно сейчас</span></p>
    <p class="small muted">«Нужно повторить» — через ${daysText(state.settings.againDays)}. «Знаю» — через ${daysText(state.settings.knownDays)}.</p>
    <p>${textLink('Изменить интервалы','#settings')}</p>
  </aside>`;
  if (!current) {
    const message = study.available
      ? 'Вы пролистали доступные карточки. Можно начать новый проход.'
      : next ? `Ближайшая карточка появится ${time(next)}.` : 'В этой теме пока нет доступных карточек.';
    return `${title}<div class="study-layout"><section class="panel study-panel">
      ${empty(study.available ? 'Проход завершён' : 'Очередь пуста',message)}
      <div class="button-row">${study.available ? button('Новый проход','restart-cards','primary','arrow') : link('Пройти тест','#test','primary','arrow')}</div>
      </section>${aside}</div>`;
  }
  return `${title}<div class="study-layout"><section class="panel study-panel">
    <div class="study-meta">${chip(bank.topics[current.topic])}<span>Карточка ${number(current.id)}</span>
      ${current.timecode ? `<span>${esc(current.timecode)}</span>` : ''}
      <span class="push">${textLink('Редактировать',`#editor/${current.id}`)}</span></div>
    <h2 class="study-title" id="question-title" tabindex="-1">${esc(current.question)}</h2>
    ${study.revealed ? `<div class="answer-box" id="card-solution" tabindex="-1">${original(current,bank)}</div>` : ''}
    <div class="button-row">${study.revealed
      ? `${button('Нужно повторить','rate-again')}${button('Знаю','rate-known','primary','check')}`
      : button('Показать ответ','reveal','primary','arrow')}
      ${button('Пропустить','skip','secondary','chevron','aria-label="Пропустить карточку"')}
    </div>
  </section>${aside}</div>`;
}

export function testScreen(bank, state, size) {
  const quiz = state.activeQuiz;
  const title = head('Сборный тест');
  if (!quiz) return `${title}<section class="panel study-panel exam-intro"><span class="tile-icon">${icon('test')}</span>
    <h2 class="study-title">Выберите количество вопросов</h2>
    <p class="muted">Вопросы выбираются случайно из всех тем. После подтверждения каждого ответа появится разбор, после последнего — результат всей попытки.</p>
    ${sizes(size,SIZES)}${button('Начать тест','test-start','primary','arrow')}</section>`;
  const item = quiz.items[quiz.position];
  const card = item.card ?? bank.baseById.get(item.id);
  const checked = item.at !== undefined;
  const multiple = card.correct.length > 1;
  const questionLabel = `Вопрос ${quiz.position + 1} из ${quiz.items.length}`;
  const hint = multiple ? 'Выберите все правильные варианты' : 'Выберите один вариант';
  return `${title}<div class="study-layout"><section class="panel study-panel">
    <div class="study-meta">${chip(bank.topics[card.topic])}<span class="push">${questionLabel}</span></div>
    <progress class="progress" max="${quiz.items.length}" value="${quiz.position + Number(checked)}" aria-label="Подтверждённые ответы"></progress>
    ${card.personal && !card.quizQuestion ? '<p class="small muted" style="margin-top:11px">Отвечайте по примеру из сборника.</p>' : ''}
    <h2 class="study-title" id="question-title" tabindex="-1">${esc(card.quizQuestion ?? card.question)}</h2>
    <fieldset class="choices" ${checked ? 'disabled' : ''}><legend>${hint}</legend>
      ${item.options.map(index => {
        const picked = item.selected.includes(index);
        const good = checked && card.correct.includes(index);
        const bad = checked && picked && !good;
        return `<label class="choice${good ? ' good' : bad ? ' wrong' : ''}">
          <input type="${multiple ? 'checkbox' : 'radio'}" name="choice" value="${index}" ${picked ? 'checked' : ''}>
          <span>${esc(card.options[index])}${good || bad ? ` <span class="sr-only">(${good ? 'правильный вариант' : 'неверный вариант'})</span>` : ''}</span>${good || bad ? icon(good ? 'check' : 'close') : ''}
          </label>`;
      }).join('')}
    </fieldset>
    ${checked ? `<div id="feedback" class="inline-feedback${item.ok ? '' : ' bad'}" tabindex="-1" role="status">${item.ok ? 'Верно' : 'Есть ошибка. Правильные варианты выделены.'}</div>
      <details class="answer-toggle"><summary>Ответ</summary><div class="answer-box">${original(card,bank)}</div></details>` : ''}
    <div class="button-row">${checked
      ? button(quiz.position + 1 === quiz.items.length ? 'Показать итог' : 'Следующий вопрос','test-next','primary','arrow')
      : button('Подтвердить ответ','test-submit','primary','check',item.selected.length ? '' : 'disabled')}</div>
  </section>
  <aside class="panel aside-panel"><h3>Попытка</h3><p class="small muted">Подтверждено ${quiz.position + Number(checked)} из ${quiz.items.length}.</p>
    ${quiz.ended === undefined
      ? `<p class="small muted">Можно выйти и продолжить с этого вопроса.</p><div class="button-row">${button('Прервать тест','test-abort')}</div>`
      : '<p class="small muted">Результат сохранён.</p>'}
  </aside></div>`;
}

export function dashboard(bank, state, period) {
  const stats = summarize(bank.baseCards,state,period);
  const topics = [...stats.byTopic].sort((a,b) => (a[1].correct / a[1].total) - (b[1].correct / b[1].total));
  return `${head('Статистика','Повторения, результаты тестов и точность по темам.',
    `<label class="field">Период<select id="period">${options(periodNames,period)}</select></label>`)}
    ${periodMetrics(stats,bank.cards.length)}
    <div class="dashboard-grid">
      <div class="dashboard-stack">
        <section class="panel section-panel"><h3>Активность</h3>${chart(stats.activity)}</section>
        <section class="panel section-panel"><h3>История тестов</h3>${history(stats.tests.slice().reverse())}</section>
      </div>
      <section class="panel section-panel"><h3>Точность по темам</h3>${topics.length
        ? `<ul class="topic-list">${topics.map(([name,tally]) => `<li><div class="topic-score"><span>${esc(bank.topics[name])}</span><strong>${tally.correct} / ${tally.total}</strong></div>
          <div class="topic-meter" aria-hidden="true"><span style="--score:${tally.correct * 100 / tally.total}"></span></div></li>`).join('')}</ul>`
        : '<p class="muted small">Появится после первого завершённого теста.</p>'}</section>
    </div>`;
}

export function result(bank, quiz, errorsOnly) {
  if (!quiz) return `${head('Результат теста')}${empty('Попытка отсутствует','Завершённые тесты можно найти в статистике.')}<div class="button-row">${link('К статистике','#stats')}</div>`;
  const correct = totalCorrect(quiz);
  const items = errorsOnly ? quiz.items.filter(item => !item.ok) : quiz.items;
  return `${head('Результат теста',time(quiz.ended), textLink('Вся статистика','#stats'))}
    <section class="score-banner"><div class="display">${correct} / ${quiz.items.length}</div><p>${Math.round(correct * 100 / quiz.items.length)}% верных ответов</p></section>
    <div class="list-header"><h2>Разбор ответов</h2><label><input id="errors-only" type="checkbox" ${errorsOnly ? 'checked' : ''}> Только ошибки (${quiz.items.length - correct})</label></div>
    ${items.length ? items.map(item => {
      const card = item.card ?? bank.baseById.get(item.id);
      const selected = item.options.filter(index => item.selected.includes(index)).map(index => esc(card.options[index]));
      const solution = item.options.filter(index => card.correct.includes(index)).map(index => esc(card.options[index]));
      return `<details class="catalog-item result-item"><summary><span class="item-num">${number(card.id)}</span>
        <span class="item-title">${esc(card.quizQuestion ?? card.question)}</span>
        <span class="badge-result${item.ok ? '' : ' bad'}">${item.ok ? 'Верно' : 'Ошибка'}</span>${icon('chevron')}</summary>
        <div class="catalog-body"><div class="review-response"><strong>Ваш ответ</strong><ul><li>${selected.join('</li><li>')}</li></ul>
        <strong>${card.correct.length > 1 ? 'Правильные варианты' : 'Правильный вариант'}</strong><ul><li>${solution.join('</li><li>')}</li></ul></div>
        <div class="answer-box"><h3>Ответ</h3>${original(card,bank)}</div></div></details>`;
    }).join('') : empty('Все ответы верные')}
    <div class="button-row">${link('К тестам','#test','primary','arrow')}</div>`;
}

export function catalog(bank, filters) {
  return `${head('Каталог карточек', questionText(bank.cards.length), link('Добавить','#editor/new/library','primary'))}
    <div class="catalog-controls"><label class="field">Поиск по вопросу или номеру
    <input class="search-input" type="search" id="catalog-search" value="${esc(filters.query)}" placeholder="Например, транзакция"></label>
    ${topicSelect(bank,filters.topic,'catalog-topic')}</div><div id="catalog-list">${catalogList(bank,filters)}</div>`;
}

export function catalogList(bank, { query, topic, limit }) {
  const needle = query.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
  const list = bank.cards.filter(card => (topic === 'all' || topic === card.topic)
    && (!needle || card.question.toLocaleLowerCase('ru').replaceAll('ё','е').includes(needle)
      || (Number(needle) && Number(needle) === card.id)));
  return `<p class="small muted" id="catalog-count" role="status" style="margin-bottom:8px">Найдено ${list.length} из ${bank.cards.length}</p>
    ${list.slice(0,limit).map(card => `<details class="catalog-item"><summary><span class="item-num">${number(card.id)}</span>
      <span class="item-title">${esc(card.question)}</span>${icon('chevron')}</summary><div class="catalog-body">
      <div class="study-meta">${chip(bank.topics[card.topic])}${card.timecode ? `<span>${esc(card.timecode)}</span>` : ''}
        <span class="push">${textLink('Редактировать',`#editor/${card.id}/library`)}</span></div>${original(card,bank)}</div></details>`).join('')}
    ${list.length > limit ? `<div class="button-row">${button('Показать ещё','catalog-more','secondary','chevron')}</div>` :
      !list.length ? empty('Вопросов по этому запросу нет','Попробуйте другое слово или выберите «Все темы».') : ''}`;
}

export function settings(state) {
  const s = state.settings;
  const interval = Array.from({length:30},(_,index) => [index + 1, daysText(index + 1)]);
  const field = (label,key,values,description = '') => `<label class="setting-row"><span><strong>${label}</strong>
    ${description ? `<span class="small muted">${description}</span>` : ''}</span>
    <select data-setting="${key}">${options(values,s[key])}</select></label>`;
  return `${head('Настройки','Управляйте повторениями, тестом и оформлением.')}
    <div class="settings-grid">
      <section class="panel section-panel"><h2>Повторения</h2><p class="small muted">Новые интервалы применяются при следующей оценке карточки.</p>
        ${field('После «Нужно повторить»','againDays',interval)}
        ${field('После «Знаю»','knownDays',interval)}</section>
      <section class="panel section-panel"><h2>Тест</h2>
        ${field('Количество вопросов по умолчанию','testSize',SIZES.map(value => [value,questionText(value)]))}
        <label class="setting-row"><strong>Перемешивать варианты ответа</strong><input type="checkbox" data-setting="shuffleChoices" ${s.shuffleChoices ? 'checked' : ''}></label>
      </section>
      <section class="panel section-panel"><h2>Оформление</h2>
        ${field('Тема','theme',[['light','Светлая'],['dark','Тёмная'],['system','Как в системе']])}</section>
      <section class="panel section-panel"><h2>Прогресс</h2><p class="small muted">История и настройки хранятся в этом браузере.</p>
        <div class="button-row">${button('Очистить прогресс','reset','danger')}</div></section>
    </div>`;
}

export function editorOptions(choices) {
  return choices.map((choice,index) => `<div class="editor-option" data-choice>
    <label class="field">Вариант ${index + 1}
      <input class="editor-input" data-option-text value="${esc(choice.text)}" required></label>
    <label class="editor-correct"><input type="checkbox" data-option-correct ${choice.correct ? 'checked' : ''}> Верный</label>
    <button type="button" class="button secondary" data-action="remove-option" data-index="${index}"
      aria-label="Убрать вариант ${index + 1}" ${choices.length <= 2 ? 'disabled' : ''}>Убрать</button>
    </div>`).join('');
}

export function cardEditor(bank, card, back, defaultTopic) {
  const title = card ? 'Редактировать карточку' : 'Добавить карточку';
  const choices = card ? card.options.map((text,index) => ({text, correct:card.correct.includes(index)}))
    : [{text:'',correct:true},{text:'',correct:false}];
  return `${head(title,'',textLink(back === '#library' ? 'К каталогу' : 'К карточкам',back))}
    <form class="panel study-panel editor-form" id="card-editor">
      <label class="field">Вопрос<textarea name="question" class="editor-input" rows="2" required>${esc(card?.question ?? '')}</textarea></label>
      <label class="field">Тема<select name="topic">${options(Object.entries(bank.topics),card?.topic ?? defaultTopic)}</select></label>
      <label class="field">Текст для самопроверки <span class="muted small">Можно оставить пустым. Тогда карточка покажет верные варианты.</span>
        <textarea name="answer" class="editor-input" rows="4">${esc(card?.answer ?? '')}</textarea></label>
      <fieldset class="editor-choices"><legend>Варианты для теста</legend>
        <p class="muted small">Отметьте один или несколько верных вариантов.</p>
        <div id="editor-options">${editorOptions(choices)}</div>
        ${button('Добавить вариант','add-option')}</fieldset>
      <div id="editor-error" class="inline-feedback bad" role="alert" tabindex="-1" hidden></div>
      <div class="button-row"><button type="submit" class="button primary">Сохранить</button>${link('Отмена',back)}</div>
    </form>`;
}

const paths = {
  home: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  cards: '<path d="m7 6 9-3a2 2 0 0 1 2.5 1.3l3.3 10a2 2 0 0 1-1.3 2.5L19 17"/><rect x="3" y="6" width="15" height="14" rx="2"/><path d="M7 11h7m-7 4h4"/>',
  test: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3m6 1V3m-6 7 1.4 1.4L13 9m-4 7h6"/>',
  stats: '<path d="M4 20h16M6 17v-5m6 5V5m6 12V9"/>',
  library: '<path d="M4 19V5a1 1 0 0 1 1-1h12a2 2 0 0 1 2 2v13H7a3 3 0 0 0 0 6" transform="translate(0 -2)"/><path d="M8 7h7m-7 4h5m-6 10h12"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.5 2.6-1.8-.6-.1.1-1.5.9-.3 1.9h-3l-.4-1.9-1.6-.9-.2-.1-1.8.6-1.5-2.6 1.5-1.2V13l-1.5-1.2 1.5-2.6 1.8.6 1.7-1 .4-1.9h3l.3 1.9 1.7 1 1.8-.6 1.5 2.6-1.5 1.2v2Z" transform="translate(-2 -2)"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>',
  arrow: '<path d="M4 12h15m-6-6 6 6-6 6"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  external: '<path d="M14 4h6v6m0-6-8 8m5 1v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h6"/>',
};

export const icon = name => `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${paths[name] ?? ''}</svg>`;
export const esc = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
export const number = id => String(id).padStart(3, '0');
export const date = (timestamp, options) => new Date(timestamp).toLocaleDateString('ru-RU', options);
export const time = timestamp => new Date(timestamp).toLocaleString('ru-RU', {dateStyle:'medium',timeStyle:'short'});
export const suffix = (value, one, few, many) => {
  const end = value % 10, tens = value % 100;
  return end === 1 && tens !== 11 ? one : end >= 2 && end <= 4 && !(tens >= 12 && tens <= 14) ? few : many;
};
export const daysText = count => `${count} ${suffix(count,'день','дня','дней')}`;
export const questionText = count => `${count} ${suffix(count,'вопрос','вопроса','вопросов')}`;
export const head = (title, intro = '', extra = '') => `<div class="page-head"><div><h1 tabindex="-1">${title}</h1>${intro ? `<p>${intro}</p>` : ''}</div>${extra}</div>`;
export const button = (label, action, style = 'secondary', symbol = '', attrs = '') => `<button type="button" class="button ${style}" data-action="${action}" ${attrs}>${label}${symbol ? icon(symbol) : ''}</button>`;
export const link = (label, to, style = 'secondary', symbol = '') => `<a class="button ${style}" href="${to}">${label}${symbol ? icon(symbol) : ''}</a>`;
export const textLink = (label, to, symbol = 'arrow') => `<a class="text-link" href="${to}">${label}${icon(symbol)}</a>`;
export const empty = (title, text = '') => `<div class="empty"><h3>${title}</h3>${text ? `<p class="muted small">${text}</p>` : ''}</div>`;

export function sizes(current, values) {
  return `<div class="sizes" role="group" aria-label="Количество вопросов">${values.map(value =>
    `<button type="button" data-action="size" data-size="${value}" aria-pressed="${current === value}" aria-label="${questionText(value)}">${value}</button>`).join('')}</div>`;
}

export function sourceLinks(card, bank) {
  const target = location.hostname === 'appassets.androidplatform.net' ? '' : 'target="_blank" rel="noopener noreferrer"';
  const refs = (card.refs ?? []).map(key => bank.sources[key]).filter(Boolean);
  if (!card.page && !refs.length) return '';
  const page = card.page ? `<a href="source.pdf#page=${card.page}" ${target}>Оригинал, стр. ${card.page} ↗</a>` : '';
  return `<div class="source-line">${page}
    ${refs.map(([label, url]) => `<a href="${esc(url)}" ${target}>${esc(label)} ↗</a>`).join('')}</div>`;
}

export function original(card, bank) {
  const text = card.answer || card.correct.map(index => card.options[index]).join('\n');
  return `<p class="answer-text">${esc(text)}</p>${sourceLinks(card, bank)}`;
}

export function metrics(values) {
  return `<div class="metrics">${values.map(([label,value,small,symbol]) =>
    `<article class="metric"><div class="metric-top">${icon(symbol)}${label}</div><div class="display metric-value">${value}${small ? ` <small>${small}</small>` : ''}</div></article>`).join('')}</div>`;
}

export function chart(activity) {
  const top = Math.max(1, ...activity.flatMap(day => [day.cards, day.tests]));
  const label = value => date(value, {day:'2-digit', month:'2-digit'});
  return `<div class="chart" style="--columns:${activity.length}" aria-label="Динамика прохождения" role="list">
    ${activity.map((day, index) => {
      const range = label(day.date) + (day.date === day.end ? '' : `–${label(day.end)}`);
      const desc = `${range} · Карточки — ${day.cards}, ответы в тестах — ${day.tests}`;
      const showLabel = activity.length <= 8 || index % 2 === 0;
      return `<div class="chart-col" title="${desc}" aria-label="${desc}" role="listitem" tabindex="0"><div class="chart-stack" aria-hidden="true">
        <span class="bar-cards" style="--bar:${day.cards * 100 / top}" ${day.cards ? '' : 'hidden'}></span>
        <span class="bar-tests" style="--bar:${day.tests * 100 / top}" ${day.tests ? '' : 'hidden'}></span>
        </div><span aria-hidden="true">${showLabel ? label(day.date) : '&nbsp;'}</span></div>`;
    }).join('')}
  </div><div class="chart-legend"><span class="key-cards">Карточки повторены</span><span class="key-tests">Вопросы в завершённых тестах</span></div>`;
}

export function history(tests) {
  if (!tests.length) return `<p class="muted small">Здесь появятся завершённые тесты и ссылки на разбор.</p>`;
  return `<ul class="history-list">${tests.map(quiz => {
    const correct = quiz.items.filter(item => item.ok).length;
    return `<li><a href="#result/${esc(quiz.id)}"><span><strong>${questionText(quiz.items.length)}</strong><br><span class="muted small">${time(quiz.ended)}</span></span><strong class="history-result">${correct} / ${quiz.items.length} ${icon('chevron')}</strong></a></li>`;
  }).join('')}</ul>`;
}

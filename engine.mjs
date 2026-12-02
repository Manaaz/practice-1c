export const DAY = 24 * 60 * 60 * 1000;
export const SIZES = [10, 20, 50];
export const DEFAULTS = { againDays: 1, knownDays: 2, testSize: 20, shuffleChoices: true, theme: 'light' };

export function newState() {
  return { version: 1, settings: { ...DEFAULTS }, cards: {}, reviews: [], quizzes: [], activeQuiz: null };
}

export function shuffle(items, random = Math.random) {
  const copy = items.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function queue(bank, state, now = Date.now(), random) {
  const due = [];
  const fresh = [];
  for (const card of bank) {
    const rating = state.cards[card.id];
    if (!rating) fresh.push(card.id);
    else if (rating.due <= now) due.push(card.id);
  }
  due.sort((a, b) => state.cards[a].due - state.cards[b].due);
  return due.concat(random ? shuffle(fresh, random) : fresh);
}

export function schedule(state, id, grade, now = Date.now()) {
  const days = grade === 'known' ? state.settings.knownDays : state.settings.againDays;
  state.cards[id] = { grade, due: now + days * DAY };
  state.reviews.push({ id, grade, at: now });
}

export function startQuiz(bank, size, shuffleChoices, now = Date.now(), random = Math.random) {
  if (!SIZES.includes(size) || bank.length < size) return null;
  const items = shuffle(bank, random).slice(0, size).map(card => {
    const options = card.options.map((_, index) => index);
    return { id: card.id, options: shuffleChoices ? shuffle(options, random) : options, selected: [], ...(card.customized ? {card} : {}) };
  });
  return { id: globalThis.crypto?.randomUUID?.() ?? String(now), started: now, position: 0, items };
}

export function submitQuiz(state, bank, selected, now = Date.now()) {
  const quiz = state.activeQuiz;
  const item = quiz?.items[quiz.position];
  if (!item || item.at !== undefined || !selected.length) return false;
  const card = item.card ?? bank.find(candidate => candidate.id === item.id);
  if (!card) return false;
  const unique = [...new Set(selected)];
  if (unique.length !== selected.length || !unique.every(index => item.options.includes(index))) return false;
  if (card.correct.length === 1 && unique.length !== 1) return false;
  item.selected = unique;
  item.ok = unique.length === card.correct.length && unique.every(index => card.correct.includes(index));
  item.at = now;
  if (quiz.position === quiz.items.length - 1) {
    quiz.ended = now;
    state.quizzes.push(quiz);
  }
  return true;
}

export function advanceQuiz(state, now = Date.now()) {
  const quiz = state.activeQuiz;
  if (!quiz || quiz.items[quiz.position].at === undefined) return null;
  if (quiz.position < quiz.items.length - 1) {
    quiz.position += 1;
    return null;
  }
  if (quiz.ended === undefined) {
    quiz.ended = now;
    state.quizzes.push(quiz);
  }
  state.activeQuiz = null;
  return quiz;
}

function dayStart(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function moveDate(value, offset) {
  const date = new Date(value);
  date.setDate(date.getDate() + offset);
  return date;
}

export function summarize(bank, state, days, now = Date.now()) {
  const today = dayStart(now);
  const first = days ? moveDate(today, 1 - days) : null;
  const inPeriod = date => date <= now && (!first || date >= first);
  const reviews = state.reviews.filter(item => inPeriod(item.at));
  const tests = state.quizzes.filter(item => inPeriod(item.ended));
  const testAnswers = tests.flatMap(quiz => quiz.items);
  const correct = testAnswers.filter(item => item.ok).length;
  const covered = new Set(reviews.concat(testAnswers).map(item => item.id)).size;
  const byTopic = new Map();
  const byId = new Map(bank.map(card => [card.id, card]));
  for (const item of testAnswers) {
    const topic = item.card?.topic ?? byId.get(item.id)?.topic;
    if (!topic) continue;
    const tally = byTopic.get(topic) ?? { total: 0, correct: 0 };
    tally.total++;
    tally.correct += Number(item.ok);
    byTopic.set(topic, tally);
  }

  const timestamps = reviews.map(item => item.at).concat(tests.map(item => item.ended));
  const earliest = timestamps.reduce((value, time) => Math.min(value, time), now);
  const start = first ?? dayStart(earliest);
  const step = Math.max(1, Math.ceil(((today.getTime() - start.getTime()) / DAY + 1) / 14));
  const activity = [];
  for (let date = start; date <= today; date = moveDate(date, step)) {
    const end = moveDate(date, step);
    activity.push({
      date: date.getTime(), end: Math.min(moveDate(end, -1).getTime(), today.getTime()),
      cards: reviews.filter(item => item.at >= date && item.at < end).length,
      tests: tests.filter(item => item.ended >= date && item.ended < end)
        .reduce((sum, item) => sum + item.items.length, 0),
    });
  }
  return {
    reviews, tests, covered, activity, byTopic, testAnswers: testAnswers.length,
    percent: testAnswers.length ? Math.round(correct * 100 / testAnswers.length) : null,
  };
}

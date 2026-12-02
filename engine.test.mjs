import test from 'node:test';
import assert from 'node:assert/strict';
import { newState, queue, schedule, startQuiz, submitQuiz, advanceQuiz, summarize, DAY } from './engine.mjs';

const bank = Array.from({length: 202}, (_, index) => ({
  id: index + 1, topic: 'platform', options: ['A', 'B', 'C', 'D'], correct: index % 2 ? [0, 2] : [1]
}));
const now = new Date(2026, 11, 3, 10).getTime();

test('graded cards leave the queue until their configured due time', () => {
  const state = newState();
  schedule(state, 1, 'again', now);
  schedule(state, 2, 'known', now);
  assert.deepEqual(queue(bank.slice(0, 2), state, now), []);
  assert.deepEqual(queue(bank.slice(0, 2), state, now + DAY), [1]);
  assert.deepEqual(queue(bank.slice(0, 2), state, now + 2 * DAY), [1, 2]);
  state.settings.againDays = 3;
  schedule(state, 3, 'again', now);
  assert.equal(state.cards[3].due, now + 3 * DAY);
});

test('each test size is unique and an exact set determines correctness', () => {
  for (const size of [10, 20, 50]) {
    const quiz = startQuiz(bank, size, true, now);
    assert.equal(new Set(quiz.items.map(item => item.id)).size, size);
    for (const item of quiz.items) assert.equal(new Set(item.options).size, 4);
  }
  const state = newState();
  state.activeQuiz = startQuiz(bank, 10, true, now, () => 0.999);
  assert.equal(submitQuiz(state, bank, [], now), false);
  assert.equal(submitQuiz(state, bank, [1], now), true);
  assert.equal(state.activeQuiz.items[0].ok, true);
  assert.equal(submitQuiz(state, bank, [0], now), false);
  advanceQuiz(state, now);
  submitQuiz(state, bank, [0, 2, 3], now);
  assert.equal(state.activeQuiz.items[1].ok, false);
  advanceQuiz(state, now);
  submitQuiz(state, bank, [1], now);
  advanceQuiz(state, now);
  submitQuiz(state, bank, [2, 0], now);
  assert.equal(state.activeQuiz.items[3].ok, true);
  for (let i = 3; i < 10; ++i) {
    if (i === 9) assert.equal(state.quizzes.length, 1, 'the last confirmation saves the result');
    advanceQuiz(state, now);
    if (i < 9) submitQuiz(state, bank, [0], now);
  }
  assert.equal(state.quizzes.length, 1);
  assert.equal(state.quizzes[0].items.length, 10);
  assert.equal(state.activeQuiz, null);
  const stats = summarize(bank, state, 7, now);
  assert.equal(stats.tests.length, 1);
  assert.equal(stats.testAnswers, 10);
  assert.equal(stats.percent, 30);
});

test('period metrics include finished tests, practice and local-day history only in range', () => {
  const state = newState();
  schedule(state, 3, 'again', now - DAY * 8);
  schedule(state, 3, 'known', now);
  const stats = summarize(bank, state, 7, now);
  assert.equal(stats.reviews.length, 1);
  assert.equal(stats.covered, 1);
  assert.equal(stats.activity.length, 7);
  assert.equal(stats.activity.at(-1).cards, 1);
  assert.equal(summarize(bank, state, 0, now).reviews.length, 2);
});

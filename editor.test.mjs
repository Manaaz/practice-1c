import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeCards, nextCardId, prepareCard } from './editor.mjs';
import { newState, startQuiz, submitQuiz, summarize } from './engine.mjs';

const original = { id:1, topic:'platform', question:'До редактирования', answer:'Исходный текст',
  options:['Да','Нет'], correct:[0], page:3, refs:[], quizQuestion:'Старый вопрос для теста' };
const source = { topics:{platform:'Платформа', data:'Данные'}, cards:[original] };
const draft = { question:'Новый вопрос', topic:'data', answer:'', options:[
  {text:'Первый',correct:true}, {text:'Второй',correct:true}, {text:'Третий',correct:false},
] };

test('add and edit a card without rewriting the original source or changing IDs', () => {
  const { card: added } = prepareCard(draft, null, nextCardId(mergeCards(source,{})), source.topics);
  const { card: edited } = prepareCard(draft, original, original.id, source.topics);
  const bank = mergeCards(source,{1:edited,2:added});
  assert.equal(bank.byId.get(1).question, 'Новый вопрос');
  assert.equal(bank.baseById.get(1).question, 'До редактирования');
  assert.equal(bank.byId.get(1).page,3);
  assert.equal(bank.byId.get(1).quizQuestion,undefined);
  assert.equal(bank.byId.get(2).page,undefined);
  assert.deepEqual(bank.byId.get(2).correct,[0,1]);
  assert.equal(nextCardId(bank),3);
  assert.equal(source.cards[0],original);
});

test('reject blank, duplicate and ungradable choices', () => {
  const check = options => prepareCard({...draft,options}, null, 2, source.topics).error;
  assert.ok(check([{text:'Да',correct:true},{text:'  да ',correct:false}]));
  assert.ok(check([{text:'Да',correct:true},{text:' ',correct:false}]));
  assert.ok(check([{text:'Да',correct:false},{text:'Нет',correct:false}]));
  assert.ok(check([{text:'Да',correct:true},{text:'Нет',correct:true}]));
});

test('existing and customized quiz keys remain stable when later editing a card', () => {
  const base = {...source,cards:Array.from({length:10},(_,i) => ({...original,id:i+1}))};
  const {card:edit} = prepareCard(draft,original,1,source.topics);
  const state = newState();
  state.activeQuiz = startQuiz(mergeCards(base,{1:edit}).cards,10,false,1000,()=>0.999);
  const item = state.activeQuiz.items[0];
  assert.equal(item.card.question,draft.question);
  assert.equal(state.activeQuiz.items[1].card,undefined);
  assert.equal(submitQuiz(state,base.cards,[0,1],1200),true);
  assert.equal(item.ok,true);
  state.quizzes=[{ended:1500, items:[item]}];
  const stats=summarize(base.cards,state,0,2000);
  assert.equal(stats.byTopic.get('data').correct,1);
});

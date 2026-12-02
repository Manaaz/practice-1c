export function mergeCards(source, edits) {
  const baseById = new Map(source.cards.map(card => [card.id,card]));
  const byId = new Map(baseById);
  for (const card of Object.values(edits)) {
    if (Number.isSafeInteger(card?.id) && Object.hasOwn(source.topics,card.topic)
      && typeof card.question === 'string' && Array.isArray(card.correct) && Array.isArray(card.options)) {
      byId.set(card.id,{...card, customized:true});
    }
  }
  return {...source, baseCards:source.cards, baseById, byId, cards:[...byId.values()].sort((a,b) => a.id-b.id)};
}

export function nextCardId(bank) {
  return (bank.cards.at(-1)?.id ?? 0) + 1;
}

export function prepareCard(draft, previous, id, topics) {
  const question = draft.question.trim();
  if (!question) return {error:'Введите вопрос.'};
  if (!Object.hasOwn(topics,draft.topic)) return {error:'Выберите тему.'};
  const options = draft.options.map(choice => choice.text.trim());
  if (options.length < 2 || options.some(text => !text)) return {error:'Заполните хотя бы два варианта.'};
  const folded = options.map(text => text.normalize('NFKC').toLocaleLowerCase('ru').replace(/\s+/g,' '));
  if (new Set(folded).size !== options.length) return {error:'Варианты должны отличаться друг от друга.'};
  const correct = draft.options.flatMap((choice,index) => choice.correct ? [index] : []);
  if (!correct.length || correct.length === options.length) {
    return {error:'Отметьте хотя бы один правильный вариант и оставьте хотя бы один неправильный.'};
  }
  const card = { ...previous, id, question, topic:draft.topic, answer:draft.answer.trim(), options, correct, customized:true };
  if (previous?.question !== question) {
    delete card.quizQuestion;
    delete card.personal;
  }
  return {card};
}

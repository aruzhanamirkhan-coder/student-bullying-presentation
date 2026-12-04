// Poll definitions shared by the slideshow, the phone voting page and the tests.
// Option ids must match the validation in firebase/database.rules.json.

export const POLLS = {
  p1: {
    id: 'p1',
    question: 'Студенттер арасында буллингті көрдіңіз бе? Не істедіңіз?',
    options: [
      { id: 'none', label: 'Көрмедім', color: '#9fb4d8' },
      { id: 'acted', label: 'Көрдім және араластым', color: '#2ec4b6' },
      { id: 'silent', label: 'Көрдім, бірақ үндемедім', color: '#6b7280' },
      { id: 'unaware', label: 'Көрдім, бірақ буллинг екенін түсінбедім', color: '#fec50c' },
    ],
  },
  p2: {
    id: 'p2',
    question: 'ҚазҰУ-да буллингке тап болсаңыз, қайда жүгіну керегін білесіз бе?',
    options: [
      { id: 'yes', label: 'Иә, білемін', color: '#2ec4b6' },
      { id: 'roughly', label: 'Шамамен', color: '#fec50c' },
      { id: 'no', label: 'Жоқ, білмеймін', color: '#6b7280' },
    ],
  },
};

export const POLL_IDS = Object.keys(POLLS);

export function isValidVote(pollId, optionId) {
  const poll = POLLS[pollId];
  return Boolean(poll && poll.options.some((o) => o.id === optionId));
}

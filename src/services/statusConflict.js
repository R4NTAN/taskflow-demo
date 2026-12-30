// Записи черги, створені до появи issueStatus, містять лише текст причини.
// Перший варіант - текст роботи 2/15, другий - текст із методички.
const legacyConflicts = [
  'Статус змінився в іншому вікні.',
  'Статус змінився в іншій вкладці.',
];

export function isStatusConflict(edit) {
  if (edit.issueStatus === undefined) {
    return legacyConflicts.includes(edit.issue);
  }
  return edit.issueStatus === 409;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { isStatusConflict } from '../src/services/statusConflict.js';

const count = (pending) => pending.filter(isStatusConflict).length;
const waiting = { taskId: 'a', issue: null };
const conflict = { taskId: 'b', issue: 'Статус змінився в іншому вікні.', issueStatus: 409 };
const removed = { taskId: 'c', issue: 'Завдання більше недоступне.', issueStatus: 404 };

test('зміна без відповіді сервера не є конфліктом', () => {
  assert.equal(count([]), 0);
  assert.equal(count([waiting, { ...waiting, taskId: 'd' }]), 0);
});

test('новий запис: конфліктом є лише код 409', () => {
  assert.equal(isStatusConflict(conflict), true);
  assert.equal(isStatusConflict(removed), false);
  assert.equal(count([waiting, conflict, removed]), 1);
});

test('раніше збережений запис розпізнається за текстом', () => {
  assert.equal(isStatusConflict({ issue: 'Статус змінився в іншому вікні.' }), true);
  assert.equal(isStatusConflict({ issue: 'Статус змінився в іншій вкладці.' }), true);
  assert.equal(isStatusConflict({ issue: 'Завдання більше недоступне.' }), false);
});

test('після кожного прийнятого рішення лічильник зменшується', () => {
  let pending = [conflict, { ...conflict, taskId: 'e' }, removed];
  assert.equal(count(pending), 2);
  pending = pending.filter((edit) => edit.taskId !== 'b');
  assert.equal(count(pending), 1);
  pending = pending.filter((edit) => edit.taskId !== 'e');
  assert.equal(count(pending), 0);
  assert.equal(pending.length, 1);
});

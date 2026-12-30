import { openDB } from 'idb';

// snapshots: ключ owner, масив підтверджених сервером карток.
// outbox: ключ [owner, taskId], один незавершений намір для картки.
let connection = null;
function database() {
  connection ??= openDB('taskflow-board-v12', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots');
      const outbox = db.createObjectStore('outbox', { keyPath: ['owner', 'taskId'] });
      outbox.createIndex('owner', 'owner');
    },
    terminated() { connection = null; },
  }).catch((error) => { connection = null; throw error; });
  return connection;
}

export async function readBoard(owner) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox']);
  const [cards, pending] = await Promise.all([
    tx.objectStore('snapshots').get(owner),
    tx.objectStore('outbox').index('owner').getAll(owner),
    tx.done,
  ]);
  return { cards: cards ?? [], pending };
}

// add() відхиляє другу зміну тієї самої картки, доки першу не узгоджено.
export async function enqueue(owner, card, status) {
  const db = await database();
  await db.add('outbox', {
    owner, taskId: card.id, title: card.title, status,
    version: card.status_version, key: crypto.randomUUID(), issue: null,
  });
}

// Знімок і рішення щодо черги записуються однією транзакцією.
export async function settle(owner, decisions, cards) {
  const db = await database();
  const tx = db.transaction(['snapshots', 'outbox'], 'readwrite');
  const outbox = tx.objectStore('outbox');
  for (const { edit, issue, issueStatus } of decisions) {
    const id = [owner, edit.taskId];
    const current = await outbox.get(id);
    // Інша вкладка могла вже замінити запис новою операцією.
    if (current?.key !== edit.key) continue;
    if (issue) await outbox.put({ ...current, issue, issueStatus });
    else await outbox.delete(id);
  }
  await tx.objectStore('snapshots').put(cards, owner);
  await tx.done;
}

export async function discard(owner, edit) {
  const db = await database();
  const tx = db.transaction('outbox', 'readwrite');
  const id = [owner, edit.taskId];
  if ((await tx.store.get(id))?.key === edit.key) await tx.store.delete(id);
  await tx.done;
}

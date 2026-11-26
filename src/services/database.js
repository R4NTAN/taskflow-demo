import { openDB } from 'idb'

export const DB_NAME = 'taskflow-db'
const DB_VERSION = 1

let databasePromise = null

// Відкриваємо одну базу даних і повторно використовуємо з'єднання.
export function getDatabase() {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Цей браузер не підтримує IndexedDB.'))
  }
  if (!databasePromise) {
    databasePromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('tasks')) {
          db.createObjectStore('tasks', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('projects')) {
          db.createObjectStore('projects', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('metadata')) {
          db.createObjectStore('metadata')
        }
      },
    }).catch((error) => {
      databasePromise = null
      throw error
    })
  }
  return databasePromise
}

// Читаємо завдання, проєкти та службові значення в одній транзакції.
export async function readSnapshot() {
  const db = await getDatabase()
  const tx = db.transaction(['tasks', 'projects', 'metadata'], 'readonly')
  const [tasks, projects, initialized, nextProjectId, lastSavedAt] = await Promise.all([
    tx.objectStore('tasks').getAll(),
    tx.objectStore('projects').getAll(),
    tx.objectStore('metadata').get('initialized'),
    tx.objectStore('metadata').get('nextProjectId'),
    tx.objectStore('metadata').get('lastSavedAt'),
  ])
  await tx.done
  return {
    tasks: restoreOrder(tasks),
    projects: restoreOrder(projects),
    initialized: initialized === true,
    nextProjectId,
    lastSavedAt,
  }
}

// getAll() повертає записи в порядку ключів, тому зберігаємо службове поле
// position і відновлюємо за ним порядок, у якому записи були в Pinia.
function restoreOrder(records) {
  return records
    .slice()
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map(({ position, ...record }) => record)
}

// Атомарно замінюємо збережені списки актуальним знімком Pinia.
// Додаткове завдання 4: разом зі знімком записуємо час збереження lastSavedAt.
export async function writeSnapshot(snapshot, savedAt = new Date().toISOString()) {
  const db = await getDatabase()
  const tx = db.transaction(['tasks', 'projects', 'metadata'], 'readwrite')
  const taskStore = tx.objectStore('tasks')
  const projectStore = tx.objectStore('projects')
  const metadataStore = tx.objectStore('metadata')

  await Promise.all([taskStore.clear(), projectStore.clear()])
  await Promise.all([
    ...snapshot.tasks.map((task, position) => taskStore.put({ ...task, position })),
    ...snapshot.projects.map((project, position) => projectStore.put({ ...project, position })),
    metadataStore.put(true, 'initialized'),
    metadataStore.put(snapshot.nextProjectId, 'nextProjectId'),
    metadataStore.put(savedAt, 'lastSavedAt'),
    tx.done,
  ])
  return savedAt
}

// Додаткове завдання 3: точкове видалення одного запису методом delete().
// Не переписує всю базу, але вимагає окремо оновлювати метадані й
// стежити, щоб стан Pinia і IndexedDB не розійшлися.
export async function deleteTaskRecord(id) {
  const db = await getDatabase()
  const tx = db.transaction(['tasks', 'metadata'], 'readwrite')
  const existed = (await tx.objectStore('tasks').getKey(Number(id))) !== undefined
  await tx.objectStore('tasks').delete(Number(id))
  await tx.objectStore('metadata').put(new Date().toISOString(), 'lastSavedAt')
  await tx.done
  return existed
}

// Додаткове завдання 5: кількість записів і службові значення безпосередньо з IndexedDB.
export async function readDatabaseInfo() {
  const db = await getDatabase()
  const tx = db.transaction(['tasks', 'projects', 'metadata'], 'readonly')
  const metadataStore = tx.objectStore('metadata')
  const [taskCount, projectCount, keys, values] = await Promise.all([
    tx.objectStore('tasks').count(),
    tx.objectStore('projects').count(),
    metadataStore.getAllKeys(),
    metadataStore.getAll(),
  ])
  await tx.done
  return {
    name: db.name,
    version: db.version,
    stores: [...db.objectStoreNames],
    taskCount,
    projectCount,
    metadata: Object.fromEntries(keys.map((key, index) => [key, values[index]])),
  }
}

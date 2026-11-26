import { reactive } from 'vue'
import { useTasksStore } from '../store/tasks'
import { useProjectsStore } from '../store/projects'
import { readSnapshot, writeSnapshot } from './database'

export const persistenceState = reactive({
  status: 'loading', // loading | saving | saved | error
  error: '',
  canRetry: false,
  lastSavedAt: null,
  externalUpdateAt: null,
})

let taskStore = null
let projectStore = null
let enabled = false
let writing = false
let revision = 0
let savedRevision = 0
let lastRequestedSnapshot = ''
let scheduled = false
let channel = null

// JSON-серіалізація перетворює реактивні об'єкти Pinia на звичайні дані.
function makeSnapshot() {
  return JSON.parse(JSON.stringify({
    tasks: taskStore.tasks,
    projects: projectStore.projects,
    nextProjectId: projectStore.nextProjectId,
  }))
}

function calculateNextProjectId(projects, stored) {
  const calculated = Math.max(
    0,
    ...projects.map((project) => {
      const match = /^project-(\d+)$/.exec(String(project.id))
      return match ? Number(match[1]) : 0
    }),
  ) + 1
  return Number.isSafeInteger(stored) && stored >= calculated ? stored : calculated
}

// Застосовуємо знімок до обох сховищ Pinia (hydration / дані з іншої вкладки).
function applySnapshot(snapshot) {
  if (!Array.isArray(snapshot.tasks) || !Array.isArray(snapshot.projects)) {
    throw new Error('Некоректний формат локальних даних.')
  }
  // Спершу запам'ятовуємо «відбиток», щоб підписка не записала ті самі дані повторно.
  lastRequestedSnapshot = JSON.stringify({
    tasks: snapshot.tasks,
    projects: snapshot.projects,
    nextProjectId: calculateNextProjectId(snapshot.projects, snapshot.nextProjectId),
  })
  projectStore.$patch({
    projects: snapshot.projects,
    nextProjectId: calculateNextProjectId(snapshot.projects, snapshot.nextProjectId),
  })
  taskStore.$patch({ tasks: snapshot.tasks })
}

// В один момент часу виконуємо не більш як один запис в IndexedDB.
async function flushChanges() {
  if (!enabled || writing) return
  writing = true
  try {
    while (savedRevision < revision) {
      const targetRevision = revision
      const snapshot = makeSnapshot()
      try {
        const savedAt = await writeSnapshot(snapshot)
        savedRevision = targetRevision
        persistenceState.lastSavedAt = new Date(savedAt)
        // Додаткове завдання 6: повідомляємо інші вкладки про новий стан.
        channel?.postMessage({ type: 'saved', savedAt })
      } catch (error) {
        console.error('TaskFlow: збереження не вдалося:', error)
        persistenceState.status = 'error'
        persistenceState.error = 'Зміни поки що залишилися лише в пам’яті.'
        persistenceState.canRetry = true
        return
      }
    }
    persistenceState.status = 'saved'
    persistenceState.error = ''
    persistenceState.canRetry = false
  } finally {
    writing = false
  }
}

function requestSave(force = false) {
  if (!enabled) return
  const fingerprint = JSON.stringify(makeSnapshot())
  if (!force && fingerprint === lastRequestedSnapshot) return
  lastRequestedSnapshot = fingerprint
  revision += 1
  persistenceState.status = 'saving'
  persistenceState.error = ''
  persistenceState.canRetry = false
  void flushChanges()
}

// Об'єднуємо синхронні зміни й не записуємо зміни лише у фільтрах.
function onStoreChanged() {
  if (scheduled) return
  scheduled = true
  queueMicrotask(() => {
    scheduled = false
    requestSave()
  })
}

// Кнопка повторної спроби використовується тільки після помилки запису.
export function retrySave() {
  if (!enabled || persistenceState.status !== 'error') return
  requestSave(true)
}

// Додаткове завдання 2: замінити всі дані перевіреним імпортованим знімком.
export function replaceAllData(snapshot) {
  applySnapshot(snapshot)
  requestSave(true)
}

// Додаткове завдання 6: інша вкладка зберегла дані — перечитуємо базу.
async function reloadFromDatabase() {
  if (!enabled || writing || savedRevision < revision) return
  const snapshot = await readSnapshot()
  if (!snapshot.initialized) return
  applySnapshot(snapshot)
  persistenceState.lastSavedAt = snapshot.lastSavedAt ? new Date(snapshot.lastSavedAt) : null
  persistenceState.externalUpdateAt = new Date()
}

export async function initializePersistence(pinia) {
  taskStore = useTasksStore(pinia)
  projectStore = useProjectsStore(pinia)

  try {
    const snapshot = await readSnapshot()

    if (snapshot.initialized) {
      applySnapshot(snapshot)
      persistenceState.lastSavedAt = snapshot.lastSavedAt ? new Date(snapshot.lastSavedAt) : null
    } else {
      // Демонстраційні дані записуємо тільки під час першого запуску.
      const savedAt = await writeSnapshot(makeSnapshot())
      persistenceState.lastSavedAt = new Date(savedAt)
      lastRequestedSnapshot = JSON.stringify(makeSnapshot())
    }

    persistenceState.status = 'saved'
    enabled = true

    // Слухаємо зміни стану обох сховищ; фільтри не записуємо.
    taskStore.$subscribe(onStoreChanged, { detached: true, flush: 'sync' })
    projectStore.$subscribe(onStoreChanged, { detached: true, flush: 'sync' })

    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel('taskflow-sync')
      channel.onmessage = (event) => {
        if (event.data?.type === 'saved') void reloadFromDatabase()
      }
    }
  } catch (error) {
    console.error('TaskFlow: IndexedDB недоступна:', error)
    persistenceState.status = 'error'
    persistenceState.error = 'Не вдалося відкрити або відновити локальні дані. ' +
      'Працює лише тимчасовий стан; наявну базу не перезаписано.'
    persistenceState.canRetry = false
  }
}

<script setup>
import { computed, nextTick, ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppTabbar from '../components/AppTabbar.vue'
import TaskCard from '../components/TaskCard.vue'
import TaskDetails from '../components/TaskDetails.vue'
import TaskForm from '../components/TaskForm.vue'
import TaskListControls from '../components/TaskListControls.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import { useTasksStore } from '../store/tasks'
import { useProjectsStore } from '../store/projects'
import { persistenceState, retrySave, replaceAllData } from '../services/persistence'
import { buildExport, downloadJson, validateImport } from '../services/transfer'
import '../css/task-components.css'
import '../css/task-form.css'
import '../css/task-list.css'
import '../css/persistence.css'

const taskStore = useTasksStore()
const projectStore = useProjectsStore()

// Для деструктуризації реактивного стану й getters використовуємо storeToRefs().
const {
  tasks,
  visibleTasks,
  searchText,
  selectedStatus,
  selectedPriority,
  selectedProject,
  sortOrder,
  onlyActive,
  onlyWithoutDue,
} = storeToRefs(taskStore)
const { projects, projectStats, nextProjectId } = storeToRefs(projectStore)

// Локальний стан: іншим сторінкам він не потрібен.
const showForm = ref(false)
const editingId = ref(null)
const formAnchor = ref(null)
const feedback = ref('')
const selectedId = ref(null)
const newProjectTitle = ref('')
const newProjectError = ref('')
// Діалог підтвердження: { kind: 'delete' | 'start' | 'import', ... }
const pendingAction = ref(null)
const fileInput = ref(null)
const importErrors = ref([])

const saveMessage = computed(() => {
  if (persistenceState.status === 'loading') return 'Завантаження локальних даних...'
  if (persistenceState.status === 'saving') return 'Збереження змін у IndexedDB...'
  if (persistenceState.status === 'saved') return 'Усі зміни збережено в цьому браузері.'
  return persistenceState.error || 'Помилка локального збереження.'
})

// Додаткове завдання 4: час останнього успішного збереження (metadata.lastSavedAt).
const lastSavedText = computed(() => persistenceState.lastSavedAt
  ? persistenceState.lastSavedAt.toLocaleString('uk-UA')
  : '—')

const editingTask = computed(() =>
  tasks.value.find((task) => task.id === editingId.value) ?? null)
const selectedTask = computed(() =>
  tasks.value.find((task) => task.id === selectedId.value) ?? null)
const existingTitles = computed(() => tasks.value.map((task) => task.title))

const visibleDonePercent = computed(() => {
  if (!visibleTasks.value.length) return 0
  const done = visibleTasks.value.filter((task) => task.status === 'done').length
  return Math.round((done / visibleTasks.value.length) * 100)
})

const currentProject = computed(() =>
  projectStats.value.find((project) => project.id === selectedProject.value) ?? null)
const plannedInProject = computed(() => tasks.value.filter((task) =>
  task.projectId === selectedProject.value && task.status === 'todo').length)

const dialog = computed(() => {
  const action = pendingAction.value
  if (!action) return null
  if (action.kind === 'delete') {
    const task = tasks.value.find((item) => item.id === action.id)
    return task && {
      title: 'Видалити завдання?',
      message: `Завдання «${task.title}» буде видалено. Дію не можна скасувати.`,
      confirmText: 'Видалити',
    }
  }
  if (action.kind === 'import') {
    return {
      title: 'Замінити дані імпортованими?',
      message: `Поточні ${tasks.value.length} завдань і ${projects.value.length} проєктів буде замінено на ${action.snapshot.tasks.length} завдань і ${action.snapshot.projects.length} проєктів з файлу «${action.fileName}».`,
      confirmText: 'Замінити дані',
    }
  }
  return currentProject.value && {
    title: 'Взяти завдання проєкту в роботу?',
    message: `${plannedInProject.value} запланованих завдань проєкту «${currentProject.value.title}» отримають статус «У роботі».`,
    confirmText: 'Взяти в роботу',
  }
})

async function scrollToForm() {
  await nextTick()
  formAnchor.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

async function startCreate() {
  editingId.value = null
  showForm.value = true
  feedback.value = ''
  await scrollToForm()
}

async function startEdit(id) {
  editingId.value = id
  showForm.value = true
  feedback.value = ''
  await scrollToForm()
}

function cancelForm() {
  editingId.value = null
  showForm.value = false
}

function saveTask(values) {
  const isEditing = editingId.value !== null
  const saved = isEditing
    ? taskStore.updateTask({ id: editingId.value, ...values })
    : taskStore.addTask(values)

  if (!saved) {
    feedback.value = 'Не вдалося зберегти завдання. Перевірте дані форми.'
    return
  }
  feedback.value = isEditing
    ? `Завдання «${saved.title}» оновлено.`
    : `Завдання «${saved.title}» створено.`
  cancelForm()
}

function handleDelete(id) {
  if (tasks.value.some((task) => task.id === Number(id))) {
    pendingAction.value = { kind: 'delete', id: Number(id) }
  }
}

function confirmAction() {
  const action = pendingAction.value
  pendingAction.value = null
  if (!action) return

  if (action.kind === 'delete') {
    const task = tasks.value.find((item) => item.id === action.id)
    if (!task || !taskStore.deleteTask(action.id)) return
    if (editingId.value === action.id) cancelForm()
    if (selectedId.value === action.id) selectedId.value = null
    feedback.value = `Завдання «${task.title}» видалено.`
    return
  }

  if (action.kind === 'import') {
    cancelForm()
    selectedId.value = null
    taskStore.resetFilters()
    replaceAllData(action.snapshot)
    feedback.value = `Імпортовано ${action.snapshot.tasks.length} завдань і ${action.snapshot.projects.length} проєктів.`
    return
  }

  const changed = taskStore.startProjectTasks(selectedProject.value)
  feedback.value = `У роботу взято завдань: ${changed}.`
}

function exportData() {
  const data = buildExport(tasks.value, projects.value, nextProjectId.value)
  downloadJson(data, `taskflow-export-${data.exportedAt.slice(0, 10)}.json`)
  feedback.value = `Експортовано ${data.tasks.length} завдань і ${data.projects.length} проєктів.`
}

async function importData(event) {
  const file = event.target.files?.[0]
  event.target.value = ''
  importErrors.value = []
  if (!file) return
  let parsed
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    importErrors.value = ['Файл не є коректним JSON.']
    return
  }
  const result = validateImport(parsed)
  if (!result.ok) {
    importErrors.value = result.errors
    if (result.total > result.errors.length) {
      importErrors.value.push(`… і ще ${result.total - result.errors.length} помилок.`)
    }
    return
  }
  pendingAction.value = { kind: 'import', snapshot: result.snapshot, fileName: file.name }
}

function createProject() {
  const project = projectStore.addProject(newProjectTitle.value)
  if (!project) {
    newProjectError.value = 'Назва: 3–40 символів. Не повторюйте назви проєктів.'
    return
  }
  newProjectTitle.value = ''
  newProjectError.value = ''
  selectedProject.value = project.id
  feedback.value = `Проєкт «${project.title}» створено.`
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання">
      <f7-nav-right><f7-link href="/settings/">Сховище</f7-link></f7-nav-right>
    </f7-navbar>
    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями і проєктами</h1>
        <p>Pinia керує станом, IndexedDB зберігає завдання та проєкти локально.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <section
        class="tf7-persistence"
        :class="`tf7-persistence--${persistenceState.status}`"
        role="status"
        aria-live="polite"
      >
        <strong>Локальне збереження</strong>
        <span>{{ saveMessage }}</span>
        <button v-if="persistenceState.canRetry" type="button" class="tf5-btn" @click="retrySave">
          Повторити збереження
        </button>
        <small>Останнє збереження: {{ lastSavedText }}</small>
      </section>

      <p v-if="feedback" class="tf4-feedback" role="status">{{ feedback }}</p>

      <section class="tf5-panel" aria-label="Експорт та імпорт">
        <h2>Резервна копія</h2>
        <div class="tf7-data-actions">
          <button type="button" class="tf5-btn" @click="exportData">Експорт JSON</button>
          <button type="button" class="tf5-btn" @click="fileInput?.click()">Імпорт JSON</button>
          <input ref="fileInput" class="tf7-file" type="file" accept="application/json,.json"
            tabindex="-1" aria-hidden="true" @change="importData" />
        </div>
        <ul v-if="importErrors.length" class="tf7-import-errors" role="alert">
          <li v-for="item in importErrors" :key="item">{{ item }}</li>
        </ul>
      </section>

      <section class="tf5-panel tf6-project-panel" aria-label="Проєкти">
        <h2>Мої проєкти</h2>
        <div class="tf6-project-list">
          <span v-for="project in projectStats" :key="project.id" class="tf6-project-pill"
            :class="{ 'is-active': selectedProject === project.id }">
            {{ project.title }} <strong>{{ project.taskCount }}</strong>
          </span>
        </div>
        <form class="tf6-project-form" @submit.prevent="createProject">
          <label>
            Назва нового проєкту
            <input
              v-model="newProjectTitle"
              type="text"
              maxlength="40"
              placeholder="Наприклад: Лабораторні"
              :aria-invalid="!!newProjectError"
              aria-describedby="tf6-project-error"
              @input="newProjectError = ''"
            />
          </label>
          <button type="submit" class="tf5-btn tf5-btn--primary">Створити проєкт</button>
        </form>
        <p v-if="newProjectError" id="tf6-project-error" class="tf5-error" role="alert">
          {{ newProjectError }}
        </p>
        <button v-if="currentProject" type="button" class="tf5-btn tf6-bulk"
          :disabled="!plannedInProject"
          @click="pendingAction = { kind: 'start' }">
          Усі заплановані завдання «{{ currentProject.title }}» → «У роботі» ({{ plannedInProject }})
        </button>
      </section>

      <section v-if="showForm" ref="formAnchor" class="tf4-form-section">
        <TaskForm :key="editingId ?? 'new'" :task="editingTask"
          :projects="projects" :existing-titles="existingTitles"
          @save="saveTask" @cancel="cancelForm" />
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:project="selectedProject"
        v-model:sort="sortOrder"
        v-model:only-active="onlyActive"
        v-model:only-without-due="onlyWithoutDue"
        :projects="projects"
        @reset="taskStore.resetFilters"
      />

      <TaskDetails :task="selectedTask" @close="selectedId = null" />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter">
            Показано: {{ visibleTasks.length }} із {{ tasks.length }}
            · виконано {{ visibleDonePercent }}%
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :project-title="projectStore.projectTitle(task.projectId)"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @task-select="selectedId = $event"
            @edit="startEdit"
            @delete="handleDelete"
          />
        </div>
        <div v-else-if="!tasks.length" class="tf5-empty">
          <p>Список завдань порожній: усі записи видалено.</p>
          <button type="button" class="tf5-btn tf5-btn--primary" @click="startCreate">
            Створити перше завдання
          </button>
        </div>
        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="taskStore.resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <ConfirmDialog
      :open="dialog !== null"
      :title="dialog?.title"
      :message="dialog?.message"
      :confirm-text="dialog?.confirmText"
      :danger="pendingAction?.kind !== 'start'"
      @confirm="confirmAction"
      @cancel="pendingAction = null"
    />

    <!-- slot fixed: панель вкладок закріплена внизу, а не прокручується з вмістом -->

    <template #fixed><AppTabbar active="tasks" /></template>
  </f7-page>
</template>

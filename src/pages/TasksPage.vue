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
import '../css/task-components.css'
import '../css/task-form.css'
import '../css/task-list.css'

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
const { projects, projectStats } = storeToRefs(projectStore)

// Локальний стан: іншим сторінкам він не потрібен.
const showForm = ref(false)
const editingId = ref(null)
const formAnchor = ref(null)
const feedback = ref('')
const selectedId = ref(null)
const newProjectTitle = ref('')
const newProjectError = ref('')
// Діалог підтвердження: { kind: 'delete' | 'start', id }
const pendingAction = ref(null)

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

  const changed = taskStore.startProjectTasks(selectedProject.value)
  feedback.value = `У роботу взято завдань: ${changed}.`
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
    <f7-navbar title="Мої завдання" />
    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями і проєктами</h1>
        <p>Pinia забезпечує спільний стан між вкладками без перезавантаження.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <p v-if="feedback" class="tf4-feedback" role="status">{{ feedback }}</p>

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
      :danger="pendingAction?.kind === 'delete'"
      @confirm="confirmAction"
      @cancel="pendingAction = null"
    />

    <AppTabbar active="tasks" />
  </f7-page>
</template>

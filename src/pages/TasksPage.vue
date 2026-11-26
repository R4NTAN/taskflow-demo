<script setup>
import { computed, nextTick, ref } from 'vue'
import AppTabbar from '../components/AppTabbar.vue'
import TaskCard from '../components/TaskCard.vue'
import TaskDetails from '../components/TaskDetails.vue'
import TaskForm from '../components/TaskForm.vue'
import TaskListControls from '../components/TaskListControls.vue'
import ConfirmDialog from '../components/ConfirmDialog.vue'
import {
  taskState,
  addTask,
  updateTask,
  deleteTask,
  setTaskStatus,
  setTaskPriority,
} from '../store/tasks'
import '../css/task-components.css'
import '../css/task-form.css'
import '../css/task-list.css'

const searchText = ref('')
const selectedStatus = ref('all')
const selectedPriority = ref('all')
const sortOrder = ref('newest')
const onlyActive = ref(false)

const showForm = ref(false)
const editingId = ref(null)
const formAnchor = ref(null)
const feedback = ref('')
const selectedId = ref(null)
const deletingId = ref(null)

const editingTask = computed(
  () => taskState.tasks.find((task) => task.id === editingId.value) ?? null,
)
const selectedTask = computed(
  () => taskState.tasks.find((task) => task.id === selectedId.value) ?? null,
)
const deletingTask = computed(
  () => taskState.tasks.find((task) => task.id === deletingId.value) ?? null,
)
const existingTitles = computed(() => taskState.tasks.map((task) => task.title))

const visibleTasks = computed(() => {
  const term = searchText.value.trim().toLocaleLowerCase('uk-UA')
  const priorityWeight = { high: 3, medium: 2, low: 1 }
  const statusWeight = { progress: 1, todo: 2, done: 3 }

  // filter() створює новий масив: вихідний стан не змінюється.
  const result = taskState.tasks.filter((task) => {
    const matchesText = !term ||
      `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('uk-UA').includes(term)
    const matchesStatus =
      selectedStatus.value === 'all' || task.status === selectedStatus.value
    const matchesPriority =
      selectedPriority.value === 'all' || task.priority === selectedPriority.value
    const matchesActive = !onlyActive.value || task.status !== 'done'
    return matchesText && matchesStatus && matchesPriority && matchesActive
  })

  // Сортуємо лише копію, щоб не змінювати taskState.tasks.
  return result.sort((a, b) => {
    if (sortOrder.value === 'title') {
      return a.title.localeCompare(b.title, 'uk-UA') || a.id - b.id
    }
    if (sortOrder.value === 'priority') {
      return priorityWeight[b.priority] - priorityWeight[a.priority] || b.id - a.id
    }
    if (sortOrder.value === 'dueDate') {
      // Порожні дати завжди після заповнених.
      const first = a.dueDate || '9999-12-31'
      const second = b.dueDate || '9999-12-31'
      return first.localeCompare(second) || b.id - a.id
    }
    if (sortOrder.value === 'dueDateDesc') {
      // Зворотний порядок, але порожні дати так само наприкінці.
      if (!a.dueDate && !b.dueDate) return b.id - a.id
      if (!a.dueDate) return 1
      if (!b.dueDate) return -1
      return b.dueDate.localeCompare(a.dueDate) || b.id - a.id
    }
    if (sortOrder.value === 'status') {
      return statusWeight[a.status] - statusWeight[b.status] || b.id - a.id
    }
    return b.id - a.id
  })
})

// Додаткове завдання 3: частка виконаних серед знайдених.
const visibleDonePercent = computed(() => {
  if (!visibleTasks.value.length) return 0
  const done = visibleTasks.value.filter((task) => task.status === 'done').length
  return Math.round((done / visibleTasks.value.length) * 100)
})

function resetFilters() {
  searchText.value = ''
  selectedStatus.value = 'all'
  selectedPriority.value = 'all'
  sortOrder.value = 'newest'
  onlyActive.value = false
}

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

function saveTask(data) {
  const isEditing = editingId.value !== null
  const saved = isEditing
    ? updateTask({ id: editingId.value, ...data })
    : addTask(data)

  if (!saved) {
    feedback.value = 'Не вдалося зберегти завдання. Перевірте дані форми.'
    return
  }

  feedback.value = isEditing
    ? `Завдання «${saved.title}» оновлено.`
    : `Завдання «${saved.title}» створено.`
  cancelForm()
  resetFilters()
}

// Видалення: спершу запит підтвердження, потім виклик сховища.
function handleDelete(id) {
  if (!taskState.tasks.some((task) => task.id === id)) return
  deletingId.value = id
}

function confirmDelete() {
  const task = deletingTask.value
  const id = deletingId.value
  deletingId.value = null
  if (!task || !deleteTask(id)) return
  if (editingId.value === id) cancelForm()
  if (selectedId.value === id) selectedId.value = null
  feedback.value = `Завдання «${task.title}» видалено.`
}
</script>

<template>
  <f7-page name="tasks" class="tf3-page">
    <f7-navbar title="Мої завдання" />
    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / TASK MANAGER</div>
        <h1>Керування завданнями</h1>
        <p>Створюйте, редагуйте, знаходьте, сортуйте та видаляйте завдання.</p>
        <button type="button" class="tf5-btn tf5-btn--primary tf5-new" @click="startCreate">
          + Додати завдання
        </button>
      </section>

      <p v-if="feedback" class="tf4-feedback" role="status">{{ feedback }}</p>

      <section v-if="showForm" ref="formAnchor" class="tf4-form-section">
        <TaskForm :key="editingId ?? 'new'" :task="editingTask"
          :existing-titles="existingTitles"
          @save="saveTask" @cancel="cancelForm" />
      </section>

      <TaskListControls
        v-model:search="searchText"
        v-model:status="selectedStatus"
        v-model:priority="selectedPriority"
        v-model:sort="sortOrder"
        v-model:only-active="onlyActive"
        @reset="resetFilters"
      />

      <TaskDetails :task="selectedTask" @close="selectedId = null" />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div>
            <div class="tf3-eyebrow">TASK LIST</div>
            <h2>Список завдань</h2>
          </div>
          <div class="tf3-counter">
            Показано: {{ visibleTasks.length }} із {{ taskState.tasks.length }}
            · виконано {{ visibleDonePercent }}%
          </div>
        </div>

        <div v-if="visibleTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in visibleTasks"
            :key="task.id"
            :task="task"
            :editable="true"
            @status-change="setTaskStatus"
            @priority-change="setTaskPriority"
            @task-select="selectedId = $event"
            @edit="startEdit"
            @delete="handleDelete"
          />
        </div>

        <!-- Додаткове завдання 5: окремий стан для повністю порожнього списку -->
        <div v-else-if="!taskState.tasks.length" class="tf5-empty">
          <p>Список завдань порожній: усі записи видалено.</p>
          <button type="button" class="tf5-btn tf5-btn--primary" @click="startCreate">
            Створити перше завдання
          </button>
        </div>

        <div v-else class="tf5-empty">
          <p>За поточними умовами завдань не знайдено.</p>
          <button type="button" class="tf5-btn" @click="resetFilters">
            Показати всі завдання
          </button>
        </div>
      </section>
    </div>

    <ConfirmDialog
      :open="deletingTask !== null"
      title="Видалити завдання?"
      :message="deletingTask ? `Завдання «${deletingTask.title}» буде видалено. Дію не можна скасувати.` : ''"
      @confirm="confirmDelete"
      @cancel="deletingId = null"
    />

    <AppTabbar active="tasks" />
  </f7-page>
</template>

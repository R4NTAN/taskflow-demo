import { defineStore } from 'pinia'
import initialTasks from '../data/tasks'
import { useProjectsStore } from './projects'

const allowedStatuses = ['todo', 'progress', 'done']
const allowedPriorities = ['low', 'medium', 'high']
const allowedCategories = ['study', 'work', 'personal']

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00`)
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return !Number.isNaN(date.getTime()) &&
    `${date.getFullYear()}-${month}-${day}` === value
}

// Нормалізація й перевірка даних (як у ПЗ 2/7) + перевірка projectId.
function normalizeValues(values, projects) {
  if (!values || typeof values !== 'object') return null

  const title = String(values.title ?? '').trim()
  const description = String(values.description ?? '').trim()
  const dueDate = String(values.dueDate ?? '')
  const requestedProject = String(values.projectId ?? 'general')
  const projectId = projects.some((project) => project.id === requestedProject)
    ? requestedProject
    : 'general'

  if (title.length < 3 || title.length > 80) return null
  if (description.length > 300) return null
  if (!allowedStatuses.includes(values.status)) return null
  if (!allowedPriorities.includes(values.priority)) return null
  if (dueDate && !validDate(dueDate)) return null

  return {
    title,
    description,
    status: values.status,
    priority: values.priority,
    dueDate,
    category: allowedCategories.includes(values.category) ? values.category : '',
    projectId,
  }
}

export const useTasksStore = defineStore('tasks', {
  state: () => ({
    // Старі записи без projectId належать проєкту «Загальні».
    tasks: initialTasks.map((task) => ({
      ...task,
      projectId: task.projectId ?? 'general',
    })),
    searchText: '',
    selectedStatus: 'all',
    selectedPriority: 'all',
    selectedProject: 'all',
    sortOrder: 'newest',
    onlyActive: false,
    onlyWithoutDue: false,
  }),

  getters: {
    totalTasks: (state) => state.tasks.length,
    plannedTasks: (state) => state.tasks.filter((task) => task.status === 'todo').length,
    progressTasks: (state) => state.tasks.filter((task) => task.status === 'progress').length,
    completedTasks: (state) => state.tasks.filter((task) => task.status === 'done').length,
    completedPercent() {
      return this.totalTasks ? Math.round((this.completedTasks / this.totalTasks) * 100) : 0
    },

    activeTasks: (state) => {
      const rank = { high: 3, medium: 2, low: 1 }
      return state.tasks
        .filter((task) => task.status !== 'done')
        .sort((a, b) => rank[b.priority] - rank[a.priority] || b.id - a.id)
        .slice(0, 3)
    },

    visibleTasks: (state) => {
      const term = state.searchText.trim().toLocaleLowerCase('uk-UA')
      const rank = { high: 3, medium: 2, low: 1 }
      const statusRank = { progress: 1, todo: 2, done: 3 }

      const filtered = state.tasks.filter((task) => {
        const text = `${task.title} ${task.description ?? ''}`.toLocaleLowerCase('uk-UA')
        return (!term || text.includes(term)) &&
          (state.selectedStatus === 'all' || task.status === state.selectedStatus) &&
          (state.selectedPriority === 'all' || task.priority === state.selectedPriority) &&
          (state.selectedProject === 'all' || task.projectId === state.selectedProject) &&
          (!state.onlyActive || task.status !== 'done') &&
          (!state.onlyWithoutDue || !task.dueDate)
      })

      // sort() застосовуємо до нового масиву, а не до state.tasks.
      return filtered.sort((a, b) => {
        if (state.sortOrder === 'title') {
          return a.title.localeCompare(b.title, 'uk-UA') || a.id - b.id
        }
        if (state.sortOrder === 'priority') {
          return rank[b.priority] - rank[a.priority] || b.id - a.id
        }
        if (state.sortOrder === 'dueDate') {
          return (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') ||
            b.id - a.id
        }
        if (state.sortOrder === 'dueDateDesc') {
          if (!a.dueDate && !b.dueDate) return b.id - a.id
          if (!a.dueDate) return 1
          if (!b.dueDate) return -1
          return b.dueDate.localeCompare(a.dueDate) || b.id - a.id
        }
        if (state.sortOrder === 'status') {
          return statusRank[a.status] - statusRank[b.status] || b.id - a.id
        }
        return b.id - a.id
      })
    },
  },

  actions: {
    findTask(id) {
      return this.tasks.find((task) => task.id === Number(id))
    },

    addTask(values) {
      const projectStore = useProjectsStore()
      const normalized = normalizeValues(values, projectStore.projects)
      if (!normalized) return null

      // Унікальність назви без урахування регістру (ПЗ 2/7).
      const lower = normalized.title.toLocaleLowerCase('uk-UA')
      if (this.tasks.some((task) => task.title.toLocaleLowerCase('uk-UA') === lower)) {
        return null
      }

      const nextId = Math.max(0, ...this.tasks.map((task) => task.id)) + 1
      const task = { id: nextId, ...normalized }
      this.tasks.unshift(task)
      return task
    },

    updateTask({ id, ...values }) {
      const task = this.findTask(id)
      if (!task) return null
      const projectStore = useProjectsStore()
      const normalized = normalizeValues(values, projectStore.projects)
      if (!normalized) return null
      Object.assign(task, normalized)
      return task
    },

    deleteTask(id) {
      const index = this.tasks.findIndex((task) => task.id === Number(id))
      if (index === -1) return false
      this.tasks.splice(index, 1)
      return true
    },

    setTaskStatus({ id, status }) {
      if (!allowedStatuses.includes(status)) return false
      const task = this.findTask(id)
      if (!task) return false
      task.status = status
      return true
    },

    setTaskPriority({ id, priority }) {
      if (!allowedPriorities.includes(priority)) return false
      const task = this.findTask(id)
      if (!task) return false
      task.priority = priority
      return true
    },

    // Додаткове завдання 4: групове переведення завдань проєкту в «У роботі».
    // Виконані завдання не чіпаємо. Повертає кількість змінених записів.
    startProjectTasks(projectId) {
      let changed = 0
      for (const task of this.tasks) {
        if (task.projectId === projectId && task.status === 'todo') {
          task.status = 'progress'
          changed += 1
        }
      }
      return changed
    },

    resetFilters() {
      this.searchText = ''
      this.selectedStatus = 'all'
      this.selectedPriority = 'all'
      this.selectedProject = 'all'
      this.sortOrder = 'newest'
      this.onlyActive = false
      this.onlyWithoutDue = false
    },
  },
})

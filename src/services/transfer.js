// Додаткові завдання 1–2: експорт та імпорт даних TaskFlow у форматі JSON.
const STATUSES = ['todo', 'progress', 'done']
const PRIORITIES = ['low', 'medium', 'high']
const CATEGORIES = ['', 'study', 'work', 'personal']
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/

// Експортуємо лише завдання та проєкти; паролів і токенів у TaskFlow немає.
export function buildExport(tasks, projects, nextProjectId) {
  return {
    app: 'TaskFlow',
    format: 1,
    exportedAt: new Date().toISOString(),
    nextProjectId,
    projects: JSON.parse(JSON.stringify(projects)),
    tasks: JSON.parse(JSON.stringify(tasks)),
  }
}

export function downloadJson(data, fileName) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  // Клас external: роутер Framework7 не перехоплює посилання на blob-URL.
  link.className = 'external'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// Перевіряємо структуру, типи полів, наявність projectId та унікальність id.
export function validateImport(data) {
  const errors = []
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { ok: false, errors: ['Файл не містить JSON-об’єкта TaskFlow.'] }
  }
  if (!Array.isArray(data.projects)) errors.push('Поле projects має бути масивом.')
  if (!Array.isArray(data.tasks)) errors.push('Поле tasks має бути масивом.')
  if (errors.length) return { ok: false, errors }

  const projectIds = new Set()
  data.projects.forEach((project, index) => {
    const where = `projects[${index}]`
    if (!project || typeof project !== 'object') { errors.push(`${where}: не об’єкт.`); return }
    if (typeof project.id !== 'string' || !project.id) errors.push(`${where}: id має бути рядком.`)
    else if (projectIds.has(project.id)) errors.push(`${where}: повторюваний id «${project.id}».`)
    else projectIds.add(project.id)
    if (typeof project.title !== 'string' || project.title.trim().length < 3 ||
      project.title.trim().length > 40) errors.push(`${where}: title – рядок 3–40 символів.`)
  })

  const taskIds = new Set()
  data.tasks.forEach((task, index) => {
    const where = `tasks[${index}]`
    if (!task || typeof task !== 'object') { errors.push(`${where}: не об’єкт.`); return }
    if (!Number.isSafeInteger(task.id) || task.id < 1) errors.push(`${where}: id – додатне ціле число.`)
    else if (taskIds.has(task.id)) errors.push(`${where}: повторюваний id ${task.id}.`)
    else taskIds.add(task.id)
    if (typeof task.title !== 'string' || task.title.trim().length < 3 ||
      task.title.trim().length > 80) errors.push(`${where}: title – рядок 3–80 символів.`)
    if (task.description !== undefined && typeof task.description !== 'string') {
      errors.push(`${where}: description має бути рядком.`)
    }
    if (!STATUSES.includes(task.status)) errors.push(`${where}: недопустимий status.`)
    if (!PRIORITIES.includes(task.priority)) errors.push(`${where}: недопустимий priority.`)
    if (task.dueDate && (typeof task.dueDate !== 'string' || !DATE_RE.test(task.dueDate))) {
      errors.push(`${where}: dueDate має формат РРРР-ММ-ДД.`)
    }
    if (task.category !== undefined && !CATEGORIES.includes(task.category)) {
      errors.push(`${where}: недопустима category.`)
    }
    if (typeof task.projectId !== 'string' || !projectIds.has(task.projectId)) {
      errors.push(`${where}: projectId відсутній або не існує серед projects.`)
    }
  })

  if (errors.length) return { ok: false, errors: errors.slice(0, 8), total: errors.length }

  return {
    ok: true,
    snapshot: {
      projects: data.projects.map((p) => ({ id: p.id, title: p.title.trim() })),
      tasks: data.tasks.map((t) => ({
        id: t.id,
        title: t.title.trim(),
        description: (t.description ?? '').trim(),
        status: t.status,
        priority: t.priority,
        dueDate: t.dueDate || '',
        category: t.category ?? '',
        projectId: t.projectId,
      })),
      nextProjectId: data.nextProjectId,
    },
  }
}

// taskflow/src/services/taskflowApi.js
// Окремий клієнт HTTP API. Pinia та IndexedDB поки не змінюємо.

const API_BASE_URL =
  import.meta.env.VITE_TASKFLOW_API_URL || 'http://localhost:8787'
const DEFAULT_TIMEOUT = 8000

// Додаткове завдання 4: timeout у мілісекундах, запит скасовує AbortController.
async function apiRequest(path, { timeout = DEFAULT_TIMEOUT, ...options } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...options.headers,
      },
    })

    const data = await response.json().catch((error) => {
      if (error.name === 'AbortError') throw error
      return null
    })

    if (!response.ok) {
      const error = new Error(data?.message || data?.error || 'Помилка API')
      error.status = response.status
      error.details = data
      throw error
    }

    return data
  } catch (error) {
    if (error.name === 'AbortError') {
      const timeoutError = new Error(`Сервер не відповів за ${timeout} мс.`)
      timeoutError.code = 'TIMEOUT'
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export function getHealth(options) {
  return apiRequest('/api/health', options)
}

export function getTasks({ status = '', priority = '', search = '', limit, offset } = {}, options) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (priority) params.set('priority', priority)
  if (search) params.set('q', search)
  if (limit !== undefined) params.set('limit', limit)
  if (offset !== undefined) params.set('offset', offset)

  const query = params.toString()
  return apiRequest(`/api/tasks${query ? `?${query}` : ''}`, options)
}

export function getTask(id, options) {
  return apiRequest(`/api/tasks/${encodeURIComponent(id)}`, options)
}

export function getStats(options) {
  return apiRequest('/api/stats', options)
}

export function validateTask(task, options) {
  return apiRequest('/api/tasks/validate', {
    ...options,
    method: 'POST',
    body: JSON.stringify(task),
  })
}

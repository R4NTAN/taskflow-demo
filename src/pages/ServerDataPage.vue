<template>
  <f7-page name="server-data" class="tf3-page sd-page">
    <f7-navbar title="Серверні дані" back-link="Назад" />
    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / CLOUDFLARE D1</div>
        <h1>Дані на сервері</h1>
        <p>Записи зберігаються в базі D1 через REST API й не змішуються з локальними даними.</p>
        <button type="button" class="tf5-btn tf5-new" :disabled="busy" @click="load">Оновити дані</button>
        <p class="sd-status" role="status">{{ busy ? 'Завантаження…' : loadedAt }}</p>
      </section>

      <p v-if="error" class="sd-message" role="alert">{{ error }}</p>

      <section v-if="stats" class="tf3-stat-grid" aria-label="Статистика з сервера">
        <TaskCounter label="Усього завдань" :count="stats.total" />
        <TaskCounter label="До виконання" :count="stats.byStatus.todo" />
        <TaskCounter label="У роботі" :count="stats.byStatus.in_progress" />
        <TaskCounter label="Виконано" :count="stats.byStatus.done" :total="stats.total" />
      </section>

      <div class="sd-grid">
        <section class="tf5-panel" aria-label="Проєкти на сервері">
          <h2>Проєкти</h2>
          <form class="sd-form" @submit.prevent="saveProject">
            <label>Назва проєкту
              <input v-model="project.name" required maxlength="100" />
            </label>
            <label>Опис проєкту
              <textarea v-model="project.description" maxlength="2000" />
            </label>
            <div class="tf5-actions">
              <button class="tf5-btn tf5-btn--primary" :disabled="busy">
                {{ projectId ? 'Зберегти зміни' : 'Додати проєкт' }}
              </button>
              <button type="button" class="tf5-btn" :disabled="busy" @click="resetProject">Скасувати</button>
            </div>
          </form>
          <ul class="sd-list">
            <li v-for="p in projects" :key="p.id" class="sd-item">
              <h3>{{ p.name }}</h3>
              <p v-if="p.description">{{ p.description }}</p>
              <div class="tf5-actions sd-meta">
                <button type="button" class="tf5-btn" :disabled="busy" @click="editProject(p)">Редагувати</button>
                <button type="button" class="tf5-btn tf5-danger" :disabled="busy"
                  @click="pending = { kind: 'project', item: p }">Видалити</button>
              </div>
            </li>
          </ul>
          <p v-if="!projects.length && !busy" class="sd-status">Проєктів ще немає.</p>
        </section>

        <section class="tf5-panel" aria-label="Завдання на сервері">
          <h2>Завдання</h2>
          <form class="sd-form" @submit.prevent="saveTask">
            <label>Назва завдання
              <input v-model="task.title" required maxlength="150" />
            </label>
            <label>Опис завдання
              <textarea v-model="task.description" maxlength="2000" />
            </label>
            <div class="sd-row">
              <label>Статус
                <select v-model="task.status">
                  <option v-for="(name, key) in statusNames" :key="key" :value="key">{{ name }}</option>
                </select>
              </label>
              <label>Пріоритет
                <select v-model="task.priority">
                  <option value="low">Низький</option>
                  <option value="medium">Середній</option>
                  <option value="high">Високий</option>
                </select>
              </label>
              <label>Проєкт
                <select v-model="task.projectId">
                  <option :value="null">Без проєкту</option>
                  <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
                </select>
              </label>
              <label>Термін
                <input v-model="task.dueDate" type="date" />
              </label>
            </div>
            <div class="tf5-actions">
              <button class="tf5-btn tf5-btn--primary" :disabled="busy">
                {{ taskId ? 'Зберегти зміни' : 'Додати завдання' }}
              </button>
              <button type="button" class="tf5-btn" :disabled="busy" @click="resetTask">Скасувати</button>
            </div>
          </form>

          <form class="sd-tools" @submit.prevent="load">
            <label>Пошук за назвою
              <input v-model="filter.q" type="search" @change="load" />
            </label>
            <label>Статус у списку
              <select v-model="filter.status" @change="load">
                <option value="">Усі статуси</option>
                <option v-for="(name, key) in statusNames" :key="key" :value="key">{{ name }}</option>
              </select>
            </label>
          </form>

          <ul class="sd-list">
            <li v-for="t in tasks" :key="t.id" class="sd-item">
              <h3>{{ t.title }}</h3>
              <p v-if="t.description">{{ t.description }}</p>
              <div class="sd-meta">
                <span class="tf3-badge" :class="`tf3-status--${t.status === 'in_progress' ? 'progress' : t.status}`">
                  {{ statusNames[t.status] }}</span>
                <PriorityBadge :priority="t.priority" />
                <span>{{ projectName(t.projectId) }}</span>
                <span v-if="t.dueDate">Термін: {{ formatDate(t.dueDate) }}</span>
              </div>
              <div class="tf5-actions">
                <button type="button" class="tf5-btn" :disabled="busy" @click="editTask(t)">Редагувати</button>
                <button type="button" class="tf5-btn tf5-danger" :disabled="busy"
                  @click="pending = { kind: 'task', item: t }">Видалити</button>
              </div>
            </li>
          </ul>
          <p v-if="!tasks.length && !busy" class="sd-status">Завдань не знайдено.</p>
        </section>
      </div>
    </div>

    <template #fixed>
      <ConfirmDialog :open="Boolean(pending)"
        :title="pending?.kind === 'project' ? 'Видалити проєкт?' : 'Видалити завдання?'"
        :message="confirmText" @cancel="pending = null" @confirm="removePending" />
    </template>
  </f7-page>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import PriorityBadge from '../components/PriorityBadge.vue';
import TaskCounter from '../components/TaskCounter.vue';
import { getStatistics, projectsApi, tasksApi } from '../services/d1-client.js';
import '../css/task-components.css';
import '../css/task-list.css';
import '../css/server-data.css';

const statusNames = { todo: 'До виконання', in_progress: 'У роботі', done: 'Виконано' };

const projects = ref([]);
const tasks = ref([]);
const stats = ref(null);
const busy = ref(false);
const error = ref('');
const loadedAt = ref('');
const projectId = ref(null);
const taskId = ref(null);
const pending = ref(null);
const filter = reactive({ q: '', status: '' });
const newProject = () => ({ name: '', description: '' });
const newTask = () => ({ title: '', description: '', status: 'todo',
  priority: 'medium', projectId: null, dueDate: '' });
const project = ref(newProject());
const task = ref(newTask());

const confirmText = computed(() => {
  if (!pending.value) return '';
  const { kind, item } = pending.value;
  return kind === 'project'
    ? `«${item.name}» буде видалено. Його завдання залишаться без проєкту.`
    : `«${item.title}» буде видалено з бази D1.`;
});

async function execute(action) {
  if (busy.value) return;
  busy.value = true;
  error.value = '';
  try { await action(); }
  catch (e) {
    error.value = e instanceof TypeError
      ? 'Сервер недоступний. Запустіть Worker і натисніть «Оновити дані».'
      : e.message;
  } finally { busy.value = false; }
}

async function refresh() {
  const [p, t, s] = await Promise.all([
    projectsApi.list(), tasksApi.list(filter), getStatistics(),
  ]);
  projects.value = p;
  tasks.value = t;
  stats.value = s;
  loadedAt.value = `Оновлено о ${new Date().toLocaleTimeString('uk-UA')}`;
  if (task.value.projectId && !p.some((x) => x.id === task.value.projectId)) {
    task.value.projectId = null;
  }
}
const load = () => execute(refresh);
onMounted(load);

function resetProject() {
  projectId.value = null;
  project.value = newProject();
}
function resetTask() {
  taskId.value = null;
  task.value = newTask();
}
function editProject(p) {
  projectId.value = p.id;
  project.value = { name: p.name, description: p.description };
}
function editTask(t) {
  taskId.value = t.id;
  task.value = { title: t.title, description: t.description, status: t.status,
    priority: t.priority, projectId: t.projectId, dueDate: t.dueDate ?? '' };
}
function projectName(id) {
  return projects.value.find((p) => p.id === id)?.name || 'Без проєкту';
}
const formatDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('uk-UA');

const saveProject = () => execute(async () => {
  if (projectId.value) await projectsApi.update(projectId.value, project.value);
  else await projectsApi.create(project.value);
  resetProject();
  await refresh();
});
const saveTask = () => execute(async () => {
  if (taskId.value) await tasksApi.update(taskId.value, task.value);
  else await tasksApi.create(task.value);
  resetTask();
  await refresh();
});
function removePending() {
  const { kind, item } = pending.value;
  pending.value = null;
  return execute(async () => {
    if (kind === 'project') {
      await projectsApi.remove(item.id);
      if (projectId.value === item.id) resetProject();
    } else {
      await tasksApi.remove(item.id);
      if (taskId.value === item.id) resetTask();
    }
    await refresh();
  });
}
</script>

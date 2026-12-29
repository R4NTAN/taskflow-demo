<script setup>
import { computed, onMounted, ref } from 'vue';
import ConfirmDialog from '../components/ConfirmDialog.vue';
import PriorityBadge from '../components/PriorityBadge.vue';
import { api, describeError } from '../services/secureApi.js';

const statusNames = { todo: 'Нове', in_progress: 'У роботі', done: 'Виконано' };

const kind = ref('tasks');
const rows = ref([]);
const projects = ref([]);
const editing = ref(null);
const title = ref('');
const status = ref('todo');
const priority = ref('medium');
const description = ref('');
const projectId = ref(null);
const dueDate = ref('');
const error = ref('');
const busy = ref(false);
const loaded = ref(false);
const pending = ref(null);

const isTasks = computed(() => kind.value === 'tasks');

function reset() {
  editing.value = null; title.value = ''; description.value = '';
  status.value = 'todo'; priority.value = 'medium';
  projectId.value = null; dueDate.value = '';
}
async function load() {
  projects.value = await api('/projects');
  rows.value = isTasks.value ? await api('/tasks') : projects.value;
  loaded.value = true;
}
async function run(action) {
  if (busy.value) return;
  busy.value = true; error.value = '';
  try { await action(); }
  catch (e) { error.value = describeError(e); }
  finally { busy.value = false; }
}
function show(value) {
  if (kind.value === value || busy.value) return;
  kind.value = value; rows.value = []; loaded.value = false;
  reset(); run(load);
}
function edit(row) {
  editing.value = row.id; title.value = row.title ?? row.name;
  description.value = row.description ?? ''; status.value = row.status ?? 'todo';
  priority.value = row.priority ?? 'medium';
  projectId.value = row.projectId ?? null; dueDate.value = row.dueDate ?? '';
}
function save() {
  return run(async () => {
    const data = isTasks.value ? {
      title: title.value, description: description.value, status: status.value,
      priority: priority.value, projectId: projectId.value, dueDate: dueDate.value,
    } : { name: title.value, description: description.value };
    const base = `/${kind.value}`;
    await api(editing.value === null ? base : `${base}/${editing.value}`,
      editing.value === null ? 'POST' : 'PUT', data);
    reset(); await load();
  });
}
function remove() {
  const { id } = pending.value;
  pending.value = null;
  return run(async () => {
    await api(`/${kind.value}/${id}`, 'DELETE'); reset(); await load();
  });
}
const projectName = (id) => projects.value.find((p) => p.id === id)?.name ?? 'Без проєкту';
const formatDate = (value) => new Date(`${value}T00:00:00`).toLocaleDateString('uk-UA');

onMounted(() => run(load));
</script>

<template>
  <div class="tf5-actions sd-tabs" role="group" aria-label="Розділ">
    <button type="button" class="tf3-filter-button" :class="{ 'is-active': isTasks }"
      :aria-pressed="isTasks" @click="show('tasks')">Завдання</button>
    <button type="button" class="tf3-filter-button" :class="{ 'is-active': !isTasks }"
      :aria-pressed="!isTasks" @click="show('projects')">Проєкти</button>
  </div>

  <p v-if="error" class="sd-message" role="alert">{{ error }}</p>

  <div class="sd-grid">
    <section class="tf5-panel" aria-label="Форма">
      <h2>{{ editing === null ? (isTasks ? 'Нове завдання' : 'Новий проєкт') : 'Редагування' }}</h2>
      <form class="sd-form" @submit.prevent="save">
        <fieldset :disabled="busy">
          <label>Назва
            <input v-model="title" required :maxlength="isTasks ? 150 : 100" />
          </label>
          <label>Опис
            <textarea v-model="description" maxlength="2000" />
          </label>
          <div v-if="isTasks" class="sd-row">
            <label>Статус
              <select v-model="status">
                <option v-for="(name, key) in statusNames" :key="key" :value="key">{{ name }}</option>
              </select>
            </label>
            <label>Пріоритет
              <select v-model="priority">
                <option value="low">Низький</option>
                <option value="medium">Середній</option>
                <option value="high">Високий</option>
              </select>
            </label>
            <label>Проєкт
              <select v-model="projectId">
                <option :value="null">Без проєкту</option>
                <option v-for="p in projects" :key="p.id" :value="p.id">{{ p.name }}</option>
              </select>
            </label>
            <label>Термін
              <input v-model="dueDate" type="date" />
            </label>
          </div>
          <div class="tf5-actions">
            <button class="tf5-btn tf5-btn--primary" type="submit">
              {{ editing === null ? 'Створити' : 'Зберегти' }}
            </button>
            <button class="tf5-btn" type="button" @click="reset">Скасувати</button>
          </div>
        </fieldset>
      </form>
    </section>

    <section class="tf5-panel" aria-label="Мої записи">
      <h2>{{ isTasks ? 'Мої завдання' : 'Мої проєкти' }}</h2>
      <p v-if="loaded && !rows.length" class="sd-status">Немає записів</p>
      <ul class="sd-list">
        <li v-for="row in rows" :key="row.id" class="sd-item">
          <h3>{{ row.title ?? row.name }}</h3>
          <p v-if="row.description">{{ row.description }}</p>
          <div v-if="isTasks" class="sd-meta">
            <span class="tf3-badge"
              :class="`tf3-status--${row.status === 'in_progress' ? 'progress' : row.status}`">
              {{ statusNames[row.status] }}</span>
            <PriorityBadge :priority="row.priority" />
            <span>{{ projectName(row.projectId) }}</span>
            <span v-if="row.dueDate">Термін: {{ formatDate(row.dueDate) }}</span>
          </div>
          <div class="tf5-actions sd-meta">
            <button type="button" class="tf5-btn" :disabled="busy" @click="edit(row)">Редагувати</button>
            <button type="button" class="tf5-btn tf5-danger" :disabled="busy" @click="pending = row">Видалити</button>
          </div>
        </li>
      </ul>
    </section>
  </div>

  <ConfirmDialog :open="Boolean(pending)"
    :title="isTasks ? 'Видалити завдання?' : 'Видалити проєкт?'"
    :message="`«${pending?.title ?? pending?.name}» буде видалено з вашого акаунта.`"
    @cancel="pending = null" @confirm="remove" />
</template>

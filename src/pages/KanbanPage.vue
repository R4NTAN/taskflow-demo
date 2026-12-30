<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import { discard, enqueue, readBoard } from '../services/boardDb.js';
import { describeError, session } from '../services/secureApi.js';
import { isStatusConflict } from '../services/statusConflict.js';
import { syncBoard } from '../services/syncBoard.js';

const props = defineProps({ owner: { type: String, required: true } });
const columns = [
  { status: 'todo', title: 'Нові' },
  { status: 'in_progress', title: 'У роботі' },
  { status: 'done', title: 'Виконано' },
];
const columnTitle = (status) => columns.find((c) => c.status === status)?.title ?? status;

const cards = ref([]);
const pending = ref([]);
const online = ref(navigator.onLine);
const syncing = ref(false);
const loaded = ref(false);
const error = ref('');

const issues = computed(() => pending.value.filter((edit) => edit.issue));
const conflictCount = computed(() => pending.value.filter(isStatusConflict).length);
// Намір накладається поверх підтвердженого знімка; у разі конфлікту показуємо стан сервера.
const board = computed(() => cards.value.map((card) => {
  const edit = pending.value.find((item) => item.taskId === card.id);
  return {
    ...card,
    status: edit && !edit.issue ? edit.status : card.status,
    tag: edit ? (edit.issue ? 'Конфлікт' : 'Очікує') : '',
  };
}));

const channel = new BroadcastChannel('taskflow-board');
channel.onmessage = ({ data }) => { if (data === props.owner) refresh(); };

async function refresh() {
  const state = await readBoard(props.owner);
  cards.value = state.cards;
  pending.value = state.pending;
}
async function changed() {
  await refresh();
  channel.postMessage(props.owner);
}

// Подія online може випередити фактичне відновлення мережі, тому даємо ще дві спроби.
const RETRY_DELAYS = [1000, 3000];
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
async function syncWithRetry(token) {
  for (const delay of [...RETRY_DELAYS, null]) {
    try { await syncBoard(props.owner, token); return; }
    catch (e) {
      if (!(e instanceof TypeError) || delay === null || !navigator.onLine) throw e;
      await wait(delay);
    }
  }
}

let again = false;
async function sync() {
  const token = session.get();
  if (!token) return;
  if (syncing.value) { again = true; return; }
  syncing.value = true;
  error.value = '';
  try {
    do { again = false; await syncWithRetry(token); } while (again);
  } catch (e) {
    // Без мережі зміна лишається в черзі, це очікуваний стан, а не помилка.
    if (navigator.onLine) error.value = describeError(e);
  } finally {
    await changed();
    syncing.value = false;
    loaded.value = true;
  }
}

async function move(card, event) {
  const { value } = event.target;
  try {
    await enqueue(props.owner, cards.value.find((item) => item.id === card.id), value);
  } catch {
    event.target.value = card.status;
    error.value = 'Зміну не збережено в браузері. Оновіть дошку і спробуйте ще раз.';
    await refresh();
    return;
  }
  await changed();
  if (navigator.onLine) sync();
}
async function accept(edit) {
  await discard(props.owner, edit);
  await changed();
  if (navigator.onLine) sync();
}

const goOnline = () => { online.value = true; sync(); };
const goOffline = () => { online.value = false; };
onMounted(async () => {
  window.addEventListener('online', goOnline);
  window.addEventListener('offline', goOffline);
  await refresh();
  await sync();
});
onUnmounted(() => {
  window.removeEventListener('online', goOnline);
  window.removeEventListener('offline', goOffline);
  channel.close();
});
</script>

<template>
  <div class="kb-bar">
    <span class="kb-state" :class="{ 'is-offline': !online }" role="status">
      {{ online ? 'Онлайн' : 'Офлайн' }} · У черзі: {{ pending.length }} · Конфліктів: {{ conflictCount }}
    </span>
    <button type="button" class="tf5-btn" :disabled="syncing || !online" @click="sync">
      {{ syncing ? 'Синхронізація…' : 'Синхронізувати' }}
    </button>
  </div>
  <p v-if="!online" class="kb-message">Зміни статусу зберігаються в браузері й надішлються після підключення.</p>
  <p v-if="error" class="sd-message" role="alert">{{ error }}</p>

  <div v-for="edit in issues" :key="edit.key" class="kb-issue" role="alert">
    <p><strong>{{ edit.title }}</strong> · {{ edit.issue }}<br>Ваш вибір: {{ columnTitle(edit.status) }}.</p>
    <button type="button" class="tf5-btn" @click="accept(edit)">Прийняти стан сервера</button>
  </div>

  <div class="kb-columns">
    <section v-for="column in columns" :key="column.status" class="kb-column" :aria-label="column.title">
      <h2>{{ column.title }} <span>{{ board.filter((c) => c.status === column.status).length }}</span></h2>
      <ul class="kb-cards">
        <li v-for="card in board.filter((c) => c.status === column.status)" :key="card.id"
          class="kb-card" :class="{ 'is-pending': card.tag }">
          <h3>{{ card.title }}</h3>
          <span v-if="card.tag" class="kb-tag">{{ card.tag }}</span>
          <div class="sd-form">
            <label>Статус
              <select :value="card.status" :disabled="Boolean(card.tag)" @change="move(card, $event)">
                <option v-for="c in columns" :key="c.status" :value="c.status">{{ c.title }}</option>
              </select>
            </label>
          </div>
        </li>
      </ul>
      <p v-if="loaded && !board.some((c) => c.status === column.status)" class="kb-empty">Немає карток</p>
    </section>
  </div>
</template>

<script setup>
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { useAuthStore } from './store/auth.js';
import { describeError } from './services/secureApi.js';
import AuthPage from './pages/AuthPage.vue';
import KanbanPage from './pages/KanbanPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import './css/task-components.css';
import './css/task-list.css';
import './css/server-data.css';

const auth = useAuthStore();
const error = ref('');
const leaving = ref(false);
const view = ref('board');
const unauthorized = () => auth.expire();
// Після зміни акаунта завжди починаємо з дошки.
watch(() => auth.user?.id, () => { view.value = 'board'; });

async function restore() {
  error.value = '';
  try { await auth.restore(); }
  catch (e) { error.value = describeError(e); }
}
async function logout() {
  error.value = '';
  leaving.value = true;
  try { await auth.logout(); }
  catch (e) { error.value = `Вихід не виконано. ${describeError(e)}`; }
  finally { leaving.value = false; }
}

onMounted(() => {
  window.addEventListener('taskflow:unauthorized', unauthorized);
  restore();
});
onUnmounted(() => window.removeEventListener('taskflow:unauthorized', unauthorized));
</script>

<template>
  <f7-app name="TaskFlow" theme="auto">
    <f7-view main>
      <f7-page class="tf3-page sd-page">
        <f7-navbar title="TaskFlow" />
        <div class="tf3-container">
          <p v-if="!auth.ready" class="sd-status" role="status">Перевірка сесії…</p>
          <template v-else>
            <div v-if="auth.authenticated" class="sd-account">
              <span>{{ auth.user.email }}</span>
              <button type="button" class="tf5-btn" :disabled="leaving" @click="logout">Вийти</button>
            </div>
            <p v-if="error" class="sd-message" role="alert">{{ error }}</p>
            <template v-if="auth.authenticated">
              <div class="tf5-actions sd-tabs" role="group" aria-label="Екран">
                <button type="button" class="tf3-filter-button" :class="{ 'is-active': view === 'board' }"
                  :aria-pressed="view === 'board'" @click="view = 'board'">Дошка</button>
                <button type="button" class="tf3-filter-button" :class="{ 'is-active': view === 'workspace' }"
                  :aria-pressed="view === 'workspace'" @click="view = 'workspace'">Завдання і проєкти</button>
              </div>
              <KanbanPage v-if="view === 'board'" :key="auth.user.id" :owner="auth.user.id" />
              <SecureWorkspace v-else :key="auth.user.id" />
            </template>
            <button v-else-if="error" type="button" class="tf5-btn tf5-new" @click="restore">Повторити</button>
            <AuthPage v-else />
          </template>
        </div>
      </f7-page>
    </f7-view>
  </f7-app>
</template>

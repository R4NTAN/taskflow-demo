<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import { useAuthStore } from './store/auth.js';
import { describeError } from './services/secureApi.js';
import AuthPage from './pages/AuthPage.vue';
import SecureWorkspace from './pages/SecureWorkspace.vue';
import './css/task-components.css';
import './css/task-list.css';
import './css/server-data.css';

const auth = useAuthStore();
const error = ref('');
const leaving = ref(false);
const unauthorized = () => auth.expire();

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
            <SecureWorkspace v-if="auth.authenticated" :key="auth.user.id" />
            <button v-else-if="error" type="button" class="tf5-btn tf5-new" @click="restore">Повторити</button>
            <AuthPage v-else />
          </template>
        </div>
      </f7-page>
    </f7-view>
  </f7-app>
</template>

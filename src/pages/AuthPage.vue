<script setup>
import { ref } from 'vue';
import { useAuthStore } from '../store/auth.js';
import { describeError } from '../services/secureApi.js';

const auth = useAuthStore();
const mode = ref('login');
const email = ref('');
const password = ref('');
const error = ref('');
const busy = ref(false);

async function submit() {
  error.value = '';
  busy.value = true;
  try {
    await auth.authenticate(mode.value, email.value, password.value);
  } catch (e) { error.value = describeError(e); }
  finally { busy.value = false; password.value = ''; }
}

function toggleMode() {
  mode.value = mode.value === 'login' ? 'register' : 'login';
  error.value = '';
}
</script>

<template>
  <section class="tf5-panel sd-auth">
    <h1>{{ mode === 'login' ? 'Вхід' : 'Реєстрація' }}</h1>
    <p v-if="auth.notice" class="sd-notice" role="status">{{ auth.notice }}</p>
    <form class="sd-form" @submit.prevent="submit">
      <label>Email
        <input v-model="email" type="email" autocomplete="email" required maxlength="254" />
      </label>
      <label>Пароль
        <input v-model="password" type="password"
          :autocomplete="mode === 'login' ? 'current-password' : 'new-password'"
          required minlength="12" maxlength="128" aria-describedby="auth-hint" />
      </label>
      <p id="auth-hint" class="sd-hint">Від 12 символів. Для навчання не використовуйте справжній пароль.</p>
      <p v-if="error" class="sd-message" role="alert">{{ error }}</p>
      <div class="tf5-actions">
        <button class="tf5-btn tf5-btn--primary" :disabled="busy" type="submit">
          {{ busy ? 'Зачекайте…' : mode === 'login' ? 'Увійти' : 'Створити акаунт' }}
        </button>
        <button class="tf5-btn" :disabled="busy" type="button" @click="toggleMode">
          {{ mode === 'login' ? 'Реєстрація' : 'Вже маю акаунт' }}
        </button>
      </div>
    </form>
  </section>
</template>

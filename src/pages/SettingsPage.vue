<script setup>
import { onMounted, ref } from 'vue'
import AppTabbar from '../components/AppTabbar.vue'
import { readDatabaseInfo } from '../services/database'
import { persistenceState } from '../services/persistence'
import '../css/task-components.css'
import '../css/task-list.css'
import '../css/persistence.css'

// Додаткове завдання 5: значення читаються безпосередньо з IndexedDB, а не з Pinia.
const info = ref(null)
const error = ref('')
const loading = ref(false)

async function refresh() {
  loading.value = true
  error.value = ''
  try {
    info.value = await readDatabaseInfo()
  } catch (e) {
    error.value = `Не вдалося прочитати IndexedDB: ${e.message}`
  } finally {
    loading.value = false
  }
}

function formatValue(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}T/.test(value)) {
    return new Date(value).toLocaleString('uk-UA')
  }
  return String(value)
}

onMounted(refresh)
</script>

<template>
  <f7-page name="settings" class="tf3-page" @page:beforein="refresh">
    <f7-navbar title="Налаштування" back-link="Назад" />
    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / STORAGE</div>
        <h1>Локальне сховище</h1>
        <p>Значення прочитано безпосередньо з IndexedDB цього браузера.</p>
      </section>

      <p v-if="error" class="tf5-error" role="alert">{{ error }}</p>

      <section v-if="info" class="tf5-panel" aria-label="Відомості про базу">
        <h2>База {{ info.name }} (версія {{ info.version }})</h2>
        <div class="tf7-stats">
          <div class="tf3-stat"><span class="tf3-stat-label">Завдань у tasks</span><strong>{{ info.taskCount }}</strong></div>
          <div class="tf3-stat"><span class="tf3-stat-label">Проєктів у projects</span><strong>{{ info.projectCount }}</strong></div>
        </div>
        <table class="tf7-table">
          <caption>Object stores і metadata</caption>
          <tbody>
            <tr><th scope="row">Object stores</th><td>{{ info.stores.join(', ') }}</td></tr>
            <tr v-for="(value, key) in info.metadata" :key="key">
              <th scope="row">metadata.{{ key }}</th><td>{{ formatValue(value) }}</td>
            </tr>
            <tr><th scope="row">Стан збереження (Pinia ↔ IndexedDB)</th><td>{{ persistenceState.status }}</td></tr>
          </tbody>
        </table>
        <button type="button" class="tf5-btn" :disabled="loading" @click="refresh">
          {{ loading ? 'Оновлення…' : 'Оновити з IndexedDB' }}
        </button>
      </section>
    </div>
    <!-- slot fixed: панель вкладок закріплена внизу, а не прокручується з вмістом -->
    <template #fixed><AppTabbar active="tasks" /></template>
  </f7-page>
</template>

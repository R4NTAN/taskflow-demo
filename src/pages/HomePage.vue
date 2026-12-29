<script setup>
import { computed, ref } from 'vue'
import { storeToRefs } from 'pinia'
import AppTabbar from '../components/AppTabbar.vue'
import TaskCard from '../components/TaskCard.vue'
import TaskCounter from '../components/TaskCounter.vue'
import TaskDetails from '../components/TaskDetails.vue'
import { useTasksStore } from '../store/tasks'
import { useProjectsStore } from '../store/projects'
import '../css/task-components.css'
import '../css/task-list.css'

const taskStore = useTasksStore()
const projectStore = useProjectsStore()

// state і getters деструктуруємо через storeToRefs(), щоб зберегти реактивність.
const {
  tasks,
  totalTasks,
  plannedTasks,
  progressTasks,
  completedTasks,
  completedPercent,
  activeTasks,
} = storeToRefs(taskStore)
const { projectCount, projectStats } = storeToRefs(projectStore)

// Обране для перегляду деталей завдання потрібне лише цій сторінці.
const selectedId = ref(null)
const selectedTask = computed(() =>
  tasks.value.find((task) => task.id === selectedId.value) ?? null)

function projectTitleFor(task) {
  return projectStore.projectTitle(task.projectId)
}
</script>

<template>
  <f7-page name="home" class="tf3-page">
    <f7-navbar title="TaskFlow">
      <f7-nav-right><f7-link href="/server-data/">Серверні дані</f7-link><f7-link href="/about/">Про застосунок</f7-link></f7-nav-right>
    </f7-navbar>

    <div class="tf3-container">
      <section class="tf3-hero">
        <div class="tf3-eyebrow">TASKFLOW / DASHBOARD</div>
        <h1>Панель керування</h1>
        <p>Контролюйте виконання завдань і пріоритети. Проєктів: {{ projectCount }}.</p>
      </section>

      <section class="tf3-stat-grid">
        <TaskCounter label="Усього завдань" :count="totalTasks" />
        <TaskCounter label="Заплановано" :count="plannedTasks" />
        <TaskCounter label="У роботі" :count="progressTasks" />
        <TaskCounter label="Виконано" :count="completedTasks" :total="totalTasks" />
      </section>

      <section class="tf3-progress" aria-label="Відсоток виконаних завдань">
        <div class="tf3-progress-head">
          <span>Виконано завдань</span><strong>{{ completedPercent }}%</strong>
        </div>
        <div class="tf3-progress-track" role="progressbar" aria-valuemin="0"
          aria-valuemax="100" :aria-valuenow="completedPercent">
          <div class="tf3-progress-fill" :style="{ width: completedPercent + '%' }"></div>
        </div>
      </section>

      <!-- Додаткові завдання 2–3: проєкти, невиконані завдання та відсоток -->
      <section class="tf5-panel" aria-label="Проєкти">
        <h2>Проєкти</h2>
        <ul class="tf6-home-projects">
          <li v-for="project in projectStats" :key="project.id" class="tf6-home-project">
            <div class="tf6-home-project-head">
              <strong>{{ project.title }}</strong>
              <span>Невиконаних: {{ project.openCount }} · виконано {{ project.donePercent }}%</span>
            </div>
            <div class="tf3-progress-track" role="progressbar" aria-valuemin="0"
              aria-valuemax="100" :aria-valuenow="project.donePercent"
              :aria-label="`Виконання проєкту ${project.title}`">
              <div class="tf3-progress-fill" :style="{ width: project.donePercent + '%' }"></div>
            </div>
          </li>
        </ul>
      </section>

      <TaskDetails :task="selectedTask" @close="selectedId = null" />

      <section class="tf3-section">
        <div class="tf3-section-heading">
          <div><div class="tf3-eyebrow">PRIORITY TASKS</div><h2>Актуальні завдання</h2></div>
          <f7-button href="/tasks/" outline small>Переглянути всі</f7-button>
        </div>
        <div v-if="activeTasks.length" class="tf3-task-grid">
          <TaskCard
            v-for="task in activeTasks"
            :key="task.id"
            :task="task"
            :project-title="projectTitleFor(task)"
            :show-management-actions="false"
            @status-change="taskStore.setTaskStatus"
            @priority-change="taskStore.setTaskPriority"
            @task-select="selectedId = $event"
          />
        </div>
        <div v-else class="tf3-empty">Наразі всі завдання виконані.</div>
      </section>
    </div>

    <!-- slot fixed: панель вкладок закріплена внизу, а не прокручується з вмістом -->

    <template #fixed><AppTabbar active="home" /></template>
  </f7-page>
</template>

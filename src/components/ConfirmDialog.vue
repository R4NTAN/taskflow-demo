<script setup>
import { nextTick, ref, watch } from 'vue'

const props = defineProps({
  open: { type: Boolean, default: false },
  title: { type: String, default: 'Підтвердження' },
  message: { type: String, default: '' },
  confirmText: { type: String, default: 'Видалити' },
  danger: { type: Boolean, default: true },
})
const emit = defineEmits(['confirm', 'cancel'])

const cancelButton = ref(null)

// Фокус на безпечну дію «Скасувати» після відкриття.
watch(() => props.open, async (open) => {
  if (!open) return
  await nextTick()
  cancelButton.value?.focus()
})
</script>

<template>
  <div v-if="open" class="tf5-dialog-backdrop" @click.self="emit('cancel')"
    @keydown.esc="emit('cancel')">
    <div class="tf5-dialog" role="alertdialog" aria-modal="true"
      aria-labelledby="tf5-dialog-title" aria-describedby="tf5-dialog-text">
      <h2 id="tf5-dialog-title">{{ title }}</h2>
      <p id="tf5-dialog-text">{{ message }}</p>
      <div class="tf5-actions">
        <button ref="cancelButton" type="button" class="tf5-btn"
          @click="emit('cancel')">Скасувати</button>
        <button type="button" class="tf5-btn"
          :class="danger ? 'tf5-btn--danger' : 'tf5-btn--primary'"
          @click="emit('confirm')">{{ confirmText }}</button>
      </div>
    </div>
  </div>
</template>

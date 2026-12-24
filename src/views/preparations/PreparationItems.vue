<template>
  <!-- a list of a preparation to tick: what to check before going, what to take -->
  <div>
    <template v-if="!editing">
      <p v-if="!items.length" class="prep-muted">{{ emptyText }}</p>
      <label v-for="(item, i) of items" :key="i" class="prep-item">
        <input type="checkbox" :checked="item.done" :disabled="!canEdit" @change="$emit('toggle', item)" />
        <span>
          {{ item.text }}
          <span v-if="item.who" class="prep-muted">{{ item.who }}</span>
        </span>
      </label>
    </template>
    <template v-else>
      <div v-for="(item, i) of items" :key="i" class="prep-fields">
        <input
          v-model="item.text"
          class="input is-main"
          :maxlength="MAX_LINE"
          :placeholder="placeholder"
          :aria-label="placeholder"
        />
        <input
          v-model="item.who"
          class="input is-short"
          :maxlength="MAX_LINE"
          :placeholder="$gettext('Who')"
          :aria-label="$gettext('Who')"
        />
        <button type="button" class="button" :aria-label="$gettext('Delete')" @click="items.splice(i, 1)">
          <fa-icon icon="xmark" />
        </button>
      </div>
      <button type="button" class="button is-small" @click="items.push({ text: '', done: false, who: '' })">
        <fa-icon icon="plus" />&nbsp;{{ $gettext('Add') }}
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
import { MAX_LINE, type PreparationItem } from './preparation';

const items = defineModel<PreparationItem[]>({ required: true });
defineProps<{ editing: boolean; canEdit: boolean; emptyText: string; placeholder: string }>();
defineEmits<{ toggle: [item: PreparationItem] }>();
</script>

<style scoped>
/* tall enough for a finger */
.prep-item {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  padding: 0.35rem 0;
  cursor: pointer;
}
</style>

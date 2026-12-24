<template>
  <!-- who comes, where the group meets, and who takes what -->
  <div>
    <h2 class="prep-heading">{{ $gettext('Participants') }}</h2>
    <template v-if="!editing">
      <p v-if="!content.participants.length" class="prep-muted">{{ $gettext('Nobody yet') }}</p>
      <div v-for="(participant, i) of content.participants" :key="i" class="prep-row">
        <fa-icon icon="user" />
        <strong>{{ participant.name }}</strong>
        <span class="prep-muted">{{ statuses[participant.status] }}</span>
      </div>
    </template>
    <template v-else>
      <div v-for="(participant, i) of content.participants" :key="i" class="prep-fields">
        <input
          v-model="participant.name"
          class="input is-main"
          :maxlength="MAX_LINE"
          :placeholder="$gettext('Name')"
          :aria-label="$gettext('Name')"
        />
        <div class="select">
          <select v-model="participant.status" :aria-label="$gettext('Comes or not')">
            <option v-for="(label, status) of statuses" :key="status" :value="status">{{ label }}</option>
          </select>
        </div>
        <button
          type="button"
          class="button"
          :aria-label="$gettext('Delete')"
          @click="content.participants.splice(i, 1)"
        >
          <fa-icon icon="xmark" />
        </button>
      </div>
      <button type="button" class="button is-small" @click="content.participants.push({ name: '', status: 'comes' })">
        <fa-icon icon="plus" />&nbsp;{{ $gettext('Add') }}
      </button>
    </template>

    <h2 class="prep-heading">{{ $gettext('Meeting point') }}</h2>
    <textarea
      v-if="editing"
      v-model="content.meeting"
      class="textarea"
      rows="2"
      :maxlength="MAX_MEETING"
      :placeholder="$gettext('Where and when, and who drives')"
      :aria-label="$gettext('Meeting point')"
    />
    <p v-else-if="content.meeting" class="prep-text">{{ content.meeting }}</p>
    <p v-else class="prep-muted">{{ $gettext('Not chosen yet') }}</p>

    <h2 class="prep-heading">{{ $gettext('Gear') }}</h2>
    <preparation-items
      v-model="content.gear"
      :editing="editing"
      :can-edit="canEdit"
      :empty-text="$gettext('Nothing in the list yet')"
      :placeholder="$gettext('What to take')"
      @toggle="$emit('toggle', 'gear', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import PreparationItems from './PreparationItems.vue';
import {
  MAX_LINE,
  MAX_MEETING,
  type OutingPreparationContent,
  type PreparationItem,
  type PreparationParticipant,
} from './preparation';

import { useGlobalProperties } from '@/js/composables/global-properties';

const content = defineModel<OutingPreparationContent>({ required: true });
defineProps<{ editing: boolean; canEdit: boolean }>();
defineEmits<{ toggle: [list: 'gear', item: PreparationItem] }>();

const { $gettext } = useGlobalProperties();

const statuses: Record<PreparationParticipant['status'], string> = {
  organizes: $gettext('organizes', 'participant'),
  comes: $gettext('comes', 'participant'),
  maybe: $gettext('to be confirmed', 'participant'),
};
</script>

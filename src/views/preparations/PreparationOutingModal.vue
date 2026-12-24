<template>
  <!-- what the outing takes from its preparation, before its form opens filled: nothing is published here -->
  <modal-card ref="modal">
    <template #title>{{ $gettext('Turn into an outing') }}</template>
    <h2 class="prep-heading">{{ $gettext('Taken into the outing') }}</h2>
    <ul>
      <li class="outing-part">
        <fa-icon icon="check" class="has-text-success" />
        {{ past ? $gettext('The title and the dates') : $gettext('The title') }}
      </li>
      <li v-if="content.activities.length" class="outing-part">
        <fa-icon icon="check" class="has-text-success" /> {{ $gettext('The activities') }}
      </li>
      <li v-if="routes" class="outing-part">
        <fa-icon icon="check" class="has-text-success" />
        {{ $ngettext('%{n} associated route', '%{n} associated routes', routes) }}
      </li>
    </ul>
    <p v-if="!past" class="prep-muted">
      {{ $gettext('An outing is never in the future: its dates will be asked by the form.') }}
    </p>

    <template v-if="tracks.length">
      <h2 class="prep-heading">{{ $gettext('Its track') }}</h2>
      <p class="prep-muted">
        {{ $gettext('What was planned: replace it in the form by the track you recorded, if you have one.') }}
      </p>
      <label v-for="{ day, index } of tracks" :key="index" class="outing-choice">
        <input v-model="chosen" type="checkbox" :value="index" />
        <span class="prep-swatch" :style="{ background: dayColor(day, index) }" />
        {{ day.title }}
      </label>
    </template>

    <template v-if="content.participants.length">
      <h2 class="prep-heading">{{ $gettext('Participants') }}</h2>
      <label class="outing-choice">
        <input v-model="participants" type="checkbox" />
        {{ $gettext('Write their names in the outing: everyone will read them, ask them first') }}
      </label>
    </template>

    <h2 class="prep-heading">{{ $gettext('Stays in the preparation, never published') }}</h2>
    <p class="outing-part"><fa-icon icon="lock" /> {{ $gettext('The notes, the meeting point and the gear') }}</p>
    <p class="outing-part"><fa-icon icon="lock" /> {{ $gettext('The list of what to check') }}</p>
    <p class="prep-muted prep-more">
      {{ $gettext('Nothing is published now: the form of the outing opens, already filled.') }}
    </p>
    <template #footer>
      <a class="button is-primary" :href="href" @click.prevent="open">{{ $gettext('Open the form') }}</a>
      <button type="button" class="button" @click="modal?.hide()">{{ $gettext('Cancel') }}</button>
    </template>
  </modal-card>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';

import {
  dayColor,
  hasTrack,
  isPast,
  outingFromPreparation,
  type OutingPreparationContent,
  type PreparationDay,
} from './preparation';

import ModalCard from '@/components/generics/modals/ModalCard.vue';
import { useGlobalProperties } from '@/js/composables/global-properties';

const props = defineProps<{ content: OutingPreparationContent }>();

const { $language } = useGlobalProperties();
const router = useRouter();
const modal = useTemplateRef<InstanceType<typeof ModalCard>>('modal');

const past = computed(() => isPast(props.content));
const routes = computed(() => props.content.topos.filter((topo) => topo.type === 'r').length);
const tracks = computed(() =>
  props.content.days
    .map((day: PreparationDay, index) => ({ day, index }))
    .filter(({ day }: { day: PreparationDay }) => hasTrack(day))
);
// the indexes of the days whose tracks are taken: a variant not followed is left out
const chosen = ref<number[]>([]);
const participants = ref(false);

const path = computed(() => {
  const { query, track } = outingFromPreparation(props.content, {
    days: props.content.days.filter((_, index) => chosen.value.includes(index)),
    participants: participants.value,
  });
  const { fullPath } = router.resolve({ name: 'outing-add', params: { lang: $language.current }, query });
  return track ? `${fullPath}#geom=${encodeURIComponent(track)}` : fullPath;
});
const href = computed(() => router.resolve(path.value).href);
const open = () => void router.push(path.value);

function show() {
  chosen.value = tracks.value.map(({ index }) => index);
  participants.value = false;
  modal.value?.show();
}

defineExpose({ show });
</script>

<style scoped>
.outing-part {
  padding: 0.2rem 0;
}

/* tall enough for a finger */
.outing-choice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.35rem 0;
  cursor: pointer;
}
</style>

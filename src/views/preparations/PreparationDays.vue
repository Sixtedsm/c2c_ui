<template>
  <!-- the first tab of a preparation: its days and its variants, each with its track and its timetable -->
  <div>
    <p v-if="!content.days.length" class="prep-muted">
      {{ $gettext('No day yet: add the track of a GPS file, or a day with its timetable only.') }}
    </p>

    <section v-for="(day, i) of content.days" :key="i" class="prep-day">
      <template v-if="!editing">
        <h2 class="prep-heading">
          <span v-if="hasTrack(day)" class="prep-swatch" :style="{ background: dayColor(day, i) }" />
          {{ day.title }}
        </h2>
        <p v-if="hasTrack(day)" class="prep-muted">{{ figuresText(day) }}</p>
        <table v-if="day.steps.length" class="table is-narrow">
          <tbody>
            <tr v-for="(step, j) of day.steps" :key="j">
              <td class="prep-time">{{ step.time }}</td>
              <td>{{ step.name }}</td>
              <td class="prep-elevation">
                <template v-if="step.elevation !== null">
                  {{ formatNumber(step.elevation, $language.current) }}&nbsp;m
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </template>

      <template v-else>
        <div class="prep-fields">
          <input
            v-if="hasTrack(day)"
            type="color"
            class="prep-color"
            :value="dayColor(day, i)"
            :aria-label="$gettext('Colour')"
            @change="day.color = ($event.target as HTMLInputElement).value"
          />
          <input
            v-model="day.title"
            class="input is-main"
            :maxlength="MAX_LINE"
            :placeholder="$gettext('Title of the day, or of the variant')"
            :aria-label="$gettext('Title of the day, or of the variant')"
          />
          <button type="button" class="button" :aria-label="$gettext('Delete this day')" @click="removeDay(i)">
            <fa-icon icon="trash" />
          </button>
        </div>
        <p v-if="hasTrack(day)" class="prep-muted">{{ figuresText(day) }}</p>
        <div v-for="(step, j) of day.steps" :key="j" class="prep-fields">
          <input v-model="step.time" type="time" class="input is-short" :aria-label="$gettext('Time')" />
          <input
            v-model="step.name"
            class="input is-main"
            :maxlength="MAX_LINE"
            :placeholder="$gettext('Place', 'timetable')"
            :aria-label="$gettext('Place', 'timetable')"
          />
          <input
            v-model.number="step.elevation"
            type="number"
            min="-500"
            max="9000"
            class="input is-short"
            :placeholder="$gettext('elevation') + ' (m)'"
            :aria-label="$gettext('elevation')"
          />
          <button
            type="button"
            class="button"
            :aria-label="$gettext('Delete this place')"
            @click="day.steps.splice(j, 1)"
          >
            <fa-icon icon="xmark" />
          </button>
        </div>
        <button type="button" class="button is-small" @click="addStep(day)">
          <fa-icon icon="plus" />&nbsp;{{ $gettext('Add a place to the timetable') }}
        </button>
      </template>
    </section>

    <div v-if="editing" class="buttons prep-more">
      <label class="button is-small is-primary prep-import">
        <input type="file" multiple :accept="accept" class="prep-import-input" @change="onFiles" />
        <fa-icon icon="upload" />&nbsp;{{ $gettext('Add a track or a variant') }}
      </label>
      <button type="button" class="button is-small" @click="addDay">
        <fa-icon icon="plus" />&nbsp;{{ $gettext('Add a day without a track') }}
      </button>
    </div>
    <button v-else-if="canEdit" type="button" class="button is-small prep-more" @click="$emit('edit')">
      <fa-icon icon="plus" />&nbsp;{{ $gettext('Add a track or a variant') }}
    </button>
    <p v-if="editing" class="prep-muted">
      {{
        $gettext(
          'A track drawn on the map of the site can be added from there: select it, then prepare an outing with it.'
        )
      }}
    </p>
  </div>
</template>

<script setup lang="ts">
import {
  dayColor,
  dayFigures,
  dayFromTrack,
  hasTrack,
  MAX_LINE,
  type OutingPreparationContent,
  type PreparationDay,
} from './preparation';

import { useGlobalProperties } from '@/js/composables/global-properties';
import { gpsFileAccept, loadGpsFile } from '@/js/geo/gps-file-input';
import { formatDistance, formatNumber } from '@/js/length-format';
import { notify } from '@/js/toast';

const content = defineModel<OutingPreparationContent>({ required: true });
defineProps<{ editing: boolean; canEdit: boolean }>();
defineEmits<{ edit: [] }>();

const { $gettext, $language } = useGlobalProperties();
// the GPS files of the import button (iOS: any file)
const accept = gpsFileAccept();

// the figures of a track take its whole profile: computed once per track
const figures = new WeakMap<object, string>();
function figuresText(day: PreparationDay) {
  let text = figures.get(day.lines);
  if (text === undefined) {
    const { distance, up, down } = dayFigures(day)!;
    const lang = $language.current;
    text = [
      formatDistance(distance, lang),
      ...(up || down ? [`+${formatNumber(up, lang)} m`, `−${formatNumber(down, lang)} m`] : []),
    ].join(' · ');
    figures.set(day.lines, text);
  }
  return text;
}

const dayTitle = (name = '') => {
  const n = content.value.days.length + 1;
  return name ? $gettext('Day %{n}: %{name}', { n, name }) : $gettext('Day %{n}', { n });
};

function addDay() {
  content.value.days.push({
    title: dayTitle(),
    color: null,
    lines: [],
    steps: [{ time: null, name: '', elevation: null }],
  });
}

const addStep = (day: PreparationDay) => day.steps.push({ time: null, name: '', elevation: null });

function removeDay(index: number) {
  if (window.confirm($gettext('Delete this day, with its track and its timetable?'))) {
    content.value.days.splice(index, 1);
  }
}

async function onFiles(event: Event) {
  const input = event.target as HTMLInputElement;
  const files = [...(input.files ?? [])];
  // the same file can be chosen again
  input.value = '';
  for (const file of files) {
    const gpsFile = await loadGpsFile(file);
    if (!gpsFile?.tracks.length) {
      notify($gettext('No track in the file %{name}', { name: file.name }), 'is-warning');
      continue;
    }
    for (const track of gpsFile.tracks) {
      const day = dayFromTrack(track, content.value.days.length);
      content.value.days.push({ ...day, title: dayTitle(track.name).slice(0, MAX_LINE) });
    }
  }
}
</script>

<style scoped>
.prep-day {
  margin-bottom: 1.25rem;
}

.prep-day .table {
  width: 100%;
  margin-top: 0.4rem;
}

.prep-time {
  width: 5rem;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.prep-elevation {
  text-align: right;
  white-space: nowrap;
}

.prep-color {
  width: 2.5rem;
  height: 2.5rem;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}

.prep-import {
  position: relative;
}

/* hidden, but still reached with the keyboard */
.prep-import-input {
  position: absolute;
  width: 1px;
  height: 1px;
  opacity: 0;
}

.prep-import:focus-within {
  outline: 2px solid var(--c2c-primary);
  outline-offset: 2px;
}
</style>

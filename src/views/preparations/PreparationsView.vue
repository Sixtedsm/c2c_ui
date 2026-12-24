<template>
  <!-- the preparations of the user, and those they were invited to; from the map (?tracks=), the one the tracks go to -->
  <div class="section">
    <html-header :title="$gettext('My preparations')" />
    <h1 class="title is-1">{{ $gettext('My preparations') }}</h1>

    <div v-if="tracks.length" class="notification is-info is-light">
      <p>
        {{
          $ngettext(
            'Choose the preparation of the track %{name}, or start a new one.',
            'Choose the preparation of these %{n} tracks, or start a new one.',
            tracks.length,
            { name: tracks[0].name, n: tracks.length }
          )
        }}
      </p>
    </div>
    <p v-else class="prep-muted mb-4">
      {{
        $gettext(
          'One page per outing to come: its tracks, its routes, the conditions, the group and the gear. Private, until you share its link.'
        )
      }}
    </p>

    <form class="box" @submit.prevent="create">
      <div class="prep-fields">
        <input
          v-model="title"
          class="input is-main"
          :maxlength="MAX_TITLE"
          required
          :placeholder="$gettext('Title of the outing to come')"
          :aria-label="$gettext('Title of the outing to come')"
        />
        <button type="submit" class="button is-primary" :class="{ 'is-loading': creating }" :disabled="!title.trim()">
          <fa-icon icon="plus" />&nbsp;{{ $gettext('New preparation') }}
        </button>
      </div>
    </form>

    <loading-notification :promise="request" />
    <template v-if="request.data">
      <p v-if="!request.data.preparations.length" class="has-text-centered prep-muted">
        {{ $gettext('No preparation yet') }}
      </p>
      <ul v-else class="box">
        <li v-for="item of request.data.preparations" :key="item.token" class="prep-row">
          <button
            v-if="tracks.length"
            type="button"
            class="button is-small"
            :disabled="creating"
            :aria-label="$gettext('Add to %{title}', { title: item.title })"
            @click="addTo(item.token)"
          >
            <fa-icon icon="plus" />&nbsp;{{ $gettext('Add') }}
          </button>
          <router-link :to="{ name: 'preparation', params: { token: item.token } }">
            <strong>{{ item.title }}</strong>
          </router-link>
          <activities v-if="item.activities.length" :activities="item.activities" class="has-text-secondary" />
          <span v-if="item.date_start" class="prep-muted">{{ datesOf(item) }}</span>
          <span v-if="item.role === 'member'" class="tag is-info is-light">{{ $gettext('Invited') }}</span>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { dayFromTrack, emptyPreparation, MAX_LINE, MAX_TITLE, type OutingPreparationContent } from './preparation';

import Activities from '@/components/generics/Activities.vue';
import c2c from '@/js/apis/c2c';
import { useGlobalProperties } from '@/js/composables/global-properties';
import { useNoRobots } from '@/js/composables/head';
import type { GpsTrack } from '@/js/geo/gps-file';
import { notify } from '@/js/toast';
import type { C2cDocument } from '@/js/vue-plugins/document-utils';
import { useGpsFilesStore } from '@/stores/gps-files';

useNoRobots();

const { $gettext, $documentUtils } = useGlobalProperties();
const route = useRoute();
const router = useRouter();
const gpsFiles = useGpsFilesStore();

const request = ref(c2c.outingPreparations.list());
const title = ref('');
const creating = ref(false);

// the tracks selected on the map, in their order there: one day each
const tracks = computed(() => {
  const ids = String(route.query.tracks ?? '').split(',');
  const all = gpsFiles.files.flatMap((file) => file.tracks);
  return ids.map((id) => all.find((track) => track.id === id)).filter((track): track is GpsTrack => !!track);
});
onMounted(async () => {
  if (!route.query.tracks) return;
  await gpsFiles.load();
  title.value ||= tracks.value[0]?.name.slice(0, MAX_TITLE) ?? '';
});

function withTracks(content: OutingPreparationContent) {
  const days = [...content.days];
  for (const track of tracks.value) {
    const day = dayFromTrack(track, days.length);
    const name = $gettext('Day %{n}: %{name}', { n: days.length + 1, name: track.name });
    days.push({ ...day, title: name.slice(0, MAX_LINE) });
  }
  return { ...content, days };
}

// it opens in edition: a new one is empty, and the days of the tracks have their timetable to fill
const open = (token: string) => router.push({ name: 'preparation', params: { token }, query: { edit: '' } });

async function run(action: () => Promise<string>) {
  creating.value = true;
  try {
    await open(await action());
  } catch {
    notify($gettext('The change could not be saved'), 'is-warning');
  } finally {
    creating.value = false;
  }
}

const create = () =>
  run(async () => (await c2c.outingPreparations.create(withTracks(emptyPreparation(title.value.trim())))).data.token);

const addTo = (token: string) =>
  run(async () => {
    const { data } = await c2c.outingPreparations.get(token);
    await c2c.outingPreparations.update(token, data.version, withTracks(data.content));
    return token;
  });

const datesOf = (item: { date_start: string | null; date_end: string | null }) =>
  $documentUtils.getOutingDatesLocalized(item as C2cDocument);
</script>

<style src="./preparation.css"></style>

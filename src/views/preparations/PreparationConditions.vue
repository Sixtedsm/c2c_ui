<template>
  <!-- what to look at before going: the last outings on the routes, the forecasts, and one's own list -->
  <div>
    <h2 class="prep-heading">{{ $gettext('Last outings on these routes') }}</h2>
    <p v-if="!routeIds" class="prep-muted">
      {{ $gettext('Add routes to the preparation to see the last outings on them.') }}
    </p>
    <template v-else-if="outings?.data">
      <p v-if="!outings.data.documents.length" class="prep-muted">{{ $gettext('No outing on these routes yet') }}</p>
      <pretty-outing-link v-for="outing of outings.data.documents" :key="outing.document_id" :outing="outing" />
      <router-link
        v-if="outings.data.total > outings.data.documents.length"
        :to="{ name: 'outings', query: { r: routeIds } }"
        class="button is-small prep-more"
      >
        {{ $gettext('show all') }}&nbsp;<span class="badge">{{ outings.data.total }}</span>
      </router-link>
    </template>
    <p v-else-if="outings?.error" class="prep-muted">{{ $gettext('The outings could not be loaded') }}</p>

    <h2 class="prep-heading">{{ $gettext('To look at before going') }}</h2>
    <div v-for="place of places" :key="place.url" class="prep-row">
      <fa-icon icon="cloud" />
      <a :href="place.url" target="_blank" rel="noopener">
        {{
          place.name
            ? $gettext('Weather forecast at %{place}', { place: place.name })
            : $gettext('Weather forecast on the track')
        }}
      </a>
      <span class="prep-muted">meteoblue</span>
    </div>
    <div class="prep-row">
      <icon-yeti />
      <router-link :to="{ name: 'conditions' }">{{ $gettext('Avalanche bulletins and snow') }}</router-link>
      <span class="prep-muted">{{ $gettext('in season') }}</span>
    </div>

    <h2 class="prep-heading">{{ $gettext('To check') }}</h2>
    <preparation-items
      v-model="content.checks"
      :editing="editing"
      :can-edit="canEdit"
      :empty-text="$gettext('Nothing in the list yet')"
      :placeholder="$gettext('What to check')"
      @toggle="$emit('toggle', 'checks', $event)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import PreparationItems from './PreparationItems.vue';
import type { OutingPreparationContent, PreparationItem } from './preparation';

import type { ApiData } from '@/js/apis/BaseApi';
import c2c from '@/js/apis/c2c';
import type DocumentService from '@/js/apis/c2c/DocumentService';
import { useGlobalProperties } from '@/js/composables/global-properties';
import { toLonLat } from '@/js/geo/projection';
import { meteoblueUrl } from '@/js/meteoblue';
import type { C2cDocument } from '@/js/vue-plugins/document-utils';

// the last outings shown, and the places whose forecast is linked
const MAX_OUTINGS = 5;
const MAX_PLACES = 3;

const content = defineModel<OutingPreparationContent>({ required: true });
const props = defineProps<{
  editing: boolean;
  canEdit: boolean;
  documents: ReadonlyMap<number, C2cDocument>;
}>();
defineEmits<{ toggle: [list: 'checks', item: PreparationItem] }>();

const { $documentUtils, $language } = useGlobalProperties();

const routeIds = computed(() =>
  content.value.topos
    .filter((topo) => topo.type === 'r')
    .map((topo) => topo.document_id)
    .join(',')
);
const outings = ref<ApiData<{ documents: C2cDocument[]; total: number }> | null>(null);
watch(
  routeIds,
  (r) => {
    outings.value = r
      ? (c2c.outing as DocumentService).getAll({ r, limit: MAX_OUTINGS, pl: $language.current ?? undefined })
      : null;
  },
  { immediate: true }
);

// the waypoints added; without any, the highest point of the tracks
const places = computed(() => {
  const lang = $language.current;
  const waypoints = content.value.topos
    .map((topo) => props.documents.get(topo.document_id))
    .filter((document) => document?.type === 'w' && !!document.geometry?.geom)
    .slice(0, MAX_PLACES)
    .map((document) => ({
      name: $documentUtils.getDocumentTitle(document!),
      url: meteoblueUrl(
        toLonLat(JSON.parse(document!.geometry!.geom as string).coordinates),
        document!.elevation as number | null,
        lang
      ),
    }));
  if (waypoints.length) return waypoints;
  const points = content.value.days.flatMap((day) => day.lines.flat());
  if (!points.length) return [];
  const highest = points.reduce((a, b) => ((b[2] ?? 0) > (a[2] ?? 0) ? b : a));
  return [{ name: '', url: meteoblueUrl(highest, highest[2] ? Math.round(highest[2]) : null, lang) }];
});
</script>

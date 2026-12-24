<template>
  <!-- the routes and the waypoints of a preparation -->
  <div>
    <template v-for="group of groups" :key="group.type">
      <h2 class="prep-heading">{{ group.label }}</h2>
      <p v-if="!group.topos.length" class="prep-muted">{{ group.empty }}</p>
      <div v-for="topo of group.topos" :key="topo.document_id" class="prep-row">
        <div class="prep-topo">
          <!-- the document as in the lists of the site, once it is there; its title when it was added before that -->
          <template v-if="documents.get(topo.document_id)">
            <pretty-route-link v-if="topo.type === 'r'" :route="documents.get(topo.document_id)!" />
            <pretty-waypoint-link v-else :waypoint="documents.get(topo.document_id)!" />
          </template>
          <router-link
            v-else
            :to="{ name: topo.type === 'r' ? 'route' : 'waypoint', params: { id: topo.document_id } }"
          >
            {{ topo.title }}
          </router-link>
        </div>
        <button
          v-if="editing"
          type="button"
          class="button is-small"
          :aria-label="$gettext('Remove %{title}', { title: topo.title })"
          @click="remove(topo)"
        >
          <fa-icon icon="xmark" />
        </button>
      </div>
    </template>

    <template v-if="editing">
      <div class="prep-more">
        <input-document
          :document-type="['route', 'waypoint']"
          :placeholder="$gettext('Add a route or a waypoint')"
          clear-input-on-toggle
          class="prep-search"
          @add="add"
        />
      </div>
      <button
        v-if="available.length"
        type="button"
        class="button is-small prep-more"
        :aria-expanded="showFavourites"
        @click="showFavourites = !showFavourites"
      >
        <fa-icon icon="bookmark" />&nbsp;{{ $gettext('Add from my favourites') }}
      </button>
      <ul v-if="showFavourites" class="prep-favourites">
        <li v-for="favourite of available" :key="favourite.id">
          <button type="button" class="button is-small" @click="addFavourite(favourite)">
            <fa-icon icon="plus" />&nbsp;<span class="is-ellipsed">{{ favourite.title }}</span>
          </button>
        </li>
      </ul>
    </template>
    <button v-else-if="canEdit" type="button" class="button is-small prep-more" @click="$emit('edit')">
      <fa-icon icon="bookmark" />&nbsp;{{ $gettext('Add routes and waypoints') }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';

import type { OutingPreparationContent, PreparationTopo } from './preparation';

import InputDocument from '@/components/generics/inputs/InputDocument.vue';
import { useGlobalProperties } from '@/js/composables/global-properties';
import type { C2cDocument } from '@/js/vue-plugins/document-utils';
import type { Favourite } from '@/pwa/favourites-cache';
import { useFavouritesStore } from '@/stores/favourites';

const content = defineModel<OutingPreparationContent>({ required: true });
const props = defineProps<{
  editing: boolean;
  canEdit: boolean;
  // the routes and the waypoints, by id, once loaded
  documents: ReadonlyMap<number, C2cDocument>;
}>();
const emit = defineEmits<{ edit: []; added: [document: C2cDocument] }>();

const { $gettext, $documentUtils } = useGlobalProperties();
const favourites = useFavouritesStore();
const showFavourites = ref(false);

const groups = computed(() => [
  {
    type: 'r',
    label: $gettext('Routes'),
    empty: $gettext('No route yet'),
    topos: content.value.topos.filter((topo) => topo.type === 'r'),
  },
  {
    type: 'w',
    label: $gettext('Waypoints'),
    empty: $gettext('No waypoint yet'),
    topos: content.value.topos.filter((topo) => topo.type === 'w'),
  },
]);

const has = (id: number) => content.value.topos.some((topo) => topo.document_id === id);
const available = computed(() =>
  favourites.favourites.filter(({ id, type }) => (type === 'route' || type === 'waypoint') && !has(id))
);

watch(
  () => props.editing,
  () => (showFavourites.value = false)
);

function add(document: C2cDocument) {
  const id = document.document_id!;
  if (has(id)) return;
  content.value.topos.push({
    document_id: id,
    type: document.type as PreparationTopo['type'],
    title: $documentUtils.getDocumentTitle(document),
  });
  // the search gave the document: it is not asked again
  emit('added', document);
}

const addFavourite = ({ id, type, title }: Favourite) =>
  content.value.topos.push({ document_id: id, type: type === 'route' ? 'r' : 'w', title });

function remove(topo: PreparationTopo) {
  content.value.topos = content.value.topos.filter((other) => other !== topo);
}
</script>

<style scoped>
.prep-topo {
  flex: 1 1 0;
  min-width: 0;
}

.prep-favourites {
  margin-top: 0.5rem;
}

.prep-favourites .button {
  max-width: 100%;
  margin-bottom: 0.3rem;
}
</style>

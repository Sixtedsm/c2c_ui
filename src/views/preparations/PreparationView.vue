<template>
  <!-- the preparation of an outing: one link, laid out as the page of an outing, with tabs of its own. Read by those its
       owner chose, edited by the owner and the guests -->
  <div class="section preparation-view">
    <html-header :title="content?.title || $gettext('Preparation of an outing')" />

    <template v-if="!preparation || !content">
      <loading-notification v-if="request" :promise="request" />
      <!-- the API says no more than "not found": the link may be private, or changed -->
      <div v-if="request?.error" class="box has-text-centered">
        <p>{{ $gettext('This preparation does not exist, or is not shared with you.') }}</p>
        <router-link
          v-if="!$user.isLogged"
          :to="{ name: 'auth', query: { redirect: $route.fullPath } }"
          class="button is-primary is-small prep-more"
        >
          {{ $gettext('Log in') }}
        </router-link>
      </div>
    </template>

    <template v-else>
      <div v-if="offlineCopy" class="notification is-warning">
        {{ $gettext('Offline: this is the last version read on this device.') }}
      </div>
      <!-- the changes made here are kept until the user chooses -->
      <div v-if="conflict" class="notification is-warning" role="alert">
        <p>{{ $gettext('Somebody else changed this preparation while you were editing it.') }}</p>
        <div class="buttons prep-more">
          <button type="button" class="button is-small" @click="reload">
            {{ $gettext('Show their version, without my changes') }}
          </button>
          <button type="button" class="button is-small" :disabled="saving" @click="saveMine">
            {{ $gettext('Save mine in its place') }}
          </button>
        </div>
      </div>

      <div class="box">
        <div class="preparation-bar">
          <template v-if="editing">
            <button
              type="button"
              class="button is-primary"
              :class="{ 'is-loading': saving }"
              :disabled="!content.title.trim()"
              @click="save"
            >
              {{ $gettext('Save') }}
            </button>
            <button type="button" class="button" :disabled="saving" @click="cancel">{{ $gettext('Cancel') }}</button>
          </template>
          <template v-else>
            <button
              type="button"
              class="preparation-icon"
              :aria-label="$gettext('Share')"
              :title="$gettext('Share')"
              @click="share"
            >
              <fa-icon icon="share-alt" />
            </button>
            <button
              v-if="canEdit"
              type="button"
              class="preparation-icon"
              :aria-label="$gettext('Edit')"
              :title="$gettext('Edit')"
              @click="edit"
            >
              <fa-icon icon="edit" />
            </button>
            <button
              v-if="preparation.role !== 'reader' && !offlineCopy"
              type="button"
              class="preparation-icon"
              :aria-label="removeLabel"
              :title="removeLabel"
              @click="remove"
            >
              <fa-icon :icon="isOwner ? 'trash' : 'sign-out-alt'" />
            </button>
          </template>
        </div>

        <template v-if="editing">
          <label class="label" for="preparation-title">{{ $gettext('title') }}</label>
          <input id="preparation-title" v-model="content.title" class="input" :maxlength="MAX_TITLE" required />
          <div class="preparation-dates">
            <label>
              <span class="label">{{ $gettext('date_start') }}</span>
              <input-date v-model="content.date_start" />
            </label>
            <label>
              <span class="label">{{ $gettext('date_end') }}</span>
              <input-date v-model="content.date_end" :min="content.date_start ?? undefined" />
            </label>
          </div>
          <span class="label">{{ $gettext('activities') }}</span>
          <input-activity v-model="content.activities" />
        </template>
        <template v-else>
          <h1 class="title is-1 preparation-title">{{ content.title }}</h1>
          <p class="preparation-summary">
            <span class="tag is-info is-light">{{ $gettext('Preparation') }}</span>
            <span v-if="content.date_start">{{ dates }}</span>
            <activities v-if="content.activities.length" :activities="content.activities" class="has-text-secondary" />
            <span class="prep-muted">
              <fa-icon :icon="preparation.visibility === 'link' ? 'link' : 'user-lock'" /> {{ audience }}
            </span>
          </p>
        </template>
      </div>

      <div class="columns">
        <div class="column is-4">
          <div v-if="tracks.length || waypoints.length" class="box no-print">
            <div class="preparation-map">
              <lazy-map-view
                :key="mapKey"
                :documents="waypoints"
                :user-tracks="tracks"
                :initial-extent="extent"
                show-center-on-geolocation
              />
            </div>
            <ul>
              <li v-for="{ day, index } of daysWithTrack" :key="index" class="preparation-day">
                <span class="prep-swatch" :style="{ background: dayColor(day, index) }" />
                <span class="is-ellipsed">{{ day.title }}</span>
              </li>
            </ul>
            <div v-if="tracks.length" class="buttons is-centered prep-more">
              <button type="button" class="button is-small is-primary" @click="openOnMap">
                <fa-icon icon="map" />&nbsp;{{ $gettext('Open on the map') }}
              </button>
              <button type="button" class="button is-small" @click="downloadGpx">GPX</button>
            </div>
          </div>
          <div v-if="canTurn" class="box no-print is-hidden-mobile">
            <p class="preparation-back">
              <strong>{{ $gettext('Back from it?') }}</strong> {{ backText }}
            </p>
            <button type="button" class="button is-primary is-fullwidth" @click="outingModal?.show()">
              <fa-icon icon="flag-checkered" />&nbsp;{{ $gettext('Turn into an outing') }}
            </button>
          </div>
        </div>

        <div class="column is-8">
          <div class="box">
            <div class="tabs no-print">
              <ul>
                <li v-for="{ key, label } of tabs" :key="key" :class="{ 'is-active': key === tab }">
                  <a href="#" :aria-current="key === tab || undefined" @click.prevent="showTab(key)">{{ label }}</a>
                </li>
              </ul>
            </div>

            <preparation-days
              v-if="tab === 'days'"
              v-model="content"
              :editing="editing"
              :can-edit="canEdit"
              @edit="edit"
            />
            <preparation-topos
              v-else-if="tab === 'topos'"
              v-model="content"
              :editing="editing"
              :can-edit="canEdit"
              :documents="documents"
              @edit="edit"
              @added="addDocument"
            />
            <preparation-conditions
              v-else-if="tab === 'conditions'"
              v-model="content"
              :editing="editing"
              :can-edit="canEdit"
              :documents="documents"
              @toggle="toggle"
            />
            <preparation-group
              v-else-if="tab === 'group'"
              v-model="content"
              :editing="editing"
              :can-edit="canEdit"
              @toggle="toggle"
            />
            <template v-else>
              <textarea
                v-if="editing"
                v-model="content.notes"
                class="textarea"
                rows="10"
                :maxlength="MAX_NOTES"
                :aria-label="$gettext('Notes')"
              />
              <p v-else-if="content.notes" class="prep-text">{{ content.notes }}</p>
              <p v-else class="prep-muted">{{ $gettext('No note yet') }}</p>
            </template>
          </div>
          <!-- on a phone, at the end of the page: the map comes first -->
          <div v-if="canTurn" class="box no-print is-hidden-tablet">
            <p class="preparation-back">
              <strong>{{ $gettext('Back from it?') }}</strong> {{ backText }}
            </p>
            <button type="button" class="button is-primary is-fullwidth" @click="outingModal?.show()">
              <fa-icon icon="flag-checkered" />&nbsp;{{ $gettext('Turn into an outing') }}
            </button>
          </div>
        </div>
      </div>

      <preparation-share-modal v-if="isOwner" ref="shareModal" :preparation="preparation" @change="onAccessChange" />
      <preparation-outing-modal v-if="canEdit" ref="outingModal" :content="content" />
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue';
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router';

import PreparationConditions from './PreparationConditions.vue';
import PreparationDays from './PreparationDays.vue';
import PreparationGroup from './PreparationGroup.vue';
import PreparationOutingModal from './PreparationOutingModal.vue';
import PreparationShareModal from './PreparationShareModal.vue';
import PreparationTopos from './PreparationTopos.vue';
import {
  cleanPreparation,
  dayColor,
  dayGeometry,
  editableCopy,
  hasTrack,
  MAX_NOTES,
  MAX_TITLE,
  type OutingPreparationContent,
  type PreparationItem,
  trackFromDay,
} from './preparation';

import Activities from '@/components/generics/Activities.vue';
import InputActivity from '@/components/generics/inputs/InputActivity.vue';
import InputDate from '@/components/generics/inputs/InputDate.vue';
import { LazyMapView } from '@/components/map/lazy-map-view';
import type { ApiData } from '@/js/apis/BaseApi';
import c2c from '@/js/apis/c2c';
import type DocumentService from '@/js/apis/c2c/DocumentService';
import type { OutingPreparation } from '@/js/apis/c2c/schemas';
import { isHttpError } from '@/js/apis/http';
import { useGlobalProperties } from '@/js/composables/global-properties';
import { useNoRobots } from '@/js/composables/head';
import { GPX_MIME } from '@/js/geo/formats/gpx';
import { lonLatExtent, newId, tracksToGpx } from '@/js/geo/gps-file';
import { extentFromLonLat } from '@/js/geo/projection';
import { notify } from '@/js/toast';
import utils from '@/js/utils';
import type { C2cDocument } from '@/js/vue-plugins/document-utils';
import { forgetPreparation, keepPreparation, readPreparation } from '@/pwa/preparations-cache';
import { useGpsFilesStore } from '@/stores/gps-files';

// not found by the search engines, even when anyone with the link can read it
useNoRobots();

const { $gettext, $ngettext, $documentUtils, $user } = useGlobalProperties();
const route = useRoute();
const router = useRouter();
const gpsFiles = useGpsFilesStore();

const request = ref<ApiData<OutingPreparation> | null>(null);
// as the API gave it last
const preparation = shallowRef<OutingPreparation | null>(null);
// what the page shows, and edits
const content = ref<OutingPreparationContent | null>(null);
const offlineCopy = ref(false);
const editing = ref(false);
const saving = ref(false);
const conflict = ref(false);
const mapKey = ref(0);

const shareModal = useTemplateRef<InstanceType<typeof PreparationShareModal>>('shareModal');
const outingModal = useTemplateRef<InstanceType<typeof PreparationOutingModal>>('outingModal');

const isOwner = computed(() => preparation.value?.role === 'owner');
const canEdit = computed(() => !!preparation.value && preparation.value.role !== 'reader' && !offlineCopy.value);
const canTurn = computed(() => canEdit.value && !editing.value);

/** Shows what the API gave, and keeps it for the next time without a network */
function accept(data: OutingPreparation) {
  preparation.value = data;
  content.value = editableCopy(data.content);
  conflict.value = false;
  offlineCopy.value = false;
  if ($user.id && data.role !== 'reader') void keepPreparation($user.id, data).catch(() => {});
}

const isStatus = (error: unknown, status: number) => isHttpError(error) && error.response?.status === status;

async function load(token: string) {
  const asked = c2c.outingPreparations.get(token);
  request.value = asked;
  try {
    const { data } = await asked;
    // another preparation was opened meanwhile
    if (token !== route.params.token) return;
    accept(data);
    editing.value = canEdit.value && route.query.edit !== undefined;
  } catch (error) {
    if (token !== route.params.token || (isHttpError(error) && error.response) || !$user.id) return;
    // no answer at all: no network
    const kept = await readPreparation($user.id, token).catch(() => undefined);
    if (!kept || token !== route.params.token) return;
    preparation.value = kept;
    content.value = editableCopy(kept.content);
    offlineCopy.value = true;
  }
}

watch(
  () => route.params.token as string | undefined,
  (token) => {
    // the page left, or the link renewed: the preparation is already there
    if (!token || token === preparation.value?.token) return;
    preparation.value = null;
    content.value = null;
    editing.value = false;
    void load(token);
  },
  { immediate: true }
);

// --- its changes ---

const failed = () => notify($gettext('The change could not be saved'), 'is-warning');

async function send(changed: OutingPreparationContent, version = preparation.value!.version) {
  saving.value = true;
  try {
    const { data } = await c2c.outingPreparations.update(preparation.value!.token, version, changed);
    accept(data);
    return true;
  } finally {
    saving.value = false;
  }
}

function edit() {
  editing.value = true;
}

function endEdit() {
  editing.value = false;
  // a new preparation opens in edition (PreparationsView.vue)
  if (route.query.edit !== undefined) void router.replace({ query: { ...route.query, edit: undefined } });
}

const modified = computed(
  () =>
    editing.value &&
    !!content.value &&
    JSON.stringify(cleanPreparation(editableCopy(content.value))) !== JSON.stringify(preparation.value!.content)
);

async function save() {
  try {
    await send(cleanPreparation(content.value!));
    endEdit();
    mapKey.value++;
  } catch (error) {
    if (isStatus(error, 409)) conflict.value = true;
    else failed();
  }
}

const mayLose = () =>
  !modified.value || window.confirm($gettext('Do you really want to leave? you have unsaved changes!'));

function cancel() {
  if (!mayLose()) return;
  content.value = editableCopy(preparation.value!.content);
  conflict.value = false;
  endEdit();
}

async function reload() {
  try {
    accept((await c2c.outingPreparations.get(preparation.value!.token)).data);
    endEdit();
  } catch {
    failed();
  }
}

// over the version of the other one: the user chose it
async function saveMine() {
  try {
    const { data } = await c2c.outingPreparations.get(preparation.value!.token);
    await send(cleanPreparation(content.value!), data.version);
    endEdit();
  } catch (error) {
    if (!isStatus(error, 409)) failed();
  }
}

/** An item ticked, out of the edition: saved at once, on the last version when somebody else changed it meanwhile */
async function toggle(list: 'checks' | 'gear', item: PreparationItem) {
  const done = !item.done;
  const tick = (changed: OutingPreparationContent) => {
    const same = changed[list].find((other) => other.text === item.text && other.who === item.who);
    if (same) same.done = done;
    return changed;
  };
  tick(content.value!);
  try {
    await send(editableCopy(content.value!)).catch(async (error) => {
      if (!isStatus(error, 409)) throw error;
      const { data } = await c2c.outingPreparations.get(preparation.value!.token);
      await send(tick(editableCopy(data.content)), data.version);
    });
  } catch {
    content.value = editableCopy(preparation.value!.content);
    failed();
  }
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (modified.value) event.preventDefault();
}
onMounted(() => window.addEventListener('beforeunload', beforeUnload));
onBeforeUnmount(() => window.removeEventListener('beforeunload', beforeUnload));
onBeforeRouteLeave(() => mayLose());
// another preparation; not a tab of this one
onBeforeRouteUpdate((to, from) => to.params.token === from.params.token || mayLose());

// --- who it is shared with ---

const audience = computed(() => {
  const { role, visibility, members, owner } = preparation.value!;
  if (role === 'reader') return $gettext('Read only');
  if (visibility === 'link') return $gettext('Anyone with the link can read it');
  if (role === 'member') {
    return $gettext('Shared with you by %{name}', { name: owner?.name || owner?.forum_username || '' });
  }
  if (visibility === 'private' || !members.length) return $gettext('Only you can see it');
  return $ngettext('You and %{n} guest can see it', 'You and %{n} guests can see it', members.length);
});

async function share() {
  if (isOwner.value) {
    shareModal.value?.show();
    return;
  }
  try {
    await navigator.clipboard.writeText(
      new URL(router.resolve({ name: 'preparation', params: { token: route.params.token } }).href, location.href).href
    );
    notify($gettext('Link copied'), 'is-success');
  } catch {
    notify($gettext('The link could not be copied'), 'is-warning');
  }
}

function onAccessChange(data: OutingPreparation) {
  const former = preparation.value!.token;
  // its content may have changed meanwhile, but not what is being ticked here
  accept(data);
  if (data.token === former) return;
  if ($user.id) void forgetPreparation($user.id, former).catch(() => {});
  void router.replace({ params: { token: data.token }, query: route.query });
}

const removeLabel = computed(() =>
  isOwner.value ? $gettext('Delete this preparation') : $gettext('Leave this preparation')
);

async function remove() {
  const question = isOwner.value
    ? $gettext('Delete this preparation for you and your guests? This cannot be undone.')
    : $gettext('Leave this preparation? You will need a new invitation to edit it again.');
  if (!window.confirm(question)) return;
  const { token } = preparation.value!;
  try {
    await c2c.outingPreparations.remove(token);
  } catch {
    failed();
    return;
  }
  if ($user.id) void forgetPreparation($user.id, token).catch(() => {});
  void router.push({ name: 'preparations' });
}

// --- its tabs ---

const tabs = [
  { key: 'days', label: $gettext('Itinerary') },
  { key: 'topos', label: $gettext('Topos') },
  { key: 'conditions', label: $gettext('Conditions') },
  { key: 'group', label: $gettext('Group and gear') },
  { key: 'notes', label: $gettext('Notes') },
];
const tab = computed(() => tabs.find(({ key }) => key === route.query.tab)?.key ?? 'days');
const showTab = (key: string) => router.replace({ query: { ...route.query, tab: key } });

const dates = computed(() =>
  $documentUtils.getOutingDatesLocalized({
    date_start: content.value!.date_start,
    date_end: content.value!.date_end,
  } as C2cDocument)
);
const backText = computed(() =>
  $gettext('The outing takes the itinerary, the routes and the dates. You complete it before publishing.')
);

// --- its routes and waypoints: their full documents, asked once each ---

const documents = shallowRef(new Map<number, C2cDocument>());
const asked = new Set<number>();

function addDocument(document: C2cDocument) {
  asked.add(document.document_id!);
  documents.value.set(document.document_id!, document);
  // the map and the lists read it again: the map itself is the same
  documents.value = new Map(documents.value);
}

watch(
  () => content.value?.topos.map((topo) => topo.document_id).join(),
  () => {
    for (const { document_id: id, type } of content.value?.topos ?? []) {
      if (asked.has(id)) continue;
      asked.add(id);
      const service = (type === 'r' ? c2c.route : c2c.waypoint) as DocumentService;
      service.get(id).then(
        // merged into another one: the link of its title leads there
        ({ data }) => data.document_id && addDocument(data as C2cDocument),
        () => asked.delete(id)
      );
    }
  }
);

const waypoints = computed(() =>
  (content.value?.topos ?? [])
    .map((topo) => documents.value.get(topo.document_id))
    .filter((document): document is C2cDocument => document?.type === 'w')
);

// --- its tracks ---

const daysWithTrack = computed(() =>
  (content.value?.days ?? []).map((day, index) => ({ day, index })).filter(({ day }) => hasTrack(day))
);
const tracks = computed(() =>
  daysWithTrack.value.map(({ day, index }) => ({
    id: String(index),
    color: dayColor(day, index),
    geometry: dayGeometry(day),
  }))
);
const extent = computed(() => {
  const lonLat = lonLatExtent(tracks.value);
  return lonLat && extentFromLonLat(lonLat);
});
const gpsTracks = () => daysWithTrack.value.map(({ day, index }) => trackFromDay(day, index));

const fileName = () => content.value!.title.replace(/[\\/:*?"<>|]+/g, ' ').trim();
const downloadGpx = () => utils.download(tracksToGpx(gpsTracks()), `${fileName()}.gpx`, GPX_MIME);

/** The map of the site, with the tracks among "My tracks": what is around, and the tools to draw */
async function openOnMap() {
  const source = `p${preparation.value!.token}`;
  await gpsFiles.load();
  // those of the last time, replaced
  gpsFiles.files.filter((file) => file.source === source).forEach((file) => gpsFiles.remove(file.id));
  const { title } = content.value!;
  gpsFiles.add({
    id: newId(),
    name: title,
    tracks: gpsTracks(),
    waypoints: [],
    visible: true,
    added: Date.now(),
    source,
  });
  void router.push({ name: 'waypoints-map', query: { bbox: extent.value!.map(Math.round).join(',') } });
}
</script>

<style src="./preparation.css"></style>

<style scoped>
.preparation-bar {
  float: right;
  display: flex;
  gap: 0.5rem;
  margin: 0 0 0.5rem 0.75rem;
}

.preparation-icon {
  min-width: 2rem;
  padding: 0;
  border: 0;
  background: none;
  font-size: 1.3rem;
  color: var(--c2c-text);
  cursor: pointer;
}

.preparation-title {
  margin-bottom: 0.5rem;
  overflow-wrap: anywhere;
}

.preparation-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 0.9rem;
}

.preparation-dates {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin: 0.75rem 0;
}

.preparation-map {
  height: 300px;
  margin-bottom: 0.75rem;
}

.preparation-day {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.35rem;
  font-size: 0.875rem;
}

.preparation-back {
  margin-bottom: 0.75rem;
}
</style>

<template>
  <!-- who can read a preparation, and who can edit it: for its owner, each change applied at once -->
  <modal-card ref="modal">
    <template #title>{{ $gettext('Share the preparation') }}</template>
    <label
      v-for="choice of choices"
      :key="choice.value"
      class="share-choice"
      :class="{ 'is-chosen': isChosen(choice) }"
    >
      <input
        type="radio"
        name="preparation-visibility"
        :value="choice.value"
        :checked="isChosen(choice)"
        :disabled="saving"
        @change="setAccess(choice.value)"
      />
      <span>
        <strong>{{ choice.label }}</strong>
        <span class="prep-muted is-block">{{ choice.help }}</span>
      </span>
    </label>

    <h2 class="prep-heading">{{ $gettext('Link', 'preparation') }}</h2>
    <div class="prep-fields">
      <input
        class="input is-main"
        readonly
        :value="url"
        :aria-label="$gettext('Link', 'preparation')"
        @focus="selectAll"
      />
      <button type="button" class="button is-primary" @click="copy">{{ $gettext('Copy') }}</button>
    </div>
    <p class="prep-muted">
      {{ $gettext('One link, always the same.') }}
      <button type="button" class="share-renew" :disabled="saving" @click="renew">
        {{ $gettext('Change the link') }}
      </button>
    </p>

    <h2 class="prep-heading">{{ $gettext('Can edit') }}</h2>
    <div v-if="preparation.owner" class="prep-row">
      <fa-icon icon="user" />
      <strong>{{ userName(preparation.owner) }}</strong>
      <span class="prep-muted">{{ $gettext('owner') }}</span>
    </div>
    <div v-for="member of preparation.members" :key="member.user_id" class="prep-row">
      <fa-icon icon="user" />
      <strong>{{ userName(member) }}</strong>
      <button
        type="button"
        class="button is-small share-remove"
        :disabled="saving"
        :aria-label="$gettext('Remove %{name}', { name: userName(member) })"
        @click="removeMember(member.user_id)"
      >
        <fa-icon icon="xmark" />
      </button>
    </div>
    <div class="prep-more">
      <input-document
        document-type="profile"
        :placeholder="$gettext('Invite someone who has an account')"
        clear-input-on-toggle
        class="prep-search"
        @add="addMember"
      />
    </div>
  </modal-card>
</template>

<script setup lang="ts">
import { computed, ref, useTemplateRef } from 'vue';
import { useRouter } from 'vue-router';

import InputDocument from '@/components/generics/inputs/InputDocument.vue';
import ModalCard from '@/components/generics/modals/ModalCard.vue';
import type { ApiData } from '@/js/apis/BaseApi';
import c2c from '@/js/apis/c2c';
import type { OutingPreparation } from '@/js/apis/c2c/schemas';
import { useGlobalProperties } from '@/js/composables/global-properties';
import { notify } from '@/js/toast';
import type { C2cDocument } from '@/js/vue-plugins/document-utils';

type Visibility = OutingPreparation['visibility'];

const props = defineProps<{ preparation: OutingPreparation }>();
const emit = defineEmits<{ change: [preparation: OutingPreparation] }>();

const { $gettext } = useGlobalProperties();
const router = useRouter();
const modal = useTemplateRef<InstanceType<typeof ModalCard>>('modal');
const saving = ref(false);

const choices: { value: Visibility; label: string; help: string }[] = [
  { value: 'private', label: $gettext('Only me'), help: $gettext('The link works for you only.') },
  {
    value: 'members',
    label: $gettext('Me and my guests'),
    help: $gettext('They have to be signed in, and invited below.'),
  },
  {
    value: 'link',
    label: $gettext('Anyone with the link'),
    help: $gettext('Read only, without an account. Not in the search of the site, nor in the search engines.'),
  },
];
const isChosen = (choice: { value: Visibility }) => choice.value === props.preparation.visibility;

const url = computed(
  () =>
    new URL(router.resolve({ name: 'preparation', params: { token: props.preparation.token } }).href, location.href)
      .href
);
const userName = (user: { name: string | null; forum_username: string }) => user.name || user.forum_username;
const memberIds = () => props.preparation.members.map((member) => member.user_id);

async function apply(request: ApiData<OutingPreparation>) {
  saving.value = true;
  try {
    emit('change', (await request).data);
    return true;
  } catch {
    notify($gettext('The change could not be saved'), 'is-warning');
    return false;
  } finally {
    saving.value = false;
  }
}

const setAccess = (visibility: Visibility, members = memberIds()) =>
  apply(c2c.outingPreparations.setAccess(props.preparation.token, visibility, members));

function addMember(profile: C2cDocument) {
  const id = profile.document_id!;
  if (id === props.preparation.owner?.user_id || memberIds().includes(id)) return;
  // someone invited has to be able to read it
  const { visibility } = props.preparation;
  void setAccess(visibility === 'private' ? 'members' : visibility, [...memberIds(), id]);
}

const removeMember = (id: number) =>
  setAccess(
    props.preparation.visibility,
    memberIds().filter((other) => other !== id)
  );

async function renew() {
  if (!window.confirm($gettext('Those who have the current link will no longer be able to use it. Change it?'))) return;
  if (await apply(c2c.outingPreparations.renewLink(props.preparation.token))) {
    notify($gettext('The link is changed'), 'is-success');
  }
}

const selectAll = (event: Event) => (event.target as HTMLInputElement).select();

async function copy() {
  try {
    await navigator.clipboard.writeText(url.value);
    notify($gettext('Link copied'), 'is-success');
  } catch {
    notify($gettext('The link could not be copied'), 'is-warning');
  }
}

defineExpose({ show: () => modal.value?.show() });
</script>

<style scoped>
.share-choice {
  display: flex;
  align-items: baseline;
  gap: 0.7rem;
  padding: 0.6rem 0.75rem;
  margin-bottom: 0.5rem;
  border: 1px solid var(--app-border);
  border-radius: var(--c2c-radius);
  cursor: pointer;
}

.share-choice.is-chosen {
  border-color: var(--c2c-primary);
}

.share-renew {
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  color: var(--c2c-link-text);
  cursor: pointer;
  text-decoration: underline;
}

.share-remove {
  margin-left: auto;
}
</style>

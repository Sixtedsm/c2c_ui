// The list of the preparations, and the tracks of the map added to one of them
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import PreparationsView from './PreparationsView.vue';
import { emptyPreparation } from './preparation';

import { fakeGettext, fakeNgettext } from '@/js/gettext-test-utils';

const api = vi.hoisted(() => ({ list: vi.fn(), get: vi.fn(), create: vi.fn(), update: vi.fn() }));
vi.mock('@/js/apis/c2c', () => ({ default: { outingPreparations: api } }));

const nav = vi.hoisted(() => ({ query: {} as Record<string, string>, push: vi.fn() }));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => ({ query: nav.query }),
  useRouter: () => ({ push: nav.push }),
}));

const track = (id: string, name: string) => ({
  id,
  name,
  geometry: {
    type: 'LineString',
    coordinates: [
      [6, 45, 1000, 0],
      [6.1, 45, 1100, 0],
    ],
  },
});
vi.mock('@/stores/gps-files', () => ({
  useGpsFilesStore: () => ({
    files: [{ tracks: [track('t1', 'The lakes'), track('t2', 'The summit')] }],
    load: () => Promise.resolve(),
  }),
}));

const listed = {
  token: 'abc',
  role: 'member',
  visibility: 'members',
  updated_at: '2026-12-24T10:00:00Z',
  title: 'Week-end',
  date_start: '2027-06-12',
  date_end: null,
  activities: [],
};

async function mountPage(query = {}) {
  nav.query = query;
  const wrapper = mount(PreparationsView, {
    global: {
      stubs: { RouterLink: RouterLinkStub, HtmlHeader: true, FaIcon: true, LoadingNotification: true },
      config: {
        globalProperties: {
          $gettext: fakeGettext,
          $ngettext: fakeNgettext,
          $documentUtils: { getOutingDatesLocalized: () => '12 June 2027' },
        } as never,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockReturnValue(reactive({ data: { preparations: [listed] } }));
  api.create.mockResolvedValue({ data: { token: 'new' } });
  api.update.mockResolvedValue({ data: { token: 'abc' } });
});

describe('the list of the preparations', () => {
  it('links those of the user, and those they were invited to', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('li').text()).toContain('Week-end');
    expect(wrapper.find('li').text()).toContain('Invited');
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toEqual({
      name: 'preparation',
      params: { token: 'abc' },
    });
  });

  it('starts a new one, opened in edition', async () => {
    const wrapper = await mountPage();
    await wrapper.find('input').setValue('Belledonne');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(api.create).toHaveBeenCalledWith(emptyPreparation('Belledonne'));
    expect(nav.push).toHaveBeenCalledWith({ name: 'preparation', params: { token: 'new' }, query: { edit: '' } });
  });
});

describe('the tracks of the map', () => {
  it('start a preparation, one day each', async () => {
    const wrapper = await mountPage({ tracks: 't1,t2,gone' });
    expect(wrapper.find('input').element.value).toBe('The lakes');
    await wrapper.find('form').trigger('submit');
    await flushPromises();
    expect(api.create.mock.calls[0][0].days.map((day: { title: string }) => day.title)).toEqual([
      'Day 1: The lakes',
      'Day 2: The summit',
    ]);
  });

  it('are added after the days of the one chosen', async () => {
    const content = {
      ...emptyPreparation('Week-end'),
      days: [{ title: 'Friday', color: null, lines: [], steps: [] }],
    };
    api.get.mockResolvedValue({ data: { version: 5, content } });
    const wrapper = await mountPage({ tracks: 't2' });
    await wrapper.find('li button').trigger('click');
    await flushPromises();
    const [token, version, sent] = api.update.mock.calls[0];
    expect([token, version]).toEqual(['abc', 5]);
    expect(sent.days.map((day: { title: string }) => day.title)).toEqual(['Friday', 'Day 2: The summit']);
    expect(nav.push).toHaveBeenCalled();
  });
});

// The page of a preparation: who can edit it, its changes, those made by somebody else meanwhile, without a network
import { flushPromises, mount, RouterLinkStub } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { reactive } from 'vue';

import PreparationView from './PreparationView.vue';
import { emptyPreparation, type OutingPreparationContent } from './preparation';

import type { OutingPreparation } from '@/js/apis/c2c/schemas';
import { HttpError } from '@/js/apis/http';
import { fakeGettext, fakeNgettext } from '@/js/gettext-test-utils';

const api = vi.hoisted(() => ({
  get: vi.fn(),
  update: vi.fn(),
  setAccess: vi.fn(),
  renewLink: vi.fn(),
  remove: vi.fn(),
}));
const outings = vi.hoisted(() => vi.fn());
const documents = vi.hoisted(() => ({ route: vi.fn(), waypoint: vi.fn() }));
vi.mock('@/js/apis/c2c', () => ({
  default: {
    outingPreparations: api,
    outing: { getAll: outings },
    route: { get: documents.route },
    waypoint: { get: documents.waypoint },
  },
}));

vi.mock('@/stores/favourites', () => ({ useFavouritesStore: () => ({ favourites: [] }) }));

const cache = vi.hoisted(() => ({
  keepPreparation: vi.fn(() => Promise.resolve()),
  readPreparation: vi.fn(),
  forgetPreparation: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/pwa/preparations-cache', () => cache);

const nav = vi.hoisted(() => ({ route: null as never as Record<string, never>, replace: vi.fn(), push: vi.fn() }));
vi.mock('vue-router', async (original) => ({
  ...(await original<typeof import('vue-router')>()),
  useRoute: () => nav.route,
  useRouter: () => ({
    replace: nav.replace,
    push: nav.push,
    resolve: (to: { params?: { token?: string }; query?: Record<string, string> } | string) =>
      typeof to === 'string'
        ? { href: to, fullPath: to }
        : {
            href: `/preparations/${to.params?.token}`,
            fullPath: `/outings/add/en?${new URLSearchParams(to.query)}`,
          },
  }),
  onBeforeRouteLeave: vi.fn(),
  onBeforeRouteUpdate: vi.fn(),
}));

const line = [
  [
    [6, 45, 1000],
    [6.01, 45, 1200],
  ],
];
const content = (changes: Partial<OutingPreparationContent> = {}): OutingPreparationContent => ({
  ...emptyPreparation('Croix de Belledonne'),
  days: [
    {
      title: 'Day 1: the lakes',
      color: '#e6194b',
      lines: line,
      steps: [{ time: '07:30', name: 'Freydière', elevation: 1372 }],
    },
  ],
  checks: [
    { text: 'Snow at the col', done: false, who: '' },
    { text: 'Hut open', done: true, who: 'Alex' },
  ],
  ...changes,
});
const preparation = (changes: Partial<OutingPreparation> = {}): OutingPreparation => ({
  token: 'abc',
  role: 'owner',
  visibility: 'private',
  version: 3,
  created_at: '2026-12-24T10:00:00Z',
  updated_at: '2026-12-24T10:00:00Z',
  owner: { user_id: 7, name: 'Lou', forum_username: 'lou' },
  members: [],
  content: content(),
  ...changes,
});
const httpError = (status?: number) =>
  new HttpError('failed', 'ERR', {} as never, status ? ({ status } as never) : undefined);

// the answer of the API: what was sent, one version later
const saved = (version: number, sent: OutingPreparationContent) =>
  Promise.resolve({ data: preparation({ version: version + 1, content: sent }) });

async function mountPage({ tab = 'days', isLogged = true, query = {} } = {}) {
  nav.route = reactive({
    params: { token: 'abc' },
    query: { tab, ...query },
    path: '/preparations/abc',
    fullPath: '/preparations/abc',
  }) as never;
  const wrapper = mount(PreparationView, {
    global: {
      stubs: {
        RouterLink: RouterLinkStub,
        HtmlHeader: true,
        FaIcon: true,
        IconActivity: true,
        IconYeti: true,
        LazyMapView: true,
        InputDocument: true,
        LoadingNotification: true,
        PrettyOutingLink: true,
        PrettyRouteLink: true,
        PrettyWaypointLink: true,
      },
      mocks: { $route: nav.route },
      config: {
        globalProperties: {
          $gettext: fakeGettext,
          $ngettext: fakeNgettext,
          $language: { current: 'en' },
          $user: { id: isLogged ? 7 : null, isLogged },
          $documentUtils: {
            getOutingDatesLocalized: () => '12 – 13 June 2027',
            getDocumentTitle: (document: { title: string }) => document.title,
          },
        } as never,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

type Page = Awaited<ReturnType<typeof mountPage>>;
const button = (wrapper: Page, name: string) =>
  wrapper.findAll('button').find((item) => item.text() === name || item.attributes('aria-label') === name);
const sent = () => api.update.mock.calls.at(-1)![2] as OutingPreparationContent;

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  api.get.mockResolvedValue({ data: preparation() });
  api.update.mockImplementation((_, version, changed) => saved(version, changed));
  outings.mockReturnValue({ data: { documents: [], total: 0 } });
  documents.route.mockReturnValue(new Promise(() => {}));
  documents.waypoint.mockReturnValue(new Promise(() => {}));
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('the page of a preparation', () => {
  it('shows its days, with their figures and their timetable', async () => {
    const wrapper = await mountPage();
    expect(wrapper.find('h1').text()).toBe('Croix de Belledonne');
    expect(wrapper.find('.prep-day').text()).toContain('Day 1: the lakes');
    expect(wrapper.find('.prep-day').text()).toContain('790 m');
    expect(wrapper.find('tr').text()).toContain('07:30');
    expect(wrapper.text()).toContain('Only you can see it');
    expect(wrapper.findComponent({ name: 'LazyMapView' }).attributes('user-tracks')).toBeDefined();
  });

  it('is edited, saved without the rows left empty, then shown again', async () => {
    const wrapper = await mountPage();
    await button(wrapper, 'Edit')!.trigger('click');
    await wrapper.find('#preparation-title').setValue('Week-end');
    await button(wrapper, 'Add a place to the timetable')!.trigger('click');
    await button(wrapper, 'Save')!.trigger('click');
    await flushPromises();

    expect(api.update).toHaveBeenCalledWith('abc', 3, expect.objectContaining({ title: 'Week-end' }));
    expect(sent().days[0].steps).toHaveLength(1);
    // the track as it was
    expect(sent().days[0].lines).toEqual(line);
    expect(wrapper.find('h1').text()).toBe('Week-end');
    expect(cache.keepPreparation).toHaveBeenLastCalledWith(7, expect.objectContaining({ version: 4 }));
  });

  it('forgets the changes canceled', async () => {
    const wrapper = await mountPage();
    await button(wrapper, 'Edit')!.trigger('click');
    await wrapper.find('#preparation-title').setValue('Week-end');
    await button(wrapper, 'Cancel')!.trigger('click');
    expect(window.confirm).toHaveBeenCalled();
    expect(wrapper.find('h1').text()).toBe('Croix de Belledonne');
    expect(api.update).not.toHaveBeenCalled();
  });

  it('keeps the changes when somebody else saved another version, until the user chooses', async () => {
    const wrapper = await mountPage();
    await button(wrapper, 'Edit')!.trigger('click');
    await wrapper.find('#preparation-title').setValue('Mine');
    api.update.mockRejectedValueOnce(httpError(409));
    await button(wrapper, 'Save')!.trigger('click');
    await flushPromises();
    expect(wrapper.find('[role=alert]').exists()).toBe(true);
    expect((wrapper.find('#preparation-title').element as HTMLInputElement).value).toBe('Mine');

    api.get.mockResolvedValue({ data: preparation({ version: 9, content: content({ title: 'Theirs' }) }) });
    await button(wrapper, 'Save mine in its place')!.trigger('click');
    await flushPromises();
    expect(api.update).toHaveBeenLastCalledWith('abc', 9, expect.objectContaining({ title: 'Mine' }));
    expect(wrapper.find('[role=alert]').exists()).toBe(false);
  });

  it('is read only for who has its link: no edition, no box to tick', async () => {
    api.get.mockResolvedValue({ data: preparation({ role: 'reader', visibility: 'link', owner: null }) });
    const wrapper = await mountPage({ tab: 'conditions', isLogged: false });
    expect(button(wrapper, 'Edit')).toBeUndefined();
    expect(button(wrapper, 'Turn into an outing')).toBeUndefined();
    expect(wrapper.findAll('input[type=checkbox]').every((box) => 'disabled' in box.attributes())).toBe(true);
    expect(cache.keepPreparation).not.toHaveBeenCalled();
  });

  it('says it is not shared, and offers to sign in', async () => {
    api.get.mockReturnValue(
      reactive({ error: httpError(404), then: (_: never, no: (e: unknown) => void) => no(httpError(404)) })
    );
    const wrapper = await mountPage({ isLogged: false });
    expect(wrapper.text()).toContain('not shared with you');
    expect(wrapper.findComponent(RouterLinkStub).props('to')).toMatchObject({ name: 'auth' });
  });

  it('opens without a network, as last read on this device, without its edition', async () => {
    api.get.mockRejectedValue(httpError());
    cache.readPreparation.mockResolvedValue(preparation());
    const wrapper = await mountPage();
    expect(cache.readPreparation).toHaveBeenCalledWith(7, 'abc');
    expect(wrapper.text()).toContain('Offline');
    expect(wrapper.find('h1').text()).toBe('Croix de Belledonne');
    expect(button(wrapper, 'Edit')).toBeUndefined();
  });
});

describe('the lists of a preparation', () => {
  it('saves a box as soon as it is ticked', async () => {
    const wrapper = await mountPage({ tab: 'conditions' });
    await wrapper.find('input[type=checkbox]').trigger('change');
    await flushPromises();
    expect(sent().checks.map(({ done }) => done)).toEqual([true, true]);
  });

  it('ticks it on the version of somebody else, saved meanwhile', async () => {
    const wrapper = await mountPage({ tab: 'conditions' });
    const theirs = content({
      title: 'Theirs',
      checks: [
        { text: 'Call the hut', done: false, who: '' },
        { text: 'Snow at the col', done: false, who: '' },
      ],
    });
    api.get.mockResolvedValue({ data: preparation({ version: 9, content: theirs }) });
    api.update.mockRejectedValueOnce(httpError(409));
    await wrapper.find('input[type=checkbox]').trigger('change');
    await flushPromises();
    expect(api.update).toHaveBeenLastCalledWith('abc', 9, expect.objectContaining({ title: 'Theirs' }));
    expect(sent().checks.map(({ done }) => done)).toEqual([false, true]);
    expect(wrapper.find('h1').text()).toBe('Theirs');
  });

  it('takes the tick back when it could not be saved', async () => {
    const wrapper = await mountPage({ tab: 'conditions' });
    api.update.mockRejectedValueOnce(httpError(500));
    const box = wrapper.find<HTMLInputElement>('input[type=checkbox]');
    box.element.checked = true;
    await box.trigger('change');
    await flushPromises();
    expect(wrapper.find<HTMLInputElement>('input[type=checkbox]').element.checked).toBe(false);
  });
});

describe('the routes and the waypoints of a preparation', () => {
  const topos = [
    { document_id: 1, type: 'r' as const, title: 'By the lakes' },
    { document_id: 2, type: 'w' as const, title: 'La Pra hut' },
  ];

  it('links them by their titles, then as in the lists of the site once they are loaded', async () => {
    api.get.mockResolvedValue({ data: preparation({ content: content({ topos }) }) });
    documents.waypoint.mockResolvedValue({ data: { document_id: 2, type: 'w', title: 'La Pra hut' } });
    const wrapper = await mountPage({ tab: 'topos' });
    expect(wrapper.text()).toContain('By the lakes');
    expect(wrapper.findComponent({ name: 'PrettyWaypointLink' }).exists()).toBe(true);
    expect(documents.route).toHaveBeenCalledTimes(1);
  });

  it('shows the last outings on the routes, and the forecast at the waypoints', async () => {
    api.get.mockResolvedValue({ data: preparation({ content: content({ topos }) }) });
    const geom = JSON.stringify({ type: 'Point', coordinates: [667916.9, 5621521.4] });
    documents.waypoint.mockResolvedValue({
      data: { document_id: 2, type: 'w', title: 'La Pra hut', elevation: 2105, geometry: { geom } },
    });
    const wrapper = await mountPage({ tab: 'conditions' });
    expect(outings).toHaveBeenCalledWith(expect.objectContaining({ r: '1' }));
    const forecast = wrapper.find('a[href*=meteoblue]');
    expect(forecast.text()).toBe('Weather forecast at La Pra hut');
    expect(forecast.attributes('href')).toBe('https://meteoblue.com/en/weather/week/45.0000N6.0000E2105');
  });
});

describe('sharing a preparation', () => {
  const inviteBox = (wrapper: Page) => wrapper.findComponent({ name: 'InputDocument' });

  it('opens it to the guest invited', async () => {
    const wrapper = await mountPage();
    api.setAccess.mockResolvedValue({
      data: preparation({
        visibility: 'members',
        members: [{ user_id: 8, name: 'Camille', forum_username: 'camille' }],
      }),
    });
    inviteBox(wrapper).vm.$emit('add', { document_id: 8 });
    await flushPromises();
    expect(api.setAccess).toHaveBeenCalledWith('abc', 'members', [8]);
    expect(wrapper.text()).toContain('You and 1 guest can see it');
  });

  it('goes to its new link once it is changed', async () => {
    const wrapper = await mountPage();
    api.renewLink.mockResolvedValue({ data: preparation({ token: 'new' }) });
    await button(wrapper, 'Change the link')!.trigger('click');
    await flushPromises();
    expect(nav.replace).toHaveBeenCalledWith(expect.objectContaining({ params: { token: 'new' } }));
    expect(cache.forgetPreparation).toHaveBeenCalledWith(7, 'abc');
  });
});

describe('turning a preparation into an outing', () => {
  it('opens the form filled, with its track', async () => {
    const wrapper = await mountPage();
    await button(wrapper, 'Turn into an outing')!.trigger('click');
    await wrapper
      .findAll('a')
      .find((link) => link.text() === 'Open the form')!
      .trigger('click');
    const path = nav.push.mock.calls[0][0] as string;
    expect(path).toContain('title=Croix+de+Belledonne');
    expect(decodeURIComponent(path.split('#geom=')[1])).toContain('[6.01,45,1200,0]');
  });
});

// The preparations of outings a logged in user opened, as last read, kept in IndexedDB: the page of a preparation opens
// without a network, at the hut. One copy per user of the device, deleted when they sign out (favourites-cache.ts).
import { del, delMany, get, keys, set } from 'idb-keyval';

import type { OutingPreparation } from '@/js/apis/c2c/schemas';

const prefix = (userId: number) => `preparation:${userId}:`;

export const keepPreparation = (userId: number, preparation: OutingPreparation) =>
  // a plain copy: IndexedDB does not take the proxies of Vue
  set(prefix(userId) + preparation.token, JSON.parse(JSON.stringify(preparation)));

export const readPreparation = (userId: number, token: string) => get<OutingPreparation>(prefix(userId) + token);

export const forgetPreparation = (userId: number, token: string) => del(prefix(userId) + token);

export const forgetPreparations = async (userId: number) =>
  delMany((await keys()).filter((key) => String(key).startsWith(prefix(userId))));

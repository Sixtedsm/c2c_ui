// The content of the preparation of an outing (PreparationView.vue), from the tracks added to it to the outing it
// becomes.
import { markRaw } from 'vue';
import type { LocationQueryRaw } from 'vue-router';

import type { OutingPreparationContent } from '@/js/apis/c2c/schemas';
import {
  type GpsLines,
  type GpsTrack,
  mergeTracks,
  newId,
  outingTrackText,
  TRACK_COLORS,
  trackFigures,
  trackLines,
} from '@/js/geo/gps-file';

export type { OutingPreparationContent };
export type PreparationDay = OutingPreparationContent['days'][number];
export type PreparationTopo = OutingPreparationContent['topos'][number];
export type PreparationItem = OutingPreparationContent['checks'][number];
export type PreparationParticipant = OutingPreparationContent['participants'][number];

// the lengths the API takes
export const MAX_TITLE = 200;
export const MAX_LINE = 300;
export const MAX_NOTES = 20_000;
export const MAX_MEETING = 2000;

// the points and the lines a day keeps: a recording of one point per second is far more than its map needs, and all the
// tracks of a preparation have to fit in the size the API takes (1 MB)
const MAX_POINTS = 4000;
const MAX_LINES = 100;

export const emptyPreparation = (title: string): OutingPreparationContent => ({
  title,
  date_start: null,
  date_end: null,
  activities: [],
  days: [],
  topos: [],
  checks: [],
  participants: [],
  meeting: '',
  gear: [],
  notes: '',
});

// a field left empty by the user: '' from its input
const orNull = <T>(value: T | '' | null | undefined) => (value === '' || value === undefined ? null : value);

const byTime = (a: PreparationDay['steps'][number], b: PreparationDay['steps'][number]) =>
  a.time! < b.time! ? -1 : a.time! > b.time! ? 1 : 0;

/** The content as the API takes it, from the fields of the page: without the rows left empty */
export function cleanPreparation(content: OutingPreparationContent): OutingPreparationContent {
  const dateStart = orNull(content.date_start);
  const dateEnd = orNull(content.date_end);
  const items = (list: PreparationItem[]) => list.filter((item) => item.text.trim());
  return {
    ...content,
    title: content.title.trim(),
    date_start: dateStart,
    date_end: dateStart && dateEnd ? (dateEnd < dateStart ? dateStart : dateEnd) : null,
    days: content.days.map((day) => {
      const steps = day.steps
        .filter((step) => step.name.trim() || step.time)
        .map((step) => ({ ...step, time: orNull(step.time), elevation: orNull(step.elevation) }));
      // a timetable, whatever the order its places were added in
      return { ...day, steps: steps.every((step) => step.time) ? steps.sort(byTime) : steps };
    }),
    checks: items(content.checks),
    gear: items(content.gear),
    participants: content.participants.filter((participant) => participant.name.trim()),
  };
}

const round = (value: number, decimals: number) => Math.round(value * 10 ** decimals) / 10 ** decimals;

/** A day made from a track of a GPS file: its line and its elevations, not the times it was recorded at */
export function dayFromTrack(track: Pick<GpsTrack, 'name' | 'geometry'>, index: number): PreparationDay {
  let lines = trackLines(track).filter((line) => line.length > 1);
  if (lines.length > MAX_LINES) lines = [lines.flat()];
  const step = Math.ceil(lines.reduce((total, line) => total + line.length, 0) / MAX_POINTS) || 1;
  return {
    title: track.name.slice(0, MAX_LINE),
    color: TRACK_COLORS[index % TRACK_COLORS.length],
    lines: markRaw(
      lines.map((line) =>
        line
          .filter((_, i) => i % step === 0 || i === line.length - 1)
          // 0: the file has no elevation there
          .map(([lon, lat, elevation]) =>
            elevation ? [round(lon, 6), round(lat, 6), round(elevation, 1)] : [round(lon, 6), round(lat, 6)]
          )
      )
    ),
    steps: [],
  };
}

/** A copy of a content for the page to edit; its tracks, thousands of points, are only replaced: not reactive */
export function editableCopy(content: OutingPreparationContent): OutingPreparationContent {
  const copy: OutingPreparationContent = JSON.parse(JSON.stringify(content));
  for (const day of copy.days) markRaw(day.lines);
  return copy;
}

export const hasTrack = (day: PreparationDay) => day.lines.length > 0;

export const dayColor = (day: PreparationDay, index: number) => day.color ?? TRACK_COLORS[index % TRACK_COLORS.length];

/** The track of a day, as those of the GPS files: [lon, lat, elevation, time], 0 where unknown */
export const dayGeometry = (day: Pick<PreparationDay, 'lines'>): GpsLines => ({
  type: 'MultiLineString',
  coordinates: day.lines.map((line) => line.map(([lon, lat, elevation]) => [lon, lat, elevation ?? 0, 0])),
});

export const trackFromDay = (day: PreparationDay, index: number): GpsTrack => ({
  id: newId(),
  name: day.title || String(index + 1),
  geometry: dayGeometry(day),
  color: dayColor(day, index),
  visible: true,
});

/** The distance (m), the climbs and the descents (m) of a day, or null when it has no track */
export function dayFigures(day: PreparationDay) {
  if (!hasTrack(day)) return null;
  const { distance, heightDiffUp, heightDiffDown } = trackFigures({ geometry: dayGeometry(day) });
  return {
    distance: distance * 1000,
    up: Math.round(heightDiffUp),
    down: Math.round(heightDiffDown),
  };
}

/** The day of the calendar here, YYYY-MM-DD */
export function localDay(date = new Date()): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Whether the outing is over, or ends today: the site takes no outing of the future */
export const isPast = ({ date_start, date_end }: OutingPreparationContent, today = localDay()) =>
  !!date_start && (date_end ?? date_start) <= today;

/**
 * The form of a new outing filled from a preparation (document-edition.ts and prefill-from-query.ts): the query of its
 * url, and the text of its track for the fragment (#geom=), null without a track. The meeting point, the gear, the
 * notes and the things to check stay in the preparation; the names of the participants too, unless asked.
 */
export function outingFromPreparation(
  content: OutingPreparationContent,
  { days = content.days, participants = false }: { days?: PreparationDay[]; participants?: boolean } = {}
): { query: LocationQueryRaw; track: string | null } {
  const query: LocationQueryRaw = { title: content.title };
  const routes = content.topos.filter((topo) => topo.type === 'r').map((topo) => topo.document_id);
  if (routes.length) query.r = routes.join(',');
  if (content.activities.length) query.act = content.activities.join(',');
  if (isPast(content)) {
    query.date_start = content.date_start;
    query.date_end = content.date_end ?? content.date_start;
  }
  const names = content.participants
    .filter((participant) => participant.status !== 'maybe')
    .map((participant) => participant.name);
  if (participants && names.length) query.participants = names.join(', ');

  const tracks = days.filter(hasTrack).map(trackFromDay);
  return { query, track: tracks.length ? outingTrackText(mergeTracks(tracks, content.title)) : null };
}

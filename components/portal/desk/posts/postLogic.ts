// Grouping, day labels and photo prep for the posts tool.
import { dayFromToday, dayKey, postGroupId } from '@/lib/portal/desk/posts';
import { getLang, localeOf, type Lang } from '@/lib/portal/lang';
import type { Post } from '@/lib/portal/types';
import type { Channel } from './captions';

/** One post as the owner thinks of it: a photo + caption going out on one or more channels. */
export interface PostGroup {
  id: string;
  photo?: string;
  caption: string;
  day: string;
  status: Post['status'];
  channels: Channel[];
}

export function groupPosts(posts: Post[]): PostGroup[] {
  const groups = new Map<string, PostGroup>();
  for (const post of posts) {
    const id = postGroupId(post);
    const group = groups.get(id);
    if (group) group.channels.push(post.channel);
    else groups.set(id, { id, photo: post.photo, caption: post.caption, day: post.day, status: post.status, channels: [post.channel] });
  }
  return [...groups.values()];
}

export const postsForGroup = (group: Omit<PostGroup, 'channels'>, channels: Channel[]): Post[] =>
  channels.map((channel) => ({ id: `${group.id}~${channel}`, photo: group.photo, caption: group.caption, channel, day: group.day, status: group.status }));

/** The strip shows two days back (to see what went out) and four ahead (to plan). */
export const stripDays = () => Array.from({ length: 7 }, (_, i) => dayFromToday(i - 2));
export const todayKey = () => dayKey(new Date());

const asDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
export const weekdayShort = (key: string) => asDate(key).toLocaleDateString(localeOf(), { weekday: 'short' });
export const dayNumber = (key: string) => asDate(key).getDate();
/** "today", "tomorrow", or "Friday"; in Spanish "hoy", "mañana", or "el viernes". */
export function dayWord(key: string, lang: Lang = getLang()) {
  const es = lang === 'es';
  if (key === todayKey()) return es ? 'hoy' : 'today';
  if (key === dayFromToday(1)) return es ? 'mañana' : 'tomorrow';
  if (key === dayFromToday(-1)) return es ? 'ayer' : 'yesterday';
  const weekday = asDate(key).toLocaleDateString(localeOf(lang), { weekday: 'long' });
  return es ? `el ${weekday}` : weekday;
}
/** Spanish "de" + dayWord, so "de el viernes" reads "del viernes". */
export const ofDayEs = (key: string) => `de ${dayWord(key, 'es')}`.replace(/^de el /, 'del ');

export const reducedMotion = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Shrinks a camera-roll photo to a small JPEG data URL so it survives a reload in localStorage
 * (an object URL dies with the page). Nothing is uploaded.
 */
export function shrinkPhoto(file: File, maxSide = 640): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read that photo')); };
    img.src = url;
  });
}

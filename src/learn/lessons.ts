/** The course list and every lesson, in the order they appear on the map. */
import { FIRST_BEATS, GROOVES, SKILLS } from './courses/drums';
import { CAMPFIRE, CLASSICS, HOLIDAY } from './courses/songbook';
import { CHORD_LESSONS, MELODIES, SILLY } from './courses/tunes';
import { WORLD_TOUR } from './courses/world';
import type { LearnLesson } from './dsl';

export interface Course { id: string; title: string; emoji: string; color: string; blurb: string }
export const COURSES: Course[] = [
  { id: 'first-beats', title: 'First Beats', emoji: '🚀', color: '#ff4d6d', blurb: 'Never touched a drum? Perfect. Start here.' },
  { id: 'melodies', title: 'Melodies', emoji: '🎵', color: '#4d8dff', blurb: 'Songs you already know, one finger at a time.' },
  { id: 'campfire', title: 'Campfire Songs', emoji: '🏕️', color: '#ff7a59', blurb: 'Songs everybody can sing while you play.' },
  { id: 'silly', title: 'Silly Orchestra', emoji: '🤡', color: '#a3e635', blurb: 'Great music, terrible instruments.' },
  { id: 'world', title: 'World Tour', emoji: '🌍', color: '#ffd23f', blurb: 'Eight famous tunes from eight cities. Then play them live in the Arcade.' },
  { id: 'classics', title: 'Classical Hits', emoji: '🎻', color: '#c084fc', blurb: 'Big tunes by big names, now with pads.' },
  { id: 'holiday', title: 'Holiday Songs', emoji: '⛄', color: '#22d3ee', blurb: 'Sleigh bells included. Start practising in July.' },
  { id: 'chords', title: 'Chords', emoji: '🌈', color: '#ff5cc8', blurb: 'One pad, a whole handful of notes.' },
  { id: 'grooves', title: 'Grooves', emoji: '🕺', color: '#ff9f1c', blurb: 'Six styles every drummer should steal.' },
  { id: 'skills', title: 'Finger Drumming Skills', emoji: '🥷', color: '#3ddc97', blurb: 'Little workouts for fast, even hands.' },
];
export const LESSONS: LearnLesson[] = [...FIRST_BEATS, ...MELODIES, ...CAMPFIRE, ...SILLY, ...WORLD_TOUR, ...CLASSICS, ...HOLIDAY, ...CHORD_LESSONS, ...GROOVES, ...SKILLS];
export const getLesson = (id: string | null): LearnLesson | undefined => LESSONS.find((l) => l.id === id);
export const nextLesson = (id: string): LearnLesson | undefined => LESSONS[LESSONS.findIndex((l) => l.id === id) + 1];

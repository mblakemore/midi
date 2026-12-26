/** The Learn screen: a star map of lessons, and the lesson player. */
import { useState } from 'react';
import { getLesson } from '../../learn/lessons';
import CourseMap from './CourseMap';
import Player from './Player';
import './learn.css';

export default function LearnView() {
  const [id, setId] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const lesson = getLesson(id);
  if (lesson) return <Player key={lesson.id} lesson={lesson} onExit={() => { setLast(lesson.id); setId(null); }} onOpen={setId} />;
  return <CourseMap onOpen={setId} focusId={last} />;
}

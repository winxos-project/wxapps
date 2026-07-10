// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Pure course-progress helpers (testable).

export interface Lesson { id: string; title: string; done: boolean }
export interface Course { id: string; title: string; lessons: Lesson[] }

/** Completion percentage (0–100) of a course. */
export function progress(course: Course): number {
  if (course.lessons.length === 0) return 0;
  const done = course.lessons.filter((l) => l.done).length;
  return Math.round((done / course.lessons.length) * 100);
}

/** Overall progress across courses (mean of per-course progress). */
export function overall(courses: Course[]): number {
  if (courses.length === 0) return 0;
  return Math.round(courses.reduce((s, c) => s + progress(c), 0) / courses.length);
}

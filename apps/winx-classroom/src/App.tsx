// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import { Box, Checkbox, LinearProgress, List, ListItem, ListItemText, Stack, Typography } from "@mui/material";
import { GlassCard, StatusBar, TitleBar } from "@winxos/ui";
import { useState } from "react";
import { type Course, overall, progress } from "./course.ts";

const DEMO: Course[] = [
  { id: "winx", title: "Introducción a WinX OS", lessons: [
    { id: "1", title: "El escritorio Glass", done: true },
    { id: "2", title: "JarWinX y el asistente", done: true },
    { id: "3", title: "La tienda de apps", done: false },
  ] },
  { id: "term", title: "Terminal y scripting", lessons: [
    { id: "1", title: "winx-cmd básico", done: true },
    { id: "2", title: "Tareas con AKI", done: false },
  ] },
];

export function App(): JSX.Element {
  const [courses, setCourses] = useState<Course[]>(DEMO);

  const toggle = (cid: string, lid: string) => {
    setCourses((cs) => cs.map((c) => c.id !== cid ? c : {
      ...c, lessons: c.lessons.map((l) => l.id !== lid ? l : { ...l, done: !l.done }),
    }));
  };

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      <TitleBar title="WinX Classroom" icon="graduation-cap" />
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto", p: 2 }}>
        <Stack spacing={2}>
          {courses.map((c) => (
            <GlassCard key={c.id} elevation="low">
              <Stack spacing={1} sx={{ p: 1 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Typography variant="subtitle1">{c.title}</Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>{progress(c)}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={progress(c)} />
                <List dense disablePadding>
                  {c.lessons.map((l) => (
                    <ListItem key={l.id} disableGutters
                      secondaryAction={<Checkbox edge="end" checked={l.done} onChange={() => toggle(c.id, l.id)} />}>
                      <ListItemText primary={l.title}
                        sx={{ textDecoration: l.done ? "line-through" : "none", opacity: l.done ? 0.6 : 1 }} />
                    </ListItem>
                  ))}
                </List>
              </Stack>
            </GlassCard>
          ))}
        </Stack>
      </Box>
      <StatusBar message={`Progreso global: ${overall(courses)}% · ${courses.length} curso(s)`} />
    </Box>
  );
}

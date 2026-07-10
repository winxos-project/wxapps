// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Curated subset of Font Awesome 7 Free names. Add more as needed; do NOT add "brands".
// Full FA7 catalog is shipped at runtime by the system; this list is for TS autocomplete.

export type IconStyle = "solid" | "regular";

const NAMES = [
  // navigation
  "house", "arrow-left", "arrow-right", "arrow-up", "arrow-down", "chevron-left", "chevron-right",
  "chevron-up", "chevron-down", "bars", "ellipsis", "ellipsis-vertical", "magnifying-glass",
  // actions
  "plus", "minus", "xmark", "check", "pen", "pen-to-square", "trash", "floppy-disk", "copy", "paste",
  "scissors", "rotate", "rotate-left", "rotate-right", "arrows-rotate", "download", "upload",
  "share", "share-nodes", "print", "filter", "sort",
  // window chrome
  "window-maximize", "window-minimize", "window-restore",
  // files & folders
  "file", "file-lines", "file-pdf", "file-image", "file-audio", "file-video", "file-code",
  "file-zipper", "folder", "folder-open", "folder-plus",
  // media
  "play", "pause", "stop", "forward", "backward", "volume-high", "volume-low", "volume-xmark",
  "music", "image", "video", "camera", "microphone", "microphone-slash",
  // ui
  "gear", "wrench", "screwdriver-wrench", "sliders", "toggle-on", "toggle-off", "circle-info",
  "circle-question", "circle-exclamation", "triangle-exclamation", "circle-check", "circle-xmark",
  "bell", "bell-slash", "envelope", "comment", "comments", "note-sticky", "star",
  // system & hardware
  "power-off", "wifi", "ethernet", "battery-full", "battery-half", "battery-empty", "plug",
  "display", "desktop", "laptop", "mobile", "keyboard", "computer-mouse", "headphones",
  // user
  "user", "user-plus", "user-gear", "users", "right-from-bracket", "right-to-bracket",
  "lock", "lock-open", "key", "shield", "shield-halved",
  // ai & misc
  "robot", "brain", "wand-magic-sparkles", "lightbulb", "bolt", "fire", "snowflake",
  "hand-wave", "thumbs-up", "thumbs-down", "heart", "bookmark", "tag", "tags",
  "calendar", "clock", "clock-rotate-left", "globe", "earth-americas", "language",
  "code", "terminal", "database", "cloud", "puzzle-piece",
  // productivity & launcher
  "thumbtack", "thumbtack-slash", "clipboard", "clipboard-list", "clipboard-check", "rocket", "list", "grip",
  "cube", "cubes", "box-archive",
] as const;

export type IconName = (typeof NAMES)[number];

export const ICON_CATALOG: ReadonlySet<IconName> = new Set(NAMES);

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Estilos globales del Design System:
//  - Tratamiento Glass del chrome translúcido (solo cuando el SO lo activa vía
//    el atributo [data-winx-glass="on"], que pone WinxApp). En standalone NO se
//    aplica: la app es opaca y legible.
//  - Reset mínimo y tipografía base coherente con los tokens.

import GlobalStyles from "@mui/material/GlobalStyles";
import { glass, typography } from "./tokens";

export function WinxGlobalStyles() {
  return (
    <GlobalStyles
      styles={{
        ":root": { colorScheme: "light dark" },
        "html, body, #root": { height: "100%" },
        body: {
          margin: 0,
          fontFamily: typography.fontFamily,
          WebkitFontSmoothing: "antialiased",
          MozOsxFontSmoothing: "grayscale",
        },
        code: { fontFamily: typography.fontFamilyMono },
        // Glass: el fondo de la ventana lo pinta el compositor del SO.
        ':root[data-winx-glass="on"] body': { backgroundColor: "transparent" },
        ':root[data-winx-glass="on"] .winx-glass': {
          backdropFilter: `blur(${glass.blur}px) saturate(${glass.saturate}%)`,
          WebkitBackdropFilter: `blur(${glass.blur}px) saturate(${glass.saturate}%)`,
        },
      }}
    />
  );
}

// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// PLANTILLA .wxapp — pantalla de ejemplo que usa SOLO componentes y tokens del
// Design System. Sustituye el contenido por el de tu app. Nota: no hay colores
// ni tamaños hardcodeados; todo viene del tema (claro/oscuro automático).

import {
  AppHeader,
  Box,
  Button,
  EmptyState,
  Icons,
  Panel,
  SectionTitle,
  Stack,
  StatusChip,
  Typography,
} from "@winxos/ui";

export function App() {
  return (
    <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
      <AppHeader
        title="WinX Plantilla"
        icon={<Icons.hub color="primary" />}
        actions={
          <Button size="small" variant="outlined" startIcon={<Icons.add />}>
            Nuevo
          </Button>
        }
      />

      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, md: 3 } }}>
        <SectionTitle
          title="Resumen"
          description="Una sección de ejemplo construida con el Design System."
          action={<StatusChip status="active" label="Conectado" />}
        />

        <Stack spacing={2} sx={{ mb: 3 }}>
          <Panel interactive>
            <Typography variant="subtitle1">Tarjeta de ejemplo</Typography>
            <Typography variant="body2" color="text.secondary">
              Usa <code>Panel</code> como caja base; hereda radio, padding y borde
              consistentes, y se adapta a claro/oscuro automáticamente.
            </Typography>
          </Panel>

          <Panel glass>
            <Typography variant="subtitle1">Panel Glass</Typography>
            <Typography variant="body2" color="text.secondary">
              La translucidez solo se activa dentro de WinX OS (compositor Glass).
              En standalone se ve opaco y legible.
            </Typography>
          </Panel>
        </Stack>

        <EmptyState
          icon={<Icons.search />}
          title="Sin resultados"
          description="Patrón uniforme para listas vacías o búsquedas sin coincidencias."
          action={<Button variant="contained">Acción</Button>}
        />
      </Box>
    </Box>
  );
}

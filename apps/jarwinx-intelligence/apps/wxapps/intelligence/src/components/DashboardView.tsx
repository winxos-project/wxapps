// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

/**
 * `DashboardView` (M2.16) — panel de KPIs de negocio.
 *
 * Muestra los KPIs combinados del `BusinessStore` y el `MetricsRegistry` en una
 * cuadrícula de tarjetas. Consume el hook `useDashboard`. Cumple la aceptación
 * M7 (≥ 5 métricas de negocio visibles).
 */

import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  Button,
  LinearProgress,
  Alert,
} from "@mui/material";
import RefreshIcon from "@mui/icons-material/Refresh";
import { useDashboard, formatKpi } from "../hooks/useDashboard";
import type { UseDashboardDeps } from "../hooks/useDashboard";

export interface DashboardViewProps {
  deps: UseDashboardDeps;
}

export function DashboardView({ deps }: DashboardViewProps): JSX.Element {
  const { data, loading, error, refresh } = useDashboard(deps);

  return (
    <Box role="region" aria-label="Panel de KPIs de negocio" sx={{ p: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
        <Typography variant="h6" sx={{ flex: 1 }}>
          Métricas de negocio
        </Typography>
        <Button
          size="small"
          startIcon={<RefreshIcon />}
          onClick={() => void refresh()}
          disabled={loading}
        >
          Actualizar
        </Button>
      </Box>

      {loading && <LinearProgress aria-label="Cargando métricas" />}
      {error && <Alert severity="error">{error}</Alert>}

      {data && (
        <>
          <Grid container spacing={2}>
            {data.kpis.map((kpi) => (
              <Grid item xs={6} sm={4} md={3} key={kpi.id}>
                <Card variant="outlined">
                  <CardContent>
                    <Typography variant="caption" color="text.secondary">
                      {kpi.label}
                    </Typography>
                    <Typography variant="h5">{formatKpi(kpi)}</Typography>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
          <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: "block" }}>
            Actualizado: {new Date(data.lastComputedAt).toLocaleString("es-ES")}
          </Typography>
        </>
      )}
    </Box>
  );
}

export default DashboardView;

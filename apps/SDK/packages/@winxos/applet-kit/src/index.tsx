// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

// Vistas de alto nivel para apps .wxapp de "lista + acción" (P3/nativización):
// evita reescribir el mismo shell en cada app. Sobre @winxos/ui + MUI.
import type { ReactNode } from "react";
import { useCallback, useEffect, useState } from "react";
import {
  Box, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow,
} from "@mui/material";
import { EmptyState, GlassButton, StatusBar, TitleBar } from "@winxos/ui";

export interface Column<T> { key: string; label: string; render?: (row: T) => ReactNode }
export interface RowAction<T> { label: string; run: (row: T) => void | Promise<unknown>; show?: (row: T) => boolean }

export interface ToolListAppProps<T> {
  title: string;
  icon?: string;
  rowKey: (row: T) => string;
  columns: Column<T>[];
  load: () => Promise<T[]>;
  actions?: RowAction<T>[];
  emptyTitle?: string;
  status?: (rows: T[], available: boolean) => string;
  available?: boolean;
  headerActions?: ReactNode;
}

/** App genérica de tabla: TitleBar + tabla + recarga + StatusBar + EmptyState. */
export function ToolListApp<T>(p: ToolListAppProps<T>): JSX.Element {
  const [rows, setRows] = useState<T[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(async () => {
    setBusy(true);
    try {
      const r = await p.load();
      // Defensivo: el backend puede devolver un no-array (host sin sidecar real);
      // no rompas el render (rows.map) — degrada a lista vacía.
      setRows(Array.isArray(r) ? r : []);
      setError(null);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }, [p]);
  useEffect(() => { void reload(); }, [reload]);

  const act = async (a: RowAction<T>, row: T) => { await a.run(row); await reload(); };

  return (
    <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
      {/* TitleBar solo fija document.title (neutralizada, §9.41) → las acciones de
          cabecera van en una barra VISIBLE del cuerpo, no en la TitleBar. */}
      <TitleBar title={p.title} icon={p.icon} />
      <Stack direction="row" spacing={1} sx={{ px: 2, pt: 2, pb: 1, flexWrap: "wrap", alignItems: "center" }}>
        {p.headerActions}
        <GlassButton onClick={() => void reload()} disabled={busy}>Actualizar</GlassButton>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
        {rows.length === 0 ? (
          <EmptyState icon={p.icon} title={p.emptyTitle ?? "Sin elementos"} />
        ) : (
          <Table size="small" stickyHeader>
            <TableHead>
              <TableRow>
                {p.columns.map((c) => <TableCell key={c.key}>{c.label}</TableCell>)}
                {p.actions && p.actions.length > 0 && <TableCell align="right">Acciones</TableCell>}
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={p.rowKey(row)} hover>
                  {p.columns.map((c) => (
                    <TableCell key={c.key}>
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? "")}
                    </TableCell>
                  ))}
                  {p.actions && p.actions.length > 0 && (
                    <TableCell align="right">
                      {p.actions.filter((a) => !a.show || a.show(row)).map((a) => (
                        <GlassButton key={a.label} onClick={() => void act(a, row)} disabled={busy}>{a.label}</GlassButton>
                      ))}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Box>
      <StatusBar message={error ? `⚠ ${error}` : p.status ? p.status(rows, p.available ?? false) : ""} />
    </Box>
  );
}

/** Chip de estado on/off reutilizable. */
export function StateChip({ on, onLabel = "activo", offLabel = "inactivo" }: { on: boolean; onLabel?: string; offLabel?: string }): JSX.Element {
  return <Chip size="small" color={on ? "success" : "default"} label={on ? onLabel : offLabel} />;
}

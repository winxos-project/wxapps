// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Dialog,
  InputBase,
  List,
  ListItemButton,
  ListItemText,
  Typography,
  Box,
} from "@mui/material";
import { useI18n } from "./i18n.tsx";

export interface Command {
  id: string;
  /** Etiqueta visible (ya traducida por la app). */
  title: string;
  /** Grupo opcional para agrupar visualmente. */
  group?: string;
  /** Atajo mostrado a la derecha (informativo). */
  shortcut?: string;
  run: () => void | Promise<void>;
}

interface CommandPaletteContextValue {
  register: (cmds: Command[]) => () => void;
  open: () => void;
  close: () => void;
}

const CommandPaletteContext = createContext<CommandPaletteContextValue | null>(null);

/** Coincidencia fuzzy en orden: todos los caracteres de la query aparecen en orden. */
function fuzzyMatch(text: string, query: string): boolean {
  if (!query) return true;
  const t = text.toLowerCase();
  const q = query.toLowerCase();
  let i = 0;
  for (const ch of t) {
    if (ch === q[i]) i++;
    if (i === q.length) return true;
  }
  return false;
}

export interface CommandPaletteProviderProps {
  children: ReactNode;
}

export function CommandPaletteProvider({ children }: CommandPaletteProviderProps): JSX.Element {
  const { t } = useI18n();
  const [isOpen, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const registry = useRef<Map<string, Command>>(new Map());
  const [version, setVersion] = useState(0);

  const register = useCallback((cmds: Command[]) => {
    for (const c of cmds) registry.current.set(c.id, c);
    setVersion((v) => v + 1);
    return () => {
      for (const c of cmds) registry.current.delete(c.id);
      setVersion((v) => v + 1);
    };
  }, []);

  const open = useCallback(() => {
    setQuery("");
    setOpen(true);
  }, []);
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "P" || e.key === "p")) {
        e.preventDefault();
        setOpen((prev) => !prev);
        setQuery("");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const commands = useMemo(() => {
    void version;
    return [...registry.current.values()];
  }, [version]);

  const filtered = useMemo(
    () => commands.filter((c) => fuzzyMatch(`${c.group ?? ""} ${c.title}`, query)),
    [commands, query],
  );

  const exec = useCallback(
    (cmd: Command) => {
      setOpen(false);
      void cmd.run();
    },
    [],
  );

  const value = useMemo<CommandPaletteContextValue>(
    () => ({ register, open, close }),
    [register, open, close],
  );

  return (
    <CommandPaletteContext.Provider value={value}>
      {children}
      <Dialog
        open={isOpen}
        onClose={close}
        fullWidth
        maxWidth="sm"
        aria-label={t("palette.title")}
      >
        <Box sx={{ p: 1.5, borderBottom: 1, borderColor: "divider" }}>
          <InputBase
            autoFocus
            fullWidth
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("palette.placeholder")}
            inputProps={{ "aria-label": t("palette.placeholder") }}
            sx={{ fontSize: 16 }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && filtered[0]) exec(filtered[0]);
              if (e.key === "Escape") close();
            }}
          />
        </Box>
        <List dense sx={{ maxHeight: 360, overflowY: "auto" }}>
          {filtered.length === 0 && (
            <Box sx={{ p: 2 }}>
              <Typography variant="body2" color="text.secondary">
                {t("palette.empty")}
              </Typography>
            </Box>
          )}
          {filtered.map((cmd) => (
            <ListItemButton key={cmd.id} onClick={() => exec(cmd)}>
              <ListItemText
                primary={cmd.title}
                secondary={cmd.group}
                primaryTypographyProps={{ variant: "body2" }}
              />
              {cmd.shortcut && (
                <Typography variant="caption" color="text.secondary">
                  {cmd.shortcut}
                </Typography>
              )}
            </ListItemButton>
          ))}
        </List>
      </Dialog>
    </CommandPaletteContext.Provider>
  );
}

/**
 * Registra comandos en la paleta mientras el componente esté montado.
 * Fuera de provider es un no-op (no rompe tests ni apps sin paleta).
 */
export function useCommands(commands: Command[]): void {
  const ctx = useContext(CommandPaletteContext);
  useEffect(() => {
    if (!ctx) return;
    return ctx.register(commands);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx]);
}

export function useCommandPalette(): Pick<CommandPaletteContextValue, "open" | "close"> {
  const ctx = useContext(CommandPaletteContext);
  return {
    open: ctx?.open ?? (() => undefined),
    close: ctx?.close ?? (() => undefined),
  };
}

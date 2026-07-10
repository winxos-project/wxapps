// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors

import LockIcon from "@mui/icons-material/Lock";
import LockOpenIcon from "@mui/icons-material/LockOpen";
import { Alert, AlertTitle, Box, Chip } from "@mui/material";
import type { firewall } from "@winxos/desktop";
import { useI18n } from "@winxos/ui";

/**
 * Indicador de cabecera de la política del chain OUTPUT. Verde + candado para
 * deny-all (estado privado recomendado), naranja + candado abierto para
 * permisivo.
 */
export function PolicyBanner({
  policy,
  mock,
}: { policy: firewall.ChainPolicy; mock: boolean }): JSX.Element {
  const { t } = useI18n();
  const deny = policy === "drop";
  return (
    <Alert
      severity={deny ? "success" : "warning"}
      icon={deny ? <LockIcon /> : <LockOpenIcon />}
      sx={{ alignItems: "center" }}
    >
      <AlertTitle sx={{ mb: 0 }}>
        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
          {deny ? t("fw.policy.deny") : t("fw.policy.permissive")}
          {mock && <Chip size="small" color="default" label={t("fw.rules.mock")} />}
        </Box>
      </AlertTitle>
      {deny ? t("fw.policy.denyHint") : null}
    </Alert>
  );
}

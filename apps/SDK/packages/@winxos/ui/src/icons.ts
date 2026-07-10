// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Iconografía semántica: un registro ÚNICO nombre-semántico -> icono MUI, para
// que todas las apps usen el MISMO icono para el MISMO concepto ("ajustes",
// "buscar", "favorito"…). Importa de aquí, no de @mui/icons-material directo:
//
//   import { Icons } from "@winxos/ui";
//   <IconButton><Icons.settings /></IconButton>
//
// Si falta un concepto, añádelo aquí (no en las apps) para mantener coherencia.

import AddIcon from "@mui/icons-material/Add";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import BackspaceIcon from "@mui/icons-material/Backspace";
import BackspaceOutlinedIcon from "@mui/icons-material/BackspaceOutlined";
import BugReportIcon from "@mui/icons-material/BugReportOutlined";
import CalculateIcon from "@mui/icons-material/CalculateOutlined";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import ContentPasteIcon from "@mui/icons-material/ContentPaste";
import DarkModeIcon from "@mui/icons-material/DarkMode";
import DeleteIcon from "@mui/icons-material/DeleteOutline";
import DownloadIcon from "@mui/icons-material/Download";
import EditIcon from "@mui/icons-material/EditOutlined";
import ErrorIcon from "@mui/icons-material/ErrorOutline";
import FilterAltOffIcon from "@mui/icons-material/FilterAltOff";
import FolderIcon from "@mui/icons-material/FolderOutlined";
import FunctionsIcon from "@mui/icons-material/Functions";
import GitHubIcon from "@mui/icons-material/GitHub";
import HelpOutlineIcon from "@mui/icons-material/HelpOutline";
import HistoryIcon from "@mui/icons-material/History";
import HubIcon from "@mui/icons-material/Hub";
import InfoIcon from "@mui/icons-material/InfoOutlined";
import KeyboardIcon from "@mui/icons-material/KeyboardOutlined";
import LightModeIcon from "@mui/icons-material/LightMode";
import MemoryIcon from "@mui/icons-material/Memory";
import MenuIcon from "@mui/icons-material/Menu";
import MilitaryTechIcon from "@mui/icons-material/MilitaryTech";
import MoreVertIcon from "@mui/icons-material/MoreVert";
import NotificationsIcon from "@mui/icons-material/NotificationsNone";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import RefreshIcon from "@mui/icons-material/Refresh";
import SaveIcon from "@mui/icons-material/SaveOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import SecurityIcon from "@mui/icons-material/Security";
import SettingsIcon from "@mui/icons-material/SettingsOutlined";
import SmartToyIcon from "@mui/icons-material/SmartToyOutlined";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StorageIcon from "@mui/icons-material/Storage";
import TerminalIcon from "@mui/icons-material/Terminal";
import ToggleOffIcon from "@mui/icons-material/ToggleOff";
import ToggleOnIcon from "@mui/icons-material/ToggleOn";
import UploadIcon from "@mui/icons-material/Upload";
import ViewListIcon from "@mui/icons-material/ViewList";
import ViewModuleIcon from "@mui/icons-material/ViewModule";
import WarningIcon from "@mui/icons-material/WarningAmber";

/** Registro semántico de iconos. Clave = concepto, valor = componente MUI. */
export const Icons = {
  // Navegación / chrome
  menu: MenuIcon,
  close: CloseIcon,
  back: ArrowBackIcon,
  forward: ChevronRightIcon,
  more: MoreVertIcon,
  // Acciones
  add: AddIcon,
  search: SearchIcon,
  searchOff: SearchOffIcon,
  filterOff: FilterAltOffIcon,
  settings: SettingsIcon,
  refresh: RefreshIcon,
  download: DownloadIcon,
  upload: UploadIcon,
  delete: DeleteIcon,
  edit: EditIcon,
  save: SaveIcon,
  copy: ContentCopyIcon,
  paste: ContentPasteIcon,
  backspace: BackspaceIcon,
  clearAll: BackspaceOutlinedIcon,
  history: HistoryIcon,
  check: CheckIcon,
  openExternal: OpenInNewIcon,
  toggleOn: ToggleOnIcon,
  toggleOff: ToggleOffIcon,
  // Estado / feedback
  info: InfoIcon,
  warning: WarningIcon,
  error: ErrorIcon,
  success: CheckCircleIcon,
  favorite: StarIcon,
  favoriteOff: StarBorderIcon,
  official: MilitaryTechIcon,
  notifications: NotificationsIcon,
  // Tema
  dark: DarkModeIcon,
  light: LightModeIcon,
  // Vistas y orden
  viewGrid: ViewModuleIcon,
  viewList: ViewListIcon,
  sortAsc: ArrowUpwardIcon,
  sortDesc: ArrowDownwardIcon,
  // Dominio (sistema / WinX OS)
  hub: HubIcon,
  folder: FolderIcon,
  terminal: TerminalIcon,
  storage: StorageIcon,
  memory: MemoryIcon,
  security: SecurityIcon,
  github: GitHubIcon,
  calculate: CalculateIcon,
  functions: FunctionsIcon,
  robot: SmartToyIcon,
  // Ayuda / menú estándar
  help: HelpOutlineIcon,
  keyboard: KeyboardIcon,
  bug: BugReportIcon,
} as const;

export type IconName = keyof typeof Icons;
export { WinxLogo } from "./components/BrandMark";

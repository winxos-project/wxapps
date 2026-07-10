# FAQ — WinX OS

**¿WinX es Windows?** No. Es un SO independiente construido sobre Linux que
puede ejecutar aplicaciones Windows (subsistema Win32 con Wine 11 y
componentes nativos). No usa código propietario de Microsoft.

**¿Envía datos a algún sitio?** No. Cero telemetría (ADR-0003), firewall de
salida deny-all por defecto, IA 100 % local. Es verificable por diseño.

**¿Puedo usar mi cuenta/archivos de Windows?** Puedes leer particiones NTFS
desde WinX. La instalación dual-boot junto a Windows 11 está en validación.

**¿Qué pasa si una actualización rompe el sistema?** Nada permanente: WinX
usa particiones A/B en btrfs. Si el arranque falla, vuelve automáticamente a
la versión anterior.

**¿Funciona mi aplicación Windows favorita?** Consulta
`docs/COMPAT-WIN32.md`. La meta v1.0 es >3000 apps verificadas de WineHQ.

**¿ARM64 (Raspberry Pi, Snapdragon)?** En desarrollo (Fase 6). El kernel ya
compila para aarch64; la ISO llegará en releases posteriores.

**¿JarWinX necesita internet?** No. Los modelos corren localmente con el
runtime `winx-models`. Sin conexión, todo sigue funcionando.

**¿Puedo cifrar el disco?** Sí. El instalador ofrece **cifrado LUKS2
opcional** de la partición del sistema; se pide una frase de paso en cada
arranque.

**¿El asistente aprende solo?** No sin tu permiso. El autoaprendizaje es
**supervisado y opt-in**: nada se auto-aplica, cada mejora requiere aprobación
humana.

**¿Es libre?** Sí: todo el código del proyecto es MIT y las dependencias son
exclusivamente de licencias OSI (ADR-0008). Wine es LGPL 2.1.

**¿Dónde reporto un fallo de seguridad?** Ver `SECURITY.md` (issue privado;
no publiques el detalle antes del fix).

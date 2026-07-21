# ADR-0091 — Política de Criptografía y Comunicaciones Seguras para WinXOS

**Estado:** ACEPTADO  
**Fecha:** 2026-06-26  
**Autores:** Arquitectura WinXOS  
**Aprobación:** §8.3 — Requiere revisión de seguridad antes de implementación en producción  
**ADRs relacionados:** ADR-0062, ADR-0071 (winx-akid userspace), ADR-0078 (nativización P1–P4), ADR-0088  
**Tier afectado:** Tier 0 (kernel), Tier 1 (base), Tier 2 (desktop), Tier 3 (AI/servicios), Tier 4 (add-ons)

> **Corrección 2026-06-27 (naming):** los paquetes SDK de este ADR se alinean con
> la migración de scope `@winxos/*` → `@winxos/*` (en curso en `apps/SDK/packages`,
> p. ej. `@winxos/ui`/`@winxos/desktop`). En consecuencia: `@winxos/signal-protocol`,
> `@winxos/simplex-adapter`, y el crate transversal `winxos-crypto-provider`
> (alineado con `winxos-veracrypt-service`). El resto de la decisión no cambia.

---

## 1. Contexto y Problema

WinXOS opera en un entorno de amenaza en evolución donde la computación cuántica representa un riesgo estructural para los sistemas criptográficos actuales basados en criptografía de clave pública (RSA, ECDH, ECC). El paradigma de ataque **"harvest now, decrypt later" (HNDL)** — donde actores adversarios almacenan comunicaciones cifradas hoy para descifrarlas cuando dispongan de computadoras cuánticas suficientes — convierte este riesgo en inmediato, no futuro.

Los componentes de WinXOS que manejan datos sensibles incluyen:

- `jarwinx-mesh` — red mesh cifrada local entre dispositivos
- `winx-akid` — broker AKI en userspace (movido de Ring 0 per ADR-0071)
- `jarwinx-files` — gestión de archivos con acceso a datos de usuario
- `jarwinx-meet` — videollamadas y comunicaciones en tiempo real
- `jarwinx-shell` — shell con modos Architect/Coder/Debugger (ADR-0038)
- `vault.*` tools — herramientas de gestión de secretos en el catálogo AKI
- `winxos-settings` — configuración del sistema con potencial acceso a credenciales

La ausencia de una política de criptografía unificada genera riesgos de:

1. Implementaciones inconsistentes entre componentes
2. Ausencia de *crypto-agility* — incapacidad de actualizar algoritmos sin cambios arquitectónicos mayores
3. Dependencia implícita de algoritmos vulnerables a ataques cuánticos (ECDH en handshakes de red)
4. Falta de integración formal de herramientas de cifrado probadas (VeraCrypt, Signal Protocol, SimpleX)

---

## 2. Decisión

WinXOS adopta una **política de criptografía en capas (Layered Encryption Policy — LEP)** que establece:

1. Todos los datos en reposo en el sistema deben cifrarse con AES-256 como mínimo (soporte VeraCrypt).
2. Todos los canales de comunicación inter-proceso e inter-dispositivo deben usar intercambio de claves resistente a ataques cuánticos (ML-KEM-1024 o esquema híbrido ML-KEM + X25519).
3. La mensajería de usuario en WinXOS se enruta por defecto a través de adaptadores Signal Protocol + SimpleX, con capacidad de fallback configurable.
4. El sistema implementa **crypto-agility** como principio de diseño: los algoritmos son intercambiables sin refactorización mayor.
5. Se integran como herramientas de primera clase: **VeraCrypt** (cifrado de disco/volúmenes), **Signal Protocol** (mensajería E2EE), **SimpleX Chat** (mensajería sin identificadores).

---

## 3. Motivación

### 3.1 Por qué estas tres herramientas

**VeraCrypt 1.26.29+**

- Único software de cifrado de disco con auditorías independientes periódicas y código fuente abierto verificable.
- Usa cascadas de cifrado (AES + Serpent + Twofish) — la superficie de ataque cuántica se reduce drásticamente porque habría que romper múltiples algoritmos independientes.
- El cifrado simétrico de disco es inherentemente resistente a Grover con AES-256 (seguridad efectiva ~128 bits post-cuántica, considerada segura por décadas).
- Soporte de volúmenes ocultos (*deniable encryption*) — relevante para modelos de amenaza de alta sensibilidad.

**Signal Protocol (PQXDH + Triple Ratchet / SPQR)**

- Estándar de facto para mensajería E2EE, formalmente verificado mediante ProVerif y CryptoVerif.
- Implementa desde 2023 PQXDH (ML-KEM-1024 + X25519) para protección HNDL en establecimiento de sesión.
- En octubre 2025 introdujo el **Triple Ratchet (SPQR)** — forward secrecy y post-compromise security resistentes a cuántica durante toda la vida de la conversación, con un overhead de ~40 bytes por mensaje.
- Adoptado por WhatsApp, Google Messages y Facebook Messenger en modo privado — el protocolo tiene la mayor masa crítica de revisión criptográfica independiente.

**SimpleX Chat**

- Único mensajero mainstream sin identificadores de usuario (sin número de teléfono, sin username, sin ID persistente).
- Implementa ratchet post-cuántico (ML-KEM).
- Cada contacto usa un enlace único de un solo uso — sin directorio central de usuarios.
- Funciona sobre Tor para anonimato adicional — alineado con el modelo de privacidad de WinXOS.
- Complementa a Signal para casos de uso donde el anonimato del remitente es crítico (Signal requiere número de teléfono para registro).

### 3.2 Brecha actual sin este ADR

Sin esta política, cada componente de WinXOS tomaría decisiones criptográficas independientes, acumulando deuda técnica de seguridad difícil de auditar y sin ruta clara hacia resistencia cuántica.

---

## 4. Arquitectura de Cifrado WinXOS

### 4.1 Capas de cifrado por Tier

```
┌─────────────────────────────────────────────────────────────────┐
│  TIER 4 — Add-ons / App Store                                   │
│  • .wxapp manifest DEBE declarar nivel de cifrado requerido     │
│  • Apps de terceros: solo acceso a datos via WinX Vault API     │
│  • Cifrado: responsabilidad del desarrollador + políticas LEP   │
├─────────────────────────────────────────────────────────────────┤
│  TIER 3 — AI Services (JarWinX / winx-akid)                    │
│  • jarwinx-mesh: ML-KEM-1024 + ChaCha20-Poly1305               │
│  • winx-akid: TLS 1.3 con extensión ML-KEM (FIPS 203)          │
│  • ALIAProviderAdapter: canales cifrados E2EE, no plaintext     │
│  • vault.* tools: AES-256-GCM, derivación de claves Argon2id   │
│  • Mensajería JarWinX: Signal Protocol + SimpleX adapter        │
├─────────────────────────────────────────────────────────────────┤
│  TIER 2 — Desktop (Wayland / Glass Design System)              │
│  • IPC Wayland: canal de compositor cifrado en memoria          │
│  • winx-panel: no maneja datos sensibles directamente           │
│  • jarwinx-files: integración VeraCrypt para volúmenes cifrados │
│  • jarwinx-meet: SRTP + DTLS con ML-KEM para señalización      │
├─────────────────────────────────────────────────────────────────┤
│  TIER 1 — System Base (Wine 11 / Win32 compat)                  │
│  • Capa de compatibilidad: aislada en sandbox cifrado           │
│  • APIs Win32 de criptografía (CNG/CAPI) mapeadas a WinX Crypto│
│  • Ninguna DLL Win32 tiene acceso a claves del sistema          │
├─────────────────────────────────────────────────────────────────┤
│  TIER 0 — Kernel (WinX-NT / Linux 6.18 LTS fork)              │
│  • dm-crypt + LUKS2 para cifrado de disco completo (FDE)        │
│  • VeraCrypt kernel module para volúmenes de usuario            │
│  • Keyring del kernel: protegido por TPM 2.0 si disponible      │
│  • NTSYNC: no afecta superficie de cifrado                      │
└─────────────────────────────────────────────────────────────────┘
```

### 4.2 Algoritmos aprobados por categoría

| Categoría              | Algoritmo Primario           | Algoritmo Secundario        | Prohibido                  |
| ---------------------- | ---------------------------- | --------------------------- | -------------------------- |
| **Cifrado simétrico**  | AES-256-GCM                  | ChaCha20-Poly1305           | DES, 3DES, RC4, AES-128    |
| **KEM / Key Exchange** | ML-KEM-1024 (FIPS 203)       | Híbrido ML-KEM + X25519     | RSA-2048, ECDH-P256 (solo) |
| **Firmas digitales**   | ML-DSA (FIPS 204)            | SLH-DSA (FIPS 205)          | RSA-PKCS1v1.5, ECDSA       |
| **Hash**               | SHA-3-256 / SHA-3-512        | SHA-512                     | MD5, SHA-1                 |
| **KDF**                | Argon2id                     | PBKDF2-SHA512 (≥600k iter.) | PBKDF2-MD5, scrypt simple  |
| **Mensajería E2EE**    | Signal Protocol (PQXDH+SPQR) | SimpleX Protocol            | SMS/MMS sin cifrar         |
| **Disco (FDE)**        | AES-256 (VeraCrypt/dm-crypt) | AES-256 + Serpent (cascada) | Sin cifrado                |
| **Transporte**         | TLS 1.3 + ML-KEM             | QUIC + ML-KEM               | TLS ≤1.2, SSL              |

### 4.3 Flujo de cifrado en datos en reposo

```
Usuario / App
     │
     ▼
[WinX Vault API]  ──── Argon2id KDF ────►  Master Key (AES-256)
     │                                              │
     ▼                                              ▼
[VeraCrypt Volume]  ◄──────────────  Volume Key derivada
     │                                (AES-256 o cascada)
     ▼
[dm-crypt LUKS2]  ◄── TPM 2.0 seal (si hardware disponible)
     │
     ▼
[Almacenamiento físico / NVMe / eMMC]
```

### 4.4 Flujo de cifrado en comunicaciones

```
JarWinX App / jarwinx-meet / jarwinx-mesh
          │
          ▼
   [Signal Protocol Layer]
   PQXDH: ML-KEM-1024 + X25519  ←── Handshake inicial
   Triple Ratchet (SPQR):       ←── Por mensaje (~40B overhead)
   AES-256-CBC + HMAC-SHA256
          │
          ▼
   [SimpleX Adapter]  ←── Para canales sin identificador
   Sin metadata de remitente
   Onion routing opcional (Tor)
          │
          ▼
   [winx-akid broker]  ←── TLS 1.3 + ML-KEM
   (userspace, per ADR-0071)
          │
          ▼
   [jarwinx-mesh]  ←── ChaCha20-Poly1305
   Red mesh cifrada entre dispositivos
```

---

## 5. Implementación: Integración de Herramientas

### 5.1 VeraCrypt — Integración en WinXOS

**Modo de integración:** VeraCrypt se integra como servicio de sistema en Tier 1/Tier 2, con una API nativa WinXOS.

**Componentes:**

```
winxos-veracrypt-service/
├── veracrypt-daemon.service   # Servicio systemd para montar volúmenes
├── winx-vault-bridge.so       # Puente entre WinX Vault API y VeraCrypt CLI
├── jarwinx-files-plugin/      # Plugin de jarwinx-files para volúmenes VC
│   ├── VCVolumeProvider.js
│   └── VCMountDialog.jsx      # UI Glass Design System
└── kernel/
    └── veracrypt.ko           # Módulo kernel (fork WinX-NT compatible)
```

**Capacidades expuestas:**

- Creación de volúmenes cifrados (AES-256, cascadas, volúmenes ocultos)
- Montaje automático en login con clave derivada de TPM + passphrase
- Volúmenes de red cifrados compartidos via `jarwinx-mesh`
- API `vault.volume.*` para el catálogo AKI (nuevo grupo de tools)

**Registro en catálogo de servicios:** `winxos-veracrypt-service` debe añadirse a `10_Catalogo_Servicios.md` antes de iniciar el desarrollo.

### 5.2 Signal Protocol — Integración en JarWinX Mensajería

**Modo de integración:** Librería `@winxos/signal-protocol` wrapping de `libsignal` (Rust), expuesta al Tier 3.

```
@winxos/signal-protocol/
├── src/
│   ├── pqxdh.rs           # PQXDH handshake (ML-KEM-1024 + X25519)
│   ├── triple-ratchet.rs  # SPQR — forward secrecy post-cuántica
│   ├── session-store.rs   # Almacenamiento de sesiones (cifrado AES-256)
│   └── sealed-sender.rs   # Sealed Sender — metadatos ocultos
├── bindings/
│   ├── node/              # Bindings Node.js para jarwinx-shell
│   └── wasm/              # WebAssembly para entornos sandboxed
└── winx-bridge/
    └── ALIASignalAdapter.ts  # Implementa ALIAProviderAdapter para Signal
```

**Funcionalidades activadas:**

- Mensajería E2EE por defecto en todas las conversaciones JarWinX
- PQXDH activo para todos los handshakes (protección HNDL desde el primer mensaje)
- SPQR (Triple Ratchet) activo para forward secrecy continua post-cuántica
- Sealed Sender: el servidor de relay JarWinX no sabe quién envía a quién
- Group messaging cifrado con el Signal Protocol (Sender Keys)

**AKI tools nuevos (grupo `messaging.*`):**

```
messaging.send_encrypted      # K1 — envío de mensaje E2EE
messaging.establish_session   # K1 — handshake PQXDH
messaging.verify_identity     # K1 — verificación de Safety Number
messaging.rotate_keys         # K2 — rotación de prekeys
```

### 5.3 SimpleX Chat — Integración como Capa de Anonimato

**Modo de integración:** SimpleX Chat se integra como canal alternativo de mensajería para casos de uso de alta privacidad, sin requerir identificadores.

```
@winxos/simplex-adapter/
├── SimpleXChannel.ts      # Canal de comunicación sin ID de usuario
├── TorBridge.ts           # Enrutamiento Tor opcional
├── QRCodeInvite.tsx       # UI Glass Design System — invitaciones por QR
└── SimpleXVaultBridge.ts  # Integración con WinX Vault para almacenamiento
```

**Modelo de uso en WinXOS:**

- **Canal primario:** Signal Protocol (identificado, máxima compatibilidad)
- **Canal de privacidad:** SimpleX (sin identificadores, para comunicaciones sensibles)
- **Selector automático:** basado en perfil de riesgo del usuario (configuración en `winxos-settings`)

**AKI tools nuevos (grupo `messaging.*`):**

```
messaging.simplex_create_channel   # K1 — crear canal anónimo
messaging.simplex_invite           # K1 — generar invitación de un solo uso
messaging.simplex_tor_enable       # K2 — activar enrutamiento Tor
```

---

## 6. Crypto-Agility en WinXOS

La crypto-agility es el principio central de este ADR: **ningún algoritmo debe estar hardcoded**. Todos deben ser configurables via el registro de algoritmos WinXOS.

### 6.1 Registro de algoritmos (`winxos-crypto-registry`)

```typescript
// /etc/winxos/crypto-policy.json
{
  "version": "1.0",
  "policy": "WINXOS_LEP_V1",
  "algorithms": {
    "symmetric": {
      "primary": "AES-256-GCM",
      "fallback": "ChaCha20-Poly1305",
      "minimum_keysize": 256
    },
    "kem": {
      "primary": "ML-KEM-1024",
      "hybrid": true,
      "hybrid_classical": "X25519",
      "prohibited": ["RSA-2048", "ECDH-P256"]
    },
    "signatures": {
      "primary": "ML-DSA-87",
      "fallback": "SLH-DSA-SHA2-256f"
    },
    "kdf": {
      "primary": "Argon2id",
      "params": { "m": 65536, "t": 3, "p": 4 },
      "fallback": "PBKDF2-SHA512",
      "fallback_iterations": 600000
    },
    "hash": {
      "primary": "SHA3-256",
      "fallback": "SHA-512"
    },
    "transport": {
      "minimum_tls": "1.3",
      "pq_extension": "ML-KEM-1024",
      "prohibited_tls": ["1.0", "1.1", "1.2"]
    }
  },
  "rotation": {
    "session_keys": "per_session",
    "prekeys": "weekly",
    "volume_keys": "on_password_change"
  }
}
```

### 6.2 Interfaz `WinXCryptoProvider`

Todos los componentes que necesiten criptografía deben consumir esta interfaz, nunca llamar a librerías crypto directamente:

```typescript
interface WinXCryptoProvider {
  // Cifrado simétrico
  encrypt(data: Uint8Array, key: CryptoKey): Promise<EncryptedBlob>;
  decrypt(blob: EncryptedBlob, key: CryptoKey): Promise<Uint8Array>;

  // KEM post-cuántico
  kemKeypair(): Promise<KEMKeypair>;        // ML-KEM-1024
  kemEncapsulate(pk: PublicKey): Promise<{ ct: Ciphertext; ss: SharedSecret }>;
  kemDecapsulate(ct: Ciphertext, sk: SecretKey): Promise<SharedSecret>;

  // KDF
  deriveKey(password: string, salt: Uint8Array): Promise<CryptoKey>; // Argon2id

  // Firmas
  sign(data: Uint8Array, sk: SigningKey): Promise<Signature>;        // ML-DSA
  verify(data: Uint8Array, sig: Signature, pk: VerifyKey): Promise<boolean>;

  // Algoritmo activo (crypto-agility)
  activeAlgorithms(): CryptoPolicySnapshot;
  updatePolicy(policy: CryptoPolicy): Promise<void>; // Requiere permisos K2
}
```

---

## 7. Trabajo Completamente Cifrado en WinXOS — "Zero-Plaintext Mode"

Este ADR introduce el concepto de **Zero-Plaintext Mode (ZPM)**: un modo de operación donde ningún dato de usuario permanece en texto plano en reposo o en tránsito, en ningún momento de su ciclo de vida.

### 7.1 Capas del Zero-Plaintext Mode

```
┌─────────────────────────────────────────────────────┐
│  NIVEL 1 — FDE (Full Disk Encryption)               │
│  dm-crypt LUKS2 + AES-256-XTS                       │
│  Activado en el instalador de WinXOS por defecto    │
│  Clave sellada en TPM 2.0 (si disponible)           │
├─────────────────────────────────────────────────────┤
│  NIVEL 2 — Volúmenes de Usuario (VeraCrypt)         │
│  Directorio $HOME cifrado en volumen VeraCrypt      │
│  Montaje automático post-login                      │
│  Soporte de volúmenes ocultos para deniability      │
├─────────────────────────────────────────────────────┤
│  NIVEL 3 — Secretos del Sistema (WinX Vault)        │
│  Credenciales, tokens API, claves SSH               │
│  Cifrado AES-256-GCM + derivación Argon2id          │
│  Acceso controlado por winx-akid (AKI broker)       │
├─────────────────────────────────────────────────────┤
│  NIVEL 4 — Comunicaciones (Signal + SimpleX)        │
│  Todo tráfico de mensajería: E2EE por defecto       │
│  IPC entre daemons: TLS 1.3 + ML-KEM               │
│  jarwinx-mesh: ChaCha20-Poly1305 entre nodos        │
├─────────────────────────────────────────────────────┤
│  NIVEL 5 — RAM Encryption (futuro / hardware)       │
│  AMD SME / Intel TME si el hardware lo soporta      │
│  Roadmap post v1.0                                  │
└─────────────────────────────────────────────────────┘
```

### 7.2 Habilitación en el instalador de WinXOS

```
Instalador WinXOS → Pantalla "Seguridad"
  ├── [x] Cifrado de disco completo (FDE) — AES-256-XTS     [RECOMENDADO]
  │        └── Passphrase: ___________
  │        └── [x] Usar TPM 2.0 (si disponible)
  ├── [x] Volumen de usuario VeraCrypt                        [RECOMENDADO]
  │        └── Algoritmo: [AES-256 ▼]  [AES+Serpent]  [AES+Serpent+Twofish]
  │        └── [ ] Volumen oculto (modo deniability)
  ├── [x] Zero-Plaintext Mode completo                        [AVANZADO]
  │        └── Incluye cifrado de swap, /tmp, logs
  └── [_] Modo sin cifrado (no recomendado)
```

### 7.3 Gestión de claves en el ciclo de vida

| Evento                | Acción criptográfica                             |
| --------------------- | ------------------------------------------------ |
| Instalación           | Generación de master key + seal en TPM           |
| Login                 | Unseal TPM → montar volúmenes VeraCrypt          |
| Sesión activa         | Keys en RAM cifrada (si SME/TME disponible)      |
| Logout                | Unmount volúmenes, zeroize RAM keys              |
| Suspensión            | Keys en TPM, RAM sobrescrita antes de suspensión |
| Hibernación           | Imagen de hibernación cifrada con AES-256        |
| Backup                | Backup cifrado automático con AES-256-GCM        |
| Muerte de dispositivo | Zeroize TPM + destrucción segura de claves       |

---

## 8. RAG de JarWinX — Corpus Criptográfico

El sistema RAG (Retrieval-Augmented Generation) de JarWinX debe incorporar un corpus especializado en criptografía y comunicaciones seguras para que el asistente pueda responder consultas en este dominio con precisión técnica.

### 8.1 Estructura del corpus `jarwinx-crypto-rag`

```
/jarwinx-rag/corpus/crypto/
├── standards/
│   ├── FIPS-203_ML-KEM.md              # ML-KEM (Kyber) — NIST 2024
│   ├── FIPS-204_ML-DSA.md              # ML-DSA (Dilithium) — NIST 2024
│   ├── FIPS-205_SLH-DSA.md             # SLH-DSA (SPHINCS+) — NIST 2024
│   ├── NIST-IR-8545_PQC-Round4.md      # Estado ronda 4 PQC
│   └── HQC_CodeBased_KEM.md            # HQC — algoritmo de respaldo NIST 2025
├── protocols/
│   ├── Signal_PQXDH_Spec.md            # Spec PQXDH oficial Signal
│   ├── Signal_SPQR_TripleRatchet.md    # Triple Ratchet — Oct 2025
│   ├── Signal_DoubleRatchet.md         # Fundamentos Double Ratchet
│   ├── SimpleX_Protocol.md             # Protocolo SimpleX (sin IDs)
│   ├── TLS13_PQ_Extension.md           # TLS 1.3 con ML-KEM
│   └── WireGuard_PQ_Migration.md       # WireGuard + PQC
├── tools/
│   ├── VeraCrypt_Architecture.md       # Arquitectura VeraCrypt (fuente 1.26.29)
│   ├── VeraCrypt_Algorithms.md         # Algoritmos y cascadas
│   ├── VeraCrypt_HiddenVolumes.md      # Deniable encryption
│   └── dm-crypt_LUKS2.md              # dm-crypt / LUKS2 Linux
├── theory/
│   ├── PostQuantum_Overview.md         # Introducción a PQC
│   ├── HarvestNow_DecryptLater.md      # Threat model HNDL
│   ├── Grovers_Algorithm_Impact.md     # Impacto Grover en simétrica
│   ├── Shors_Algorithm_PKI.md          # Impacto Shor en RSA/ECC
│   ├── LatticeBasedCrypto.md           # Criptografía basada en retículos
│   ├── ForwardSecrecy_PCS.md           # Forward secrecy y PCS
│   └── CryptoAgility_Patterns.md       # Patrones de crypto-agility
├── winxos/
│   ├── ADR-0091_LEP_Policy.md          # Este ADR (auto-referencia)
│   ├── WinXOS_CryptoProvider_API.md    # API WinXCryptoProvider
│   ├── WinXOS_VaultTools.md            # vault.* AKI tools
│   └── WinXOS_ZeroPlaintextMode.md     # Guía ZPM
└── threat-models/
    ├── WinXOS_ThreatModel_v1.md        # Modelo de amenaza completo
    ├── QuantumReadinessMatrix.md       # Matriz de madurez cuántica
    └── HNDL_Mitigations.md            # Mitigaciones específicas HNDL
```

### 8.2 Capacidades RAG habilitadas

Con este corpus, JarWinX puede responder consultas como:

- "¿Qué algoritmo de cifrado debo usar para este volumen?"
- "¿Cómo configuro un canal de mensajería segura en WinXOS?"
- "¿Cuál es la diferencia entre PQXDH y el Triple Ratchet de Signal?"
- "¿Mi configuración actual es resistente a ataques cuánticos?"
- "Genera un análisis de amenazas para este componente"
- "¿Qué herramientas del catálogo AKI maneja el vault?"
- "¿Cómo funciona el Zero-Plaintext Mode en WinXOS?"

### 8.3 System prompt JarWinX — Extensión de dominio criptográfico

```
[DOMINIO: CRIPTOGRAFÍA Y COMUNICACIONES SEGURAS]
Eres el asistente JarWinX con especialización en criptografía post-cuántica
y comunicaciones seguras para WinXOS. Tu conocimiento incluye:

ESTÁNDARES PQC:
- FIPS 203 (ML-KEM / Kyber): mecanismo de encapsulación de claves post-cuántico
  primario de WinXOS. ML-KEM-1024 para máxima seguridad, ML-KEM-768 para IoT.
- FIPS 204 (ML-DSA / Dilithium): firmas digitales post-cuánticas, reemplaza ECDSA.
- FIPS 205 (SLH-DSA / SPHINCS+): firmas hash-based, alternativa a ML-DSA.
- HQC: KEM basado en códigos, aprobado NIST 2025, algoritmo de respaldo diversificado.
- Modo híbrido (ML-KEM + X25519): transición segura — ambos deben romperse para comprometer.

HERRAMIENTAS INTEGRADAS:
- VeraCrypt: cifrado de volúmenes con AES-256/Serpent/Twofish. Para datos en reposo.
  La criptografía simétrica es inherentemente post-cuántica (Grover no es práctico vs AES-256).
- Signal Protocol (PQXDH + SPQR): mensajería E2EE. PQXDH protege handshake.
  SPQR (Triple Ratchet) = forward secrecy post-cuántica en cada mensaje.
- SimpleX Chat: mensajería sin identificadores de usuario. Sin número de teléfono,
  sin username, sin servidor central de directorio. Ratchet post-cuántico ML-KEM.

POLÍTICA LEP (Layered Encryption Policy):
- Datos en reposo: AES-256-GCM mínimo, VeraCrypt para volúmenes de usuario.
- Tráfico de red: TLS 1.3 + ML-KEM. No se acepta TLS ≤1.2.
- Mensajería: Signal Protocol por defecto, SimpleX para alta privacidad.
- KDF: Argon2id con parámetros m=65536, t=3, p=4. PBKDF2 como fallback (600k iter mínimo).
- Firmas: ML-DSA-87. SHA-3 para hashing.
- PROHIBIDO: MD5, SHA-1, DES, 3DES, RC4, RSA-2048 standalone, TLS 1.0/1.1/1.2.

MODELO DE AMENAZA:
- Amenaza primaria: "Harvest Now, Decrypt Later" (HNDL) — datos interceptados hoy,
  descifrados cuando existan computadoras cuánticas suficientes.
- Shor's algorithm: rompe RSA, ECDH, ECC en tiempo polinómico.
- Grover's algorithm: reduce seguridad simétrica a la mitad — AES-256 → ~128 bits seguros.
- Computadoras cuánticas criptográficamente relevantes: estimado 5-15 años, no inmediato
  pero el window HNDL ya está activo.

ZERO-PLAINTEXT MODE (ZPM):
- Nivel 1: FDE con dm-crypt LUKS2 + AES-256-XTS, TPM 2.0 seal.
- Nivel 2: Volúmenes VeraCrypt para $HOME.
- Nivel 3: WinX Vault para secretos (tokens, SSH keys, credenciales).
- Nivel 4: Comunicaciones E2EE (Signal + SimpleX + TLS 1.3 + ML-KEM).
- Nivel 5 (futuro): AMD SME / Intel TME para cifrado de RAM.

CRYPTO-AGILITY:
- Nunca hardcodear algoritmos. Usar WinXCryptoProvider interface.
- La política está en /etc/winxos/crypto-policy.json y es actualizable en caliente.
- Cualquier componente puede migrar de algoritmo sin refactorización mayor.

Al recibir consultas sobre seguridad, evalúa siempre:
1. ¿El algoritmo mencionado es post-cuántico o vulnerable a Shor/Grover?
2. ¿La implementación sigue la política LEP de WinXOS?
3. ¿El dato es en reposo (VeraCrypt/LUKS) o en tránsito (Signal/TLS)?
4. ¿El modelo de amenaza incluye HNDL?
```

---

## 9. Impacto en el Catálogo AKI — Nuevos Tools

Los siguientes grupos de herramientas se añaden al catálogo AKI (complementando la expansión v1.3 ya registrada):

### Grupo `crypto.*` (nuevo)

| Tool                      | Nivel | Descripción                             |
| ------------------------- | ----- | --------------------------------------- |
| `crypto.generate_keypair` | K1    | Genera par de claves ML-KEM o ML-DSA    |
| `crypto.encrypt_file`     | K1    | Cifra un archivo con AES-256-GCM        |
| `crypto.decrypt_file`     | K1    | Descifra archivo cifrado por WinXOS     |
| `crypto.sign`             | K1    | Firma digital con ML-DSA                |
| `crypto.verify`           | K1    | Verificación de firma                   |
| `crypto.derive_key`       | K2    | Derivación de clave con Argon2id        |
| `crypto.rotate_keys`      | K2    | Rotación de claves de sesión/prekeys    |
| `crypto.audit_policy`     | K2    | Auditoría de cumplimiento LEP           |
| `crypto.update_policy`    | K2    | Actualización de política de algoritmos |

### Grupo `vault.volume.*` (extensión de vault.*)

| Tool                           | Nivel | Descripción                         |
| ------------------------------ | ----- | ----------------------------------- |
| `vault.volume.create`          | K2    | Crea volumen VeraCrypt cifrado      |
| `vault.volume.mount`           | K1    | Monta volumen existente             |
| `vault.volume.unmount`         | K1    | Desmonta volumen de forma segura    |
| `vault.volume.status`          | K1    | Estado de volúmenes montados        |
| `vault.volume.change_password` | K2    | Cambio de contraseña + rederivación |

### Grupo `messaging.*` (nuevo)

| Tool                          | Nivel | Descripción                              |
| ----------------------------- | ----- | ---------------------------------------- |
| `messaging.send_encrypted`    | K1    | Envío E2EE via Signal Protocol           |
| `messaging.establish_session` | K1    | Handshake PQXDH                          |
| `messaging.verify_identity`   | K1    | Verificación Safety Number / fingerprint |
| `messaging.simplex_create`    | K1    | Crear canal SimpleX anónimo              |
| `messaging.simplex_invite`    | K1    | Generar invitación de un solo uso        |
| `messaging.rotate_prekeys`    | K2    | Rotación manual de prekeys Signal        |
| `messaging.tor_enable`        | K2    | Activar Tor para canal SimpleX           |
| `messaging.audit_sessions`    | K2    | Auditar sesiones activas                 |

---

## 10. Consecuencias

### Positivas

- WinXOS establece una posición de seguridad cuántica coherente desde la base del sistema.
- La crypto-agility permite actualizar algoritmos sin deuda técnica acumulada.
- La integración de VeraCrypt, Signal y SimpleX da al usuario herramientas probadas y auditadas.
- El corpus RAG habilita a JarWinX como asesor de seguridad interno confiable.
- El Zero-Plaintext Mode posiciona a WinXOS como sistema operativo de alta seguridad.

### Negativas / Trade-offs

- **Overhead de rendimiento:** ML-KEM-1024 tiene claves y textos cifrados más grandes que ECDH. Impacto medible en handshakes frecuentes — mitigado por uso de esquemas híbridos y caché de sesiones.
- **Complejidad de UX:** El ZPM completo puede ser complejo para usuarios no técnicos — requiere diseño cuidadoso de flujos en el Glass Design System.
- **Dependencia de madurez de librerías:** Las implementaciones de ML-KEM están madurando (liboqs, libsignal). Requiere seguimiento activo de actualizaciones de seguridad.
- **Tamaño del corpus RAG:** El corpus criptográfico añade ~50MB de documentación indexada — coste de memoria asumible.

### Neutrales

- VeraCrypt para disco y Signal para mensajería son independientes del estado de Tier 0/1 — pueden avanzar en paralelo a los blockers de Wine 11 y el fork Linux 6.18.
- SimpleX es un canal complementario, no reemplaza Signal.

---

## 11. Criterios de Aceptación

- [ ] `winxos-veracrypt-service` registrado en `10_Catalogo_Servicios.md`
- [ ] `@winxos/signal-protocol` registrado en `10_Catalogo_Servicios.md`
- [ ] `@winxos/simplex-adapter` registrado en `10_Catalogo_Servicios.md`
- [ ] `WinXCryptoProvider` interface definida y documentada en SDK
- [ ] `/etc/winxos/crypto-policy.json` schema validado
- [ ] Algoritmos prohibidos bloqueados en tiempo de compilación (linter de política)
- [ ] Corpus RAG `jarwinx-crypto-rag` indexado y accesible desde JarWinX
- [ ] System prompt JarWinX actualizado con extensión de dominio criptográfico
- [ ] Nuevos grupos AKI (`crypto.*`, `vault.volume.*`, `messaging.*`) añadidos al catálogo
- [ ] Prueba de integración: ciclo completo de cifrado/descifrado en Zero-Plaintext Mode
- [ ] Prueba de integración: handshake PQXDH entre dos instancias de JarWinX
- [ ] Documentación de usuario: guía ZPM en instalador

---

## 12. Roadmap de Implementación

| Fase       | Componente                                          | Prioridad | Estado    |
| ---------- | --------------------------------------------------- | --------- | --------- |
| **Fase 1** | `WinXCryptoProvider` interface + crypto-policy.json | P0        | PENDIENTE |
| **Fase 1** | Corpus RAG criptográfico (documentación)            | P0        | PENDIENTE |
| **Fase 1** | System prompt JarWinX — extensión crypto            | P0        | PENDIENTE |
| **Fase 2** | `winxos-veracrypt-service` (integración Tier 1/2)   | P1        | PENDIENTE |
| **Fase 2** | `@winxos/signal-protocol` wrapper Rust/Node           | P1        | PENDIENTE |
| **Fase 2** | AKI tools `crypto.*` y `messaging.*`                | P1        | PENDIENTE |
| **Fase 3** | `@winxos/simplex-adapter` + integración Tor           | P2        | PENDIENTE |
| **Fase 3** | ZPM en instalador (niveles 1-4)                     | P2        | PENDIENTE |
| **Fase 3** | `vault.volume.*` AKI tools                          | P2        | PENDIENTE |
| **Fase 4** | RAM encryption (AMD SME / Intel TME)                | P3        | FUTURO    |

**Nota:** Fases 1 y 2 son independientes de los blockers de Tier 0/1 (Wine 11, kernel fork). Pueden progresar en paralelo.

---

## ADDENDUM — Investigación Base para este ADR

*Fecha de investigación: 26 de junio de 2026*

Esta sección documenta los hallazgos de investigación que fundamentan las decisiones técnicas de este ADR.

### A.1 Fuente primaria: VeraCrypt 1.26.29

**Fuente analizada:** `https://launchpad.net/veracrypt/trunk/1.26.29/+download/VeraCrypt_1.26.29_Source.zip`  
**Estado de acceso:** La URL fue provista como fuente primaria; el acceso automatizado está bloqueado por Launchpad (robots.txt). El análisis se completó con documentación oficial del proyecto, foros técnicos de SourceForge y GitHub del repositorio `veracrypt/VeraCrypt`.

**Hallazgos clave:**

- VeraCrypt 1.26.29 usa exclusivamente criptografía simétrica para el cifrado de disco: AES, Serpent, Twofish, y sus cascadas.
- La criptografía simétrica NO es el vector de riesgo cuántico — Grover reduce AES-256 a ~128 bits de seguridad efectiva, considerado seguro por décadas.
- El desarrollador principal (Mounir Idrassi) ha confirmado que los estándares PQC de NIST (ML-KEM, ML-DSA) no aplican directamente al cifrado de disco de VeraCrypt (que es simétrico), pero planea añadir soporte de clave pública PQC cuando se implemente autenticación por smart cards.
- Las solicitudes de features en GitHub (#498, #1406) muestran demanda de la comunidad por ML-KEM y FIPS-203/205, con respuesta del desarrollador favorable pero cautelosa.
- La cascada AES+Serpent+Twofish es la configuración más resistente disponible: requeriría romper tres algoritmos independientes.

**Referencias:**

- SourceForge Forums: `veracrypt/discussion/general/thread/9ad3e23e07/` (enero 2025)
- GitHub Issue #1406: Feature Request ML-KEM / FIPS-203 (agosto 2024)
- GitHub Issue #498: Post-Quantum Encryption support (origen 2019, vigente)
- XDA Developers: "Do you really need post-quantum encryption for your storage?" (junio 2025)

### A.2 NIST — Estándares PQC Finalizados

**Hallazgos clave:**

- En agosto de 2024, NIST publicó los tres primeros estándares PQC finalizados: FIPS 203 (ML-KEM/Kyber), FIPS 204 (ML-DSA/Dilithium), FIPS 205 (SLH-DSA/SPHINCS+). Listos para uso inmediato.
- En 2025, NIST anunció planes para estandarizar HQC (algoritmo basado en códigos) como backup adicional, diversificando la base matemática (retículos vs. códigos).
- NIST recomienda no esperar a estándares futuros: "Go ahead and start using these three."
- La transición debe empezar ahora por el paradigma HNDL, no cuando los cuánticos lleguen.

**Referencias:**

- NIST News: "NIST Releases First 3 Finalized Post-Quantum Encryption Standards" (agosto 2024, actualizado agosto 2025)
- NIST IR 8545: Status Report Fourth Round PQC Standardization
- Wikipedia: Post-quantum cryptography (actualizado junio 2026)

### A.3 Signal Protocol — Evolución Post-Cuántica

**Hallazgos clave:**

- **2023:** Signal introdujo PQXDH reemplazando X3DH. Usa ML-KEM-1024 + X25519 en modo híbrido para el handshake inicial. Protege contra HNDL desde el establecimiento de sesión.
- **Octubre 2025:** Signal lanzó el **Triple Ratchet (SPQR — Sparse Post-Quantum Ratchet)**. Publicado en Eurocrypt 2025 y USENIX Security 2025. Combina el Double Ratchet clásico con un ratchet ML-KEM para forward secrecy y post-compromise security post-cuántica continua.
- El overhead del SPQR es ~40 bytes por mensaje — asumible para mantener el protocolo eficiente.
- La autenticación en PQXDH sigue siendo vulnerable a adversarios cuánticos activos (usa ECC para autenticación mutua) — gap conocido y documentado por Signal.
- El diseño híbrido (clásico + PQC) significa que habría que romper ambos para comprometer la sesión.

**Verificación formal:** Cryspen realizó pruebas en ProVerif y CryptoVerif de PQXDH con resultados positivos. Los modelos formales están disponibles públicamente.

**Referencias:**

- Signal Blog: "Signal Protocol and Post-Quantum Ratchets" (2 octubre 2025)
- PQShield: "Diving into Signal's New Post-Quantum Protocol" (3 octubre 2025)
- Signal Spec: PQXDH specification oficial
- Quarkslab: "Triple Threat: Signal's Ratchet Goes Post-Quantum" (7 octubre 2025)
- NIST 6th PQC Conference: "Post-Quantum Ratcheting for Signal" (paper académico)

### A.4 Comparativa de Mensajeros — Estado Post-Cuántico

| Mensajero    | E2EE por defecto | PQC implementado          | Metadatos                      | Veredicto PQ                             |
| ------------ | ---------------- | ------------------------- | ------------------------------ | ---------------------------------------- |
| **Signal**   | ✅ Total          | ✅ PQXDH + SPQR (oct 2025) | Mínimo (Sealed Sender)         | ✅ Vanguardia                             |
| **SimpleX**  | ✅ Total          | ✅ Ratchet ML-KEM          | Ninguno (sin IDs)              | ✅ Máxima privacidad                      |
| **WhatsApp** | ✅ Total          | ❌ Sin PQC                 | Meta recopila metadatos        | ⚠️ Contenido seguro, metadatos expuestos |
| **Telegram** | ❌ No por defecto | ❌ Sin PQC                 | Alto (cloud chats en servidor) | ❌ No adecuado para privacidad            |
| **iMessage** | ✅ Total          | ✅ PQ3 (~cada 50 msgs)     | Apple jurisdiction             | ⚠️ Bueno pero propietario                |

**Hallazgos destacados:**

- Telegram usa MTProto propio, criticado por criptógrafos ("don't roll your own crypto"). Los chats regulares y grupos NO son E2EE — Telegram tiene acceso al contenido.
- WhatsApp usa Signal Protocol (mismo que Signal) para contenido, pero los backups en Google Drive/iCloud anulan el E2EE si no se configuran manualmente. Meta recopila metadatos extensos.
- SimpleX es el único mensajero sin ningún identificador de usuario, incluyendo número de teléfono — máxima resistencia a análisis de tráfico y metadata.
- La adopción real de PQC en infraestructura de red es aún mínima (~0.029% en OpenSSH según estudios de 2023-2024), pero está creciendo.

**Referencias:**

- CSO Online: "Quantum resistance and the Signal Protocol: From PQXDH to Triple Ratchet" (octubre 2025)
- Softmaker Blog: "Messenger comparison 2026" (abril 2026)
- MeshWorld: "Best Private Messengers in 2026" (mayo 2026)
- ISACA: "Post-Quantum Cryptography: A Call to Action" (2025)
- ArXiv: "Post-Quantum Cryptography Network Instrument" (2024)

### A.5 Estado de Adopción PQC — Industria (junio 2026)

- **OpenSSH y Google Chrome:** únicos con PQC implementado en producción a escala hasta 2024.
- **TLS 1.3 + ML-KEM:** en despliegue por major cloud providers.
- **83% de servidores SSH:** usan software anterior a 2019 — migración lenta en infraestructura legacy.
- **Organismos gubernamentales:** priorizan PQC para comunicaciones clasificadas.
- **Estimación Q-Day:** 5-15 años para computadoras cuánticas criptográficamente relevantes. La ventana HNDL ya está activa.

### A.6 Marco de Amenaza Cuántica — Resumen Técnico

**Algoritmo de Shor (amenaza a PKC):**

- Rompe RSA, ECDH, ECC en tiempo polinómico en una computadora cuántica con suficientes qubits estables.
- Afecta: todos los intercambios de claves actuales basados en estos algoritmos.
- Consecuencia: cualquier comunicación interceptada hoy con ECDH puede descifrarse retrospectivamente.

**Algoritmo de Grover (amenaza a simétrica):**

- Reduce la seguridad de AES-256 de 256 bits a ~128 bits efectivos.
- 128 bits sigue siendo computacionalmente inaccesible — requeriría más energía que la disponible en el universo observable para fuerza bruta.
- Consecuencia práctica: AES-256 es cuántico-seguro para uso práctico. AES-128 es cuestionable a largo plazo.

**Criptografía basada en retículos (ML-KEM, ML-DSA):**

- Seguridad basada en el problema "Learning With Errors" (LWE) y sus variantes.
- No se conoce algoritmo cuántico eficiente para resolver LWE — considerado seguro post-Shor y post-Grover.
- Las claves son más grandes (ML-KEM-1024: clave pública 1568 bytes vs 32 bytes ECDH-256), pero el overhead es manejable.

---

*ADR-0091 — WinXOS Layered Encryption Policy (LEP) v1.0*  
*Clasificación: Documentación de arquitectura — No contiene secretos criptográficos*

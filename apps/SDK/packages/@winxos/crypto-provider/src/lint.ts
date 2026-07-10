// SPDX-License-Identifier: MIT
// Copyright (c) 2026 WinX OS Project Contributors
//
// Linter de política LEP (ADR-0091 §6.1, criterio "algoritmos prohibidos bloqueados
// en compilación"). Detecta dos infracciones en el código fuente:
//   1. Uso de un algoritmo PROHIBIDO en una API criptográfica (md5/sha1/des/rc4/…).
//   2. Import directo de una librería criptográfica fuera del crypto-provider
//      (la regla es: todos consumen `WinXCryptoProvider`, no librerías crypto sueltas).
// Pensado para CI. La parte pura (`lintSource`) es testeable sin tocar el FS.

export interface Violation {
  line: number;
  rule: "prohibited-algo-usage" | "direct-crypto-import";
  message: string;
}

// Algoritmos prohibidos usados en una llamada crypto concreta (no una simple mención).
const PROHIBITED_USAGE: Array<[RegExp, string]> = [
  [/createHash\(\s*['"`](md5|sha-?1)['"`]/i, "createHash con algoritmo prohibido"],
  [/createCipheriv\(\s*['"`](des|des-|3des|des3|rc4|aes-?128)/i, "createCipheriv con cifrado prohibido"],
  [/createHmac\(\s*['"`](md5|sha-?1)['"`]/i, "createHmac con hash prohibido"],
  [/getInstance\(\s*['"`](MD5|SHA-?1|DES|RC4)['"`]/i, "MessageDigest/Cipher con algoritmo prohibido"],
  [/\b(Md5|Sha1)::(new|digest)\b/, "uso de Md5/Sha1 (RustCrypto) prohibido"],
  [/MessageDigest::md5|Sha1::/i, "hash prohibido"],
  [/\bRSA_2048\b|RSA-2048|rsa2048/i, "RSA-2048 standalone prohibido (usar ML-KEM/ML-DSA)"],
];

// Imports de librerías criptográficas que deben pasar por el provider.
const DIRECT_CRYPTO_IMPORT: Array<[RegExp, string]> = [
  [/\bfrom\s+['"`](node:)?crypto['"`]/, "import directo de 'crypto' (usar @winxos/crypto-provider)"],
  [/\brequire\(\s*['"`](node:)?crypto['"`]\s*\)/, "require('crypto') (usar @winxos/crypto-provider)"],
  [/\bfrom\s+['"`](crypto-js|node-forge|tweetnacl|jsrsasign|elliptic)['"`]/, "import de librería crypto de terceros (usar @winxos/crypto-provider)"],
];

/** ¿La ruta está en la allow-list? (el propio provider, el linter, tests y docs pueden nombrar algoritmos). */
export function isAllowlisted(path: string): boolean {
  const p = path.replace(/\\/g, "/").toLowerCase();
  return (
    p.includes("/@winxos/crypto-provider/") ||
    p.includes("winxos-crypto-provider/") ||
    p.includes("/decisions/") ||
    p.includes("/docs/") ||
    /\.(test|spec)\.[tj]sx?$/.test(p) ||
    p.endsWith("lint.ts")
  );
}

/** Analiza el texto de un fichero. Devuelve las infracciones (vacío = limpio). */
export function lintSource(text: string, path: string): Violation[] {
  if (isAllowlisted(path)) return [];
  const out: Violation[] = [];
  const lines = text.split(/\r?\n/);
  lines.forEach((line, i) => {
    // ignora líneas de comentario evidentes (mencionar ≠ usar)
    const trimmed = line.trim();
    const isComment = trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("#");
    for (const [re, msg] of PROHIBITED_USAGE) {
      if (re.test(line)) out.push({ line: i + 1, rule: "prohibited-algo-usage", message: msg });
    }
    if (!isComment) {
      for (const [re, msg] of DIRECT_CRYPTO_IMPORT) {
        if (re.test(line)) out.push({ line: i + 1, rule: "direct-crypto-import", message: msg });
      }
    }
  });
  return out;
}

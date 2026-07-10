#!/bin/bash

# =============================================================================
# setup-alia-tests.sh — Instalación y configuración automática de tests
# =============================================================================
# 
# Uso:
#   chmod +x setup-alia-tests.sh
#   ./setup-alia-tests.sh
#
# Qué hace:
#   1. Verifica y instala Node.js + npm (si no existe)
#   2. Verifica e instala ollama (si no existe)
#   3. Descarga modelo salamandra-7b-instruct-GGUF
#   4. Instala dependencias TypeScript (ts-node, typescript)
#   5. Ejecuta test runner
#   6. Genera reporte JSON + resumen
#

set -e

# ─────────────────────────────────────────────────────────────────────────
# COLORES
# ─────────────────────────────────────────────────────────────────────────

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m'

# ─────────────────────────────────────────────────────────────────────────
# FUNCIONES
# ─────────────────────────────────────────────────────────────────────────

log_info() { echo -e "${CYAN}ℹ️  $1${NC}"; }
log_ok() { echo -e "${GREEN}✅ $1${NC}"; }
log_warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
log_error() { echo -e "${RED}❌ $1${NC}"; }
check_command() { command -v "$1" &> /dev/null; }

# ─────────────────────────────────────────────────────────────────────────
# HEADER
# ─────────────────────────────────────────────────────────────────────────

echo ""
echo -e "${CYAN}╔═══════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║  AIML + ALIA Test Runner — Setup Automático               ║${NC}"
echo -e "${CYAN}║  Fase 1: Validación de salamandra-7b contra 18 test cases ║${NC}"
echo -e "${CYAN}╚═══════════════════════════════════════════════════════════╝${NC}"
echo ""

# ─────────────────────────────────────────────────────────────────────────
# 1. VERIFICAR NODE.JS
# ─────────────────────────────────────────────────────────────────────────

log_info "Verificando Node.js..."

if check_command node; then
    NODE_VERSION=$(node --version)
    log_ok "Node.js instalado: $NODE_VERSION"
else
    log_warn "Node.js no encontrado. Instalando..."
    if [[ "$OSTYPE" == "linux-gnu"* ]]; then
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
        sudo apt-get install -y nodejs
    elif [[ "$OSTYPE" == "darwin"* ]]; then
        brew install node
    else
        log_error "No se pudo instalar Node.js. Por favor instala manualmente desde nodejs.org"
        exit 1
    fi
    log_ok "Node.js instalado"
fi

# ─────────────────────────────────────────────────────────────────────────
# 2. VERIFICAR OLLAMA
# ─────────────────────────────────────────────────────────────────────────

log_info "Verificando Ollama..."

if check_command ollama; then
    OLLAMA_VERSION=$(ollama --version)
    log_ok "Ollama instalado: $OLLAMA_VERSION"
else
    log_warn "Ollama no encontrado. Instalando..."
    if [[ "$OSTYPE" == "linux-gnu"* ]]; then
        curl -fsSL https://ollama.ai/install.sh | sh
    elif [[ "$OSTYPE" == "darwin"* ]]; then
        log_warn "Descarga Ollama desde: https://ollama.ai/download"
        log_warn "Luego ejecuta este script de nuevo"
        exit 1
    else
        log_error "No se pudo instalar Ollama. Descarga desde https://ollama.ai"
        exit 1
    fi
    log_ok "Ollama instalado"
fi

# ─────────────────────────────────────────────────────────────────────────
# 3. DESCARGAR MODELO SALAMANDRA
# ─────────────────────────────────────────────────────────────────────────

log_info "Verificando modelo salamandra-7b-instruct..."

if ! pgrep -x "ollama" > /dev/null; then
    log_info "Iniciando ollama serve..."
    ollama serve &
    OLLAMA_PID=$!
    sleep 3
fi

if ollama list | grep -q "salamandra-7b-instruct"; then
    log_ok "Modelo salamandra-7b-instruct ya está descargado"
else
    log_warn "Descargando salamandra-7b-instruct..."
    log_info "Esto puede tomar 5-10 minutos (el modelo pesa ~4.5 GB en Q4_K_M)"
    ollama pull hf.co/BSC-LT/salamandra-7b-instruct-GGUF
    log_ok "Modelo descargado"
fi

log_info "Verificando conexión a ollama (localhost:11434)..."
if ! curl -s http://localhost:11434/api/tags > /dev/null; then
    log_error "Ollama no responde en localhost:11434"
    log_info "Asegúrate de que está corriendo: ollama serve"
    exit 1
fi
log_ok "Ollama disponible"

# ─────────────────────────────────────────────────────────────────────────
# 4. INSTALAR DEPENDENCIAS NODE
# ─────────────────────────────────────────────────────────────────────────

log_info "Instalando dependencias Node.js..."

if [ ! -d "node_modules" ]; then
    npm install --save-dev typescript ts-node @types/node
    log_ok "Dependencias instaladas"
else
    log_ok "node_modules ya existe"
fi

# ─────────────────────────────────────────────────────────────────────────
# 6. EJECUTAR TEST RUNNER
# ─────────────────────────────────────────────────────────────────────────

log_info "Ejecutando test runner..."
echo ""

npx ts-node aiml-alia-test-runner.ts

# ─────────────────────────────────────────────────────────────────────────
# CLEANUP
# ─────────────────────────────────────────────────────────────────────────

if [ ! -z "$OLLAMA_PID" ]; then
    log_info "Deteniendo ollama..."
    kill $OLLAMA_PID 2>/dev/null || true
fi

log_ok "Setup completado"
echo ""

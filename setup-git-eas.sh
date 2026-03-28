#!/usr/bin/env bash
# Ejecutar desde la carpeta mobile, con el usuario dueño del proyecto.
# Uso: bash setup-git-eas.sh
set -e

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

echo "==> Raíz del repo: $ROOT"

# Evita "dubious ownership" cuando otro usuario (p. ej. root) tocó el repo
git config --global --add safe.directory "$ROOT"

# Identidad para commits (local al repo). Podés sobreescribir antes de ejecutar:
# export GIT_AUTHOR_EMAIL="tu@email.com" GIT_AUTHOR_NAME="Tu Nombre"
git config user.email "${GIT_AUTHOR_EMAIL:-sambucetti54@gmail.com}"
git config user.name "${GIT_AUTHOR_NAME:-Servi-Net}"

if git rev-parse --verify HEAD >/dev/null 2>&1; then
  echo "==> Ya existe historial Git:"
  git log -3 --oneline
  echo "==> Estado:"
  git status -sb
  exit 0
fi

echo "==> Primer commit…"
git add -A
git status
git commit -m "Initial commit: Servi-Net mobile app"

echo "==> Listo:"
git log -1 --oneline

echo ""
echo "Siguiente paso (sin EAS_NO_VCS):"
echo "  cd \"$ROOT\""
echo "  eas build --platform android --profile production"

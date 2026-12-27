#!/usr/bin/env bash
set -euo pipefail

VERSION="${YOOP_VERSION:-v1.0.3}"
REPO="${YOOP_REPO:-Yabuki0707/Yoop}"
INSTALL_ROOT="${HOME}/.local/share/yoop"
BIN_DIR="${HOME}/.local/bin"

printf "\n  ◈ Yoop (YarnLoop) · macOS/Linux 安装程序\n"
printf "  ────────────────────────────────────────\n"

# 1. Check Node >= 22.19
if ! command -v node >/dev/null 2>&1; then
  echo "✕ 未检测到 Node.js，请先安装 Node.js >= 22.19：https://nodejs.org/" >&2
  exit 1
fi

NODE_VER="$(node -v | sed 's/^v//')"
MAJOR="$(echo "$NODE_VER" | cut -d. -f1)"
MINOR="$(echo "$NODE_VER" | cut -d. -f2)"
if [ "$MAJOR" -lt 22 ] || { [ "$MAJOR" -eq 22 ] && [ "$MINOR" -lt 19 ]; }; then
  echo "✕ 当前 Node.js 版本为 v${NODE_VER}，需要 >= v22.19.0。" >&2
  exit 1
fi
echo "✓ Node.js v${NODE_VER}"

# 2. Ensure Pi engine
NPM_PREFIX="$(npm prefix -g)"
if [ ! -f "${NPM_PREFIX}/lib/node_modules/@earendil-works/pi-coding-agent/dist/index.js" ] && \
   [ ! -f "${NPM_PREFIX}/node_modules/@earendil-works/pi-coding-agent/dist/index.js" ]; then
  echo "▸ 正在全局安装 @earendil-works/pi-coding-agent..."
  npm install -g @earendil-works/pi-coding-agent
fi
echo "✓ Pi 引擎就绪"

# 3. Download & extract release archive
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
ARCHIVE="yoop-${VERSION}.tar.gz"
URL="https://github.com/${REPO}/releases/download/${VERSION}/${ARCHIVE}"

echo "▸ 正在下载 ${ARCHIVE}..."
curl -fsSL "$URL" -o "${TMP_DIR}/${ARCHIVE}"
mkdir -p "${TMP_DIR}/extracted"
tar -xzf "${TMP_DIR}/${ARCHIVE}" -C "${TMP_DIR}/extracted"

SRC_DIR="${TMP_DIR}/extracted"
if [ -f "${SRC_DIR}/yoop-${VERSION}/dist/cli.js" ]; then
  SRC_DIR="${SRC_DIR}/yoop-${VERSION}"
fi

rm -rf "$INSTALL_ROOT"
mkdir -p "$(dirname "$INSTALL_ROOT")" "$BIN_DIR"
mv "$SRC_DIR" "$INSTALL_ROOT"
chmod +x "${INSTALL_ROOT}/bin/yoop.mjs"
ln -sf "${INSTALL_ROOT}/bin/yoop.mjs" "${BIN_DIR}/yoop"

echo ""
echo "✓ Yoop (${VERSION}) 安装完成！"
if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "! 请将 ${BIN_DIR} 加入 PATH（例如 ~/.zshrc 或 ~/.bashrc）："
  echo "    export PATH=\"\$HOME/.local/bin:\$PATH\""
fi
echo "  运行命令：yoop"
echo ""

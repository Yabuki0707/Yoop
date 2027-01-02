#!/usr/bin/env bash
set -euo pipefail

VERSION="${YOOP_VERSION:-v1.1.1}"
REPO="${YOOP_REPO:-Yabuki0707/Yoop}"
PI_VERSION="1.5.0"
PI_MIN_VERSION="1.5.0"
PI_MAX_VERSION_EXCLUSIVE="1.6.0"
INSTALL_ROOT="${HOME}/.local/share/yoop"
BIN_DIR="${HOME}/.local/bin"

resolve_yoop_lang() {
  local raw="${1:-}"
  [ -z "$raw" ] && return 1
  local tag
  tag="$(printf '%s' "$raw" | sed 's/[.@].*$//' | tr '_' '-' | tr '[:upper:]' '[:lower:]')"
  case "$tag" in
    ""|"c"|"posix") return 1 ;;
    zh-tw|zh-hk|zh-mo|*hant*) echo "zh-TW"; return 0 ;;
    zh|zh-*) echo "zh-CN"; return 0 ;;
    ja|en|vi|es|ru|ko|id|hi|bo|mn|ug|fr|th|eo|tr) echo "$tag"; return 0 ;;
  esac
  local primary="${tag%%-*}"
  case "$primary" in
    ja|en|vi|es|ru|ko|id|hi|bo|mn|ug|fr|th|eo|tr) echo "$primary"; return 0 ;;
  esac
  return 1
}

DETECTED_LANG=""
CANDIDATES=("${YOOP_LANG:-}" "${LC_ALL:-}" "${LC_MESSAGES:-}" "${LANG:-}")
if command -v defaults >/dev/null 2>&1; then
  MAC_LOCALE="$(defaults read -g AppleLocale 2>/dev/null || true)"
  CANDIDATES+=("$MAC_LOCALE")
fi
for c in "${CANDIDATES[@]}"; do
  if DETECTED_LANG="$(resolve_yoop_lang "$c")"; then
    break
  fi
done
DETECTED_LANG="${DETECTED_LANG:-zh-CN}"

is_zh() { [ "$DETECTED_LANG" = "zh-CN" ] || [ "$DETECTED_LANG" = "zh-TW" ]; }
msg() { if is_zh; then printf '%s' "$1"; else printf '%s' "$2"; fi; }

printf "\n  %s\n" "$(msg "◈ Yoop (YarnLoop) · macOS/Linux 安装程序" "◈ Yoop (YarnLoop) · macOS/Linux Installer")"
printf "  ────────────────────────────────────────\n"
printf "✓ %s\n" "$(msg "已自动识别系统语言：${DETECTED_LANG}" "Auto-detected system language: ${DETECTED_LANG}")"

# 1. Check Node >= 22.19
if ! command -v node >/dev/null 2>&1; then
  echo "✕ $(msg "未检测到 Node.js，请先安装 Node.js >= 22.19：https://nodejs.org/" "Node.js not found. Please install Node.js >= 22.19: https://nodejs.org/")" >&2
  exit 1
fi

NODE_VER="$(node -v | sed 's/^v//')"
MAJOR="$(echo "$NODE_VER" | cut -d. -f1)"
MINOR="$(echo "$NODE_VER" | cut -d. -f2)"
if [ "$MAJOR" -lt 22 ] || { [ "$MAJOR" -eq 22 ] && [ "$MINOR" -lt 19 ]; }; then
  echo "✕ $(msg "当前 Node.js 版本为 v${NODE_VER}，需要 >= v22.19.0。" "Node.js v${NODE_VER} is too old; >= v22.19.0 is required.")" >&2
  exit 1
fi
echo "✓ Node.js v${NODE_VER}"

# 2. Ensure Pi engine (pinned + version-checked)
pi_package_version() {
  node -e '
    const fs = require("node:fs");
    try {
      const v = JSON.parse(fs.readFileSync(process.argv[1], "utf8")).version;
      if (typeof v === "string" && v.trim()) process.stdout.write(v.trim());
    } catch {}
  ' "$1"
}

pi_version_supported() {
  node -e '
    const parse = (s) => s.replace(/^v/, "").split(".").map(Number);
    const [v, min, max] = process.argv.slice(1);
    const [a, b, c] = parse(v);
    const [d, e, f] = parse(min);
    const [g, h, i] = parse(max);
    const geMin = a > d || (a === d && (b > e || (b === e && c >= f)));
    const ltMax = a < g || (a === g && (b < h || (b === h && c < i)));
    process.exit(geMin && ltMax ? 0 : 1);
  ' "$1" "$PI_MIN_VERSION" "$PI_MAX_VERSION_EXCLUSIVE"
}

find_pi_dir() {
  local prefix="$1" dir
  for dir in "${prefix}/lib/node_modules/@earendil-works/pi-coding-agent" "${prefix}/node_modules/@earendil-works/pi-coding-agent"; do
    if [ -f "${dir}/dist/index.js" ]; then
      printf '%s' "$dir"
      return 0
    fi
  done
  return 1
}

NPM_PREFIX="$(npm prefix -g)"
PI_DIR="$(find_pi_dir "$NPM_PREFIX" || true)"
PI_VER=""
if [ -n "$PI_DIR" ]; then
  PI_VER="$(pi_package_version "${PI_DIR}/package.json" || true)"
fi
if [ -z "$PI_VER" ] || ! pi_version_supported "$PI_VER"; then
  echo "▸ $(msg "正在全局安装 @earendil-works/pi-coding-agent@${PI_VERSION}..." "Installing @earendil-works/pi-coding-agent@${PI_VERSION} globally...")"
  npm install -g "@earendil-works/pi-coding-agent@${PI_VERSION}"
  PI_DIR="$(find_pi_dir "$NPM_PREFIX" || true)"
  PI_VER=""
  if [ -n "$PI_DIR" ]; then
    PI_VER="$(pi_package_version "${PI_DIR}/package.json" || true)"
  fi
  if [ -z "$PI_VER" ] || ! pi_version_supported "$PI_VER"; then
    echo "✕ $(msg "Pi 引擎版本不满足受支持区间 >=${PI_MIN_VERSION} <${PI_MAX_VERSION_EXCLUSIVE}（当前：${PI_VER:-未安装}）。" "Pi engine version does not satisfy the supported range >=${PI_MIN_VERSION} <${PI_MAX_VERSION_EXCLUSIVE} (found: ${PI_VER:-missing}).")" >&2
    exit 1
  fi
fi
echo "✓ $(msg "Pi 引擎就绪 (v${PI_VER})" "Pi engine ready (v${PI_VER})")"

# 3. Download & verify & extract release archive
TMP_DIR="$(mktemp -d)"
trap 'rm -rf "$TMP_DIR"' EXIT
ARCHIVE="yoop-${VERSION}.tar.gz"
URL="https://github.com/${REPO}/releases/download/${VERSION}/${ARCHIVE}"
CHECKSUMS_URL="https://github.com/${REPO}/releases/download/${VERSION}/SHA256SUMS"

echo "▸ $(msg "正在下载 ${ARCHIVE}..." "Downloading ${ARCHIVE}...")"
curl -fsSL "$URL" -o "${TMP_DIR}/${ARCHIVE}"
curl -fsSL "$CHECKSUMS_URL" -o "${TMP_DIR}/SHA256SUMS"
EXPECTED_SHA="$(awk -v file="$ARCHIVE" '$2 == file || $2 == ("*" file) { print tolower($1); exit }' "${TMP_DIR}/SHA256SUMS")"
if [ -z "$EXPECTED_SHA" ]; then
  echo "✕ $(msg "校验文件中缺少 ${ARCHIVE} 的 SHA-256 条目。" "SHA-256 entry for ${ARCHIVE} is missing from SHA256SUMS.")" >&2
  exit 1
fi
if command -v sha256sum >/dev/null 2>&1; then
  ACTUAL_SHA="$(sha256sum "${TMP_DIR}/${ARCHIVE}" | awk '{ print tolower($1) }')"
elif command -v shasum >/dev/null 2>&1; then
  ACTUAL_SHA="$(shasum -a 256 "${TMP_DIR}/${ARCHIVE}" | awk '{ print tolower($1) }')"
else
  echo "✕ $(msg "未找到 sha256sum 或 shasum，无法校验下载文件。" "Neither sha256sum nor shasum is available to verify the download.")" >&2
  exit 1
fi
if [ "$ACTUAL_SHA" != "$EXPECTED_SHA" ]; then
  echo "✕ $(msg "SHA-256 校验失败：下载的 ${ARCHIVE} 与发布校验和不一致。" "SHA-256 mismatch: downloaded ${ARCHIVE} does not match the published checksum.")" >&2
  exit 1
fi
echo "✓ $(msg "SHA-256 校验通过" "SHA-256 verified")"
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

# 4. Initialize language in ~/.yoop/settings.json only if missing
YOOP_HOME_DIR="${YOOP_HOME:-${HOME}/.yoop}"
SETTINGS_FILE="${YOOP_HOME_DIR}/settings.json"
if [ ! -f "$SETTINGS_FILE" ]; then
  mkdir -p "$YOOP_HOME_DIR"
  cat > "$SETTINGS_FILE" <<EOF
{
  "uiLanguage": "${DETECTED_LANG}",
  "defaultCotLanguage": "${DETECTED_LANG}"
}
EOF
  echo "✓ $(msg "已写入默认语言配置 (${DETECTED_LANG})：${SETTINGS_FILE}" "Initialized default language (${DETECTED_LANG}): ${SETTINGS_FILE}")"
fi

echo ""
echo "✓ $(msg "Yoop (${VERSION}) 安装完成！" "Yoop (${VERSION}) installed successfully!")"
if [[ ":${PATH}:" != *":${BIN_DIR}:"* ]]; then
  echo "! $(msg "请将 ${BIN_DIR} 加入 PATH（例如 ~/.zshrc 或 ~/.bashrc）：" "Add ${BIN_DIR} to your PATH (e.g. ~/.zshrc or ~/.bashrc):")"
  echo "    export PATH=\"\$HOME/.local/bin:\$PATH\""
fi
echo "  $(msg "运行命令：yoop" "Run: yoop")"
echo ""

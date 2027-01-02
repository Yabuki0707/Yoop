<#
.SYNOPSIS
    Yoop (YarnLoop) Windows PowerShell installer (auto-detects system language)
.EXAMPLE
    irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
#>
param(
    [string]$Version = "v1.1.1",
    [string]$Repo = "Yabuki0707/Yoop",
    [string]$LocalDir = "",
    [string]$Lang = ""
)

$ErrorActionPreference = "Stop"

$PiVersion = "1.5.0"
$PiMinVersion = "1.5.0"
$PiMaxVersionExclusive = "1.6.0"

function ConvertTo-VersionParts([string]$v) {
    $clean = $v.Trim().TrimStart("v")
    $parts = $clean.Split(".")
    if ($parts.Count -lt 3) { return $null }
    $nums = @()
    foreach ($p in $parts[0..2]) {
        $n = 0
        if (-not [int]::TryParse($p, [ref]$n)) { return $null }
        $nums += $n
    }
    return $nums
}

function Test-PiVersionSupported([string]$version) {
    $v = ConvertTo-VersionParts $version
    $min = ConvertTo-VersionParts $PiMinVersion
    $max = ConvertTo-VersionParts $PiMaxVersionExclusive
    if (-not $v -or -not $min -or -not $max) { return $false }
    $geMin = ($v[0] -gt $min[0]) -or ($v[0] -eq $min[0] -and ($v[1] -gt $min[1] -or ($v[1] -eq $min[1] -and $v[2] -ge $min[2])))
    $ltMax = ($v[0] -lt $max[0]) -or ($v[0] -eq $max[0] -and ($v[1] -lt $max[1] -or ($v[1] -eq $max[1] -and $v[2] -lt $max[2])))
    return ($geMin -and $ltMax)
}

function Find-PiDir([string]$prefix) {
    $candidates = @(
        (Join-Path $prefix "node_modules\@earendil-works\pi-coding-agent"),
        (Join-Path $prefix "lib\node_modules\@earendil-works\pi-coding-agent")
    )
    foreach ($candidate in $candidates) {
        if (Test-Path (Join-Path $candidate "dist\index.js")) { return $candidate }
    }
    return $null
}

function Get-PiInstalledVersion([string]$piDir) {
    if (-not $piDir) { return $null }
    $pkgFile = Join-Path $piDir "package.json"
    if (-not (Test-Path $pkgFile)) { return $null }
    try {
        $parsed = Get-Content $pkgFile -Raw | ConvertFrom-Json
        if ($parsed.version) { return [string]$parsed.version }
    } catch {}
    return $null
}

function Resolve-YoopLanguage([string]$Raw) {
    if (-not $Raw) { return $null }
    $tag = $Raw.Trim().Split(".")[0].Split("@")[0].Replace("_", "-").ToLowerInvariant()
    if (-not $tag -or $tag -eq "c" -or $tag -eq "posix") { return $null }
    if ($tag -eq "zh-tw" -or $tag -eq "zh-hk" -or $tag -eq "zh-mo" -or $tag.Contains("hant")) { return "zh-TW" }
    if ($tag -eq "zh" -or $tag.StartsWith("zh-")) { return "zh-CN" }
    $supported = @("ja","en","vi","es","ru","ko","id","hi","bo","mn","ug","fr","th","eo","tr")
    if ($supported -contains $tag) { return $tag }
    $primary = $tag.Split("-")[0]
    if ($supported -contains $primary) { return $primary }
    return $null
}

$detectedLang = $null
foreach ($candidate in @($Lang, $env:YOOP_LANG, $env:LC_ALL, $env:LC_MESSAGES, $env:LANG)) {
    $detectedLang = Resolve-YoopLanguage $candidate
    if ($detectedLang) { break }
}
if (-not $detectedLang) {
    try { $detectedLang = Resolve-YoopLanguage (Get-UICulture).Name } catch {}
}
if (-not $detectedLang) {
    try { $detectedLang = Resolve-YoopLanguage (Get-Culture).Name } catch {}
}
if (-not $detectedLang) { $detectedLang = "zh-CN" }

$isZh = ($detectedLang -eq "zh-CN" -or $detectedLang -eq "zh-TW")
function Msg([string]$zh, [string]$en) { if ($isZh) { return $zh } else { return $en } }
function Write-Step($msg) { Write-Host "▸ $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "✓ $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "! $msg" -ForegroundColor Yellow }

Write-Host ""
Write-Host (Msg "  ◈ Yoop (YarnLoop) · Windows 安装程序" "  ◈ Yoop (YarnLoop) · Windows Installer") -ForegroundColor Yellow
Write-Host "  ────────────────────────────────────" -ForegroundColor DarkGray
Write-Ok (Msg "已自动识别系统语言：$detectedLang" "Auto-detected system language: $detectedLang")

# 1. Check Node.js >= 22.19
Write-Step (Msg "检查 Node.js 环境..." "Checking Node.js...")
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host ""
    Write-Host (Msg "✕ 未检测到 Node.js。Yoop 需要 Node.js >= 22.19。" "✕ Node.js not found. Yoop requires Node.js >= 22.19.") -ForegroundColor Red
    Write-Host (Msg "  请先在 PowerShell 执行以下命令安装后重试：" "  Install via PowerShell and try again:") -ForegroundColor White
    Write-Host "    winget install OpenJS.NodeJS.LTS" -ForegroundColor Yellow
    Write-Host (Msg "  或访问：https://nodejs.org/" "  Or visit: https://nodejs.org/") -ForegroundColor Gray
    exit 1
}

$nodeVerRaw = (& node -v).Trim().TrimStart("v")
$verParts = $nodeVerRaw.Split(".")
$major = [int]$verParts[0]
$minor = [int]$verParts[1]
if ($major -lt 22 -or ($major -eq 22 -and $minor -lt 19)) {
    Write-Host (Msg "✕ 当前 Node.js 版本为 v$nodeVerRaw，需要 >= v22.19.0。" "✕ Node.js v$nodeVerRaw is too old; >= v22.19.0 is required.") -ForegroundColor Red
    Write-Host (Msg "  请升级：winget upgrade OpenJS.NodeJS.LTS" "  Upgrade: winget upgrade OpenJS.NodeJS.LTS") -ForegroundColor Yellow
    exit 1
}
Write-Ok "Node.js v$nodeVerRaw"

# 2. Check and install Pi engine (pinned + version-checked)
Write-Step (Msg "检查底层 Pi 引擎 (@earendil-works/pi-coding-agent)..." "Checking Pi engine (@earendil-works/pi-coding-agent)...")
$npmPrefix = (& npm prefix -g).Trim()
$piDir = Find-PiDir $npmPrefix
$piVersion = Get-PiInstalledVersion $piDir
if (-not ($piVersion -and (Test-PiVersionSupported $piVersion))) {
    Write-Step (Msg "正在全局安装 @earendil-works/pi-coding-agent@$PiVersion（首次可能耗时 20-60 秒）..." "Installing @earendil-works/pi-coding-agent@$PiVersion globally (20-60s on first run)...")
    & npm install -g "@earendil-works/pi-coding-agent@$PiVersion"
    if ($LASTEXITCODE -ne 0) {
        Write-Host (Msg "✕ Pi 引擎安装失败，请检查网络后手动运行：npm install -g @earendil-works/pi-coding-agent@$PiVersion" "✕ Failed to install Pi engine. Run manually: npm install -g @earendil-works/pi-coding-agent@$PiVersion") -ForegroundColor Red
        exit 1
    }
    $piDir = Find-PiDir $npmPrefix
    $piVersion = Get-PiInstalledVersion $piDir
    if (-not ($piVersion -and (Test-PiVersionSupported $piVersion))) {
        Write-Host (Msg "✕ Pi 引擎版本不满足受支持区间 >=$PiMinVersion <$PiMaxVersionExclusive（当前：$(if ($piVersion) { $piVersion } else { '未安装' })）。" "✕ Pi engine version does not satisfy the supported range >=$PiMinVersion <$PiMaxVersionExclusive (found: $(if ($piVersion) { $piVersion } else { 'missing' })).") -ForegroundColor Red
        exit 1
    }
}
Write-Ok (Msg "Pi 引擎就绪 (v$piVersion)" "Pi engine ready (v$piVersion)")

# 3. Prepare install directory
$installRoot = Join-Path $env:LOCALAPPDATA "Yoop"
$appDir = Join-Path $installRoot "app"
$shimDir = Join-Path $installRoot "shims"
New-Item -ItemType Directory -Force -Path $installRoot, $shimDir | Out-Null

if ($LocalDir -and (Test-Path (Join-Path $LocalDir "dist\cli.js"))) {
    Write-Step (Msg "从本地压缩包目录安装：$LocalDir" "Installing from local directory: $LocalDir")
    if (Test-Path $appDir) { Remove-Item -Recurse -Force $appDir }
    New-Item -ItemType Directory -Force -Path $appDir | Out-Null
    foreach ($item in @("bin", "dist", "data", "docs", "external-skill", "package.json", "LICENSE", "README.md", "AGENTS.md")) {
        $src = Join-Path $LocalDir $item
        if (Test-Path $src) {
            Copy-Item -Recurse -Force $src (Join-Path $appDir $item)
        }
    }
} else {
    $zipName = "yoop-$Version.zip"
    $downloadUrl = "https://github.com/$Repo/releases/download/$Version/$zipName"
    $tmpDir = Join-Path ([System.IO.Path]::GetTempPath()) ("yoop-install-" + [System.Guid]::NewGuid().ToString("N"))
    $zipPath = Join-Path $tmpDir $zipName
    New-Item -ItemType Directory -Force -Path $tmpDir | Out-Null
    try {
        Write-Step (Msg "正在从 GitHub Release 下载 $zipName..." "Downloading $zipName from GitHub Release...")
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri $downloadUrl -OutFile $zipPath -UseBasicParsing
        $checksumsUrl = "https://github.com/$Repo/releases/download/$Version/SHA256SUMS"
        $checksumsPath = Join-Path $tmpDir "SHA256SUMS"
        Invoke-WebRequest -Uri $checksumsUrl -OutFile $checksumsPath -UseBasicParsing
        $expectedHash = $null
        foreach ($line in (Get-Content $checksumsPath)) {
            $trimmed = $line.Trim()
            if (-not $trimmed) { continue }
            $parts = $trimmed -split "\s+", 2
            if ($parts.Count -eq 2) {
                $fileName = $parts[1].TrimStart("*")
                if ($fileName -eq $zipName) { $expectedHash = $parts[0].ToLowerInvariant(); break }
            }
        }
        if (-not $expectedHash) {
            Write-Host (Msg "✕ 校验文件中缺少 $zipName 的 SHA-256 条目。" "✕ SHA-256 entry for $zipName is missing from SHA256SUMS.") -ForegroundColor Red
            exit 1
        }
        $actualHash = (Get-FileHash -Path $zipPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($actualHash -ne $expectedHash) {
            Write-Host (Msg "✕ SHA-256 校验失败：下载的 $zipName 与发布校验和不一致。" "✕ SHA-256 mismatch: downloaded $zipName does not match the published checksum.") -ForegroundColor Red
            exit 1
        }
        Write-Ok (Msg "SHA-256 校验通过" "SHA-256 verified")
        Write-Step (Msg "正在解压到 $appDir..." "Extracting to $appDir...")
        $extractDir = Join-Path $tmpDir "extracted"
        Expand-Archive -Path $zipPath -DestinationPath $extractDir -Force
        $sourceDir = $extractDir
        $nested = Join-Path $extractDir "yoop-$Version"
        if (Test-Path (Join-Path $nested "dist\cli.js")) {
            $sourceDir = $nested
        }
        if (Test-Path $appDir) { Remove-Item -Recurse -Force $appDir }
        Move-Item -Path $sourceDir -Destination $appDir
    } finally {
        if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir -ErrorAction SilentlyContinue }
    }
}
Write-Ok (Msg "已部署到 $appDir" "Deployed to $appDir")

# 4. Initialize language in ~/.yoop/settings.json only if not already present
$yoopHome = if ($env:YOOP_HOME) { $env:YOOP_HOME } else { Join-Path $env:USERPROFILE ".yoop" }
$settingsPath = Join-Path $yoopHome "settings.json"
if (-not (Test-Path $settingsPath)) {
    New-Item -ItemType Directory -Force -Path $yoopHome | Out-Null
    $initObj = @{ uiLanguage = $detectedLang; defaultCotLanguage = $detectedLang } | ConvertTo-Json
    [System.IO.File]::WriteAllText($settingsPath, "$initObj`n", [System.Text.UTF8Encoding]::new($false))
    Write-Ok (Msg "已写入默认语言配置 ($detectedLang)：$settingsPath" "Initialized default language ($detectedLang): $settingsPath")
}

# 5. Create yoop.cmd and yoop.ps1 shims
Write-Step (Msg "注册全局 yoop 命令..." "Registering global yoop command...")
$entryJs = Join-Path $appDir "bin\yoop.mjs"
$cmdShim = "@echo off`r`nnode `"%LOCALAPPDATA%\Yoop\app\bin\yoop.mjs`" %*`r`n"
$psShim = "& node `"$entryJs`" @args`r`nexit `$LASTEXITCODE`r`n"
Set-Content -Path (Join-Path $shimDir "yoop.cmd") -Value $cmdShim -Encoding ASCII
Set-Content -Path (Join-Path $shimDir "yoop.ps1") -Value $psShim -Encoding UTF8

# 6. Add to user PATH (no admin required)
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$pathItems = @()
if ($userPath) { $pathItems = $userPath.Split(";") | Where-Object { $_ -ne "" } }
if ($pathItems -notcontains $shimDir) {
    $newUserPath = (($pathItems + $shimDir) -join ";")
    [Environment]::SetEnvironmentVariable("Path", $newUserPath, "User")
    Write-Ok (Msg "已将 $shimDir 加入用户 PATH" "Added $shimDir to user PATH")
}
if (($env:Path.Split(";")) -notcontains $shimDir) {
    $env:Path = "$shimDir;$env:Path"
}

Write-Host ""
Write-Host (Msg "✓ Yoop ($Version) 安装完成！" "✓ Yoop ($Version) installed successfully!") -ForegroundColor Green
Write-Host (Msg "  新开一个终端，直接输入以下命令启动：" "  Open a new terminal and run:") -ForegroundColor White
Write-Host "    yoop" -ForegroundColor Yellow
Write-Host ""

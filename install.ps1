<#
.SYNOPSIS
    Yoop (YarnLoop) Windows PowerShell 一键安装脚本
.EXAMPLE
    irm https://raw.githubusercontent.com/Yabuki0707/Yoop/main/install.ps1 | iex
#>
param(
    [string]$Version = "v1.0.3",
    [string]$Repo = "Yabuki0707/Yoop",
    [string]$LocalDir = ""
)

$ErrorActionPreference = "Stop"

function Write-Step($msg) { Write-Host "▸ $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "✓ $msg" -ForegroundColor Green }
function Write-Warn($msg) { Write-Host "! $msg" -ForegroundColor Yellow }

Write-Host ""
Write-Host "  ◈ Yoop (YarnLoop) · Windows 安装程序" -ForegroundColor Yellow
Write-Host "  ────────────────────────────────────" -ForegroundColor DarkGray

# 1. 检查 Node.js >= 22.19
Write-Step "检查 Node.js 环境..."
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host ""
    Write-Host "✕ 未检测到 Node.js。Yoop 需要 Node.js >= 22.19。" -ForegroundColor Red
    Write-Host "  请先在 PowerShell 执行以下命令安装后重试：" -ForegroundColor White
    Write-Host "    winget install OpenJS.NodeJS.LTS" -ForegroundColor Yellow
    Write-Host "  或访问：https://nodejs.org/" -ForegroundColor Gray
    exit 1
}

$nodeVerRaw = (& node -v).Trim().TrimStart("v")
$verParts = $nodeVerRaw.Split(".")
$major = [int]$verParts[0]
$minor = [int]$verParts[1]
if ($major -lt 22 -or ($major -eq 22 -and $minor -lt 19)) {
    Write-Host "✕ 当前 Node.js 版本为 v$nodeVerRaw，需要 >= v22.19.0。" -ForegroundColor Red
    Write-Host "  请升级：winget upgrade OpenJS.NodeJS.LTS" -ForegroundColor Yellow
    exit 1
}
Write-Ok "Node.js v$nodeVerRaw"

# 2. 检查并安装 Pi 引擎
Write-Step "检查底层 Pi 引擎 (@earendil-works/pi-coding-agent)..."
$npmPrefix = (& npm prefix -g).Trim()
$piPkgPath = Join-Path $npmPrefix "node_modules\@earendil-works\pi-coding-agent\dist\index.js"
if (-not (Test-Path $piPkgPath)) {
    Write-Step "正在全局安装 @earendil-works/pi-coding-agent（首次可能耗时 20-60 秒）..."
    & npm install -g @earendil-works/pi-coding-agent
    if ($LASTEXITCODE -ne 0) {
        Write-Host "✕ Pi 引擎安装失败，请检查网络后手动运行：npm install -g @earendil-works/pi-coding-agent" -ForegroundColor Red
        exit 1
    }
}
Write-Ok "Pi 引擎就绪"

# 3. 准备安装目录
$installRoot = Join-Path $env:LOCALAPPDATA "Yoop"
$appDir = Join-Path $installRoot "app"
$shimDir = Join-Path $installRoot "shims"
New-Item -ItemType Directory -Force -Path $installRoot, $shimDir | Out-Null

if ($LocalDir -and (Test-Path (Join-Path $LocalDir "dist\cli.js"))) {
    Write-Step "从本地压缩包目录安装：$LocalDir"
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
        Write-Step "正在从 GitHub Release 下载 $zipName..."
        [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
        Invoke-WebRequest -Uri $downloadUrl -OutFile $zipPath -UseBasicParsing
        Write-Step "正在解压到 $appDir..."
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
Write-Ok "已部署到 $appDir"

# 4. 生成 yoop.cmd 与 yoop.ps1 启动器
Write-Step "注册全局 yoop 命令..."
$entryJs = Join-Path $appDir "bin\yoop.mjs"
$cmdShim = "@echo off`r`nnode `"$entryJs`" %*`r`n"
$psShim = "& node `"$entryJs`" @args`r`nexit `$LASTEXITCODE`r`n"
Set-Content -Path (Join-Path $shimDir "yoop.cmd") -Value $cmdShim -Encoding ASCII
Set-Content -Path (Join-Path $shimDir "yoop.ps1") -Value $psShim -Encoding UTF8

# 5. 添加到用户级 PATH（无需管理员权限）
$userPath = [Environment]::GetEnvironmentVariable("Path", "User")
$pathItems = @()
if ($userPath) { $pathItems = $userPath.Split(";") | Where-Object { $_ -ne "" } }
if ($pathItems -notcontains $shimDir) {
    $newUserPath = (($pathItems + $shimDir) -join ";")
    [Environment]::SetEnvironmentVariable("Path", $newUserPath, "User")
    Write-Ok "已将 $shimDir 加入用户 PATH"
}
if (($env:Path.Split(";")) -notcontains $shimDir) {
    $env:Path = "$shimDir;$env:Path"
}

Write-Host ""
Write-Host "✓ Yoop ($Version) 安装完成！" -ForegroundColor Green
Write-Host "  新开一个终端，直接输入以下命令启动：" -ForegroundColor White
Write-Host "    yoop" -ForegroundColor Yellow
Write-Host ""

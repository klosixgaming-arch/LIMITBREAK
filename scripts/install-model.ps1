$ErrorActionPreference = "Stop"
$folder = Join-Path (Split-Path -Parent $PSScriptRoot) "models"
New-Item -ItemType Directory -Force -Path $folder | Out-Null
$target = Join-Path $folder "quest.gguf"
$expected = "6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e"
if (Test-Path -LiteralPath $target) {
    if ((Get-FileHash -LiteralPath $target -Algorithm SHA256).Hash -eq $expected) { Write-Output "Model already verified."; exit 0 }
    throw "A different model exists. No files were replaced."
}
$partial = Join-Path $folder "quest.gguf.part"
curl.exe -Lf --retry 2 -o $partial "https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/resolve/main/qwen2.5-1.5b-instruct-q4_k_m.gguf"
if ($LASTEXITCODE -ne 0 -or (Get-FileHash -LiteralPath $partial -Algorithm SHA256).Hash -ne $expected) { throw "Download failed validation." }
Rename-Item -LiteralPath $partial -NewName 'quest.gguf'
Write-Output "Verified local model."

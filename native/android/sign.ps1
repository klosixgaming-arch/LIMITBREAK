# Run with PowerShell 7 on the Windows profile that owns the signing key.
param([switch]$Initialize)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path "$PSScriptRoot\..\..").Path
$folder = Join-Path $env:LOCALAPPDATA 'LIMITBREAK\Signing'
$store = Join-Path $folder 'release.p12'
$secret = Join-Path $folder 'pass.dpapi'
$keytool = Join-Path $env:JAVA_HOME 'bin\keytool.exe'
$signer = Join-Path $env:ANDROID_HOME 'build-tools\35.0.1\apksigner.bat'
$unsigned = Join-Path $PSScriptRoot 'app\build\outputs\apk\release\app-release-unsigned.apk'
$links = Join-Path $root 'public\.well-known\assetlinks.json'
$dest = Join-Path $root 'public\android\LIMITBREAK.apk'
if (!(Test-Path -LiteralPath $keytool) -or !(Test-Path -LiteralPath $signer)) { throw 'Set JAVA_HOME and ANDROID_HOME first.' }
try {
    if ($Initialize) {
        if ((Test-Path -LiteralPath $folder) -or (Test-Path -LiteralPath $links) -or (Test-Path -LiteralPath $dest)) {
            throw 'Signing folder or release already exists. Never regenerate a published signing key.'
        }
        [IO.Directory]::CreateDirectory($folder) | Out-Null
        $env:LB_SIGN_PASS = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(36))
        $protected = ConvertTo-SecureString -String $env:LB_SIGN_PASS -AsPlainText -Force
        [IO.File]::WriteAllText($secret, (ConvertFrom-SecureString $protected))
        & $keytool -genkeypair -keystore $store -storetype PKCS12 -storepass:env LB_SIGN_PASS -keyalg RSA -keysize 3072 -sigalg SHA256withRSA -alias limitbreak -dname 'CN=LIMITBREAK' -validity 12000 -noprompt
        if ($LASTEXITCODE -ne 0) { throw 'Could not initialize release key.' }
        Write-Host 'Created a dedicated private release key with a Windows-protected passphrase.'
        return
    }
    if (!(Test-Path -LiteralPath $unsigned)) { throw 'Build assembleRelease first.' }
    $protected = ConvertTo-SecureString (Get-Content -Raw -LiteralPath $secret)
    $env:LB_SIGN_PASS = [Net.NetworkCredential]::new('', $protected).Password
    $out = Join-Path $PSScriptRoot 'app\build\LIMITBREAK.apk'
    & $signer sign --ks $store --ks-key-alias limitbreak --ks-pass env:LB_SIGN_PASS --v4-signing-enabled false --out $out $unsigned
    if ($LASTEXITCODE -ne 0) { throw 'Signing failed.' }
    $check = & $signer verify --verbose --print-certs $out | Out-String
    if ($LASTEXITCODE -ne 0 -or $check -notmatch 'Verified using v2 scheme .+true' -or $check -notmatch 'Verified using v3 scheme .+true') { throw 'Signature verification failed.' }
    $sha = [regex]::Match($check,'certificate SHA-256 digest: ([0-9a-fA-F]{64})').Groups[1].Value
    if (!$sha) { throw 'Certificate fingerprint unavailable.' }
    $fingerprint = ([regex]::Matches($sha.ToUpperInvariant(),'..').Value) -join ':'
    if ((Test-Path -LiteralPath $links) -and ((Get-Content -Raw -LiteralPath $links | ConvertFrom-Json).target.sha256_cert_fingerprints -notcontains $fingerprint)) { throw 'Published signer mismatch.' }
    $target = @{namespace='android_app'; package_name='dev.pages.limitbreak_ascent'; sha256_cert_fingerprints=@($fingerprint)}
    $document = ConvertTo-Json -InputObject @(@{relation=@('delegate_permission/common.handle_all_urls');target=$target}) -Depth 6
    [IO.Directory]::CreateDirectory((Split-Path $links)) | Out-Null
    [IO.Directory]::CreateDirectory((Split-Path $dest)) | Out-Null
    [IO.File]::WriteAllText($links,$document)
    Copy-Item -LiteralPath $out -Destination $dest -Force
    $check
    Write-Host 'Release APK SHA256' (Get-FileHash -LiteralPath $dest).Hash
} finally {
    Remove-Item -LiteralPath Env:LB_SIGN_PASS -ErrorAction SilentlyContinue
}

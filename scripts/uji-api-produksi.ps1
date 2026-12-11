<#
  Waregos: uji API produksi dari luar (laptop), lewat Cloudflare
  Jalan di Windows PowerShell 5.1 dan PowerShell 7. Hanya baca + login; tidak menulis data
  selain baris audit LOGIN milik admin sendiri (sama seperti login biasa).

    powershell -ExecutionPolicy Bypass -File .\uji-api-produksi.ps1
    powershell -ExecutionPolicy Bypass -File .\uji-api-produksi.ps1 -Username <admin> -SshHost <alias-ssh>

  Cek:
    1. /health 200 lewat HTTPS (sertifikat valid), database connected
    2. Header keamanan (helmet), tanpa X-Powered-By
    3. CORS: app.waregos.com diizinkan, origin asing tidak
    4. Tanpa token / token palsu -> 401; body > 64 KiB -> 413; route asing -> 404
    5. Scan port server dari luar: hanya 22 yang terbuka
    6. Rate limit login: 6 percobaan dengan X-Forwarded-For palsu berbeda-beda -> ke-6 = 429
    7. Tunggu jendela rate limit habis, login admin dengan X-Forwarded-For palsu 6.6.6.6,
       /api/auth/me, daftar produk. Wizard server lalu mencocokkan IP di audit log.

  Laporan (tanpa password, token, dan IP) ditulis ke uji-api-hasil.txt di folder skrip ini.
#>
param(
  [string]$BaseUrl = 'https://api.waregos.com',
  [string]$SshHost = '',
  [string]$Username = '',
  [string]$WebOrigin = 'https://app.waregos.com',
  [switch]$SkipPortScan
)

$ErrorActionPreference = 'Stop'
$BaseUrl = $BaseUrl.TrimEnd('/')
$here = if ($PSScriptRoot) { $PSScriptRoot } else { (Get-Location).Path }
$reportPath = Join-Path $here 'uji-api-hasil.txt'
$hasil = New-Object System.Collections.Generic.List[string]
$laporan = New-Object System.Collections.Generic.List[string]

function Tulis([string]$t) { Write-Host $t; $laporan.Add($t) | Out-Null }
function Lulus([string]$t) { Write-Host ("  [LULUS] " + $t) -ForegroundColor Green; $hasil.Add("LULUS  " + $t) | Out-Null; $laporan.Add("  [LULUS] " + $t) | Out-Null }
function Gagal([string]$t) { Write-Host ("  [GAGAL] " + $t) -ForegroundColor Red; $hasil.Add("GAGAL  " + $t) | Out-Null; $laporan.Add("  [GAGAL] " + $t) | Out-Null }
function Cek([bool]$kondisi, [string]$t, [string]$detail) {
  if ($kondisi) { Lulus $t } else { Gagal ($t + $(if ($detail) { " ($detail)" } else { '' })) }
}
function Judul([string]$t) { Tulis ''; Tulis ('== ' + $t) }

# --- HTTP: HttpClient supaya status 4xx/5xx tidak jadi exception (PS 5.1 tidak punya -SkipHttpErrorCheck)
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Net.Http
$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AllowAutoRedirect = $false
$handler.UseCookies = $false
$http = New-Object System.Net.Http.HttpClient($handler)
$http.Timeout = [TimeSpan]::FromSeconds(30)
$http.DefaultRequestHeaders.TryAddWithoutValidation('User-Agent', 'waregos-uji-vm12') | Out-Null

function Req {
  param([string]$Method, [string]$Path, [string]$Body = '', [hashtable]$Headers = @{})
  $msg = New-Object System.Net.Http.HttpRequestMessage((New-Object System.Net.Http.HttpMethod($Method)), ($BaseUrl + $Path))
  foreach ($k in $Headers.Keys) { $msg.Headers.TryAddWithoutValidation($k, [string]$Headers[$k]) | Out-Null }
  # PS 5.1 mengubah $null jadi '' untuk parameter [string]; GET/OPTIONS tidak boleh membawa body di .NET Framework.
  if ($Body) {
    $msg.Content = New-Object System.Net.Http.StringContent($Body, [Text.Encoding]::UTF8, 'application/json')
  }
  try {
    $r = $http.SendAsync($msg).GetAwaiter().GetResult()
  } catch {
    return [pscustomobject]@{ Status = 0; H = @{}; Body = ''; Json = $null; Error = $_.Exception.GetBaseException().Message }
  }
  $h = @{}
  foreach ($x in $r.Headers) { $h[$x.Key.ToLower()] = ($x.Value -join ', ') }
  foreach ($x in $r.Content.Headers) { $h[$x.Key.ToLower()] = ($x.Value -join ', ') }
  $text = $r.Content.ReadAsStringAsync().GetAwaiter().GetResult()
  $json = $null
  try { if ($text) { $json = $text | ConvertFrom-Json } } catch { }
  return [pscustomobject]@{ Status = [int]$r.StatusCode; H = $h; Body = $text; Json = $json; Error = $null }
}

function Tampil($r) {
  if ($r.Status -eq 0) { return 'tidak tersambung: ' + $r.Error }
  $b = $r.Body; if ($b.Length -gt 120) { $b = $b.Substring(0, 120) + '...' }
  return ('HTTP ' + $r.Status + ' ' + $b)
}

Tulis ('# VM-12 uji dari luar, ' + (Get-Date).ToUniversalTime().ToString('yyyy-MM-ddTHH:mm') + 'Z, ' + $BaseUrl)
Tulis ('PowerShell ' + $PSVersionTable.PSVersion.ToString())

# 1 ------------------------------------------------------------------------
Judul '1. /health'
$r = Req GET '/health'
Tulis ('  ' + (Tampil $r))
if ($r.Status -eq 403 -and $r.H['cf-mitigated']) { Tulis '  Cloudflare menantang request ini (Bot Fight Mode / WAF). UptimeRobot juga akan kena. Cek Security di dashboard.' }
Cek ($r.Status -eq 200) '/health 200 lewat HTTPS' (Tampil $r)
Cek ($r.Json -and $r.Json.status -eq 'ok' -and $r.Json.database -eq 'connected') 'status ok, database connected' ''
Cek ($r.H['server'] -eq 'cloudflare') 'dilayani lewat Cloudflare (server: cloudflare)' ('server: ' + $r.H['server'])

$trace = Req GET '/cdn-cgi/trace'
$myIp = ''
if ($trace.Status -eq 200 -and $trace.Body -match '(?m)^ip=(.+)$') { $myIp = $Matches[1].Trim() }
$fam = if ($myIp -like '*:*') { 'IPv6' } elseif ($myIp) { 'IPv4' } else { '?' }
Tulis ('  IP laptop menurut Cloudflare terbaca: ' + $(if ($myIp) { "ya ($fam)" } else { 'tidak' }))

# 2 ------------------------------------------------------------------------
Judul '2. Header keamanan'
$h = $r.H
Cek ($h['x-content-type-options'] -eq 'nosniff') 'X-Content-Type-Options: nosniff' $h['x-content-type-options']
Cek ([bool]$h['x-frame-options']) 'X-Frame-Options ada' ''
Cek ([bool]$h['strict-transport-security']) 'Strict-Transport-Security ada' ''
Cek (-not $h['x-powered-by']) 'tanpa X-Powered-By' $h['x-powered-by']

# 3 ------------------------------------------------------------------------
Judul '3. CORS'
$pre = @{ 'Origin' = $WebOrigin; 'Access-Control-Request-Method' = 'POST'; 'Access-Control-Request-Headers' = 'content-type,authorization' }
$r = Req OPTIONS '/api/auth/login' $null $pre
Cek (($r.Status -eq 204 -or $r.Status -eq 200) -and $r.H['access-control-allow-origin'] -eq $WebOrigin) ("preflight dari $WebOrigin diizinkan") (Tampil $r)
$pre['Origin'] = 'https://jahat.example'
$r = Req OPTIONS '/api/auth/login' $null $pre
Cek (-not $r.H['access-control-allow-origin']) 'preflight dari origin asing tidak diberi Access-Control-Allow-Origin' $r.H['access-control-allow-origin']

# 4 ------------------------------------------------------------------------
Judul '4. Auth, batas body, 404'
$r = Req GET '/api/products'
Cek ($r.Status -eq 401) 'GET /api/products tanpa token -> 401' (Tampil $r)
$r = Req GET '/api/products' $null @{ 'Authorization' = 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.palsu' }
Cek ($r.Status -eq 401) 'token palsu -> 401' (Tampil $r)
$r = Req GET '/api/users'
Cek ($r.Status -eq 401) 'GET /api/users tanpa token -> 401' (Tampil $r)
$big = '{"items":"' + ('a' * (70 * 1024)) + '"}'
$r = Req POST '/api/transactions' $big
Cek ($r.Status -eq 413) 'body 70 KiB -> 413' (Tampil $r)
$r = Req GET '/api/tidak-ada-route-ini'
Cek ($r.Status -eq 404) 'route asing -> 404' (Tampil $r)

# 5 ------------------------------------------------------------------------
Judul '5. Port server dari luar'
if ($SkipPortScan) {
  Tulis '  dilewati (-SkipPortScan)'
} else {
  $target = ''
  try {
    $cfg = & ssh -G $SshHost 2>$null
    foreach ($line in $cfg) { if ($line -match '^hostname\s+(\S+)') { $target = $Matches[1] } }
  } catch { }
  if (-not $target -or $target -eq $SshHost) {
    Gagal "alamat server tidak terbaca dari 'ssh -G $SshHost' (pakai -SshHost <alias>)"
  } else {
    Tulis "  target: alias ssh '$SshHost' (alamat tidak ditulis)"
    $ports = 22, 80, 443, 2000, 3000, 3001, 5432, 7844, 8080
    $terbuka = @()
    foreach ($p in $ports) {
      $c = New-Object System.Net.Sockets.TcpClient
      $open = $false
      try { $open = $c.ConnectAsync($target, $p).Wait(3000) -and $c.Connected } catch { $open = $false }
      $c.Close()
      Tulis ('  tcp ' + $p + ': ' + $(if ($open) { 'TERBUKA' } else { 'tertutup' }))
      if ($open) { $terbuka += $p }
    }
    Cek ($terbuka -contains 22) 'SSH 22 terbuka (pembanding: scan berjalan)' ''
    $lain = @($terbuka | Where-Object { $_ -ne 22 })
    Cek ($lain.Count -eq 0) 'tidak ada port lain yang terbuka (80, 443, 3001, 5432, ...)' ('terbuka: ' + ($lain -join ', '))
  }
}

# 6 ------------------------------------------------------------------------
Judul '6. Rate limit login dengan X-Forwarded-For palsu (ADR 0008 bukti 3)'
Tulis '  6 percobaan login user yang tidak ada, tiap percobaan XFF palsu berbeda.'
$kode = @()
for ($i = 1; $i -le 6; $i++) {
  $body = '{"username":"uji-ratelimit-vm12","password":"bukan-password-asli"}'
  $r = Req POST '/api/auth/login' $body @{ 'X-Forwarded-For' = ('203.0.113.' + (10 + $i)) }
  $kode += $r.Status
  Tulis ('  percobaan ' + $i + ': HTTP ' + $r.Status + $(if ($r.Json -and $r.Json.message) { ' - ' + $r.Json.message } else { '' }))
}
$limaPertama = @($kode[0..4] | Where-Object { $_ -eq 401 })
Cek ($limaPertama.Count -eq 5) 'percobaan 1-5 -> 401' ($kode -join ',')
Cek ($kode[5] -eq 429) 'percobaan ke-6 -> 429 walau XFF diganti-ganti' ('ke-6: ' + $kode[5])
$t429 = Get-Date

# 7 ------------------------------------------------------------------------
Judul '7. Login admin + smoke (XFF palsu 6.6.6.6)'
if (-not $Username) { $Username = Read-Host '  Username admin produksi' }
$sec = Read-Host '  Password admin (tidak tampil)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try { $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
$tunggu = 65 - [int]((Get-Date) - $t429).TotalSeconds
if ($tunggu -gt 0) { Write-Host "  Menunggu $tunggu detik sampai jendela rate limit habis..."; Start-Sleep -Seconds $tunggu }
$loginBody = @{ username = $Username; password = $plain } | ConvertTo-Json -Compress
$plain = $null
$r = Req POST '/api/auth/login' $loginBody @{ 'X-Forwarded-For' = '6.6.6.6'; 'Origin' = $WebOrigin }
$loginBody = $null
$token = $null
if ($r.Status -eq 200 -and $r.Json -and $r.Json.data) { $token = $r.Json.data.accessToken }
Cek ([bool]$token) 'login admin 200, token diterima' $(if ($r.Status -ne 200) { Tampil $r } else { '' })
Cek ($r.H['access-control-allow-origin'] -eq $WebOrigin) "respons login membawa CORS untuk $WebOrigin" $r.H['access-control-allow-origin']
$tLogin = (Get-Date).ToUniversalTime().ToString('HH:mm:ss') + 'Z'
if ($token) {
  $auth = @{ 'Authorization' = 'Bearer ' + $token }
  $r = Req GET '/api/auth/me' $null $auth
  Cek ($r.Status -eq 200 -and $r.Json.data.role -eq 'ADMIN') '/api/auth/me 200, role ADMIN' (Tampil $r)
  $r = Req GET '/api/products?page=1&limit=5' $null $auth
  $jml = $null
  if ($r.Json -and $r.Json.meta) { $jml = $r.Json.meta.total }
  Cek ($r.Status -eq 200 -and $null -ne $jml) ('daftar produk 200 (total ' + $jml + ' produk)') (Tampil $r)
}
$token = $null; $auth = $null

# Ringkasan ---------------------------------------------------------------
Judul 'Ringkasan'
foreach ($x in $hasil) { Tulis ('  ' + $x) }
$gagal = @($hasil | Where-Object { $_ -like 'GAGAL*' }).Count
Tulis ('  ' + $(if ($gagal -eq 0) { 'SEMUA LULUS' } else { "$gagal GAGAL" }))
Tulis ('  login admin (XFF palsu 6.6.6.6) dikirim pukul ' + $tLogin)
$laporan | Set-Content -Path $reportPath -Encoding UTF8
Write-Host ''
Write-Host "Laporan (tanpa password/token/IP): $reportPath"
Write-Host ''
if ($myIp) {
  Write-Host ('IP kamu menurut Cloudflare: ' + $myIp) -ForegroundColor Cyan
  Write-Host 'Ketik IP itu di wizard server (tahap "Bukti IP klien"). Jangan paste IP ke thread.'
} else {
  Write-Host 'IP laptop tidak terbaca dari /cdn-cgi/trace. Buka https://api.waregos.com/cdn-cgi/trace di browser, lihat baris ip=.' -ForegroundColor Yellow
}
$http.Dispose()

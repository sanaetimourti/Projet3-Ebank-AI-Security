# E-Bank authenticated local smoke tests.
# Run from the repository root:
#   powershell -ExecutionPolicy Bypass -File .\scripts\test-local.ps1
# Add -CreateTestCredit to create one demonstration credit request.

[CmdletBinding()]
param(
    [switch]$CreateTestCredit
)

$ErrorActionPreference = "Stop"
$gateway = "http://localhost:8880"
$failed = 0

function Get-HttpStatus([scriptblock]$Request) {
    try {
        $result = & $Request
        return [pscustomobject]@{ Status = 200; Body = $result; Error = $null }
    }
    catch {
        $status = 0
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) {
            $status = [int]$_.Exception.Response.StatusCode
        }
        $message = $_.ErrorDetails.Message
        if (-not $message) { $message = $_.Exception.Message }
        return [pscustomobject]@{ Status = $status; Body = $null; Error = $message }
    }
}

function Test-Health([string]$Name, [string]$Url) {
    $r = Get-HttpStatus { Invoke-RestMethod -Uri $Url -TimeoutSec 6 }
    if ($r.Status -eq 200 -and $r.Body.status -eq "UP") {
        Write-Host "[OK] $Name : UP" -ForegroundColor Green
        return $true
    }
    Write-Host "[FAIL] $Name : HTTP $($r.Status) $($r.Error)" -ForegroundColor Red
    return $false
}

Write-Host "=== E-Bank local health checks ===" -ForegroundColor Cyan
$health = @(
    @{ Name = "Credit-Service"; Url = "http://localhost:8084/actuator/health" },
    @{ Name = "Notification-Service"; Url = "http://localhost:8085/actuator/health" },
    @{ Name = "AI Agent"; Url = "http://localhost:8090/actuator/health" },
    @{ Name = "API Gateway"; Url = "$gateway/actuator/health" }
)

foreach ($item in $health) {
    if (-not (Test-Health $item.Name $item.Url)) { $failed++ }
}

if ($failed -gt 0) {
    Write-Host "Au moins un service n'est pas UP. Corrige son démarrage avant les tests authentifiés." -ForegroundColor Yellow
    exit 1
}

Write-Host ""
Write-Host "=== Authenticated API tests (CLIENT role required) ===" -ForegroundColor Cyan
Write-Host "Dans le navigateur : F12 > Network > sélectionne une requête API > Request Headers > copie la valeur après 'Bearer '." -ForegroundColor Yellow
$secureToken = Read-Host "Colle le JWT CLIENT (saisie masquée)" -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureToken)
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
}
if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Host "JWT vide. Tests API annulés." -ForegroundColor Red
    exit 2
}

$headers = @{ Authorization = "Bearer $token" }

# Verify the endpoint is reachable through the Gateway and is not a 404.
$credits = Get-HttpStatus {
    Invoke-RestMethod -Method Get -Uri "$gateway/credit-service/api/credits/mine" -Headers $headers -TimeoutSec 15
}
if ($credits.Status -eq 200) {
    Write-Host "[OK] GET Mes crédits : HTTP 200 ($(@($credits.Body).Count) demande(s))" -ForegroundColor Green
}
else {
    Write-Host "[FAIL] GET Mes crédits : HTTP $($credits.Status) $($credits.Error)" -ForegroundColor Red
    $failed++
}

$notifications = Get-HttpStatus {
    Invoke-RestMethod -Method Get -Uri "$gateway/notification-service/api/notifications/mine" -Headers $headers -TimeoutSec 15
}
if ($notifications.Status -eq 200) {
    Write-Host "[OK] GET Notifications : HTTP 200 ($(@($notifications.Body).Count) notification(s))" -ForegroundColor Green
}
else {
    Write-Host "[FAIL] GET Notifications : HTTP $($notifications.Status) $($notifications.Error)" -ForegroundColor Red
    $failed++
}

$chatBody = @{ message = "Quels sont les tarifs et les informations décrits dans les documents bancaires accessibles ?" } | ConvertTo-Json
$chat = Get-HttpStatus {
    Invoke-RestMethod -Method Post -Uri "$gateway/ai-agent-service/api/ai/chat" -Headers $headers -ContentType "application/json" -Body $chatBody -TimeoutSec 90
}
if ($chat.Status -eq 200 -and -not [string]::IsNullOrWhiteSpace($chat.Body.answer)) {
    Write-Host "[OK] Assistant RAG : réponse reçue" -ForegroundColor Green
    Write-Host $chat.Body.answer
}
else {
    Write-Host "[FAIL] Assistant RAG : HTTP $($chat.Status) $($chat.Error)" -ForegroundColor Red
    $failed++
}

if ($CreateTestCredit) {
    Write-Host ""
    Write-Host "Création d'une demande de test (10 000 MAD / 12 mois)..." -ForegroundColor Cyan
    $creditBody = @{ amount = 10000; durationMonths = 12 } | ConvertTo-Json
    $created = Get-HttpStatus {
        Invoke-RestMethod -Method Post -Uri "$gateway/credit-service/api/credits" -Headers $headers -ContentType "application/json" -Body $creditBody -TimeoutSec 30
    }
    if ($created.Status -eq 200 -or $created.Status -eq 201) {
        Write-Host "[OK] Crédit créé : $($created.Body.reference)" -ForegroundColor Green
        Start-Sleep -Seconds 3
        $notificationsAfter = Get-HttpStatus {
            Invoke-RestMethod -Method Get -Uri "$gateway/notification-service/api/notifications/mine" -Headers $headers -TimeoutSec 15
        }
        if ($notificationsAfter.Status -eq 200) {
            Write-Host "[OK] Notification endpoint accessible après création." -ForegroundColor Green
        }
        else {
            Write-Host "[FAIL] Notifications après création : HTTP $($notificationsAfter.Status) $($notificationsAfter.Error)" -ForegroundColor Red
            $failed++
        }
    }
    else {
        Write-Host "[FAIL] Création crédit : HTTP $($created.Status) $($created.Error)" -ForegroundColor Red
        $failed++
    }
}

# Avoid retaining the JWT longer than this script needs it.
$token = $null
$headers = $null

Write-Host ""
if ($failed -eq 0) {
    Write-Host "SMOKE TESTS : SUCCESS" -ForegroundColor Green
    exit 0
}
Write-Host "SMOKE TESTS : $failed échec(s). Consulte les journaux du service correspondant." -ForegroundColor Red
exit 1

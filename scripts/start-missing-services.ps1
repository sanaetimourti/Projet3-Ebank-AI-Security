$ErrorActionPreference = "Continue"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path

function Test-TcpPort([int]$Port) {
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $async = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        if (-not $async.AsyncWaitHandle.WaitOne(1200, $false)) { return $false }
        $client.EndConnect($async)
        return $true
    } catch { return $false }
    finally { $client.Close() }
}

function Wait-TcpPort([int]$Port, [int]$Seconds = 150) {
    for ($i = 0; $i -lt $Seconds; $i++) {
        if (Test-TcpPort $Port) { return $true }
        Start-Sleep -Seconds 1
    }
    return $false
}

function Start-ServiceIfMissing([string]$Module, [int]$Port, [string]$Label, [int[]]$Dependencies) {
    if (Test-TcpPort $Port) {
        Write-Host "[OK] $Label : port $Port déjà ouvert." -ForegroundColor Green
        return
    }
    $missing = @($Dependencies | Where-Object { -not (Test-TcpPort $_) })
    if ($missing.Count -gt 0) {
        Write-Host "[SKIP] $Label : dépendances indisponibles sur ports $($missing -join ', '). Aucun démarrage effectué." -ForegroundColor Yellow
        return
    }

    $safeRoot = $root.Replace("'", "''")
    $command = "Set-Location -LiteralPath '$safeRoot'; .\mvnw.cmd -pl $Module spring-boot:run"
    Write-Host "[START] Démarrage de $Label (module $Module) dans une nouvelle fenêtre..." -ForegroundColor Cyan
    Start-Process -FilePath "powershell.exe" -WorkingDirectory $root -ArgumentList @(
        "-NoExit", "-ExecutionPolicy", "Bypass", "-Command", $command
    ) | Out-Null

    if (Wait-TcpPort $Port) {
        Write-Host "[OK] $Label écoute sur $Port." -ForegroundColor Green
    } else {
        Write-Host "[WARN] $Label n'a pas ouvert le port $Port après 150 secondes. Lire sa fenêtre Maven." -ForegroundColor Yellow
    }
}

Write-Host "=== Vérification des dépendances EBank ===" -ForegroundColor Cyan
$required = @(
    @{ Name = "Keycloak"; Port = 8080 },
    @{ Name = "Eureka"; Port = 8761 },
    @{ Name = "Kafka"; Port = 9092 },
    @{ Name = "Notification DB"; Port = 5434 },
    @{ Name = "PGVector"; Port = 5435 },
    @{ Name = "Ollama"; Port = 11434 }
)
foreach ($item in $required) {
    if (Test-TcpPort $item.Port) {
        Write-Host "[OK] $($item.Name) : $($item.Port)" -ForegroundColor Green
    } else {
        Write-Host "[ABSENT] $($item.Name) : $($item.Port)" -ForegroundColor Yellow
    }
}

Write-Host ([Environment]::NewLine + "=== Démarrage uniquement des deux services manquants ===") -ForegroundColor Cyan
Start-ServiceIfMissing -Module "notification-service" -Port 8085 -Label "Notification-Service" -Dependencies @(8080, 8761, 9092, 5434)
Start-ServiceIfMissing -Module "ai-agent-service" -Port 8090 -Label "AI Agent" -Dependencies @(8080, 8761, 5435, 11434)

Write-Host ([Environment]::NewLine + "=== Health checks et enregistrement Eureka ===") -ForegroundColor Cyan
foreach ($item in @(
    @{ Name = "Notification-Service"; Port = 8085; App = "NOTIFICATION-SERVICE" },
    @{ Name = "AI Agent"; Port = 8090; App = "AI-AGENT-SERVICE" }
)) {
    if (-not (Test-TcpPort $item.Port)) {
        Write-Host "[FAIL] $($item.Name) : service indisponible." -ForegroundColor Red
        continue
    }
    try {
        $health = Invoke-RestMethod -Uri "http://localhost:$($item.Port)/actuator/health" -TimeoutSec 5
        Write-Host "[HEALTH] $($item.Name) : $($health.status)" -ForegroundColor Green
    } catch {
        Write-Host "[WARN] $($item.Name) : port ouvert, health endpoint non confirmé ($($_.Exception.Message))." -ForegroundColor Yellow
    }
    try {
        $null = Invoke-RestMethod -Uri "http://localhost:8761/eureka/apps/$($item.App)" -Headers @{ Accept = "application/json" } -TimeoutSec 5
        Write-Host "[EUREKA] $($item.Name) enregistré." -ForegroundColor Green
    } catch {
        Write-Host "[WARN] $($item.Name) n'apparaît pas encore dans Eureka." -ForegroundColor Yellow
    }
}

Write-Host ([Environment]::NewLine + "=== Tests anonymes (401 attendu) ===") -ForegroundColor Cyan
function Test-AnonymousStatus([string]$Name, [string]$Method, [string]$Url, [string]$Body = "") {
    try {
        if ($Body) {
            $null = Invoke-WebRequest -Method $Method -Uri $Url -ContentType "application/json" -Body $Body -TimeoutSec 10 -UseBasicParsing
            $status = 200
        } else {
            $null = Invoke-WebRequest -Method $Method -Uri $Url -TimeoutSec 10 -UseBasicParsing
            $status = 200
        }
    } catch {
        if ($_.Exception.Response) { $status = [int]$_.Exception.Response.StatusCode }
        else { $status = 0 }
    }
    if ($status -eq 401) {
        Write-Host "[PASS] $Name : HTTP 401" -ForegroundColor Green
    } elseif ($status -eq 0) {
        Write-Host "[SKIP] $Name : endpoint inaccessible." -ForegroundColor Yellow
    } else {
        Write-Host "[CHECK] $Name : HTTP $status (401 attendu)." -ForegroundColor Yellow
    }
}

Test-AnonymousStatus "Notification direct" "GET" "http://localhost:8085/api/notifications/mine"
Test-AnonymousStatus "AI Agent direct" "POST" "http://localhost:8090/api/ai/chat" '{"message":"tarifs"}'
Test-AnonymousStatus "Notification via Gateway" "GET" "http://localhost:8880/notification-service/api/notifications/mine"
Test-AnonymousStatus "AI Agent via Gateway" "POST" "http://localhost:8880/ai-agent-service/api/ai/chat" '{"message":"tarifs"}'

Write-Host ([Environment]::NewLine + "Terminé. Aucun conteneur, volume, compte ou donnée métier n'a été supprimé ou modifié.") -ForegroundColor Cyan
Write-Host "Si un service n'a pas démarré, consulter sa fenêtre PowerShell Maven avant toute autre action."

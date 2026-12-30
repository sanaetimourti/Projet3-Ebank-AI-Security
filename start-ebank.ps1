[CmdletBinding()]
param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $Root
$LogDir = Join-Path $Root 'logs'
New-Item -ItemType Directory -Force -Path $LogDir | Out-Null

function Test-Port([int]$Port) {
  return [bool](Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue | Select-Object -First 1)
}
function Wait-Port([int]$Port,[string]$Name,[int]$Seconds=90) {
  for($i=0;$i -lt $Seconds;$i++){ if(Test-Port $Port){ Write-Host "[OK] $Name ($Port)" -ForegroundColor Green; return }; Start-Sleep 1 }
  throw "$Name n'a pas démarré sur le port $Port. Journaux: $LogDir"
}
function Start-Jar([string]$Name,[int]$Port,[string]$Jar,[string]$JvmArgs) {
  if(Test-Port $Port){ Write-Host "[OK] $Name déjà actif"; return }
  $path=Join-Path $Root $Jar
  if(!(Test-Path $path)){ throw "JAR introuvable: $path" }
  $out=Join-Path $LogDir "$Name.out.log"; $err=Join-Path $LogDir "$Name.err.log"
  $launchArgs=$JvmArgs + ' -jar "' + $path + '"'
  Start-Process -FilePath 'java' -ArgumentList $launchArgs -WorkingDirectory $Root -RedirectStandardOutput $out -RedirectStandardError $err -WindowStyle Hidden | Out-Null
  Wait-Port $Port $Name 120
}
function Set-KeycloakClient {
  $token=Invoke-RestMethod -Method Post -Uri 'http://localhost:8080/realms/master/protocol/openid-connect/token' -ContentType 'application/x-www-form-urlencoded' -Body @{username='admin';password='admin';grant_type='password';client_id='admin-cli'} -TimeoutSec 20
  $headers=@{Authorization="Bearer $($token.access_token)"}
  $clients=Invoke-RestMethod -Uri 'http://localhost:8080/admin/realms/ebank/clients?clientId=ebank-angular' -Headers $headers -TimeoutSec 20
  if(!$clients -or !$clients[0].id){ throw 'Client ebank-angular introuvable dans le realm ebank.' }
  $client=$clients[0]
  $client.redirectUris=@('http://localhost:4200/*')
  $client.webOrigins=@('http://localhost:4200')
  if(!$client.attributes){$client | Add-Member -MemberType NoteProperty -Name attributes -Value ([pscustomobject]@{}) -Force}
  $client.attributes | Add-Member -MemberType NoteProperty -Name 'pkce.code.challenge.method' -Value 'S256' -Force
  $client.attributes | Add-Member -MemberType NoteProperty -Name 'post.logout.redirect.uris' -Value 'http://localhost:4200/*' -Force
  $body=$client | ConvertTo-Json -Depth 30
  Invoke-RestMethod -Method Put -Uri "http://localhost:8080/admin/realms/ebank/clients/$($client.id)" -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 20 | Out-Null
  Write-Host '[OK] Client Keycloak configuré pour 4200 (login + logout).' -ForegroundColor Green
}

Write-Host ''
Write-Host 'E-BANK | DÉMARRAGE AUTOMATIQUE' -ForegroundColor Cyan
Write-Host 'Une seule commande pour lancer toute la plateforme.' -ForegroundColor DarkGray
foreach($cmd in @('java','docker','npm')){if(!(Get-Command $cmd -ErrorAction SilentlyContinue)){throw "$cmd est requis et doit être dans PATH."}}

Write-Host '[1/6] Docker: PostgreSQL, PGVector, Kafka et Keycloak' -ForegroundColor Cyan
docker compose -f docker-compose.credit.yml up -d
Wait-Port 8080 'Keycloak' 120
Wait-Port 5433 'PostgreSQL Credit' 60
Wait-Port 5434 'PostgreSQL Notifications' 60
Wait-Port 5435 'PGVector' 60
Wait-Port 9092 'Kafka' 60

Write-Host '[2/6] Ollama et modèles locaux' -ForegroundColor Cyan
if(!(Test-Port 11434)){
  $ollama=Get-Command ollama -ErrorAction SilentlyContinue
  if(!$ollama){throw 'Ollama absent. Installe Ollama avant le premier lancement.'}
  Start-Process -FilePath $ollama.Source -ArgumentList 'serve' -WindowStyle Hidden -RedirectStandardOutput (Join-Path $LogDir 'ollama.out.log') -RedirectStandardError (Join-Path $LogDir 'ollama.err.log') | Out-Null
}
Wait-Port 11434 'Ollama' 60
$tags=Invoke-RestMethod -Uri 'http://localhost:11434/api/tags' -TimeoutSec 20
$modelNames=@($tags.models | ForEach-Object {$_.name})
foreach($model in @('qwen2.5:3b-instruct','nomic-embed-text:latest')){
  if($modelNames -notcontains $model){Write-Host "Installation du modèle $model..." -ForegroundColor Yellow; ollama pull $model}
}

Write-Host '[3/6] Libération des JAR puis build Maven' -ForegroundColor Cyan
if(!$SkipBuild){
  # Les JAR ne peuvent pas être remplacés si un ancien service Java les utilise.
  $jarNames=@('discovery-service-1.0.0-SNAPSHOT.jar','credit-service-1.0.0-SNAPSHOT.jar','notification-service-1.0.0-SNAPSHOT.jar','ai-agent-service-1.0.0-SNAPSHOT.jar','api-gateway-1.0.0-SNAPSHOT.jar')
  $javaProcesses=Get-CimInstance Win32_Process -Filter "Name='java.exe' OR Name='javaw.exe'" -ErrorAction SilentlyContinue
  foreach($proc in $javaProcesses){
    if($proc.CommandLine -and ($jarNames | Where-Object {$proc.CommandLine.Contains($_)})){
      Write-Host "Arrêt de l'ancien service utilisant un JAR du projet (PID $($proc.ProcessId))..." -ForegroundColor Yellow
      Stop-Process -Id $proc.ProcessId -Force -ErrorAction SilentlyContinue
    }
  }
  Start-Sleep -Seconds 3
  # Nettoie uniquement les artefacts Maven générés; aucune donnée Docker n'est touchée.
  foreach($module in @('discovery-service','credit-service','notification-service','ai-agent-service','api-gateway')){
    $target=Join-Path $Root "$module\target"
    $original=Join-Path $target "$($module)-1.0.0-SNAPSHOT.jar.original"
    if(Test-Path $original){Remove-Item -LiteralPath $original -Force -ErrorAction SilentlyContinue}
  }
  $env:MAVEN_OPTS='-Xms64m -Xmx512m -XX:+UseSerialGC -XX:MaxMetaspaceSize=192m'
  & (Join-Path $Root 'mvnw.cmd') -pl discovery-service,credit-service,notification-service,ai-agent-service,api-gateway -am clean package -DskipTests
  if($LASTEXITCODE -ne 0){throw 'Build Maven échoué. Consultez les logs Maven; les données Docker sont conservées.'}
}

Write-Host '[4/6] Configuration Keycloak' -ForegroundColor Cyan
$realmReady=$false
for($i=0;$i -lt 30;$i++){try{$null=Invoke-RestMethod -Uri 'http://localhost:8080/realms/ebank/.well-known/openid-configuration' -TimeoutSec 4;$realmReady=$true;break}catch{};Start-Sleep 2}
if(!$realmReady){throw 'Le realm ebank ne répond pas. Vérifiez le conteneur Keycloak.'}
try { Set-KeycloakClient } catch { Write-Warning "Auto-configuration Keycloak non terminée: $($_.Exception.Message)" }

Write-Host '[5/6] Microservices Spring Boot' -ForegroundColor Cyan
Start-Jar 'discovery-service' 8761 'discovery-service\target\discovery-service-1.0.0-SNAPSHOT.jar' '-Xms32m -Xmx160m -XX:+UseSerialGC'
Start-Jar 'credit-service' 8084 'credit-service\target\credit-service-1.0.0-SNAPSHOT.jar' '-Xms32m -Xmx256m -XX:+UseSerialGC -XX:MaxMetaspaceSize=160m'
Start-Jar 'notification-service' 8085 'notification-service\target\notification-service-1.0.0-SNAPSHOT.jar' '-Xms32m -Xmx256m -XX:+UseSerialGC -XX:MaxMetaspaceSize=160m'
Start-Jar 'ai-agent-service' 8090 'ai-agent-service\target\ai-agent-service-1.0.0-SNAPSHOT.jar' '-Xms32m -Xmx320m -XX:+UseSerialGC -XX:MaxMetaspaceSize=192m'
Start-Jar 'api-gateway' 8880 'api-gateway\target\api-gateway-1.0.0-SNAPSHOT.jar' '-Xms32m -Xmx256m -XX:+UseSerialGC -XX:MaxMetaspaceSize=160m'
foreach($entry in @(@{Name='Credit';Url='http://localhost:8084/actuator/health'},@{Name='Notifications';Url='http://localhost:8085/actuator/health'},@{Name='AI Agent';Url='http://localhost:8090/actuator/health'},@{Name='Gateway';Url='http://localhost:8880/actuator/health'})){
  $healthy=$false
  for($i=0;$i -lt 30;$i++){try{$h=Invoke-RestMethod -Uri $entry.Url -TimeoutSec 4;if($h.status -eq 'UP'){$healthy=$true;break}}catch{};Start-Sleep 2}
  if(!$healthy){throw "$($entry.Name) health check échoué. Consultez $LogDir"}
  Write-Host "[OK] $($entry.Name) UP" -ForegroundColor Green
}

Write-Host '[6/6] Angular sur localhost:4200' -ForegroundColor Cyan
$frontend=Join-Path $Root 'frontend-angular'
if(!(Test-Path (Join-Path $frontend 'node_modules'))){Push-Location $frontend; npm install; if($LASTEXITCODE -ne 0){Pop-Location;throw 'npm install échoué.'};Pop-Location}
foreach($port in @(4200,61650)){
  if(Test-Port $port){
    $listener=Get-NetTCPConnection -State Listen -LocalPort $port | Select-Object -First 1
    $proc=Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)" -ErrorAction SilentlyContinue
    if($proc -and $proc.CommandLine -match 'angular|ng serve|frontend-angular'){Stop-Process -Id $listener.OwningProcess -Force;Start-Sleep 2}
    elseif($port -eq 4200){throw 'Le port 4200 est occupé par un autre programme. Fermez-le puis relancez.'}
  }
}
$npm=(Get-Command npm.cmd -ErrorAction SilentlyContinue).Source
Start-Process -FilePath $npm -ArgumentList 'start' -WorkingDirectory $frontend -RedirectStandardOutput (Join-Path $LogDir 'angular.out.log') -RedirectStandardError (Join-Path $LogDir 'angular.err.log') -WindowStyle Hidden | Out-Null
Wait-Port 4200 'Angular' 120

Write-Host ''
Write-Host 'E-BANK EST DÉMARRÉ : http://localhost:4200' -ForegroundColor Green
Write-Host 'Comptes démo: client.demo et conseiller.demo (mots de passe définis dans le realm).' -ForegroundColor Cyan
Write-Host "Logs: $LogDir" -ForegroundColor DarkGray
Start-Process 'http://localhost:4200'

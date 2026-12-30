# E-Bank — Local demo

## Windows startup

Prerequisites: Docker Desktop, Java 21, Node.js/npm and Ollama.

From the repository folder, start the local stack with this single command in PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .\start-ebank.ps1
```

The launcher starts Docker dependencies, checks Ollama models, builds and starts the backend services, then starts Angular on http://localhost:4200. Logs are written to the `logs` folder. Existing Docker volumes are preserved.

## Local services

- Angular: http://localhost:4200
- Keycloak: http://localhost:8080
- Eureka: http://localhost:8761
- Credit service: http://localhost:8084
- Notification service: http://localhost:8085
- AI Agent: http://localhost:8090
- API Gateway: http://localhost:8880
- Ollama: http://localhost:11434

This is an educational local demo. Do not expose development credentials or services to the public internet.

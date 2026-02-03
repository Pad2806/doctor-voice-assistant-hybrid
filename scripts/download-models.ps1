# ============================================
# Doctor Voice Pro - Model Download Script
# Run this BEFORE deployment (requires internet)
# ============================================

param(
    [switch]$SkipWhisper,
    [switch]$SkipOllama,
    [switch]$Server  # Use this flag for server deployment (70B model)
)

$ErrorActionPreference = "Stop"

Write-Host @"
╔══════════════════════════════════════════════════════════════╗
║     Doctor Voice Pro - Model Download Script                 ║
║     Run this BEFORE deployment (requires internet)           ║
╚══════════════════════════════════════════════════════════════╝
"@ -ForegroundColor Cyan

# Check Docker is running
Write-Host "`n🔍 Checking Docker..." -ForegroundColor Yellow
try {
    docker info | Out-Null
    Write-Host "✅ Docker is running" -ForegroundColor Green
} catch {
    Write-Host "❌ Docker is not running. Please start Docker Desktop." -ForegroundColor Red
    exit 1
}

# Create directories
Write-Host "`n📁 Creating directories..." -ForegroundColor Yellow
$dirs = @("models/phowhisper", "models/ollama", "uploads", "logs", "certs")
foreach ($dir in $dirs) {
    if (-not (Test-Path $dir)) {
        New-Item -ItemType Directory -Path $dir -Force | Out-Null
        Write-Host "  Created: $dir"
    }
}

# Download PhoWhisper model
if (-not $SkipWhisper) {
    Write-Host "`n📦 Downloading PhoWhisper-large model (~3GB)..." -ForegroundColor Yellow
    Write-Host "   This model is optimized for Vietnamese speech recognition" -ForegroundColor Gray
    
    # Create a temp Python script to download
    $pythonScript = @"
from transformers import pipeline
import torch
print('Loading PhoWhisper-large...')
device = 'cuda' if torch.cuda.is_available() else 'cpu'
print(f'Using device: {device}')
pipe = pipeline('automatic-speech-recognition', model='vinai/PhoWhisper-large', device=device)
print('✅ PhoWhisper-large downloaded and cached!')
"@
    
    try {
        $pythonScript | python -
        Write-Host "✅ PhoWhisper-large downloaded successfully!" -ForegroundColor Green
    } catch {
        Write-Host "⚠️ Failed to download PhoWhisper. Make sure Python and transformers are installed." -ForegroundColor Yellow
        Write-Host "   Run: pip install transformers torch accelerate" -ForegroundColor Gray
    }
}

# Download Ollama model
if (-not $SkipOllama) {
    if ($Server) {
        $model = "llama3:70b"
        $modelSize = "~40GB"
    } else {
        $model = "llama3:8b-instruct-q4_0"
        $modelSize = "~4GB"
    }
    
    Write-Host "`n📦 Downloading Ollama $model ($modelSize)..." -ForegroundColor Yellow
    
    try {
        docker run --rm -v "${PWD}/models/ollama:/root/.ollama" ollama/ollama pull $model
        Write-Host "✅ Ollama $model downloaded successfully!" -ForegroundColor Green
    } catch {
        Write-Host "⚠️ Failed to download Ollama model." -ForegroundColor Yellow
    }
}

# Generate SSL certificates
Write-Host "`n🔐 Checking SSL certificates..." -ForegroundColor Yellow
if (-not (Test-Path "certs/server.crt") -or -not (Test-Path "certs/server.key")) {
    Write-Host "   Generating self-signed SSL certificates..." -ForegroundColor Gray
    
    # Check if mkcert is available
    $mkcertAvailable = Get-Command mkcert -ErrorAction SilentlyContinue
    
    if ($mkcertAvailable) {
        Push-Location certs
        mkcert -key-file server.key -cert-file server.crt localhost 127.0.0.1
        Pop-Location
        Write-Host "✅ SSL certificates generated with mkcert!" -ForegroundColor Green
    } else {
        # Generate with OpenSSL if available
        $opensslAvailable = Get-Command openssl -ErrorAction SilentlyContinue
        if ($opensslAvailable) {
            openssl req -x509 -nodes -days 365 -newkey rsa:2048 `
                -keyout certs/server.key -out certs/server.crt `
                -subj "/CN=localhost" 2>$null
            Write-Host "✅ SSL certificates generated with OpenSSL!" -ForegroundColor Green
        } else {
            Write-Host "⚠️ Neither mkcert nor openssl found. Please install one:" -ForegroundColor Yellow
            Write-Host "   - mkcert: choco install mkcert" -ForegroundColor Gray
            Write-Host "   - openssl: choco install openssl" -ForegroundColor Gray
        }
    }
} else {
    Write-Host "✅ SSL certificates already exist" -ForegroundColor Green
}

# Summary
Write-Host @"

╔══════════════════════════════════════════════════════════════╗
║                    ✅ Setup Complete!                        ║
╚══════════════════════════════════════════════════════════════╝

Next steps:
1. Disconnect from internet (for offline testing)
2. Run: docker-compose up -d
3. Access: https://localhost

To upgrade to server mode (LLaMA3 70B):
- Edit .env: OLLAMA_MODEL=llama3:70b
- Run: .\scripts\download-models.ps1 -Server

"@ -ForegroundColor Cyan

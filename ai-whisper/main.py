"""
PhoWhisper Vietnamese Speech-to-Text Service
Optimized for Vietnamese medical conversations
"""
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from transformers import pipeline
import tempfile
import os
import torch
import logging
from typing import List, Dict, Any

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="PhoWhisper Vietnamese STT",
    description="Speech-to-Text service optimized for Vietnamese using VinAI's PhoWhisper",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global model variable
model = None

@app.on_event("startup")
async def load_model():
    """Load PhoWhisper model on startup"""
    global model
    
    device = "cuda" if torch.cuda.is_available() else "cpu"
    logger.info(f"Loading PhoWhisper-large on {device}...")
    
    try:
        model = pipeline(
            "automatic-speech-recognition",
            model="vinai/PhoWhisper-large",
            device=device,
            torch_dtype=torch.float16 if device == "cuda" else torch.float32
        )
        logger.info("✅ PhoWhisper-large loaded successfully!")
    except Exception as e:
        logger.error(f"❌ Failed to load model: {e}")
        raise


@app.post("/transcribe")
async def transcribe(file: UploadFile = File(...)) -> Dict[str, Any]:
    """
    Transcribe audio file to Vietnamese text
    
    Returns:
        - text: Full transcription
        - segments: List of segments with timestamps
        - model: Model name used
        - language: Detected/forced language
    """
    if model is None:
        raise HTTPException(status_code=503, detail="Model not loaded")
    
    # Validate file type
    allowed_types = ["audio/wav", "audio/wave", "audio/x-wav", "audio/mpeg", 
                     "audio/mp3", "audio/webm", "audio/ogg", "application/octet-stream"]
    if file.content_type not in allowed_types:
        logger.warning(f"Received file with content type: {file.content_type}")
    
    # Save to temp file
    suffix = os.path.splitext(file.filename)[1] or ".wav"
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        content = await file.read()
        tmp.write(content)
        tmp_path = tmp.name
    
    try:
        logger.info(f"🎤 Transcribing: {file.filename} ({len(content)} bytes)")
        
        # Run transcription with timestamps
        result = model(tmp_path, return_timestamps=True)
        
        # Extract segments
        segments: List[Dict] = []
        if "chunks" in result:
            for chunk in result["chunks"]:
                segments.append({
                    "start": chunk["timestamp"][0] if chunk["timestamp"][0] else 0,
                    "end": chunk["timestamp"][1] if chunk["timestamp"][1] else 0,
                    "text": chunk["text"].strip()
                })
        
        logger.info(f"✅ Transcription complete: {len(result['text'])} chars, {len(segments)} segments")
        
        return {
            "text": result["text"],
            "segments": segments,
            "model": "vinai/PhoWhisper-large",
            "language": "vi"
        }
        
    except Exception as e:
        logger.error(f"❌ Transcription error: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
    finally:
        # Cleanup temp file
        if os.path.exists(tmp_path):
            os.unlink(tmp_path)


@app.get("/health")
def health() -> Dict[str, Any]:
    """Health check endpoint"""
    device = "cuda" if torch.cuda.is_available() else "cpu"
    cuda_available = torch.cuda.is_available()
    
    return {
        "status": "ok" if model is not None else "loading",
        "model": "vinai/PhoWhisper-large",
        "device": device,
        "cuda_available": cuda_available,
        "cuda_device": torch.cuda.get_device_name(0) if cuda_available else None,
        "mode": "offline"
    }


@app.get("/")
def root():
    """Root endpoint"""
    return {
        "service": "PhoWhisper Vietnamese STT",
        "version": "1.0.0",
        "docs": "/docs"
    }

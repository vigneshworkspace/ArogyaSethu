from fastapi import FastAPI

app = FastAPI(title="Arogya Sethu AI Gateway", version="0.0.1-placeholder")


@app.get("/health")
def health():
    # Real slot statuses arrive with Stage 2/3; shape matches §12.
    return {
        "status": "placeholder",
        "slots": {
            "gemini": "missing-key",
            "stt": "not-installed",
            "tts": "not-installed",
            "tree": "stub",
            "redflags": "none",
        },
    }

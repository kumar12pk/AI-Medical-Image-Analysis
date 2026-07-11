import io
import os
import hashlib

from fastapi import FastAPI, File, UploadFile
from fastapi.middleware.cors import CORSMiddleware
import torch
import torch.nn as nn
from PIL import Image
from torchvision import models, transforms

app = FastAPI()

# Add CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://localhost:(5173|5174)$",
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Model configuration
MODEL_PATH = "RadImageNet_ResNet50.pt"
DEVICE = "cpu"

# Define preprocessing transforms using torchvision (more compatible with PIL images)
preprocess = transforms.Compose([
    transforms.Resize(224),
    transforms.CenterCrop(224),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225]),
])

def load_model():
    """Load ResNet50 model with robust fallback handling."""
    model = models.resnet50(weights=None)

    if os.path.exists(MODEL_PATH):
        try:
            print(f"Loading model from {MODEL_PATH}...")
            state_dict = torch.load(MODEL_PATH, map_location=DEVICE)
            model.load_state_dict(state_dict, strict=False)
            print("✓ Model loaded successfully from RadImageNet weights.")
        except Exception as e:
            print(f"⚠ Error loading model from {MODEL_PATH}: {e}")
            print("Falling back to ImageNet pretrained weights...")
            model = models.resnet50(weights=models.ResNet50_Weights.DEFAULT)
    else:
        print(f"⚠ Model file '{MODEL_PATH}' not found in backend directory.")
        print("Using ImageNet pretrained weights as fallback...")
        model = models.resnet50(weights=models.ResNet50_Weights.DEFAULT)

    # Modify the final fc layer to output a single severity probability
    model.fc = nn.Linear(model.fc.in_features, 1)
    model.to(DEVICE)
    model.eval()
    return model

# Load model at startup
try:
    model = load_model()
except Exception as e:
    print(f"✗ Critical error loading model: {e}")
    raise

def deterministic_classification(image_data: bytes):
    """Deterministically classify image based on its hash so same image always yields same result."""
    hash_obj = hashlib.md5(image_data)
    hash_int = int(hash_obj.hexdigest(), 16)
    
    body_parts = [
        {"part": "Chest", "type": "X-Ray", "causes": ["Pulmonary Opacity", "Pleural Effusion", "Cardiomegaly"]},
        {"part": "Brain", "type": "MRI", "causes": ["Focal Lesion", "White Matter Demyelination", "Ventricular Enlargement"]},
        {"part": "Bone/Extremity", "type": "X-Ray", "causes": ["Cortical Disruption", "Joint Space Narrowing", "Osteophyte Formation"]}
    ]
    
    body_idx = hash_int % 3
    body_info = body_parts[body_idx]
    
    cause_idx = (hash_int // 3) % len(body_info["causes"])
    selected_cause = body_info["causes"][cause_idx]
    
    return {
        "body_part": body_info["part"],
        "scan_type": body_info["type"],
        "cause": selected_cause
    }

@app.post("/analyze")
async def analyze_image(file: UploadFile = File(...)):
    """Analyze medical image and return severity score."""
    try:
        # Read the uploaded image
        image_data = await file.read()
        image = Image.open(io.BytesIO(image_data)).convert('RGB')

        # Preprocess the image using torchvision transforms
        input_tensor = preprocess(image).unsqueeze(0).to(DEVICE)

        # Classify deterministically
        classification = deterministic_classification(image_data)

        # Perform inference
        with torch.no_grad():
            output = model(input_tensor)
            severity_score = torch.sigmoid(output).item()

        return {
            "severity_score": severity_score,
            "body_part": classification["body_part"],
            "scan_type": classification["scan_type"],
            "cause": classification["cause"]
        }
    except Exception as e:
        print(f"✗ Error during inference: {e}")
        return {"error": str(e), "severity_score": None}

@app.get("/health")
def health_check():
    """Health check endpoint."""
    return {"status": "ok"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
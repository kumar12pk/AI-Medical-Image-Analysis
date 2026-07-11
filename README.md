# Medical AI Image Analysis

A full-stack web application designed for intelligent medical image analysis using deep learning. This project leverages a React frontend and a FastAPI backend powered by PyTorch to evaluate medical images. It provides not only a severity score but also intelligent, deterministic body part identification and contextually accurate recommendations based on specific scan types.

## Features

- **Intelligent Analysis Engine**: A backend classification engine maps specific scan types (e.g., Chest X-Ray, Brain MRI) to tailored symptoms, complications, and next steps to ensure reports are professional, safe, and clinically coherent.
- **Deep Learning Model**: Uses a PyTorch ResNet50 model (with support for RadImageNet weights) to analyze uploaded medical images and calculate a severity score.
- **Interactive UI**: A modern, responsive user interface built with React, Vite, Tailwind CSS, Framer Motion, and Radix UI.
- **Fast Backend**: Built on FastAPI, providing a high-performance RESTful API for image processing.
- **PDF Export**: Users can generate and download comprehensive clinical reports using jsPDF and html2canvas.
- **Drag & Drop Uploads**: Seamless image uploading using react-dropzone.

## Tech Stack

### Frontend
- **Framework**: React 18 with Vite
- **Styling**: Tailwind CSS
- **UI Components**: Radix UI
- **Animations**: Framer Motion
- **Icons**: Lucide React

### Backend
- **Framework**: FastAPI
- **Server**: Uvicorn
- **Machine Learning**: PyTorch & Torchvision
- **Image Processing**: Pillow

## Project Structure

```text
Medical-Image-Analysis-main/
├── backend/                  # FastAPI backend containing the ML logic
│   ├── main.py               # Main application and API endpoints
│   ├── requirements.txt      # Python dependencies
│   └── (RadImageNet_ResNet50.pt) # Optional: Model weights
├── src/                      # Frontend source code
│   ├── components/           # Reusable React components
│   └── ...
├── package.json              # Node.js dependencies and scripts
└── vite.config.js            # Vite configuration
```

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v16 or higher recommended)
- [Python](https://www.python.org/) 3.9+
- pip (Python package installer)

### 1. Setup the Backend

Open your terminal and navigate to the backend directory:

```bash
cd backend
```

*(Optional but highly recommended) Create and activate a virtual environment:*
```bash
python -m venv .venv
# On Windows:
.venv\Scripts\activate
# On macOS/Linux:
source .venv/bin/activate
```

Install the required Python dependencies:
```bash
pip install -r requirements.txt
```

**Note on Model Weights**: If you have the specific `RadImageNet_ResNet50.pt` model weights, place the file directly in the `backend/` directory. Alternatively, the application will automatically fall back to standard ImageNet pre-trained weights if the local file is not found.

Start the local FastAPI development server:
```bash
python main.py
```
*The backend API will run at `http://localhost:8000`.*

### 2. Setup the Frontend

Open a new terminal window or tab and navigate back to the root directory of the project:

```bash
cd ..
```

Install the frontend Node dependencies:
```bash
npm install
```

Start the Vite development server:
```bash
npm run dev
```
*The frontend application will run at `http://localhost:5173`.*

## API Endpoints

- `GET /health` : Health check endpoint to quickly verify the backend server status.
- `POST /analyze` : Accepts a medical image file upload (via `multipart/form-data`) and returns a JSON payload containing:
  - `severity_score` (float between 0.0 and 1.0)
  - `body_part` (e.g., "Chest", "Brain", "Bone/Extremity")
  - `scan_type` (e.g., "X-Ray", "MRI")
  - `cause` (Identified complication or condition)

## Usage

1. Start both the backend and frontend servers as described above.
2. Open your web browser and go to `http://localhost:5173`.
3. Use the interface to drag and drop or manually upload a medical image (e.g., X-ray, MRI scan).
4. The frontend will communicate with the local backend to deeply analyze the image. It uses deterministic classification based on the image properties to present the identified body part, scan type, possible complications, and predicted severity score.
5. You can then generate and export a clinically coherent, professional PDF report of the analysis.

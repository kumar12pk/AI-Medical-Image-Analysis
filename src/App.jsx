import React, { useState, useCallback, useRef } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/use-toast";
import { Toaster } from "@/components/ui/toaster";
import MedicalReport from "@/components/MedicalReport";
import HospitalFinder from "@/components/HospitalFinder";

import {
  Upload,
  FileImage,
  Brain,
  Heart,
  AlertCircle,
  CheckCircle2,
  Download,
  ZoomIn,
  LucideFingerprint,
} from "lucide-react";
import {
  processImage,
  detectAnomalies,
  generateHeatmap,
} from "@/lib/imageProcessing";
import { downloadReport } from "@/lib/reportGenerator";
import { analyzeMedicalImage } from "@/lib/medicalAnalysis";

function App() {
  const [files, setFiles] = useState([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [analysisResult, setAnalysisResult] = useState(null);
  const [processedImage, setProcessedImage] = useState(null);
  const [heatmapOverlay, setHeatmapOverlay] = useState(null);
  const [medicalAnalysis, setMedicalAnalysis] = useState(null);
  const { toast } = useToast();
  const imageRef = useRef(null);

  const onDrop = useCallback((acceptedFiles) => {
    if (acceptedFiles?.length) {
      setFiles(acceptedFiles);
      handleAnalysis(acceptedFiles[0]);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      "image/*": [".png", ".jpg", ".jpeg", ".dcm"],
    },
    maxFiles: 1,
  });

  const handleAnalysis = async (file) => {
    setAnalyzing(true);
    setProgress(0);
    setAnalysisResult(null);
    setMedicalAnalysis(null);

    try {
      // Process image
      const processedImageData = await processImage(file);
      setProcessedImage(processedImageData.processedImageUrl);

      // Simulate analysis progress
      const interval = setInterval(() => {
        setProgress((prev) => {
          if (prev >= 100) {
            clearInterval(interval);
            return 100;
          }
          return prev + 2;
        });
      }, 100);

      // Run backend analysis First to get deterministic classification
      const backendResult = await analyzeMedicalImage(file);
      const normalizedConfidence = Math.min(
        Math.max(backendResult.severity_score * 100, 0),
        100
      );
      const severityLabel = normalizedConfidence >= 90 ? "Severe" : normalizedConfidence >= 80 ? "Moderate" : "Mild";

      // Detect anomalies specifically keyed to the identified cause
      const anomalies = detectAnomalies(
        processedImageData.width,
        processedImageData.height,
        backendResult.cause
      );

      // Generate heatmap based on these tailored anomalies
      const heatmap = generateHeatmap(
        processedImageData.width,
        processedImageData.height,
        anomalies
      );
      setHeatmapOverlay(heatmap);

      const conditions = {
        // Chest X-Ray specific causes
        "Pulmonary Opacity": {
          explanation: "Increased attenuation of lung parenchyma, potentially indicating fluid, infection, or structural abnormality.",
          symptoms: ["Coughing", "Shortness of breath", "Chest pain"],
          complications: ["Respiratory compromise", "Progression of underlying infection"],
          specialists: ["Pulmonologist", "Radiologist"],
          tests: ["Clinical correlation", "Follow-up Chest X-Ray", "Chest CT"],
          treatments: ["Consult primary care physician", "Further clinical evaluation"],
          lifestyle: ["Avoid smoke exposure", "Rest and monitor symptoms"]
        },
        "Pleural Effusion": {
          explanation: "Abnormal accumulation of fluid in the pleural space.",
          symptoms: ["Chest pain, especially upon deep breathing", "Dyspnea", "Dry cough"],
          complications: ["Lung compression", "Respiratory distress"],
          specialists: ["Pulmonologist", "Thoracic Surgeon"],
          tests: ["Thoracic Ultrasound", "Diagnostic Thoracentesis"],
          treatments: ["Medical evaluation required", "Possible fluid drainage if indicated clinically"],
          lifestyle: ["Elevate head while sleeping", "Consult healthcare provider"]
        },
        "Cardiomegaly": {
          explanation: "Enlargement of the cardiac silhouette.",
          symptoms: ["Fatigue", "Shortness of breath", "Edema"],
          complications: ["Heart failure", "Arrhythmias"],
          specialists: ["Cardiologist", "Primary Care Physician"],
          tests: ["Echocardiogram", "ECG", "BNP Blood Test"],
          treatments: ["Requires prompt cardiovascular assessment", "Follow physician management plan"],
          lifestyle: ["Low sodium diet", "Regular light exercise as permitted by doctor"]
        },
        // Brain MRI causes
        "Focal Lesion": {
          explanation: "Localized area of abnormal tissue density or damage in the brain.",
          symptoms: ["Headaches", "Focal neurological deficits", "Potential seizures"],
          complications: ["Neurological decline", "Increased intracranial pressure"],
          specialists: ["Neurologist", "Neurosurgeon"],
          tests: ["Contrast-enhanced MRI", "Neurological exam"],
          treatments: ["Immediate neurological consultation required", "Specific plan dependent on clinical findings"],
          lifestyle: ["Adhere strictly to medical advice", "Monitor for acute state changes"]
        },
        "White Matter Demyelination": {
          explanation: "Areas of signal abnormality indicating potential loss of myelin sheath.",
          symptoms: ["Vision changes", "Muscle weakness", "Coordination difficulties"],
          complications: ["Progressive neurological disability", "Cognitive changes"],
          specialists: ["Neurologist (MS Specialist)"],
          tests: ["Lumbar puncture", "Evoked potentials test"],
          treatments: ["Neurological evaluation", "Symptom management"],
          lifestyle: ["Stress reduction", "Physical therapy and stretching"]
        },
        "Ventricular Enlargement": {
          explanation: "Dilation of the cerebral ventricular system.",
          symptoms: ["Cognitive slowing", "Gait disturbances", "Urinary issues"],
          complications: ["Hydrocephalus", "Progressive cerebral atrophy"],
          specialists: ["Neurologist", "Neurosurgeon"],
          tests: ["Follow-up volumetric MRI", "CSF flow studies"],
          treatments: ["Neurosurgical consultation", "Clinical monitoring"],
          lifestyle: ["Ensure fall-prevention measures at home", "Regular medical follow-up"]
        },
        // Bone/Extremity X-Ray causes
        "Cortical Disruption": {
          explanation: "Break or fissure in the cortical bone, indicative of acute trauma.",
          symptoms: ["Acute pain", "Swelling", "Inability to bear weight"],
          complications: ["Malunion or non-union", "Secondary osteoarthritis"],
          specialists: ["Orthopedic Surgeon"],
          tests: ["Additional radiographic views", "CT scan if intra-articular"],
          treatments: ["Immobilization", "Orthopedic evaluation for possible surgical intervention"],
          lifestyle: ["Strict non-weight bearing", "Elevation of affected limb"]
        },
        "Joint Space Narrowing": {
          explanation: "Reduction in the normal distance between articulating bones.",
          symptoms: ["Stiffness (especially morning)", "Joint pain with activity", "Crepitus"],
          complications: ["Progressive osteoarthritis", "Severe functional limitation"],
          specialists: ["Rheumatologist", "Orthopedic Specialist"],
          tests: ["Weight-bearing X-rays", "Inflammatory markers (to rule out RA)"],
          treatments: ["Clinical evaluation", "Physical therapy"],
          lifestyle: ["Joint-sparing activities", "Weight management"]
        },
        "Osteophyte Formation": {
          explanation: "Bony outgrowths associated with the degeneration of joint cartilage.",
          symptoms: ["Limited range of motion", "Radiating pain if nerve compression occurs"],
          complications: ["Nerve impingement", "Chronic pain syndrome"],
          specialists: ["Orthopedic Specialist", "Physiatrist"],
          tests: ["MRI if neuropathy is suspected", "Functional assessment"],
          treatments: ["Symptomatic relief per physician's advice", "Physical evaluation"],
          lifestyle: ["Routine stretching", "Use of supportive braces or footwear as recommended"]
        }
      };

      const medicalFindings = anomalies.map((anomaly) => {
        // Fallback to Cortical Disruption if anomaly type not in the dictionary for some reason
        const condition = conditions[anomaly.type] || conditions["Cortical Disruption"];
        
        // Ensure the report includes the body_part from the backend.
        return {
          ...anomaly,
          confidence: normalizedConfidence,
          severity: severityLabel,
          body_part: backendResult.body_part, 
          scan_type: backendResult.scan_type,
          ...condition
        };
      });

      // Complete analysis
      setTimeout(() => {
        setAnalyzing(false);
        setAnalysisResult({ anomalies });
        setMedicalAnalysis(medicalFindings);
        toast({
          title: "Analysis Complete",
          description: `Detected ${anomalies.length} potential conditions.`,
          duration: 5000,
        });
      }, 5000);
    } catch (error) {
      console.error(error);
      toast({
        title: "Analysis Failed",
        description: "There was an error processing the image.",
        variant: "destructive",
        duration: 5000,
      });
      setAnalyzing(false);
    }
  };

  const handleDownloadReport = async () => {
    if (processedImage && medicalAnalysis) {
      try {
        await downloadReport(medicalAnalysis, processedImage);
        toast({
          title: "Report Downloaded",
          description:
            "Medical analysis report has been generated successfully.",
          duration: 3000,
        });
      } catch (error) {
        toast({
          title: "Download Failed",
          description: "Failed to generate the report.",
          variant: "destructive",
          duration: 5000,
        });
      }
    }
  };

  const recommendedSpecialists = medicalAnalysis 
    ? Array.from(new Set(medicalAnalysis.flatMap(f => f.specialists || []))) 
    : [];

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-100 to-gray-100 p-8">
      <div className="max-w-6xl mx-auto">
        <header className="text-center mb-12">
          <h1 className="text-4xl font-bold text-gray-900 mb-4">
            AI-Medical Image Analysis
          </h1>
          <p className="text-lg text-gray-600">
            Upload medical images for AI-powered analysis and diagnosis
            assistance
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-1 gap-8">
          <div className="space-y-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="bg-white rounded-xl shadow-lg p-6"
            >
              <div
                {...getRootProps()}
                className={`border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors
                  ${
                    isDragActive
                      ? "border-blue-500 bg-blue-50"
                      : "border-gray-300 hover:border-blue-400"
                  }`}
              >
                <input {...getInputProps()} />
                <Upload className="w-12 h-12 mx-auto mb-4 text-gray-400" />
                <p className="text-gray-600">
                  {isDragActive
                    ? "Drop the files here..."
                    : "Drag & drop medical images here, or click to select"}
                </p>
                <p className="text-sm text-gray-500 mt-2">
                  Supports DICOM, PNG, JPEG formats
                </p>
              </div>

              {files.length > 0 && (
                <div className="mt-6">
                  <h3 className="font-semibold mb-2">Selected File:</h3>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <FileImage className="w-4 h-4" />
                    {files[0].name}
                  </div>
                </div>
              )}

              {analyzing && (
                <div className="mt-6">
                  <div className="flex justify-between text-sm mb-2">
                    <span>Analysis Progress</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress value={progress} className="h-2" />
                </div>
              )}
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.2 }}
              className="bg-white rounded-xl shadow-lg p-6"
            >
              <h2 className="text-xl font-semibold mb-6">
                Analysis Capabilities
              </h2>
              <div className="space-y-4">
                <div className="flex items-start gap-3">
                  <Brain className="w-6 h-6 text-purple-500" />
                  <div>
                    <h3 className="font-medium">MRI Analysis</h3>
                    <p className="text-sm text-gray-600">
                      Detects neurological conditions and abnormalities
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Heart className="w-6 h-6 text-red-500" />
                  <div>
                    <h3 className="font-medium">ECG Analysis</h3>
                    <p className="text-sm text-gray-600">
                      Identifies cardiac rhythm irregularities
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <LucideFingerprint className="w-6 h-6 text-blue-500" />
                  <div>
                    <h3 className="font-medium">X-Ray Analysis</h3>
                    <p className="text-sm text-gray-600">
                      Detects pulmonary conditions and bone fractures
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 pt-6 border-t">
                <h3 className="font-semibold mb-4">Safety & Compliance</h3>
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    HIPAA Compliant
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <CheckCircle2 className="w-4 h-4 text-green-500" />
                    End-to-end Encryption
                  </div>
                  <div className="flex items-center gap-2 text-sm text-gray-600">
                    <AlertCircle className="w-4 h-4 text-amber-500" />
                    For assistance purposes only
                  </div>
                </div>
              </div>
            </motion.div>
          </div>

          <AnimatePresence>
            {processedImage && (
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                className="space-y-8"
              >
                <div className="bg-white rounded-xl shadow-lg p-6">
                  <div className="flex justify-between items-center mb-6">
                    <h2 className="text-xl font-semibold">Analysis Results</h2>
                    {medicalAnalysis && (
                      <Button
                        onClick={handleDownloadReport}
                        className="flex items-center gap-2"
                      >
                        <Download className="w-4 h-4" />
                        Download Report
                      </Button>
                    )}
                  </div>

                  <div className="relative rounded-lg overflow-hidden">
                    <img
                      ref={imageRef}
                      src={processedImage}
                      alt="Processed medical image"
                      className="w-[800px] h-auto"
                    />
                    {heatmapOverlay && (
                      <img
                        src={heatmapOverlay}
                        alt="Anomaly heatmap"
                        className="absolute top-0 left-0 w-full h-full pointer-events-none opacity-60"
                      />
                    )}
                  </div>

                  {medicalAnalysis && (
                    <MedicalReport analysis={medicalAnalysis} />
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="max-w-6xl mx-auto mt-8">
        <HospitalFinder recommendedSpecialists={recommendedSpecialists} />
      </div>
      <Toaster />
    </div>
  );
}

export default App;

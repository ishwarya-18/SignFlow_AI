import { useState, useEffect, useRef } from "react";
import "@/App.css";
import axios from "axios";
import Webcam from "react-webcam";
import { Hands } from "@mediapipe/hands";
import { Camera } from "@mediapipe/camera_utils";
import { drawConnectors, drawLandmarks } from "@mediapipe/drawing_utils";
import { motion, AnimatePresence } from "framer-motion";
import { Video, Mic, MicOff, Languages, Trash2, History, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

const LANGUAGES = [
  { code: "en", name: "English" },
  { code: "ta", name: "Tamil" },
  { code: "hi", name: "Hindi" },
  { code: "fr", name: "French" },
  { code: "es", name: "Spanish" },
  { code: "de", name: "German" },
];

const ASL_GESTURES = {
  'A': (landmarks) => {
    const thumb_tip = landmarks[4];
    const index_tip = landmarks[8];
    const middle_tip = landmarks[12];
    const ring_tip = landmarks[16];
    const pinky_tip = landmarks[20];
    const wrist = landmarks[0];
    
    const fingers_y = (index_tip.y + middle_tip.y + ring_tip.y + pinky_tip.y) / 4;
    return fingers_y > wrist.y + 0.1 && thumb_tip.x < wrist.x + 0.05;
  },
  'B': (landmarks) => {
    const thumb_tip = landmarks[4];
    const index_tip = landmarks[8];
    const middle_tip = landmarks[12];
    const ring_tip = landmarks[16];
    const pinky_tip = landmarks[20];
    const wrist = landmarks[0];
    
    return index_tip.y < wrist.y && middle_tip.y < wrist.y && ring_tip.y < wrist.y && pinky_tip.y < wrist.y;
  },
  'C': (landmarks) => {
    const thumb_tip = landmarks[4];
    const index_tip = landmarks[8];
    const wrist = landmarks[0];
    
    const curve = Math.abs(thumb_tip.x - index_tip.x) < 0.15;
    return curve && index_tip.y < wrist.y;
  },
};

function recognizeGesture(landmarks) {
  for (const [letter, checkFn] of Object.entries(ASL_GESTURES)) {
    if (checkFn(landmarks)) {
      return letter;
    }
  }
  return null;
}

function App() {
  const [recognizedText, setRecognizedText] = useState("");
  const [translatedText, setTranslatedText] = useState("");
  const [targetLanguage, setTargetLanguage] = useState("en");
  const [isDetecting, setIsDetecting] = useState(false);
  const [history, setHistory] = useState([]);
  const [showHistory, setShowHistory] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  
  const webcamRef = useRef(null);
  const canvasRef = useRef(null);
  const handsRef = useRef(null);
  const cameraRef = useRef(null);
  const lastDetectionTime = useRef(0);
  const lastGestureRef = useRef("");
  const gestureCountRef = useRef(0);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    try {
      const response = await axios.get(`${API}/history`);
      setHistory(response.data);
    } catch (error) {
      console.error("Failed to load history:", error);
    }
  };

  const startDetection = () => {
    if (!webcamRef.current) {
      toast.error("Camera not initialized");
      return;
    }
    
    try {
      const hands = new Hands({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
      });
      
      hands.setOptions({
        maxNumHands: 1,
        modelComplexity: 1,
        minDetectionConfidence: 0.7,
        minTrackingConfidence: 0.7,
      });
      
      hands.onResults(onResults);
      handsRef.current = hands;
      
      if (webcamRef.current && webcamRef.current.video) {
        const camera = new Camera(webcamRef.current.video, {
          onFrame: async () => {
            if (webcamRef.current && webcamRef.current.video) {
              await hands.send({ image: webcamRef.current.video });
            }
          },
          width: 1280,
          height: 720,
        });
        camera.start();
        cameraRef.current = camera;
      }
      
      setIsDetecting(true);
      setCameraError(null);
      toast.success("Hand detection started!");
    } catch (error) {
      console.error("Failed to start detection:", error);
      setCameraError(error.message);
      toast.error("Failed to start detection");
    }
  };

  const stopDetection = () => {
    if (cameraRef.current) {
      cameraRef.current.stop();
    }
    setIsDetecting(false);
    toast.info("Hand detection stopped");
  };

  const onResults = (results) => {
    if (!canvasRef.current) return;
    
    const canvasElement = canvasRef.current;
    const canvasCtx = canvasElement.getContext("2d");
    
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    if (results.multiHandLandmarks && results.multiHandLandmarks.length > 0) {
      const landmarks = results.multiHandLandmarks[0];
      
      canvasCtx.globalCompositeOperation = "source-over";
      
      drawConnectors(canvasCtx, landmarks, Hands.HAND_CONNECTIONS, {
        color: "rgba(255, 255, 255, 0.6)",
        lineWidth: 1,
      });
      drawLandmarks(canvasCtx, landmarks, {
        color: "#F59E0B",
        fillColor: "#10B981",
        radius: 3,
      });
      
      const now = Date.now();
      if (now - lastDetectionTime.current > 1500) {
        const gesture = recognizeGesture(landmarks);
        if (gesture) {
          if (gesture === lastGestureRef.current) {
            gestureCountRef.current += 1;
            if (gestureCountRef.current >= 2) {
              setRecognizedText(prev => prev + gesture);
              lastGestureRef.current = "";
              gestureCountRef.current = 0;
              toast.success(`Detected: ${gesture}`, { duration: 1000 });
            }
          } else {
            lastGestureRef.current = gesture;
            gestureCountRef.current = 1;
          }
          lastDetectionTime.current = now;
        }
      }
    }
    
    canvasCtx.restore();
  };

  const handleTranslate = async () => {
    if (!recognizedText.trim()) {
      toast.error("No text to translate");
      return;
    }
    
    try {
      const langName = LANGUAGES.find(l => l.code === targetLanguage)?.name || targetLanguage;
      const response = await axios.post(`${API}/translate`, {
        text: recognizedText,
        target_language: langName,
      });
      setTranslatedText(response.data.translated_text);
      loadHistory();
      toast.success("Translation complete!");
    } catch (error) {
      console.error("Translation failed:", error);
      toast.error("Translation failed");
    }
  };

  const handleSpeak = () => {
    if (!translatedText && !recognizedText) {
      toast.error("No text to speak");
      return;
    }
    
    const textToSpeak = translatedText || recognizedText;
    const utterance = new SpeechSynthesisUtterance(textToSpeak);
    
    const langCode = targetLanguage === "en" ? "en-US" : targetLanguage === "ta" ? "ta-IN" : targetLanguage === "hi" ? "hi-IN" : targetLanguage === "fr" ? "fr-FR" : targetLanguage === "es" ? "es-ES" : "de-DE";
    utterance.lang = langCode;
    
    window.speechSynthesis.speak(utterance);
    toast.info("Speaking...");
  };

  const handleClear = () => {
    setRecognizedText("");
    setTranslatedText("");
    lastGestureRef.current = "";
    gestureCountRef.current = 0;
    toast.info("Text cleared");
  };

  return (
    <div className="App">
      <div className="min-h-screen bg-warmStone dark:bg-zinc-950">
        <div className="grid grid-cols-12 gap-6 p-6 h-screen">
          <div className="col-span-9 flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-5xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>SignFlow AI</h1>
                <p className="text-zinc-600 dark:text-zinc-400 mt-1" style={{ fontFamily: 'Manrope, sans-serif' }}>Real-time sign language recognition & translation</p>
              </div>
              <div className="flex gap-3">
                {!isDetecting ? (
                  <Button data-testid="start-detection-btn" onClick={startDetection} size="lg" className="rounded-full bg-primary text-white hover:bg-primary/90 shadow-lg hover:shadow-xl transition-all active:scale-95">
                    <Video className="mr-2 h-5 w-5" />
                    Start Detection
                  </Button>
                ) : (
                  <Button data-testid="stop-detection-btn" onClick={stopDetection} size="lg" variant="destructive" className="rounded-full shadow-lg hover:shadow-xl transition-all active:scale-95">
                    <MicOff className="mr-2 h-5 w-5" />
                    Stop
                  </Button>
                )}
              </div>
            </div>
            
            <div className="relative flex-1 rounded-2xl overflow-hidden border-4 border-white/20 shadow-2xl bg-black">
              <Webcam
                ref={webcamRef}
                audio={false}
                className="w-full h-full object-cover"
                screenshotFormat="image/jpeg"
                videoConstraints={{
                  width: 1280,
                  height: 720,
                  facingMode: "user",
                }}
                onUserMediaError={(error) => {
                  console.error("Camera error:", error);
                  setCameraError("Camera access denied or not available");
                  toast.error("Camera access required");
                }}
              />
              <canvas
                ref={canvasRef}
                className="absolute top-0 left-0 w-full h-full"
                width={1280}
                height={720}
              />
              
              {cameraError && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/80 backdrop-blur-sm">
                  <div className="text-center p-8 bg-white/10 backdrop-blur-md rounded-xl border border-white/20">
                    <p className="text-white text-lg mb-2">Camera Error</p>
                    <p className="text-zinc-300 text-sm">{cameraError}</p>
                    <p className="text-zinc-400 text-xs mt-2">Please allow camera access to use this feature</p>
                  </div>
                </div>
              )}
              
              {isDetecting && !cameraError && (
                <div className="absolute top-4 right-4 px-4 py-2 rounded-full bg-accent/90 backdrop-blur-md text-white font-medium shadow-lg animate-pulse" data-testid="detecting-indicator">
                  <span className="inline-block w-2 h-2 rounded-full bg-white mr-2 animate-pulse"></span>
                  Detecting
                </div>
              )}
            </div>
          </div>
          
          <div className="col-span-3 flex flex-col gap-6">
            <Card className="p-6 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-sm" data-testid="recognized-text-card">
              <h3 className="text-lg font-semibold mb-3 text-zinc-900 dark:text-zinc-50" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Recognized Text</h3>
              <div className="min-h-[100px] p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800 text-2xl font-medium leading-relaxed text-zinc-900 dark:text-zinc-50" style={{ fontFamily: 'Manrope, sans-serif' }} data-testid="recognized-text">
                {recognizedText || "Start detecting to see text..."}
              </div>
              <div className="flex gap-2 mt-4">
                <Button data-testid="clear-text-btn" onClick={handleClear} variant="outline" size="sm" className="flex-1">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Clear
                </Button>
              </div>
            </Card>
            
            <Card className="p-6 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-sm" data-testid="translation-card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>Translation</h3>
                <Languages className="h-5 w-5 text-primary" />
              </div>
              
              <Select value={targetLanguage} onValueChange={setTargetLanguage}>
                <SelectTrigger data-testid="language-selector" className="mb-4">
                  <SelectValue placeholder="Select language" />
                </SelectTrigger>
                <SelectContent>
                  {LANGUAGES.map((lang) => (
                    <SelectItem key={lang.code} value={lang.code} data-testid={`lang-option-${lang.code}`}>
                      {lang.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              
              <div className="min-h-[100px] p-4 rounded-lg bg-zinc-50 dark:bg-zinc-800 text-xl font-medium leading-relaxed text-zinc-900 dark:text-zinc-50 mb-4" style={{ fontFamily: 'Manrope, sans-serif' }} data-testid="translated-text">
                {translatedText || "Translation will appear here..."}
              </div>
              
              <div className="flex gap-2">
                <Button data-testid="translate-btn" onClick={handleTranslate} className="flex-1 bg-primary text-white hover:bg-primary/90">
                  Translate
                </Button>
                <Button data-testid="speak-btn" onClick={handleSpeak} variant="outline">
                  <Play className="h-4 w-4" />
                </Button>
              </div>
            </Card>
            
            <Card className="flex-1 p-6 bg-white/80 dark:bg-zinc-900/80 backdrop-blur-md border border-zinc-200 dark:border-zinc-800 shadow-sm overflow-hidden" data-testid="history-card">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-lg font-semibold text-zinc-900 dark:text-zinc-50" style={{ fontFamily: 'Space Grotesk, sans-serif' }}>History</h3>
                <History className="h-5 w-5 text-primary" />
              </div>
              
              <div className="overflow-y-auto max-h-[300px] space-y-2">
                <AnimatePresence>
                  {history.length === 0 ? (
                    <p className="text-zinc-500 text-sm">No history yet</p>
                  ) : (
                    history.map((item, idx) => (
                      <motion.div
                        key={item.id || idx}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="p-3 rounded-lg bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700"
                        data-testid={`history-item-${idx}`}
                      >
                        <p className="text-sm font-medium text-zinc-900 dark:text-zinc-50">{item.text}</p>
                        <p className="text-xs text-zinc-500 mt-1">{item.translated_text} ({item.target_language})</p>
                      </motion.div>
                    ))
                  )}
                </AnimatePresence>
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
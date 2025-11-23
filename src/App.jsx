import React, { useState, useEffect, useRef } from 'react';
import { FileText, Download, Upload, RefreshCw, CheckCircle, Code, ScanLine, HelpCircle, Globe, Sparkles, Bot, X, MessageSquare, Zap, Key, Settings, Save, ChevronRight, AlertTriangle, Image as ImageIcon } from 'lucide-react';

// --- CẤU HÌNH HỆ THỐNG ---
const loadScript = (src) => {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
};

const UNICODE_TO_LATEX = {
  'α': '\\alpha', 'β': '\\beta', 'γ': '\\gamma', 'δ': '\\delta', 'ε': '\\epsilon',
  'θ': '\\theta', 'λ': '\\lambda', 'μ': '\\mu', 'π': '\\pi', 'σ': '\\sigma',
  'φ': '\\phi', 'ω': '\\omega', 'Δ': '\\Delta', 'Σ': '\\Sigma', 'Ω': '\\Omega',
  'ρ': '\\rho', 'τ': '\\tau', 'ψ': '\\psi', 'ζ': '\\zeta', 'η': '\\eta',
  '∫': '\\int', '∑': '\\sum', '∏': '\\prod', '√': '\\sqrt',
  '∞': '\\infty', '≈': '\\approx', '≠': '\\neq', '≤': '\\leq', '≥': '\\geq',
  '→': '\\rightarrow', '⇒': '\\Rightarrow', '⇔': '\\Leftrightarrow',
  '∈': '\\in', '∉': '\\notin', '∀': '\\forall', '∃': '\\exists', '⊂': '\\subset',
  '×': '\\times', '÷': '\\div', '±': '\\pm', '∂': '\\partial', '∇': '\\nabla',
  '·': '\\cdot', '°': '^\\circ', '∠': '\\angle', '⊥': '\\perp'
};

export default function WebApp() {
  const [file, setFile] = useState(null);
  const [extractedText, setExtractedText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [libLoaded, setLibLoaded] = useState(false);
  const [statusMsg, setStatusMsg] = useState("Đang khởi động hệ thống...");
  const [detectedType, setDetectedType] = useState(null);
  const [showGuide, setShowGuide] = useState(false);
  
  // AI State
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiSummary, setAiSummary] = useState("");
  const [showAiModal, setShowAiModal] = useState(false);
  
  // API Key State
  const [apiKey, setApiKey] = useState(() => localStorage.getItem("gemini_api_key") || "");
  const [tempApiKey, setTempApiKey] = useState(() => localStorage.getItem("gemini_api_key") || "");
  const [showApiInput, setShowApiInput] = useState(false);
  const [isKeySaved, setIsKeySaved] = useState(true);

  useEffect(() => {
    const initSystem = async () => {
      try {
        await Promise.all([
          loadScript("https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js"),
          loadScript("https://unpkg.com/docx@8.5.0/build/index.js"),
          loadScript("https://unpkg.com/tesseract.js@v2.1.0/dist/tesseract.min.js")
        ]);
        
        if (window.pdfjsLib) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
        }
        
        setLibLoaded(true);
        setStatusMsg("Sẵn sàng nhận file (PDF hoặc Ảnh).");
      } catch (error) {
        console.error("Lỗi tải thư viện:", error);
        setStatusMsg("Lỗi kết nối CDN. Vui lòng tải lại trang (F5).");
      }
    };
    initSystem();
  }, []);

  const handleTempKeyChange = (e) => {
    setTempApiKey(e.target.value);
    setIsKeySaved(false);
  };

  const saveApiKey = () => {
    if (tempApiKey.trim().length < 10) {
        alert("API Key có vẻ không hợp lệ (quá ngắn).");
        return;
    }
    setApiKey(tempApiKey);
    localStorage.setItem("gemini_api_key", tempApiKey);
    setIsKeySaved(true);
    alert("Đã lưu API Key thành công!");
  };

  const handleFileChange = (e) => {
    const selectedFile = e.target.files[0];
    if (selectedFile) {
        const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg'];
        if (validTypes.includes(selectedFile.type)) {
            setFile(selectedFile);
            setExtractedText("");
            setAiSummary("");
            setDetectedType(null);
            setProgress(0);
            setStatusMsg("Đã nhận file. Sẵn sàng chuyển đổi.");
        } else {
            alert("Vui lòng chọn file PDF hoặc Ảnh (PNG, JPG).");
        }
    }
  };

  // --- THUẬT TOÁN XỬ LÝ ---
  const advancedLatexProcessing = (text) => {
    let processed = text;
    processed = processed.replace(/([a-zA-Zà-ỹ])\s+(?=[a-zA-Zà-ỹ])/g, '$1');
    processed = processed.replace(/\|/g, 'I'); 
    processed = processed.replace(/©/g, ''); 
    processed = processed.replace(/([A-Z][a-z]?)(\d+)/g, (match, element, num) => `${element}_{${num}}`);
    processed = processed.replace(/\b([a-z])(\d+)\b/g, '$1^{$2}');

    Object.keys(UNICODE_TO_LATEX).forEach(key => {
      const regex = new RegExp(key, 'g');
      processed = processed.replace(regex, ` ${UNICODE_TO_LATEX[key]} `);
    });

    const mathPattern = /(\\[a-zA-Z]+|[a-zA-Z][_\^]\{?\d+\}?|[\+\-\=\/\*\(\)\d\^<>_]{3,})/g;
    
    processed = processed.replace(mathPattern, (match) => {
       if (/^[\d\.,\s\/]+$/.test(match)) return match; 
       if (match.includes("http")) return match; 
       const trimmed = match.trim();
       if (trimmed.length > 40 || trimmed.includes('\\sum') || trimmed.includes('\\int')) {
           return `\n$$${trimmed}$$\n`;
       }
       return `$${trimmed}$`;
    });

    return processed;
  };

  // Xử lý riêng cho file Ảnh (Direct OCR)
  const runImageOCR = async (imageFile) => {
    setStatusMsg("Đang khởi động bộ quét ảnh...");
    setProgress(10);

    const worker = window.Tesseract.createWorker({
      logger: m => {
        if (m.status === 'recognizing text') {
           setProgress(Math.round(m.progress * 100));
        }
      }
    });
    
    await worker.load();
    await worker.loadLanguage('eng+vie');
    await worker.initialize('eng+vie');

    setStatusMsg("Đang nhận dạng văn bản trên ảnh...");
    const { data: { text } } = await worker.recognize(imageFile);
    
    await worker.terminate();
    return advancedLatexProcessing(text);
  };

  const extractText = async (pdf) => {
    let fullText = "";
    const totalPages = pdf.numPages;
    for (let i = 1; i <= totalPages; i++) {
      setStatusMsg(`Đang trích xuất trang ${i}/${totalPages}...`);
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map(item => item.str).join(" ");
      fullText += advancedLatexProcessing(pageText) + "\n\n";
      setProgress(Math.round((i / totalPages) * 100));
    }
    return fullText;
  };

  const runOCR = async (pdf) => {
    let fullText = "";
    const totalPages = pdf.numPages;
    const worker = window.Tesseract.createWorker({
      logger: m => {
        if (m.status === 'recognizing text') {
          const pageProgress = (m.progress || 0);
          const currentTotal = ((i_current - 1) + pageProgress) / totalPages * 100;
          setProgress(Math.min(Math.round(currentTotal), 99));
        }
      }
    });
    await worker.load();
    await worker.loadLanguage('eng+vie');
    await worker.initialize('eng+vie');
    let i_current = 1;
    for (i_current = 1; i_current <= totalPages; i_current++) {
      setStatusMsg(`OCR trang ${i_current}/${totalPages} (Quét ảnh)...`);
      const page = await pdf.getPage(i_current);
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      canvas.height = viewport.height;
      canvas.width = viewport.width;
      await page.render({ canvasContext: context, viewport: viewport }).promise;
      const blob = await new Promise(resolve => canvas.toBlob(resolve));
      const { data: { text } } = await worker.recognize(blob);
      fullText += `--- Trang ${i_current} ---\n` + advancedLatexProcessing(text) + "\n\n";
    }
    await worker.terminate();
    return fullText;
  };

  const startConversion = async () => {
    if (!file || !libLoaded) return;
    setIsProcessing(true);
    setProgress(5);
    try {
      let resultText = "";

      // Kiểm tra loại file: Nếu là ảnh thì chạy OCR trực tiếp
      if (file.type.startsWith('image/')) {
         setDetectedType('scan');
         setStatusMsg("Phát hiện file Ảnh. Đang chạy OCR...");
         resultText = await runImageOCR(file);
      } else {
         // Nếu là PDF thì chạy quy trình cũ
         const arrayBuffer = await file.arrayBuffer();
         const pdf = await window.pdfjsLib.getDocument(arrayBuffer).promise;
         
         setStatusMsg("Đang phân tích loại file...");
         const page1 = await pdf.getPage(1);
         const textContent = await page1.getTextContent();
         const isScan = textContent.items.length < 5 || textContent.items.map(i => i.str).join("").length < 50;
         
         if (isScan) {
           setDetectedType('scan');
           setStatusMsg("Phát hiện file Scan. Đang chạy OCR...");
           resultText = await runOCR(pdf);
         } else {
           setDetectedType('text');
           setStatusMsg("Phát hiện văn bản gốc. Đang trích xuất...");
           resultText = await extractText(pdf);
           if (!resultText.trim()) {
              setStatusMsg("Văn bản trống. Chuyển sang OCR...");
              setDetectedType('scan');
              resultText = await runOCR(pdf);
           }
         }
      }

      setExtractedText(resultText);
      setStatusMsg("Hoàn tất!");
      setProgress(100);
    } catch (error) {
      console.error(error);
      setStatusMsg("Lỗi: " + error.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const callGemini = async (mode) => {
    if (!extractedText) return;
    if (!apiKey) {
      alert("Vui lòng nhập và LƯU Gemini API Key trước!");
      setShowApiInput(true);
      return;
    }
    setIsAiProcessing(true);
    const promptMap = {
      fix: "Bạn là chuyên gia xử lý tài liệu học thuật. Nhiệm vụ: 1. Sửa lỗi chính tả tiếng Việt. 2. Quan trọng nhất: Chuyển đổi TẤT CẢ các công thức toán/lý/hóa sang định dạng LaTeX chuẩn ($...$ cho inline, $$...$$ cho block). 3. Giữ nguyên bố cục bài. Chỉ trả về kết quả, không lời dẫn. Văn bản nguồn:",
      summarize: "Tóm tắt nội dung chính của văn bản sau bằng tiếng Việt, trình bày gạch đầu dòng:"
    };
    setStatusMsg(mode === 'fix' ? "Gemini đang chuẩn hóa LaTeX..." : "Gemini đang tóm tắt...");

    try {
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptMap[mode] + "\n\n" + extractedText }] }]
        })
      });
      if (!response.ok) throw new Error(`API Error: ${response.status}`);
      const data = await response.json();
      const aiResponse = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (aiResponse) {
        if (mode === 'fix') {
          setExtractedText(aiResponse);
          setStatusMsg("Đã chuẩn hóa LaTeX thành công!");
        } else {
          setAiSummary(aiResponse);
          setShowAiModal(true);
          setStatusMsg("Đã tạo bản tóm tắt!");
        }
      }
    } catch (error) {
      alert("Lỗi AI: " + error.message);
    } finally {
      setIsAiProcessing(false);
    }
  };

  const generateDocx = () => {
    if (!extractedText) return;
    try {
        const doc = new window.docx.Document({
        sections: [{
            properties: {},
            children: extractedText.split('\n').map(text => 
            new window.docx.Paragraph({
                children: [new window.docx.TextRun({ text: text, font: "Times New Roman", size: 12 })], // Size 12pt chuẩn Word
                spacing: { after: 120 }
            })
            ),
        }],
        });
        window.docx.Packer.toBlob(doc).then((blob) => {
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `${file.name.replace(/\.[^/.]+$/, "")}_converted.docx`; // Xử lý tên file an toàn hơn
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        });
    } catch (e) {
        alert("Lỗi khi tạo file Word: " + e.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800 font-sans pb-12">
      
      {/* HERO HEADER */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-50 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
           <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-indigo-200">
                 <FileText className="w-6 h-6" />
              </div>
              <div>
                 <h1 className="text-lg font-bold text-slate-800 leading-tight">PDF/Image to Word <span className="text-indigo-600">Pro</span></h1>
                 <p className="text-[11px] text-slate-500 font-medium uppercase tracking-wide">AI & OCR Powered</p>
              </div>
           </div>
           
           <div className="flex items-center gap-4">
              {!libLoaded ? (
                 <span className="flex items-center gap-2 text-xs font-medium text-amber-600 bg-amber-50 px-3 py-1.5 rounded-full animate-pulse">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Đang tải thư viện...
                 </span>
              ) : (
                 <span className="flex items-center gap-2 text-xs font-medium text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-full border border-emerald-100">
                    <CheckCircle className="w-3 h-3" /> Sẵn sàng
                 </span>
              )}
           </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* SIDEBAR - CONTROLS */}
          <div className="lg:col-span-4 space-y-6">
              
              {/* API Key Section */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
                  <div className="px-6 py-4 border-b border-slate-100 bg-slate-50 flex justify-between items-center cursor-pointer hover:bg-slate-100 transition-colors" onClick={() => setShowApiInput(!showApiInput)}>
                      <h3 className="font-semibold text-sm text-slate-700 flex items-center gap-2">
                          <Key className="w-4 h-4 text-amber-500"/> Cấu hình AI (Gemini)
                      </h3>
                      <Settings className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${showApiInput ? 'rotate-90' : ''}`} />
                  </div>
                  
                  {showApiInput && (
                      <div className="p-6 animate-fade-in">
                          <label className="block text-xs font-medium text-slate-500 mb-2">Nhập Google Gemini API Key:</label>
                          <div className="flex gap-2">
                              <input 
                                  type="password" 
                                  value={tempApiKey}
                                  onChange={handleTempKeyChange}
                                  placeholder="AIzaSy..."
                                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-shadow"
                              />
                              <button 
                                  onClick={saveApiKey}
                                  className={`px-3 py-2 rounded-lg text-white shadow-sm transition-all active:scale-95 flex items-center justify-center ${isKeySaved ? 'bg-emerald-500 hover:bg-emerald-600' : 'bg-amber-500 hover:bg-amber-600'}`}
                                  title="Lưu Key"
                              >
                                  {isKeySaved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                              </button>
                          </div>
                          <p className="text-[10px] text-slate-400 mt-2">
                              * Key được lưu cục bộ trên trình duyệt. <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-indigo-600 hover:underline">Lấy key tại đây</a>.
                          </p>
                      </div>
                  )}
              </div>

              {/* File Upload & Actions */}
              <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">
                  <h3 className="font-semibold text-sm text-slate-700 mb-4 flex items-center gap-2">
                      <Upload className="w-4 h-4 text-indigo-500" /> Tải tài liệu
                  </h3>
                  
                  <label className={`group flex flex-col items-center justify-center w-full h-40 border-2 border-dashed rounded-xl cursor-pointer transition-all duration-300 ${file ? 'border-indigo-500 bg-indigo-50/30' : 'border-slate-300 hover:border-indigo-400 hover:bg-slate-50'}`}>
                      <div className="flex flex-col items-center justify-center pt-5 pb-6 px-4 text-center">
                          {file ? (
                              <>
                                  <div className="w-12 h-12 bg-white rounded-full shadow-md flex items-center justify-center mb-3 group-hover:scale-110 transition-transform">
                                      {file.type.startsWith('image/') ? (
                                          <ImageIcon className="w-6 h-6 text-purple-600" />
                                      ) : (
                                          <FileText className="w-6 h-6 text-indigo-600" />
                                      )}
                                  </div>
                                  <p className="text-sm font-bold text-indigo-700 truncate max-w-full">{file.name}</p>
                                  <p className="text-xs text-indigo-400 mt-1">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
                              </>
                          ) : (
                              <>
                                  <div className="w-12 h-12 bg-slate-100 rounded-full flex items-center justify-center mb-3 group-hover:bg-indigo-100 transition-colors">
                                      <Upload className="w-6 h-6 text-slate-400 group-hover:text-indigo-500" />
                                  </div>
                                  <p className="text-sm text-slate-600 font-medium">Kéo thả hoặc nhấn để chọn</p>
                                  <p className="text-xs text-slate-400 mt-1">Hỗ trợ PDF, PNG, JPG</p>
                              </>
                          )}
                      </div>
                      <input type="file" className="hidden" accept=".pdf, .png, .jpg, .jpeg" onChange={handleFileChange} disabled={!libLoaded || isProcessing || isAiProcessing} />
                  </label>

                  {detectedType && (
                      <div className={`mt-4 px-4 py-3 rounded-lg text-xs font-medium flex items-center justify-between ${detectedType === 'scan' ? 'bg-purple-50 text-purple-700 border border-purple-100' : 'bg-blue-50 text-blue-700 border border-blue-100'}`}>
                          <span className="flex items-center gap-2">
                              {detectedType === 'scan' ? <ScanLine className="w-3 h-3"/> : <FileText className="w-3 h-3"/>}
                              {detectedType === 'scan' ? 'Chế độ: Scan/Ảnh (OCR)' : 'Chế độ: Text gốc'}
                          </span>
                      </div>
                  )}

                  {/* Progress Bar */}
                  {(isProcessing || progress > 0) && (
                      <div className="mt-6">
                          <div className="flex justify-between text-xs font-medium text-slate-500 mb-1">
                              <span>Tiến độ</span>
                              <span>{progress}%</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                              <div 
                                  className="bg-indigo-500 h-2 rounded-full transition-all duration-500 ease-out" 
                                  style={{ width: `${progress}%` }}
                              ></div>
                          </div>
                          <p className="text-xs text-center text-indigo-500 mt-2 font-medium animate-pulse">{statusMsg}</p>
                      </div>
                  )}

                  {/* Main Button */}
                  <button 
                      onClick={startConversion} 
                      disabled={!file || isProcessing || isAiProcessing}
                      className={`w-full mt-6 py-3.5 px-4 rounded-xl font-bold shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 transition-all duration-300 transform active:scale-95 ${!file || isProcessing || isAiProcessing ? 'bg-slate-300 text-slate-500 cursor-not-allowed shadow-none' : 'bg-indigo-600 text-white hover:bg-indigo-700 hover:shadow-indigo-300 hover:-translate-y-0.5'}`}
                  >
                      {isProcessing ? (
                          <RefreshCw className="w-5 h-5 animate-spin" />
                      ) : (
                          <>
                              <Zap className="w-5 h-5 fill-current" /> BẮT ĐẦU CHUYỂN ĐỔI
                          </>
                      )}
                  </button>
              </div>

              {/* Features Guide */}
              <div className="bg-gradient-to-br from-blue-50 to-indigo-50 rounded-2xl p-6 border border-blue-100 text-blue-900">
                  <h3 className="font-bold text-sm mb-3 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-500" /> Tính năng nổi bật
                  </h3>
                  <ul className="space-y-2 text-xs font-medium text-blue-800/80">
                      <li className="flex items-start gap-2">
                          <CheckCircle className="w-3 h-3 mt-0.5 text-blue-500 shrink-0" />
                          <span>Hỗ trợ file ảnh (PNG, JPG) và file PDF.</span>
                      </li>
                      <li className="flex items-start gap-2">
                          <CheckCircle className="w-3 h-3 mt-0.5 text-blue-500 shrink-0" />
                          <span>AI Gemini tự động sửa lỗi chính tả & format LaTeX.</span>
                      </li>
                      <li className="flex items-start gap-2">
                          <CheckCircle className="w-3 h-3 mt-0.5 text-blue-500 shrink-0" />
                          <span>Xử lý 100% trên trình duyệt, bảo mật tuyệt đối.</span>
                      </li>
                  </ul>
              </div>
          </div>

          {/* MAIN CONTENT - PREVIEW (Updated: Simple View, No Paper) */}
          <div className="lg:col-span-8 flex flex-col h-full min-h-[600px]">
              <div className="bg-white rounded-t-2xl border-b border-slate-200 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm z-10">
                  <h2 className="font-bold text-slate-700 flex items-center gap-2 text-sm uppercase tracking-wider">
                      <FileText className="w-5 h-5 text-indigo-500" /> Xem trước kết quả
                  </h2>
                  
                  {extractedText && (
                      <div className="flex gap-2">
                          <button 
                              onClick={() => callGemini('fix')} 
                              disabled={isAiProcessing}
                              className="px-3 py-2 text-xs font-bold bg-purple-50 text-purple-700 border border-purple-200 rounded-lg hover:bg-purple-100 transition-colors flex items-center gap-2"
                          >
                              {isAiProcessing ? <RefreshCw className="w-3 h-3 animate-spin"/> : <Sparkles className="w-3 h-3" />} 
                              Chuẩn hóa AI
                          </button>
                          <button 
                              onClick={() => callGemini('summarize')} 
                              disabled={isAiProcessing}
                              className="px-3 py-2 text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors flex items-center gap-2"
                          >
                              {isAiProcessing ? <RefreshCw className="w-3 h-3 animate-spin"/> : <MessageSquare className="w-3 h-3" />} 
                              Tóm tắt
                          </button>
                          <button 
                              onClick={generateDocx} 
                              className="px-4 py-2 text-xs font-bold bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 shadow-md shadow-emerald-200 transition-all flex items-center gap-2"
                          >
                              <Download className="w-3 h-3" /> Tải Word
                          </button>
                      </div>
                  )}
              </div>

              {/* Document Viewer (Simple Style) */}
              <div className="flex-1 bg-white border-x border-b border-slate-200 rounded-b-2xl overflow-hidden relative">
                  {extractedText ? (
                      <div className="w-full h-full relative">
                          <textarea 
                              className="w-full h-full p-6 resize-none outline-none font-mono text-sm text-slate-700 leading-relaxed bg-transparent"
                              value={extractedText}
                              readOnly={true}
                              spellCheck="false"
                              placeholder="Nội dung sau khi chuyển đổi sẽ xuất hiện tại đây..."
                          />
                          {isAiProcessing && (
                              <div className="absolute inset-0 bg-white/90 backdrop-blur-[2px] flex flex-col items-center justify-center z-20 rounded-b-2xl">
                                  <div className="relative">
                                      <div className="w-16 h-16 border-4 border-purple-100 border-t-purple-500 rounded-full animate-spin"></div>
                                      <Sparkles className="w-6 h-6 text-purple-500 absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 animate-pulse" />
                                  </div>
                                  <p className="text-purple-700 font-bold mt-4 animate-pulse text-lg">AI Gemini đang xử lý...</p>
                                  <p className="text-sm text-slate-500 mt-1">Vui lòng đợi trong giây lát</p>
                              </div>
                          )}
                      </div>
                  ) : (
                      <div className="flex flex-col items-center justify-center h-full text-slate-400 min-h-[400px] bg-slate-50/30">
                          <FileText className="w-16 h-16 mb-4 opacity-20" />
                          <p className="font-medium">Chưa có dữ liệu</p>
                          <p className="text-xs mt-1">Vui lòng tải file lên và nhấn chuyển đổi</p>
                      </div>
                  )}
              </div>
          </div>

        </div>
      </div>

      {/* AI Summary Modal */}
      {showAiModal && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
              <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl flex flex-col max-h-[85vh] overflow-hidden transform transition-all scale-100">
                  <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-gradient-to-r from-amber-50 to-white">
                      <h3 className="font-bold text-amber-800 flex items-center gap-2">
                          <Bot className="w-5 h-5" /> Tóm tắt nội dung
                      </h3>
                      <button onClick={() => setShowAiModal(false)} className="p-1 hover:bg-slate-100 rounded-full transition-colors">
                          <X className="w-5 h-5 text-slate-500" />
                      </button>
                  </div>
                  <div className="p-8 overflow-y-auto prose prose-sm max-w-none text-slate-700 leading-relaxed">
                      <div className="whitespace-pre-line">{aiSummary}</div>
                  </div>
                  <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end">
                      <button onClick={() => setShowAiModal(false)} className="px-5 py-2.5 bg-slate-800 text-white rounded-xl hover:bg-slate-900 font-medium text-sm transition-transform active:scale-95">
                          Đóng cửa sổ
                      </button>
                  </div>
              </div>
          </div>
      )}

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes fade-in-up {
          from { opacity: 0; transform: translateY(20px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fade-in 0.3s ease-out forwards; }
        .animate-fade-in-up { animation: fade-in-up 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>
    </div>
  );
}
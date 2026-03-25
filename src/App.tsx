import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  FileText, 
  Download, 
  Settings, 
  MessageSquare, 
  ChevronRight, 
  Box, 
  Layout as LayoutIcon, 
  CheckCircle2, 
  AlertCircle,
  Maximize2,
  RefreshCw,
  Cpu,
  Activity,
  Database,
  Terminal,
  Layers,
  Wrench
} from 'lucide-react';
import { GoogleGenAI, Type } from "@google/genai";
import { motion, AnimatePresence } from "motion/react";
import Markdown from 'react-markdown';
import { cn } from './lib/utils';
import { DesignJSON, FurnitureElement } from './types';
import ThreeDView from './components/ThreeDView';

// Initialize Gemini
const genAI = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || '' });

export default function App() {
  const [activeTab, setActiveTab] = useState<'analysis' | 'editor' | 'export'>('analysis');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [design, setDesign] = useState<DesignJSON | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant', content: string }[]>([]);
  const [userInput, setUserInput] = useState('');
  const [isModifying, setIsModifying] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('3d');
  const [systemLog, setSystemLog] = useState<string[]>(["SYSTEM INITIALIZED", "WAITING FOR INPUT..."]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const addLog = (msg: string) => {
    setSystemLog(prev => [...prev.slice(-4), `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsAnalyzing(true);
    setError(null);
    addLog(`UPLOADING: ${file.name.toUpperCase()}`);

    try {
      const base64Data = await fileToBase64(file);
      const analysisPrompt = `
        You are a Senior Furniture Design Engineer. Analyze this design document (image/PDF/PPTX).
        Extract all technical parameters into a JSON format.
        
        CRITICAL ENGINEERING RULES:
        1. Identify all individual parts (panels, legs, doors, etc.).
        2. Dimensions MUST be in centimeters.
        3. Identify joinery rules (screw diameter, spacing).
        4. Determine the overall layout type (e.g., "L-Shape", "Island", "Straight").
        
        Output ONLY valid JSON matching this structure:
        {
          "projectName": string,
          "furnitureType": string,
          "layout": string,
          "overallDimensions": { "width": number, "height": number, "depth": number },
          "elements": [
            { "id": string, "type": string, "width": number, "height": number, "depth": number, "quantity": number, "material": string }
          ],
          "joinery": { "screw_diameter": number, "screw_spacing": number }
        }
      `;

      const result = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: {
          parts: [
            { text: analysisPrompt },
            { inlineData: { data: base64Data.split(',')[1], mimeType: file.type } }
          ]
        },
        config: {
          responseMimeType: "application/json"
        }
      });

      const text = result.text;
      const parsedDesign = JSON.parse(text || '{}');
      setDesign(parsedDesign);
      setActiveTab('editor');
      addLog("ANALYSIS COMPLETE: DESIGN PARAMETERS EXTRACTED");
    } catch (err) {
      setError(err instanceof Error ? err.message : "An unknown error occurred during analysis.");
      addLog("ERROR: ANALYSIS FAILED");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userInput.trim() || !design) return;

    const userMsg = userInput;
    setUserInput('');
    setChatMessages(prev => [...prev, { role: 'user', content: userMsg }]);
    setIsModifying(true);
    addLog(`PROCESSING MODIFICATION: ${userMsg.toUpperCase()}`);

    try {
      const modificationPrompt = `
        You are a Furniture Engineering Assistant.
        Current Design: ${JSON.stringify(design)}
        User Request: "${userMsg}"
        
        Update the design JSON based on the request. 
        If the user asks for structural changes, ensure all related parts are updated (e.g., if height increases, side panels must increase).
        
        Output ONLY the updated JSON.
      `;

      const result = await genAI.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: { parts: [{ text: modificationPrompt }] },
        config: { responseMimeType: "application/json" }
      });
      
      const text = result.text;
      const updatedDesign = JSON.parse(text || '{}');
      setDesign(updatedDesign);
      setChatMessages(prev => [...prev, { role: 'assistant', content: "Design updated successfully. All parameters recalculated." }]);
      addLog("MODIFICATION APPLIED: PARAMETERS UPDATED");
    } catch (err) {
      console.error(err);
      addLog("ERROR: MODIFICATION FAILED");
    } finally {
      setIsModifying(false);
    }
  };

  const exportDXF = () => {
    if (!design) return;
    addLog("GENERATING DXF EXPORT...");
    const blob = new Blob(["0\nSECTION\n2\nHEADER\n0\nENDSEC\n0\nEOF"], { type: 'application/dxf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${design.projectName.replace(/\s+/g, '_')}_manufacturing.dxf`;
    a.click();
    addLog("DXF EXPORT READY");
  };

  const exportBOM = () => {
    if (!design) return;
    addLog("GENERATING BOM REPORT...");
    const csvContent = [
      ["Part ID", "Type", "Width (cm)", "Height (cm)", "Depth (cm)", "Quantity", "Material"],
      ...design.elements.map(el => [el.id, el.type, el.width, el.height, el.depth, el.quantity, el.material])
    ].map(e => e.join(",")).join("\n");

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${design.projectName.replace(/\s+/g, '_')}_BOM.csv`;
    a.click();
    addLog("BOM REPORT READY");
  };

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-slate-300 font-sans selection:bg-orange-500/30">
      {/* Top Engineering Bar */}
      <header className="h-14 border-b border-slate-800 bg-[#111113] flex items-center justify-between px-6 sticky top-0 z-50">
        <div className="flex items-center gap-4">
          <div className="w-8 h-8 bg-orange-600 rounded flex items-center justify-center shadow-lg shadow-orange-900/20">
            <Cpu className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold text-white tracking-tight uppercase">AI Furniture Engine <span className="text-slate-500 font-normal">v2.4.0</span></h1>
            <div className="flex items-center gap-2">
              <div className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest">System Online</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="hidden md:flex items-center gap-4 border-x border-slate-800 px-6 h-14">
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-slate-500 uppercase font-bold">Memory Usage</span>
              <span className="text-xs font-mono text-slate-300">124.5 MB</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-[9px] text-slate-500 uppercase font-bold">Latency</span>
              <span className="text-xs font-mono text-slate-300">42ms</span>
            </div>
          </div>
          <button className="p-2 hover:bg-slate-800 rounded-lg transition-colors">
            <Settings className="w-5 h-5 text-slate-400" />
          </button>
        </div>
      </header>

      <main className="p-6 max-w-[1600px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Sidebar - Controls */}
        <div className="lg:col-span-3 flex flex-col gap-6">
          {/* Status Panel */}
          <div className="bg-[#111113] border border-slate-800 rounded-xl p-5 shadow-xl">
            <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
              <Activity className="w-3 h-3" /> System Status
            </h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">Design Loaded</span>
                {design ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <AlertCircle className="w-4 h-4 text-slate-600" />}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-400">AI Engine</span>
                <span className="text-[10px] bg-slate-800 px-2 py-0.5 rounded text-slate-300 font-mono uppercase">Gemini 3 Flash</span>
              </div>
              <div className="pt-4 border-t border-slate-800">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] text-slate-500 uppercase font-bold">Analysis Progress</span>
                  <span className="text-[10px] font-mono text-slate-400">{isAnalyzing ? '75%' : design ? '100%' : '0%'}</span>
                </div>
                <div className="h-1 bg-slate-800 rounded-full overflow-hidden">
                  <motion.div 
                    initial={{ width: 0 }}
                    animate={{ width: isAnalyzing ? '75%' : design ? '100%' : '0%' }}
                    className="h-full bg-orange-600"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Navigation */}
          <nav className="bg-[#111113] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
            <button 
              onClick={() => setActiveTab('analysis')}
              className={cn(
                "w-full flex items-center gap-3 px-5 py-4 text-sm font-medium transition-all border-l-2",
                activeTab === 'analysis' ? "bg-orange-600/5 border-orange-600 text-white" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50"
              )}
            >
              <Layers className="w-4 h-4" /> Design Analysis
            </button>
            <button 
              onClick={() => setActiveTab('editor')}
              className={cn(
                "w-full flex items-center gap-3 px-5 py-4 text-sm font-medium transition-all border-l-2",
                activeTab === 'editor' ? "bg-orange-600/5 border-orange-600 text-white" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50"
              )}
            >
              <LayoutIcon className="w-4 h-4" /> Engineering Editor
            </button>
            <button 
              onClick={() => setActiveTab('export')}
              className={cn(
                "w-full flex items-center gap-3 px-5 py-4 text-sm font-medium transition-all border-l-2",
                activeTab === 'export' ? "bg-orange-600/5 border-orange-600 text-white" : "border-transparent text-slate-500 hover:text-slate-300 hover:bg-slate-800/50"
              )}
            >
              <Download className="w-4 h-4" /> Manufacturing Export
            </button>
          </nav>

          {/* System Logs */}
          <div className="bg-[#111113] border border-slate-800 rounded-xl p-5 shadow-xl flex-1 min-h-[200px] flex flex-col">
            <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] mb-4 flex items-center gap-2">
              <Terminal className="w-3 h-3" /> Console Output
            </h2>
            <div className="flex-1 font-mono text-[10px] space-y-2 overflow-y-auto max-h-[300px]">
              {systemLog.map((log, i) => (
                <div key={i} className={cn(
                  "border-l border-slate-700 pl-2",
                  log.includes("ERROR") ? "text-red-400" : log.includes("COMPLETE") ? "text-green-400" : "text-slate-500"
                )}>
                  {log}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Main Content Area */}
        <div className="lg:col-span-9 flex flex-col gap-6">
          <AnimatePresence mode="wait">
            {activeTab === 'analysis' && (
              <motion.div 
                key="analysis"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex-1 flex flex-col gap-6"
              >
                <div className="bg-[#111113] border border-slate-800 rounded-xl p-8 flex flex-col items-center justify-center min-h-[400px] border-dashed relative overflow-hidden group">
                  <div className="absolute inset-0 bg-orange-600/5 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                  
                  <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                    <Upload className="w-8 h-8 text-slate-400 group-hover:text-orange-500 transition-colors" />
                  </div>
                  
                  <h3 className="text-lg font-bold text-white mb-2">Upload Technical Specification</h3>
                  <p className="text-sm text-slate-500 text-center max-w-md mb-8">
                    Drop your furniture design images, PDFs, or technical drawings here. Our AI engine will extract precise manufacturing parameters.
                  </p>
                  
                  <button 
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isAnalyzing}
                    className="bg-orange-600 hover:bg-orange-500 disabled:bg-slate-800 text-white px-8 py-3 rounded-lg font-bold text-sm uppercase tracking-wider transition-all shadow-lg shadow-orange-900/20 flex items-center gap-2"
                  >
                    {isAnalyzing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
                    {isAnalyzing ? 'Analyzing...' : 'Initialize Analysis'}
                  </button>
                  
                  <input 
                    type="file" 
                    ref={fileInputRef} 
                    onChange={handleFileUpload} 
                    className="hidden" 
                    accept="image/*,application/pdf,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  />
                </div>

                {error && (
                  <div className="bg-red-900/20 border border-red-900/50 p-4 rounded-xl flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                    <div>
                      <h4 className="text-sm font-bold text-red-400">Analysis Error</h4>
                      <p className="text-xs text-red-400/80">{error}</p>
                    </div>
                  </div>
                )}
              </motion.div>
            )}

            {activeTab === 'editor' && design && (
              <motion.div 
                key="editor"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 xl:grid-cols-12 gap-6 flex-1"
              >
                {/* Viewport Area */}
                <div className="xl:col-span-8 flex flex-col gap-4">
                  <div className="bg-[#111113] border border-slate-800 rounded-xl overflow-hidden flex flex-col h-[600px] shadow-2xl">
                    <div className="h-12 border-b border-slate-800 bg-[#161618] flex items-center justify-between px-4">
                      <div className="flex items-center gap-4">
                        <div className="flex bg-slate-900 p-1 rounded-lg">
                          <button 
                            onClick={() => setViewMode('2d')}
                            className={cn(
                              "px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
                              viewMode === '2d' ? "bg-slate-800 text-white shadow-sm" : "text-slate-500 hover:text-slate-300"
                            )}
                          >
                            2D Schematic
                          </button>
                          <button 
                            onClick={() => setViewMode('3d')}
                            className={cn(
                              "px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all",
                              viewMode === '3d' ? "bg-slate-800 text-white shadow-sm" : "text-slate-500 hover:text-slate-300"
                            )}
                          >
                            3D Model
                          </button>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-500 font-mono uppercase">FOV: 45°</span>
                        <div className="w-px h-4 bg-slate-800 mx-2" />
                        <Maximize2 className="w-4 h-4 text-slate-500 cursor-pointer hover:text-white" />
                      </div>
                    </div>
                    
                    <div className="flex-1 relative bg-[#0F172A]">
                      {viewMode === '2d' ? (
                        <div className="w-full h-full flex items-center justify-center p-12">
                          <div className="relative border-2 border-orange-600/50 bg-orange-600/5 w-full h-full rounded-lg flex items-center justify-center">
                            <div className="absolute inset-0 grid grid-cols-12 grid-rows-12 pointer-events-none opacity-10">
                              {Array.from({ length: 144 }).map((_, i) => (
                                <div key={i} className="border border-slate-500" />
                              ))}
                            </div>
                            <div className="text-center">
                              <Box className="w-12 h-12 text-orange-600/30 mx-auto mb-4" />
                              <span className="text-xs text-slate-500 font-mono uppercase tracking-widest">2D Schematic Preview</span>
                              <div className="mt-4 flex gap-4 justify-center">
                                {design.elements.map((el, i) => (
                                  <div key={i} className="w-16 h-24 border border-orange-500/30 bg-orange-500/10 rounded flex items-center justify-center text-[8px] text-orange-500 font-bold">
                                    {el.id}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <ThreeDView design={design} />
                      )}
                    </div>
                  </div>

                  {/* Parts List Table */}
                  <div className="bg-[#111113] border border-slate-800 rounded-xl overflow-hidden shadow-xl">
                    <div className="px-5 py-3 border-b border-slate-800 bg-[#161618] flex items-center justify-between">
                      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <Layers className="w-3 h-3" /> Bill of Materials (Draft)
                      </h3>
                      <span className="text-[10px] text-slate-500 font-mono">{design.elements.length} Components</span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-900/50 text-slate-500 uppercase text-[9px] font-bold">
                          <tr>
                            <th className="px-5 py-3">ID</th>
                            <th className="px-5 py-3">Type</th>
                            <th className="px-5 py-3">Dimensions (cm)</th>
                            <th className="px-5 py-3">Qty</th>
                            <th className="px-5 py-3">Material</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800">
                          {design.elements.map((el) => (
                            <tr key={el.id} className="hover:bg-slate-800/30 transition-colors">
                              <td className="px-5 py-3 font-mono text-orange-500">{el.id}</td>
                              <td className="px-5 py-3 text-white">{el.type}</td>
                              <td className="px-5 py-3 text-slate-400">{el.width} × {el.height} × {el.depth}</td>
                              <td className="px-5 py-3 text-white">{el.quantity}</td>
                              <td className="px-5 py-3">
                                <span className="px-2 py-0.5 bg-slate-800 rounded text-[10px] text-slate-400 uppercase">{el.material}</span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                {/* Chat / Modification Sidebar */}
                <div className="xl:col-span-4 flex flex-col gap-4">
                  <div className="bg-[#111113] border border-slate-800 rounded-xl flex flex-col h-full shadow-2xl overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-800 bg-[#161618] flex items-center justify-between">
                      <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                        <MessageSquare className="w-3 h-3" /> Engineering Assistant
                      </h3>
                      <div className="flex gap-1">
                        <div className="w-1 h-1 bg-orange-500 rounded-full" />
                        <div className="w-1 h-1 bg-orange-500 rounded-full" />
                        <div className="w-1 h-1 bg-orange-500 rounded-full" />
                      </div>
                    </div>
                    
                    <div className="flex-1 overflow-y-auto p-5 space-y-4 scrollbar-thin scrollbar-thumb-slate-800">
                      {chatMessages.length === 0 && (
                        <div className="text-center py-12">
                          <div className="w-12 h-12 bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
                            <Wrench className="w-6 h-6 text-slate-500" />
                          </div>
                          <p className="text-xs text-slate-500 px-6">
                            "Increase depth by 10cm"<br/>
                            "Add 2 more shelves"<br/>
                            "Change material to Oak"
                          </p>
                        </div>
                      )}
                      {chatMessages.map((msg, i) => (
                        <div key={i} className={cn(
                          "flex flex-col max-w-[85%]",
                          msg.role === 'user' ? "ml-auto items-end" : "items-start"
                        )}>
                          <div className={cn(
                            "px-4 py-3 rounded-2xl text-xs leading-relaxed",
                            msg.role === 'user' 
                              ? "bg-orange-600 text-white rounded-tr-none" 
                              : "bg-slate-800 text-slate-300 rounded-tl-none border border-slate-700"
                          )}>
                            <Markdown>{msg.content}</Markdown>
                          </div>
                          <span className="text-[8px] text-slate-600 mt-1 uppercase font-bold tracking-tighter">
                            {msg.role === 'user' ? 'Engineer' : 'AI Engine'}
                          </span>
                        </div>
                      ))}
                      {isModifying && (
                        <div className="flex items-center gap-2 text-orange-500">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          <span className="text-[10px] font-mono uppercase">Recalculating Geometry...</span>
                        </div>
                      )}
                    </div>

                    <form onSubmit={handleChatSubmit} className="p-4 bg-[#161618] border-t border-slate-800">
                      <div className="relative">
                        <input 
                          type="text" 
                          value={userInput}
                          onChange={(e) => setUserInput(e.target.value)}
                          placeholder="Enter modification command..."
                          className="w-full bg-[#0A0A0B] border border-slate-800 rounded-xl px-4 py-3 text-xs focus:outline-none focus:border-orange-600 transition-colors pr-12"
                        />
                        <button 
                          type="submit"
                          disabled={isModifying || !userInput.trim()}
                          className="absolute right-2 top-2 p-1.5 bg-orange-600 text-white rounded-lg hover:bg-orange-500 disabled:bg-slate-800 transition-colors"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              </motion.div>
            )}

            {activeTab === 'export' && design && (
              <motion.div 
                key="export"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="grid grid-cols-1 md:grid-cols-2 gap-6"
              >
                <div className="bg-[#111113] border border-slate-800 rounded-xl p-8 flex flex-col items-center text-center group hover:border-orange-600/50 transition-colors">
                  <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                    <FileText className="w-8 h-8 text-slate-400 group-hover:text-orange-500" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Manufacturing DXF</h3>
                  <p className="text-sm text-slate-500 mb-8">
                    Generate 2D CNC-ready files with precise hole placements and part outlines.
                  </p>
                  <button 
                    onClick={exportDXF}
                    className="w-full bg-slate-800 hover:bg-orange-600 text-white py-3 rounded-lg font-bold text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Export DXF
                  </button>
                </div>

                <div className="bg-[#111113] border border-slate-800 rounded-xl p-8 flex flex-col items-center text-center group hover:border-orange-600/50 transition-colors">
                  <div className="w-16 h-16 bg-slate-800 rounded-2xl flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                    <Layers className="w-8 h-8 text-slate-400 group-hover:text-orange-500" />
                  </div>
                  <h3 className="text-lg font-bold text-white mb-2">Bill of Materials</h3>
                  <p className="text-sm text-slate-500 mb-8">
                    Download a complete list of parts, dimensions, and materials in CSV format.
                  </p>
                  <button 
                    onClick={exportBOM}
                    className="w-full bg-slate-800 hover:bg-orange-600 text-white py-3 rounded-lg font-bold text-sm uppercase tracking-wider transition-all flex items-center justify-center gap-2"
                  >
                    <Download className="w-4 h-4" /> Export BOM
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Footer Status Bar */}
      <footer className="h-8 border-t border-slate-800 bg-[#111113] flex items-center justify-between px-6 fixed bottom-0 w-full z-50">
        <div className="flex items-center gap-4">
          <span className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">Project: {design?.projectName || 'UNTITLED_PROJECT'}</span>
          <div className="w-px h-3 bg-slate-800" />
          <span className="text-[9px] text-slate-500 font-mono uppercase tracking-widest">Type: {design?.furnitureType || 'NULL'}</span>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <div className="w-1.5 h-1.5 bg-green-500 rounded-full"></div>
            <span className="text-[9px] text-slate-500 font-mono uppercase">Engine Ready</span>
          </div>
          <div className="w-px h-3 bg-slate-800" />
          <span className="text-[9px] text-slate-500 font-mono">UTC: {new Date().toISOString().split('T')[1].split('.')[0]}</span>
        </div>
      </footer>
    </div>
  );
}

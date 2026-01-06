import { useEffect, useState, useRef } from "react";
import { useRoute, useLocation } from "wouter";
import { useProject } from "@/contexts/ProjectContext";
import type { Subtitle } from "@/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { transcribeAudio } from "@/services/transcription";
import { ArrowLeft, Download, Settings, Loader2, Sparkles, Wand2 } from "lucide-react";
import { toast } from "sonner";
import WaveformPlayer from "@/components/WaveformPlayer";
import type { WaveformPlayerRef } from "@/components/WaveformPlayer";
import { SubtitleEditor } from "@/components/SubtitleEditor";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export default function Editor() {
  const [, params] = useRoute("/editor/:id");
  const [, setLocation] = useLocation();
  const { currentProject, setCurrentProjectId, projects, updateSubtitles, undo, redo, captureSnapshot } = useProject();
  
  const playerRef = useRef<WaveformPlayerRef>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("https://api.openai.com/v1");
  const [model, setModel] = useState("whisper-1");
  const [domain, setDomain] = useState("general");
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [transcriptionProgress, setTranscriptionProgress] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  useEffect(() => {
    if (params?.id) {
        const project = projects.find(p => p.id === params.id);
        if (project) {
            setCurrentProjectId(params.id);
        } else {
            toast.error("Project not found");
            setLocation("/");
        }
    }
  }, [params?.id, projects, setCurrentProjectId, setLocation]);

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
        // Play/Pause: Ctrl + Space
        if (e.code === "Space" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            togglePlay();
        }
        // Rewind: Ctrl + Left
        if (e.code === "ArrowLeft" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            skip(-5);
        }
        // Forward: Ctrl + Right
        if (e.code === "ArrowRight" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            skip(5);
        }
        // Undo: Ctrl + Z
        if (e.code === "KeyZ" && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
            e.preventDefault();
            undo();
        }
        // Redo: Ctrl + Shift + Z or Ctrl + Y
        if ((e.code === "KeyZ" && (e.ctrlKey || e.metaKey) && e.shiftKey) || 
            (e.code === "KeyY" && (e.ctrlKey || e.metaKey))) {
            e.preventDefault();
            redo();
        }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentTime]); 

  const togglePlay = () => {
    if (playerRef.current?.isPlaying()) {
        playerRef.current.pause();
    } else {
        playerRef.current?.play();
    }
  };

  const skip = (seconds: number) => {
    const newTime = Math.max(0, currentTime + seconds);
    playerRef.current?.seekTo(newTime);
  };

  const DOMAIN_PROMPTS: Record<string, string> = {
    general: "",
    beauty: "美妆, 护肤, 玻色因, Pro-Xylane, 烟酰胺, Niacinamide, 视黄醇, Retinol, 神经酰胺, Ceramide, 水杨酸, Salicylic Acid, 透明质酸, Hyaluronic Acid, 胜肽, Peptide, 胶原蛋白, Collagen, 虾青素, Astaxanthin, 熊果苷, Arbutin, 二裂酵母, Bifida, 积雪草, Centella, 早C晚A, 刷酸, 倒拔干, 搓泥, 闷痘, 假滑, 爆皮, 烂脸, 维稳, 修护, 抗初老, 种草, 拔草, 空瓶, 回购, 完美日记, Perfect Diary, 花西子, Florasis, 薇诺娜, Winona, 珀莱雅, Proya, 赫莲娜, HR, 兰蔻, Lancome, 雅诗兰黛, Estee Lauder, 欧莱雅, L'Oreal, 修丽可, SkinCeuticals, 夸迪, QuadHA, 米蓓尔, MedRepair",
    tech: "人工智能, 神经网络, 机器学习, 深度学习, 大模型, 生成式AI, Transformer, Attention机制, 卷积神经网络, 循环神经网络, 强化学习, 监督学习, 无监督学习, 迁移学习, 联邦学习, 边缘计算, 云计算, 雾计算, 量子计算, 区块链, 物联网, 5G, 6G, 虚拟现实, 增强现实, 混合现实, 元宇宙, 数字孪生, 脑机接口, 自动驾驶, 智能网联汽车",
    medical: "高血压, 糖尿病, 冠心病, 脑卒中, 慢性阻塞性肺疾病, 哮喘, 肺炎, 肺癌, 胃癌, 肝癌, 结直肠癌, 乳腺癌, 宫颈癌, 前列腺癌, 甲状腺癌, 淋巴瘤, 白血病, 贫血, 肾功能衰竭, 尿毒症, 肝炎, 肝硬化, 胆结石, 肾结石, 关节炎, 骨质疏松, 骨折, 颈椎病, 腰椎间盘突出, 抑郁症, 焦虑症, 失眠, 阿尔茨海默病, 帕金森病, 癫痫, 脑梗死, 脑出血"
  };

  // Handle Transcription (Mock or Real)
  const handleTranscribe = async () => {
    if (!currentProject) return;
    
    setIsTranscribing(true);
    setTranscriptionProgress(0);
    const toastId = toast.loading("Starting transcription...", { id: "transcribe" });

    try {
        const subs = await transcribeAudio({
            file: currentProject.audioBlob as File, 
            apiKey: apiKey || undefined,
            baseUrl: baseUrl || undefined,
            model: model || "whisper-1",
            prompt: DOMAIN_PROMPTS[domain],
            onProgress: (p) => {
                setTranscriptionProgress(p);
                toast.loading(`Transcribing... ${p}%`, { id: toastId });
            }
        });
        
        updateSubtitles(currentProject.id, subs);
        toast.success("Transcription complete!");
    } catch (error: any) {
        toast.error("Transcription failed: " + error.message);
    } finally {
        toast.dismiss(toastId);
        setIsTranscribing(false);
        setTranscriptionProgress(0);
    }
  };

  const handleUpdateSubtitle = (id: string, updates: Partial<Subtitle>) => {
    if (!currentProject) return;
    const newSubs = currentProject.subtitles.map(s => s.id === id ? { ...s, ...updates } : s);
    updateSubtitles(currentProject.id, newSubs, false);
  };

  const handleDeleteSubtitle = (id: string) => {
    if (!currentProject) return;
    const newSubs = currentProject.subtitles.filter(s => s.id !== id);
    updateSubtitles(currentProject.id, newSubs);
  };

  const formatSRTTimestamp = (seconds: number) => {
    const date = new Date(0);
    date.setSeconds(Math.floor(seconds));
    const ms = Math.floor((seconds % 1) * 1000);
    return date.toISOString().substr(11, 8) + "," + ms.toString().padStart(3, "0");
  };

  const handleExport = (format: 'srt' | 'json' | 'txt') => {
      if (!currentProject) return;
      
      let content = "";
      
      if (format === 'srt') {
          content = currentProject.subtitles.map((s, index) => {
              const start = formatSRTTimestamp(s.startTime);
              const end = formatSRTTimestamp(s.endTime);
              const speakerPrefix = s.speaker ? `${s.speaker}: ` : "";
              return `${index + 1}\n${start} --> ${end}\n${speakerPrefix}${s.text}\n`;
          }).join('\n');
      } else if (format === 'json') {
          content = JSON.stringify(currentProject.subtitles, null, 2);
      } else {
          content = currentProject.subtitles.map(s => {
              const speakerPrefix = s.speaker ? `[${s.speaker}] ` : "";
              return `${speakerPrefix}${s.text}`;
          }).join('\n\n');
      }
      
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${currentProject.name}.${format}`;
      a.click();
      toast.success(`Exported as ${format.toUpperCase()}`);
  };

  if (!currentProject) {
    return (
        <div className="h-screen w-full flex items-center justify-center bg-background">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-background overflow-hidden">
      {/* Header */}
      <header className="h-14 border-b flex items-center justify-between px-4 bg-card shrink-0 z-10 shadow-sm">
        <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => setLocation("/")}>
                <ArrowLeft className="w-4 h-4" />
            </Button>
            <div className="flex flex-col">
                <h1 className="text-sm font-semibold max-w-[200px] truncate">{currentProject.name}</h1>
                <span className="text-xs text-muted-foreground capitalize flex items-center gap-1">
                    {currentProject.status}
                    {isTranscribing && <Loader2 className="w-3 h-3 animate-spin" />}
                </span>
            </div>
        </div>
        
        <div className="flex items-center gap-2">
            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="outline" size="sm">
                        <Settings className="w-4 h-4 mr-2" />
                        Settings
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Settings</DialogTitle>
                        <DialogDescription>
                            Configure OpenAI API for real transcription. Leave empty to use Mock Mode.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="apikey" className="text-right">API Key</Label>
                            <Input 
                                id="apikey" 
                                value={apiKey} 
                                onChange={(e) => setApiKey(e.target.value)} 
                                className="col-span-3" 
                                type="password"
                                placeholder="sk-..."
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="baseurl" className="text-right">Base URL</Label>
                            <Input 
                                id="baseurl" 
                                value={baseUrl} 
                                onChange={(e) => setBaseUrl(e.target.value)} 
                                className="col-span-3" 
                                placeholder="https://api.openai.com/v1"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="model" className="text-right">Model</Label>
                            <Input 
                                id="model" 
                                value={model} 
                                onChange={(e) => setModel(e.target.value)} 
                                className="col-span-3" 
                                placeholder="whisper-1"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="domain" className="text-right">Domain</Label>
                            <Select value={domain} onValueChange={setDomain}>
                                <SelectTrigger className="col-span-3">
                                    <SelectValue placeholder="Select domain" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="general">General (Default)</SelectItem>
                                    <SelectItem value="beauty">Beauty & Makeup (美妆)</SelectItem>
                                    <SelectItem value="tech">Technology (科技)</SelectItem>
                                    <SelectItem value="medical">Medical (医疗)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>

            <Dialog>
                <DialogTrigger asChild>
                    <Button variant="outline" size="sm">
                        <Download className="w-4 h-4 mr-2" />
                        Export
                    </Button>
                </DialogTrigger>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Export Subtitles</DialogTitle>
                    </DialogHeader>
                    <div className="flex flex-col gap-2">
                        <Button variant="ghost" onClick={() => handleExport('srt')}>Export as SRT</Button>
                        <Button variant="ghost" onClick={() => handleExport('json')}>Export as JSON</Button>
                        <Button variant="ghost" onClick={() => handleExport('txt')}>Export as Text</Button>
                    </div>
                </DialogContent>
            </Dialog>

            <Button size="sm" onClick={handleTranscribe} disabled={isTranscribing} className="relative overflow-hidden">
                {isTranscribing && (
                    <div 
                        className="absolute inset-0 bg-primary/20 transition-all duration-300" 
                        style={{ width: `${transcriptionProgress}%` }} 
                    />
                )}
                <div className="relative flex items-center z-10">
                    {isTranscribing ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Sparkles className="w-4 h-4 mr-2" />}
                    {isTranscribing ? `${transcriptionProgress}%` : "Transcribe"}
                </div>
            </Button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Waveform Area (Fixed Top) */}
        <div className="h-[180px] bg-muted/10 border-b relative shrink-0 flex flex-col p-4 shadow-inner">
             <WaveformPlayer
                ref={playerRef}
                audioUrl={currentProject.audioUrl}
                subtitles={currentProject.subtitles}
                onTimeUpdate={setCurrentTime}
                onSubtitlesUpdate={(subs) => updateSubtitles(currentProject.id, subs)}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
             />
        </div>

        {/* Subtitle Editor Area (Scrollable) */}
        <div className="flex-1 overflow-auto bg-background p-4 scroll-smooth">
             <div className="max-w-3xl mx-auto">
                {currentProject.subtitles.length === 0 && !isTranscribing ? (
                    <div className="flex flex-col items-center justify-center py-20 text-center space-y-4">
                        <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                            <Wand2 className="w-8 h-8 text-primary" />
                        </div>
                        <h3 className="text-xl font-semibold">Ready to Transcribe</h3>
                        <p className="text-muted-foreground max-w-sm">
                            Click the "Transcribe" button in the top right to generate subtitles for your audio.
                        </p>
                        <Button onClick={handleTranscribe} size="lg" className="mt-4">
                            Start Transcription
                        </Button>
                    </div>
                ) : (
                    <SubtitleEditor 
                        subtitles={currentProject.subtitles}
                        currentTime={currentTime}
                        onUpdateSubtitle={handleUpdateSubtitle}
                        onDeleteSubtitle={handleDeleteSubtitle}
                        onSeek={(t) => playerRef.current?.seekTo(t)}
                        onSnapshot={captureSnapshot}
                    />
                )}
             </div>
        </div>
      </div>
    </div>
  );
}

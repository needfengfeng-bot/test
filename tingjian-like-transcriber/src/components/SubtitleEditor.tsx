import { useRef, useEffect } from "react";
import type { Subtitle } from "@/contexts/ProjectContext";
import { cn } from "@/lib/utils";
import { Play, Clock, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

interface SubtitleEditorProps {
  subtitles: Subtitle[];
  currentTime: number;
  onUpdateSubtitle: (id: string, updates: Partial<Subtitle>) => void;
  onDeleteSubtitle: (id: string) => void;
  onSeek: (time: number) => void;
  onSnapshot: () => void;
}

export function SubtitleEditor({
  subtitles,
  currentTime,
  onUpdateSubtitle,
  onDeleteSubtitle,
  onSeek,
  onSnapshot,
}: SubtitleEditorProps) {
  const activeSubtitleRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to active subtitle
  useEffect(() => {
    if (activeSubtitleRef.current) {
      activeSubtitleRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [currentTime]); // Note: might need throttling if scrolling is too jumpy

  // Helper to format time
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    const ms = Math.floor((seconds % 1) * 100);
    return `${mins.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${ms.toString().padStart(2, "0")}`;
  };

  if (subtitles.length === 0) {
     return (
        <div className="flex flex-col items-center justify-center h-full text-muted-foreground p-8 text-center">
            <p>No subtitles yet. Start by generating or adding one.</p>
        </div>
     );
  }

  return (
    <div className="space-y-2 pb-24">
      {subtitles.map((sub, index) => {
        const isActive = currentTime >= sub.startTime && currentTime <= sub.endTime;
        
        return (
          <div
            key={sub.id}
            ref={isActive ? activeSubtitleRef : null}
            className={cn(
              "group flex gap-4 p-4 rounded-lg border transition-all duration-200",
              isActive 
                ? "bg-primary/5 border-primary shadow-sm ring-1 ring-primary/20" 
                : "bg-card hover:bg-muted/50 border-border"
            )}
          >
            {/* Timeline Controls */}
            <div className="flex flex-col items-end gap-2 min-w-[100px] pt-1">
              <div 
                className={cn(
                    "font-mono text-xs cursor-pointer hover:text-primary transition-colors flex items-center gap-1",
                    isActive ? "text-primary font-bold" : "text-muted-foreground"
                )}
                onClick={() => onSeek(sub.startTime)}
              >
                <Clock className="w-3 h-3" />
                {formatTime(sub.startTime)}
              </div>
              <div className="text-xs text-muted-foreground/50 font-mono">
                 {formatTime(sub.endTime)}
              </div>
              <Button 
                variant="ghost" 
                size="icon" 
                className="h-6 w-6 mt-2 opacity-0 group-hover:opacity-100 transition-opacity text-muted-foreground hover:text-primary"
                onClick={() => onSeek(sub.startTime)}
              >
                 <Play className="w-3 h-3" />
              </Button>
            </div>

            {/* Text Editor */}
            <div className="flex-1 space-y-2">
              <div className="flex items-center gap-2">
                <Input
                    value={sub.speaker || ""}
                    onChange={(e) => onUpdateSubtitle(sub.id, { speaker: e.target.value })}
                    className="h-6 w-32 text-xs border-transparent focus:border-input hover:bg-muted/50 px-2 py-0"
                    placeholder="Speaker"
                    onFocus={() => { onSeek(sub.startTime); onSnapshot(); }}
                />
              </div>
              <Textarea
                value={sub.text}
                onChange={(e) => onUpdateSubtitle(sub.id, { text: e.target.value })}
                onFocus={() => { onSeek(sub.startTime); onSnapshot(); }}
                className={cn(
                    "min-h-[60px] resize-none border-transparent focus:border-input bg-transparent text-base leading-relaxed transition-colors",
                    isActive && "font-medium bg-primary/5 rounded-md"
                )}
                placeholder="Type subtitle here..."
              />
            </div>
            
            {/* Actions */}
            <div className="flex flex-col gap-1 pt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-8 w-8 text-muted-foreground hover:text-destructive"
                    onClick={() => onDeleteSubtitle(sub.id)}
                >
                    <Trash2 className="w-4 h-4" />
                </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

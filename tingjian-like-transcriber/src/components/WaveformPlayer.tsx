import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from "react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.esm.js";
import type { Region } from "wavesurfer.js/dist/plugins/regions.esm.js";
import TimelinePlugin from "wavesurfer.js/dist/plugins/timeline.esm.js";
import ZoomPlugin from "wavesurfer.js/dist/plugins/zoom.esm.js";
import { Button } from "@/components/ui/button";
import { Play, Pause, ZoomIn, ZoomOut, Volume2, VolumeX, Wand2 } from "lucide-react";
import { Slider } from "@/components/ui/slider";
import type { Subtitle } from "@/contexts/ProjectContext";

export interface WaveformPlayerRef {
  play: () => void;
  pause: () => void;
  seekTo: (time: number) => void;
  isPlaying: () => boolean;
}

interface WaveformPlayerProps {
  audioUrl: string;
  subtitles: Subtitle[];
  onTimeUpdate: (time: number) => void;
  onSubtitlesUpdate: (subtitles: Subtitle[]) => void;
  onReady?: () => void;
  onPlay?: () => void;
  onPause?: () => void;
}

const WaveformPlayer = forwardRef<WaveformPlayerRef, WaveformPlayerProps>(
  ({ audioUrl, subtitles, onTimeUpdate, onSubtitlesUpdate, onReady, onPlay, onPause }, ref) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const wavesurferRef = useRef<WaveSurfer | null>(null);
    const regionsRef = useRef<RegionsPlugin | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [volume, setVolume] = useState(1);
    const [zoom, setZoom] = useState(10);
    const [isReady, setIsReady] = useState(false);
    const isUpdatingFromRegion = useRef(false);

    // Initialize WaveSurfer
    useEffect(() => {
      if (!containerRef.current) return;

      const ws = WaveSurfer.create({
        container: containerRef.current,
        waveColor: "oklch(0.70 0.10 260)",
        progressColor: "oklch(0.45 0.25 260)",
        cursorColor: "oklch(0.577 0.245 27.325)",
        barWidth: 2,
        barGap: 3,
        height: 120,
        normalize: true,
        minPxPerSec: zoom,
        fillParent: true,
        interact: true,
        dragToSeek: true,
        autoScroll: true,
        autoCenter: true,
      });

      const wsRegions = ws.registerPlugin(RegionsPlugin.create());
      ws.registerPlugin(TimelinePlugin.create());
      ws.registerPlugin(ZoomPlugin.create());

      wavesurferRef.current = ws;
      regionsRef.current = wsRegions;

      ws.load(audioUrl);

      ws.on("ready", () => {
        setIsReady(true);
        onReady?.();
      });

      ws.on("play", () => { setIsPlaying(true); onPlay?.(); });
      ws.on("pause", () => { setIsPlaying(false); onPause?.(); });
      ws.on("timeupdate", (time) => onTimeUpdate(time));
      
      // Region Events
      wsRegions.on("region-updated", (region) => {
        isUpdatingFromRegion.current = true;
        // We will trigger update, but we need to guard against circular updates in useEffect
      });

      // Use region-out or specific logic to save?
      // Actually, region-updated fires during drag. We might want to save only on end.
      // But for responsive UI, let's try to update but prevent re-render loop via ref.
      
      // Handle region click seeking
      wsRegions.on("region-clicked", (region, e) => {
        e.stopPropagation();
        region.play();
      });

      return () => {
        ws.destroy();
      };
    }, [audioUrl]);

    // Handle Zoom & Volume
    useEffect(() => { wavesurferRef.current?.zoom(zoom); }, [zoom]);
    useEffect(() => { wavesurferRef.current?.setVolume(volume); }, [volume]);

    // Handle Region Updates (User Drag/Resize) -> Parent
    useEffect(() => {
        if (!regionsRef.current) return;
        
        const onRegionUpdateEnd = (region: Region) => {
             // Find the modified subtitle and update the list
             // We need access to the *latest* subtitles list to map IDs correctly
             // Since this is inside useEffect, we depend on `subtitles`
             
             // Construct new list
             const updatedSubtitles = subtitles.map(s => {
                 if (s.id === region.id) {
                     return { ...s, startTime: region.start, endTime: region.end };
                 }
                 return s;
             });
             
             // Avoid infinite loop: set flag
             isUpdatingFromRegion.current = true;
             onSubtitlesUpdate(updatedSubtitles);
             setTimeout(() => { isUpdatingFromRegion.current = false; }, 100);
        };
        
        // Note: wavesurfer-regions doesn't have "region-update-end" officially in all versions, 
        // using "region-updated" might be too frequent. 
        // Ideally we attach 'mouseup' to window to commit? 
        // Let's stick to "region-updated" with debounce if needed, or just direct for now.
        // Actually, let's use the event listener attached in main init or here.
        
        const unsubscribe = regionsRef.current.on('region-updated', onRegionUpdateEnd);
        return () => { unsubscribe(); };
    }, [subtitles, onSubtitlesUpdate]); // Dependency on subtitles is tricky

    // Sync Subtitles -> Regions (Parent -> Child)
    useEffect(() => {
        if (!regionsRef.current || !isReady) return;
        if (isUpdatingFromRegion.current) return; // Skip if update came from region itself

        // Diffing Logic
        const regions = regionsRef.current.getRegions();
        const regionIds = new Set(regions.map(r => r.id));
        const subtitleIds = new Set(subtitles.map(s => s.id));

        // Add or Update
        subtitles.forEach(sub => {
            const existing = regions.find(r => r.id === sub.id);
            if (existing) {
                // Update only if changed significantly (>0.1s)
                if (Math.abs(existing.start - sub.startTime) > 0.05 || Math.abs(existing.end - sub.endTime) > 0.05) {
                    existing.setOptions({ start: sub.startTime, end: sub.endTime });
                }
                // Update content if changed (not supported by setOptions directly for content text usually, but check docs)
                // Regions plugin displays "content" property?
                // existing.setOptions({ content: sub.text... }) - wait, content is HTML/string
            } else {
                regionsRef.current?.addRegion({
                    id: sub.id,
                    start: sub.startTime,
                    end: sub.endTime,
                    color: "rgba(68, 92, 255, 0.1)",
                    drag: true,
                    resize: true,
                });
            }
        });

        // Remove deleted
        regions.forEach(r => {
            if (!subtitleIds.has(r.id)) {
                r.remove();
            }
        });

    }, [subtitles, isReady]);

    useImperativeHandle(ref, () => ({
      play: () => wavesurferRef.current?.play(),
      pause: () => wavesurferRef.current?.pause(),
      seekTo: (time) => wavesurferRef.current?.setTime(time),
      isPlaying: () => wavesurferRef.current?.isPlaying() || false,
    }));

    const togglePlay = () => wavesurferRef.current?.playPause();

    const detectSilence = () => {
        if (!wavesurferRef.current || !regionsRef.current) return;
        const decodedData = wavesurferRef.current.getDecodedData();
        if (!decodedData) return;

        const data = decodedData.getChannelData(0);
        const sampleRate = decodedData.sampleRate;
        const threshold = 0.01; 
        const minDuration = 0.5;

        let isSilence = false;
        let start = 0;
        
        const newSubtitles: Subtitle[] = [];

        for (let i = 0; i < data.length; i++) {
            const amplitude = Math.abs(data[i]);
            if (amplitude < threshold) {
                if (!isSilence) {
                    start = i;
                    isSilence = true;
                }
            } else {
                if (isSilence) {
                    const duration = (i - start) / sampleRate;
                    if (duration > minDuration) {
                        // Create a subtitle/region for silence
                        // We use a special convention or just add it?
                        // For now, let's just add it as a [Silence] block
                        newSubtitles.push({
                            id: crypto.randomUUID(),
                            startTime: start / sampleRate,
                            endTime: i / sampleRate,
                            text: "[Silence]",
                            speaker: "System"
                        });
                    }
                    isSilence = false;
                }
            }
        }
        
        if (newSubtitles.length > 0) {
            onSubtitlesUpdate([...subtitles, ...newSubtitles]);
        }
    };

    return (
      <div className="flex flex-col gap-2 w-full">
        {/* Toolbar */}
        <div className="flex items-center justify-between px-2 py-1 bg-card/50 rounded-md border text-xs">
           <div className="flex items-center gap-2">
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={togglePlay}>
                 {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
              </Button>
              <div className="flex items-center gap-2 w-32">
                 <Volume2 className="h-3 w-3 text-muted-foreground" />
                 <Slider 
                    value={[volume * 100]} 
                    max={100} 
                    onValueChange={(v) => setVolume(v[0] / 100)} 
                    className="h-4"
                 />
              </div>
              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={detectSilence} title="Detect Silence">
                 <Wand2 className="h-3 w-3 text-muted-foreground" />
              </Button>
           </div>
           <div className="flex items-center gap-2">
              <ZoomOut className="h-3 w-3 text-muted-foreground" />
              <Slider 
                value={[zoom]} 
                min={10} 
                max={200} 
                onValueChange={(v) => setZoom(v[0])} 
                className="w-32"
              />
              <ZoomIn className="h-3 w-3 text-muted-foreground" />
           </div>
        </div>
        <div 
            ref={containerRef} 
            className="w-full rounded-md overflow-hidden bg-background border relative min-h-[140px]"
        />
      </div>
    );
  }
);

export default WaveformPlayer;

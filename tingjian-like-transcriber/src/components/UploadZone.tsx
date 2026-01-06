import { useCallback } from "react";
import { useDropzone, type DropzoneOptions } from "react-dropzone";
import { Upload, FileAudio, Music, Video } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface UploadZoneProps {
  onFileSelect: (file: File) => void;
  className?: string;
}

export function UploadZone({ onFileSelect, className }: UploadZoneProps) {
  const onDrop = useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        const file = acceptedFiles[0];
        // Validate file type
        if (!file.type.startsWith("audio/") && !file.type.startsWith("video/")) {
          toast.error("Please upload an audio or video file");
          return;
        }
        onFileSelect(file);
      }
    },
    [onFileSelect]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    maxFiles: 1,
  } as any);

  return (
    <div
      {...getRootProps()}
      className={cn(
        "relative group cursor-pointer overflow-hidden rounded-xl border-2 border-dashed border-muted-foreground/25 bg-muted/30 p-12 transition-all hover:bg-muted/50 hover:border-primary/50",
        isDragActive && "border-primary bg-primary/5",
        className
      )}
    >
      <input {...getInputProps()} className="hidden" />
      <div className="flex flex-col items-center justify-center gap-4 text-center">
        <div className="relative flex h-20 w-20 items-center justify-center rounded-full bg-background shadow-sm ring-1 ring-border transition-transform group-hover:scale-110">
          <Upload className="h-10 w-10 text-primary" />
          {isDragActive && (
            <div className="absolute inset-0 animate-ping rounded-full bg-primary/20" />
          )}
        </div>
        <div className="space-y-2">
          <h3 className="text-xl font-bold text-foreground">
            {isDragActive ? "Drop file here" : "Upload Audio or Video"}
          </h3>
          <p className="text-sm text-muted-foreground max-w-xs mx-auto">
            Drag & drop or click to browse. Supports MP3, WAV, M4A, MP4.
          </p>
        </div>
        <div className="flex gap-4 text-xs text-muted-foreground/70 mt-4">
          <span className="flex items-center gap-1">
            <FileAudio className="h-3 w-3" /> MP3/WAV
          </span>
          <span className="flex items-center gap-1">
            <Video className="h-3 w-3" /> MP4/MOV
          </span>
        </div>
      </div>
    </div>
  );
}

import OpenAI from "openai";
import type { Subtitle } from "@/contexts/ProjectContext";

export interface TranscriptionOptions {
  file: File;
  apiKey?: string;
  baseUrl?: string;
  model?: string;
  onProgress?: (progress: number) => void;
  prompt?: string;
}

const CHUNK_SIZE = 24 * 1024 * 1024; // 24MB (Safety margin under 25MB)

export async function transcribeAudio({ file, apiKey, baseUrl, model, onProgress, prompt }: TranscriptionOptions): Promise<Subtitle[]> {
  if (!apiKey) {
    return mockTranscribe(file, onProgress);
  }

  try {
    const openai = new OpenAI({
      apiKey: apiKey,
      baseURL: baseUrl,
      dangerouslyAllowBrowser: true
    });

    const targetModel = model || "whisper-1";
    const fileSize = file.size;
    
    // Single Chunk
    if (fileSize <= CHUNK_SIZE) {
        onProgress?.(10);
        const response = await openai.audio.transcriptions.create({
            file: file,
            model: targetModel,
            response_format: "verbose_json",
            prompt: apiKey ? prompt : undefined,
        } as any);
        onProgress?.(100);
        return mapResponseToSubtitles(response, 0);
    }

    // Multi-Chunk (Basic Slicing)
    // Note: Slicing audio files by bytes can potentially corrupt the boundary frames.
    // Ideally use ffmpeg.wasm, but for this lightweight demo we use simple slicing with overlap?
    // No, standard slicing is the best we can do without WASM.
    
    const chunks = Math.ceil(fileSize / CHUNK_SIZE);
    let allSubtitles: Subtitle[] = [];
    let timeOffset = 0; // We need to track time offset. 
    // PROBLEM: Simple slicing doesn't tell us the *duration* of the slice accurately without decoding.
    // OpenAI timestamps restart from 0 for each file.
    // We must estimate or rely on the previous chunk's end time.
    
    for (let i = 0; i < chunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, fileSize);
        const chunkBlob = file.slice(start, end, file.type);
        
        // Create a File object from Blob (OpenAI SDK expects File-like with name)
        const chunkFile = new File([chunkBlob], `chunk-${i}.${file.name.split('.').pop()}`, { type: file.type });
        
        // Update Progress
        onProgress?.(Math.round(((i) / chunks) * 100));

        const response = await openai.audio.transcriptions.create({
            file: chunkFile,
            model: targetModel,
            response_format: "verbose_json",
            prompt: apiKey ? prompt : undefined,
        } as any);

        // Map and shift timestamps
        // We use the 'duration' from the API response to adjust the offset for the NEXT chunk
        // @ts-ignore
        const chunkDuration = response.duration as number;
        
        const chunkSubtitles = mapResponseToSubtitles(response, timeOffset);
        allSubtitles = [...allSubtitles, ...chunkSubtitles];
        
        // Update offset
        // Use the end time of the last segment + small buffer? 
        // Or better, use the reported duration of the chunk if available.
        // Whisper API verbose_json returns 'duration'.
        timeOffset += chunkDuration;
    }
    
    onProgress?.(100);
    return allSubtitles;

  } catch (error) {
    console.error("Transcription failed", error);
    throw error;
  }
}

function mapResponseToSubtitles(response: any, timeOffset: number): Subtitle[] {
    const segments = response.segments as any[];
    return segments.map((seg: any) => ({
      id: crypto.randomUUID(),
      startTime: seg.start + timeOffset,
      endTime: seg.end + timeOffset,
      text: seg.text.trim(),
      speaker: "Speaker", // Placeholder
    }));
}

async function mockTranscribe(file: File, onProgress?: (p: number) => void): Promise<Subtitle[]> {
    // Simulate chunked progress
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
        await new Promise(resolve => setTimeout(resolve, 300));
        onProgress?.(i * 10);
    }
    
    const mockDuration = 120; // 2 mins
    const interval = 4;
    const mockText = [
        "Welcome to the advanced V2.1 demo.",
        "We are now simulating a long audio transcription process.",
        "This feature allows you to handle files larger than 25MB.",
        "The system automatically slices the file into chunks.",
        "Then it transcribes them sequentially to ensure reliability.",
        "Timestamps are automatically stitched together.",
        "You can also use Tab key to navigate between lines.",
        "Speaker identification is also supported in the export.",
        "Try dragging the waveform to adjust the timing.",
        "This is the power of a modern web-based editor."
    ];

    const subtitles: Subtitle[] = [];
    for (let i = 0; i < mockDuration; i += interval) {
        const textIndex = Math.floor(i / interval) % mockText.length;
        const speaker = i % (interval * 3) === 0 ? "Host" : "Guest";
        subtitles.push({
            id: crypto.randomUUID(),
            startTime: i,
            endTime: i + interval,
            text: mockText[textIndex],
            speaker: speaker
        });
    }
    return subtitles;
}

import { createContext, useContext, useState, type ReactNode, useCallback } from "react";
import { nanoid } from "nanoid";

// Types
export interface Subtitle {
  id: string;
  startTime: number; // seconds
  endTime: number; // seconds
  text: string;
  speaker?: string;
}

export interface Project {
  id: string;
  name: string;
  audioUrl: string;
  audioBlob: Blob;
  createdAt: number;
  subtitles: Subtitle[];
  status: "idle" | "uploading" | "transcribing" | "ready" | "failed";
  duration: number;
}

interface HistoryState {
  past: Subtitle[][];
  future: Subtitle[][];
}

interface ProjectContextType {
  projects: Project[];
  currentProject: Project | null;
  createProject: (file: File) => Promise<string>;
  setCurrentProjectId: (id: string) => void;
  updateSubtitles: (projectId: string, subtitles: Subtitle[], addToHistory?: boolean) => void;
  updateProjectStatus: (projectId: string, status: Project["status"]) => void;
  deleteProject: (projectId: string) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  captureSnapshot: () => void;
}

const ProjectContext = createContext<ProjectContextType | undefined>(undefined);

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [currentProjectId, setCurrentProjectIdState] = useState<string | null>(null);
  const [histories, setHistories] = useState<Record<string, HistoryState>>({});

  const currentProject = projects.find((p) => p.id === currentProjectId) || null;

  const getHistory = (projectId: string): HistoryState => {
    return histories[projectId] || { past: [], future: [] };
  };

  const createProject = async (file: File) => {
    const id = nanoid();
    const audioUrl = URL.createObjectURL(file);
    const audio = new Audio(audioUrl);
    await new Promise((resolve) => {
      audio.onloadedmetadata = () => resolve(true);
    });

    const newProject: Project = {
      id,
      name: file.name,
      audioUrl,
      audioBlob: file,
      createdAt: Date.now(),
      subtitles: [],
      status: "idle",
      duration: audio.duration,
    };

    setProjects((prev) => [newProject, ...prev]);
    setCurrentProjectIdState(id);
    return id;
  };

  const setCurrentProjectId = (id: string) => {
    setCurrentProjectIdState(id);
  };

  const updateSubtitles = useCallback((projectId: string, newSubtitles: Subtitle[], addToHistory = true) => {
    // Logic: Find project -> Update History -> Update Project
    // We access 'projects' from state closure. 
    // To ensure consistency, we use functional update for setProjects, 
    // but for setHistories we need the *current* project state which might be stale in closure?
    // Actually, 'projects' dependency ensures this callback is recreated when projects change.
    
    // However, to be perfectly safe against concurrent updates:
    // We should probably just push the *current subtitles* from the found project into history.
    
    setProjects(prevProjects => {
        const project = prevProjects.find(p => p.id === projectId);
        if (!project) return prevProjects;

        if (addToHistory) {
             // We need to trigger a history update. 
             // We can't do it inside this reducer cleanly.
             // But we can do it effectively by using the 'project' reference we found.
             
             // Issue: 'setHistories' call here is a side-effect.
             // Solution: Move history logic OUTSIDE or use a Ref to store pending history update?
             // Or simply accept that we might rely on the 'projects' state from outer scope.
        }
        
        return prevProjects.map((p) => (p.id === projectId ? { ...p, subtitles: newSubtitles } : p));
    });

    // Handle History (Outside setProjects)
    if (addToHistory) {
        setHistories(prev => {
            const currentSubtitles = projects.find(p => p.id === projectId)?.subtitles;
            if (!currentSubtitles) return prev; // Should not happen if sync

            const history = prev[projectId] || { past: [], future: [] };
            const newPast = [...history.past, currentSubtitles].slice(-50);
            return {
                ...prev,
                [projectId]: { past: newPast, future: [] }
            };
        });
    }
  }, [projects]); // Dependency on projects is necessary for history

  const undo = useCallback(() => {
    if (!currentProjectId) return;
    const history = histories[currentProjectId];
    if (!history || history.past.length === 0) return;

    const previous = history.past[history.past.length - 1];
    const newPast = history.past.slice(0, -1);
    
    const project = projects.find(p => p.id === currentProjectId);
    if (!project) return;

    setHistories(prev => ({
        ...prev,
        [currentProjectId]: {
            past: newPast,
            future: [project.subtitles, ...history.future]
        }
    }));
    
    setProjects(prev => prev.map(p => p.id === currentProjectId ? { ...p, subtitles: previous } : p));
  }, [currentProjectId, histories, projects]);

  const redo = useCallback(() => {
    if (!currentProjectId) return;
    const history = histories[currentProjectId];
    if (!history || history.future.length === 0) return;

    const next = history.future[0];
    const newFuture = history.future.slice(1);

    const project = projects.find(p => p.id === currentProjectId);
    if (!project) return;

    setHistories(prev => ({
        ...prev,
        [currentProjectId]: {
            past: [...history.past, project.subtitles],
            future: newFuture
        }
    }));

    setProjects(prev => prev.map(p => p.id === currentProjectId ? { ...p, subtitles: next } : p));
  }, [currentProjectId, histories, projects]);

  const captureSnapshot = useCallback(() => {
    if (!currentProjectId) return;
    const project = projects.find(p => p.id === currentProjectId);
    if (!project) return;
    
    const history = histories[currentProjectId] || { past: [], future: [] };
    const lastPast = history.past[history.past.length - 1];
    
    // Prevent duplicate snapshots if identical reference or content
    if (lastPast === project.subtitles) return; 
    // Deep compare could be expensive, sticking to reference check for now.
    // Ideally, updateSubtitles changes reference even if content same? Yes.

    setHistories(prev => ({
        ...prev,
        [currentProjectId]: {
            past: [...history.past, project.subtitles].slice(-50),
            future: []
        }
    }));
  }, [currentProjectId, histories, projects]);

  const updateProjectStatus = (projectId: string, status: Project["status"]) => {
    setProjects((prev) =>
      prev.map((p) => (p.id === projectId ? { ...p, status } : p))
    );
  };

  const deleteProject = (projectId: string) => {
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
    if (currentProjectId === projectId) {
      setCurrentProjectIdState(null);
    }
    setHistories(prev => {
        const { [projectId]: _, ...rest } = prev;
        return rest;
    });
  };

  const currentHistory = currentProjectId ? (histories[currentProjectId] || { past: [], future: [] }) : { past: [], future: [] };

  return (
    <ProjectContext.Provider
      value={{
        projects,
        currentProject,
        createProject,
        setCurrentProjectId,
        updateSubtitles,
        updateProjectStatus,
        deleteProject,
        undo,
        redo,
        captureSnapshot,
        canUndo: currentHistory.past.length > 0,
        canRedo: currentHistory.future.length > 0,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
}

export function useProject() {
  const context = useContext(ProjectContext);
  if (context === undefined) {
    throw new Error("useProject must be used within a ProjectProvider");
  }
  return context;
}

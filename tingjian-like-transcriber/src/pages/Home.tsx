import { useState } from "react";
import { useLocation } from "wouter";
import { UploadZone } from "@/components/UploadZone";
import { useProject } from "@/contexts/ProjectContext";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Sparkles, Play, Clock, ArrowRight, CheckCircle2, FileAudio } from "lucide-react";
import heroImg from "@/assets/hero.jpg";
import { motion } from "framer-motion";

export default function Home() {
  const [, setLocation] = useLocation();
  const { createProject, projects } = useProject();
  const [isCreating, setIsCreating] = useState(false);

  const handleFileSelect = async (file: File) => {
    try {
      setIsCreating(true);
      const projectId = await createProject(file);
      setLocation(`/editor/${projectId}`);
    } catch (error) {
      console.error(error);
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <div className="min-h-screen bg-background font-sans">
      {/* Navbar */}
      <nav className="fixed top-0 left-0 right-0 z-50 border-b bg-background/80 backdrop-blur-md">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground font-bold">
              T
            </div>
            <span className="text-lg font-bold tracking-tight">TingJian Pro</span>
          </div>
          <div className="flex items-center gap-4">
             {/* Placeholder for user account */}
             <div className="h-8 w-8 rounded-full bg-muted"></div>
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="container mx-auto pt-24 pb-12 px-4">
        <div className="grid lg:grid-cols-2 gap-12 items-center mb-24">
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="space-y-8"
          >
            <Badge variant="outline" className="px-4 py-1 text-sm border-primary/20 text-primary bg-primary/5">
              <Sparkles className="w-3 h-3 mr-2 fill-primary" />
              Next-Gen AI Transcription
            </Badge>
            <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight text-foreground leading-[1.1]">
              Turn Audio into <br/>
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary to-blue-600">
                Actionable Text
              </span>
            </h1>
            <p className="text-lg text-muted-foreground max-w-lg leading-relaxed">
              Professional-grade audio transcription and subtitle editing. 
              Powered by advanced AI for high accuracy, with a seamless editor for perfect results.
            </p>
            
            <div className="w-full max-w-md">
                <UploadZone onFileSelect={handleFileSelect} />
            </div>

            <div className="flex items-center gap-6 text-sm text-muted-foreground">
                <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                    <span>99% Accuracy</span>
                </div>
                <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                    <span>Instant Export</span>
                </div>
                <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-primary" />
                    <span>Secure</span>
                </div>
            </div>
          </motion.div>

          {/* Hero Visual */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.2 }}
            className="relative"
          >
            <div className="relative rounded-2xl overflow-hidden shadow-2xl border border-border/50 aspect-video">
                <img 
                    src={heroImg} 
                    alt="Editor Interface" 
                    className="object-cover w-full h-full"
                />
                {/* Floating Elements (Decorative) */}
                <div className="absolute bottom-6 left-6 right-6 bg-background/90 backdrop-blur p-4 rounded-xl border shadow-lg">
                    <div className="flex items-center gap-4">
                        <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <Play className="w-5 h-5 text-primary fill-current" />
                        </div>
                        <div className="flex-1 space-y-2">
                            <div className="h-2 w-3/4 bg-muted rounded-full overflow-hidden">
                                <div className="h-full w-1/2 bg-primary"></div>
                            </div>
                            <div className="flex justify-between text-xs text-muted-foreground">
                                <span>01:24</span>
                                <span>03:45</span>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            {/* Background Glow */}
            <div className="absolute -inset-10 bg-primary/20 blur-3xl -z-10 rounded-full opacity-50" />
          </motion.div>
        </div>

        {/* Recent Projects Section (if any) */}
        {projects.length > 0 && (
          <div className="mt-12">
            <h2 className="text-2xl font-bold mb-6">Recent Projects</h2>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {projects.map((project) => (
                <Card 
                  key={project.id} 
                  className="group hover:border-primary/50 transition-colors cursor-pointer"
                  onClick={() => setLocation(`/editor/${project.id}`)}
                >
                  <div className="p-6 space-y-4">
                    <div className="flex items-start justify-between">
                        <div className="h-12 w-12 rounded-lg bg-primary/5 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                            <FileAudio className="w-6 h-6" />
                        </div>
                        <Badge variant={project.status === 'ready' ? 'default' : 'secondary'}>
                            {project.status}
                        </Badge>
                    </div>
                    <div>
                        <h3 className="font-semibold text-lg truncate">{project.name}</h3>
                        <p className="text-sm text-muted-foreground flex items-center gap-2 mt-1">
                            <Clock className="w-3 h-3" />
                            {new Date(project.createdAt).toLocaleDateString()}
                        </p>
                    </div>
                    <div className="flex items-center text-sm text-primary font-medium group-hover:translate-x-1 transition-transform">
                        Open Editor <ArrowRight className="w-4 h-4 ml-1" />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

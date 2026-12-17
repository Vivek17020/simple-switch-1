import { Code2, TrendingUp, Users, GraduationCap, Briefcase } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

export function Web3Hero() {
  return (
    <div className="relative overflow-hidden bg-gradient-to-br from-primary/10 via-background to-cyan-500/10 py-24 dark:from-primary/20 dark:to-cyan-500/20">
      {/* Decorative elements */}
      <div className="absolute top-20 left-10 w-72 h-72 bg-primary/20 rounded-full blur-3xl" />
      <div className="absolute bottom-20 right-10 w-96 h-96 bg-cyan-500/20 rounded-full blur-3xl" />
      
      <div className="container relative mx-auto px-4">
        <div className="max-w-4xl mx-auto text-center space-y-8">
          {/* Student Portal Badge */}
          <Badge variant="outline" className="px-4 py-2 text-sm font-medium border-primary/50 bg-primary/5">
            <GraduationCap className="w-4 h-4 mr-2" />
            Part of TheBulletinBriefs Student Portal
          </Badge>
          
          <h1 className="text-5xl md:text-7xl font-bold bg-gradient-to-r from-primary to-cyan-500 bg-clip-text text-transparent leading-tight">
            Tech Skills Academy
          </h1>
          <p className="text-xl md:text-2xl text-foreground/80 max-w-2xl mx-auto">
            Master Blockchain, Web3 & In-Demand Tech Skills for Your Career
          </p>
          
          {/* Feature Badges */}
          <div className="flex flex-wrap justify-center gap-6 pt-6">
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-background/60 backdrop-blur-sm border border-border shadow-sm">
              <Code2 className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-foreground">Hands-on Tutorials</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-background/60 backdrop-blur-sm border border-border shadow-sm">
              <Briefcase className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-foreground">Career-Ready Skills</span>
            </div>
            <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-background/60 backdrop-blur-sm border border-border shadow-sm">
              <Users className="w-5 h-5 text-primary" />
              <span className="text-sm font-medium text-foreground">Indian Context</span>
            </div>
          </div>

          {/* CTA Buttons */}
          <div className="flex flex-wrap gap-4 justify-center pt-4">
            <Button 
              size="lg"
              className="bg-gradient-to-r from-primary to-cyan-500 text-white hover:opacity-90 transition-opacity shadow-lg shadow-primary/25"
              onClick={() => {
                const element = document.getElementById('learning-paths');
                element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              Start Learning Free
            </Button>
            <Button 
              size="lg"
              variant="outline"
              className="border-2 border-primary text-primary hover:bg-primary hover:text-white"
              onClick={() => {
                const element = document.getElementById('tutorials');
                element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
            >
              Explore Topics
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

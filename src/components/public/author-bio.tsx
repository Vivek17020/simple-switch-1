import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { User, Award, BookOpen, Code, Shield, Linkedin } from 'lucide-react';
import { Link } from 'react-router-dom';

interface AuthorBioProps {
  authorId?: string;
  authorName: string;
  authorUsername?: string;
}

// Get expertise badge based on job title
const getExpertiseBadge = (jobTitle: string) => {
  const title = jobTitle?.toLowerCase() || '';
  
  if (title.includes('upsc') || title.includes('civil services')) {
    return { icon: BookOpen, label: 'UPSC Expert', color: 'bg-orange-500/10 text-orange-600 border-orange-500/20' };
  }
  if (title.includes('web3') || title.includes('blockchain') || title.includes('crypto')) {
    return { icon: Code, label: 'Web3 Expert', color: 'bg-purple-500/10 text-purple-600 border-purple-500/20' };
  }
  if (title.includes('founder') || title.includes('editor')) {
    return { icon: Shield, label: 'Founder & Editor', color: 'bg-blue-500/10 text-blue-600 border-blue-500/20' };
  }
  return { icon: Award, label: 'Contributor', color: 'bg-primary/10 text-primary border-primary/20' };
};

export function AuthorBio({ authorId, authorName, authorUsername }: AuthorBioProps) {
  const { data: authorProfile } = useQuery({
    queryKey: ['author-profile', authorId],
    queryFn: async () => {
      if (!authorId) return null;
      
      const { data, error } = await supabase
        .from('public_profiles')
        .select('username, full_name, job_title, author_bio, author_image_url, avatar_url, linkedin_url')
        .eq('id', authorId)
        .maybeSingle();

      if (error) throw error;
      return data || null;
    },
    enabled: !!authorId,
  });

  const displayName = authorProfile?.full_name || authorName;
  const username = authorProfile?.username || authorUsername;
  const jobTitle = authorProfile?.job_title || 'Journalist';
  const bio = authorProfile?.author_bio || 'Contributing writer at TheBulletinBriefs, covering news and current events.';
  const avatarUrl = authorProfile?.author_image_url || authorProfile?.avatar_url;
  
  const expertiseBadge = getExpertiseBadge(jobTitle);
  const ExpertiseIcon = expertiseBadge.icon;

  return (
    <Card className="mt-8 border-2">
      <CardContent className="pt-6">
        <div className="flex items-start gap-4">
          <div className="relative">
            <Avatar className="h-16 w-16 ring-2 ring-primary/20">
              <AvatarImage src={avatarUrl} alt={displayName} />
              <AvatarFallback className="bg-primary/10">
                <User className="h-8 w-8 text-primary" />
              </AvatarFallback>
            </Avatar>
          </div>
          
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-lg">
                {username ? <Link to={`/author/${username}`}>{displayName}</Link> : displayName}
              </h3>
              {/* Expertise Badge */}
              <Badge variant="outline" className={`${expertiseBadge.color} font-medium`}>
                <ExpertiseIcon className="h-3 w-3 mr-1" />
                {expertiseBadge.label}
              </Badge>
            </div>
            
            <p className="text-sm font-medium text-muted-foreground">{jobTitle}</p>
            
            <p className="text-sm leading-relaxed text-foreground/80">{bio}</p>
            {authorProfile?.linkedin_url && (
              <a href={authorProfile.linkedin_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-primary">
                <Linkedin className="h-4 w-4" /> LinkedIn profile
              </a>
            )}
            
            {/* E-E-A-T Credentials Section */}
            <div className="flex flex-wrap gap-2 pt-2 border-t border-border/50">
              <Badge variant="secondary" className="text-xs">
                <Shield className="h-3 w-3 mr-1" />
                Author
              </Badge>
              <Badge variant="secondary" className="text-xs">
                Published by TheBulletinBriefs
              </Badge>
              {jobTitle.toLowerCase().includes('expert') && (
                <Badge variant="secondary" className="text-xs">
                  <Award className="h-3 w-3 mr-1" />
                  Subject Matter Expert
                </Badge>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
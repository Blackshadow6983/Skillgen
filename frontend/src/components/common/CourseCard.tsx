import React from 'react';
import { Award, Bookmark, ExternalLink, Clock } from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';
import { Button } from './Button';

export interface CourseCardProps {
  title: string;
  provider: string;
  difficulty: string;
  duration?: string;
  isFree?: boolean;
  certificateAvailable?: boolean;
  description?: string;
  isSaved?: boolean;
  onExplore: () => void;
  onToggleSave?: () => void;
}

export const CourseCard: React.FC<CourseCardProps> = ({
  title,
  provider,
  difficulty,
  duration,
  isFree = true,
  certificateAvailable = true,
  description,
  isSaved = false,
  onExplore,
  onToggleSave,
}) => {
  return (
    <Card hover className="flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="outline">{provider}</Badge>
            <Badge variant="muted">{difficulty}</Badge>
          </div>
          {onToggleSave && (
            <button
              type="button"
              onClick={onToggleSave}
              aria-label={isSaved ? 'Unsave course' : 'Save course'}
              className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                isSaved
                  ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                  : 'bg-[#FAF9F6] text-[#92918A] border-[#E2E0D9] hover:text-[#252525]'
              }`}
            >
              <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
            </button>
          )}
        </div>

        <div>
          <h3 className="text-base font-semibold text-[#252525] tracking-tight leading-snug">{title}</h3>
          {description && (
            <p className="text-xs text-[#686761] mt-1.5 line-clamp-2 leading-relaxed">{description}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#92918A]">
          {certificateAvailable && (
            <span className="inline-flex items-center gap-1 text-[#686761]">
              <Award className="w-3.5 h-3.5 text-[#252525]" />
              Certificate Available
            </span>
          )}
          {duration && (
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {duration}
            </span>
          )}
          <span>• {isFree ? 'Free' : 'Paid'}</span>
        </div>
      </div>

      <div className="pt-3 border-t border-[#E2E0D9]">
        <Button variant="secondary" size="sm" className="w-full justify-between" onClick={onExplore}>
          <span>Explore Course</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Button>
      </div>
    </Card>
  );
};

import React from 'react';
import { ArrowRight, Bookmark, Briefcase, Scale } from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';
import { Button } from './Button';

export interface CareerCardProps {
  title: string;
  category?: string;
  description: string;
  minimumEducation?: string;
  sector?: string;
  workType?: string;
  skills?: string[];
  matchPercentage?: number;
  isSaved?: boolean;
  isCompared?: boolean;
  onExplore: () => void;
  onToggleSave?: (e: React.MouseEvent) => void;
  onToggleCompare?: (e: React.MouseEvent) => void;
}

export const CareerCard: React.FC<CareerCardProps> = ({
  title,
  category,
  description,
  minimumEducation,
  sector,
  workType,
  skills = [],
  matchPercentage,
  isSaved = false,
  isCompared = false,
  onExplore,
  onToggleSave,
  onToggleCompare,
}) => {
  return (
    <Card hover className="flex flex-col justify-between gap-4 h-full">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {category && <Badge variant="muted">{category}</Badge>}
            {sector && <Badge variant="outline">{sector}</Badge>}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {matchPercentage !== undefined && (
              <Badge variant="solid" className="font-semibold tabular-nums">
                {matchPercentage}% Match
              </Badge>
            )}
            {onToggleCompare && (
              <button
                type="button"
                onClick={onToggleCompare}
                title={isCompared ? 'Remove from comparison' : 'Compare career'}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isCompared
                    ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                    : 'bg-[#FAF9F6] text-[#92918A] border-[#E2E0D9] hover:text-[#252525] hover:bg-[#EAE8E1]'
                }`}
              >
                <Scale className="w-3.5 h-3.5" />
              </button>
            )}
            {onToggleSave && (
              <button
                type="button"
                onClick={onToggleSave}
                title={isSaved ? 'Remove from saved' : 'Save career'}
                className={`p-1.5 rounded-lg border transition-colors ${
                  isSaved
                    ? 'bg-[#252525] text-[#FFFFFF] border-[#252525]'
                    : 'bg-[#FAF9F6] text-[#92918A] border-[#E2E0D9] hover:text-[#252525] hover:bg-[#EAE8E1]'
                }`}
              >
                <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
              </button>
            )}
          </div>
        </div>

        <div>
          <h3 className="text-base font-semibold text-[#252525] tracking-tight leading-snug">{title}</h3>
          <p className="text-xs text-[#686761] mt-1.5 line-clamp-2 leading-relaxed">{description}</p>
        </div>

        {(minimumEducation || workType) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#92918A]">
            {minimumEducation && (
              <span className="inline-flex items-center gap-1">
                <Briefcase className="w-3 h-3" />
                {minimumEducation}
              </span>
            )}
            {workType && <span>• {workType}</span>}
          </div>
        )}

        {skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {skills.slice(0, 3).map((skill, idx) => (
              <span
                key={idx}
                className="text-[11px] px-2 py-0.5 rounded-md bg-[#FAF9F6] border border-[#E2E0D9] text-[#686761]"
              >
                {skill}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="pt-3 border-t border-[#E2E0D9]">
        <Button
          variant="secondary"
          size="sm"
          className="w-full justify-between"
          onClick={onExplore}
        >
          <span>Explore Career</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Button>
      </div>
    </Card>
  );
};

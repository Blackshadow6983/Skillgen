import React from 'react';
import { Users, ArrowRight, Check } from 'lucide-react';
import { Card } from './Card';
import { Badge } from './Badge';
import { Button } from './Button';

export interface CommunityCardProps {
  name: string;
  description: string;
  category: string;
  memberCount: number;
  isJoined?: boolean;
  onAction: () => void;
}

export const CommunityCard: React.FC<CommunityCardProps> = ({
  name,
  description,
  category,
  memberCount,
  isJoined = false,
  onAction,
}) => {
  return (
    <Card hover className="flex flex-col justify-between gap-4 h-full">
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <Badge variant="muted">{category}</Badge>
          <span className="text-xs text-[#92918A] inline-flex items-center gap-1 tabular-nums">
            <Users className="w-3.5 h-3.5" />
            {memberCount}
          </span>
        </div>
        <div>
          <h3 className="text-base font-semibold text-[#252525] tracking-tight">{name}</h3>
          <p className="text-xs text-[#686761] mt-1 line-clamp-2 leading-relaxed">{description}</p>
        </div>
      </div>

      <div className="pt-3 border-t border-[#E2E0D9]">
        <Button
          variant={isJoined ? 'secondary' : 'primary'}
          size="sm"
          className="w-full justify-between"
          onClick={onAction}
        >
          <span>{isJoined ? 'Open Channel' : 'Join Community'}</span>
          {isJoined ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
        </Button>
      </div>
    </Card>
  );
};

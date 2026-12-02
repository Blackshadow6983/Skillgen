import React, { useState, useEffect } from 'react';
import {
  Trophy,
  Calendar,
  MapPin,
  Users,
  ExternalLink,
  PlusCircle,
  Filter,
  Clock,
  Sparkles,
  ShieldCheck
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Input } from '../components/common/Input';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { Hackathon } from '../types';

export const HackathonsView: React.FC = () => {
  const { user, isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [hackathons, setHackathons] = useState<Hackathon[]>([]);
  const [selectedHackathon, setSelectedHackathon] = useState<Hackathon | null>(null);
  const [categoryFilter, setCategoryFilter] = useState('');
  const [modeFilter, setModeFilter] = useState('');
  const [showTeamModal, setShowTeamModal] = useState(false);

  // Create Team inputs
  const [teamName, setTeamName] = useState('');
  const [teamDesc, setTeamDesc] = useState('');
  const [rolesNeeded, setRolesNeeded] = useState('');
  const [contactInfo, setContactInfo] = useState('');
  const [isSubmittingTeam, setIsSubmittingTeam] = useState(false);

  const [isLoading, setIsLoading] = useState(true);

  const fetchHackathons = async () => {
    setIsLoading(true);
    try {
      const params: Record<string, any> = {};
      if (categoryFilter) params.category = categoryFilter;
      if (modeFilter) params.mode = modeFilter;
      const data = await api.listHackathons(params);
      setHackathons(data);
    } catch (err) {
      console.error('Failed to list hackathons', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchHackathons();
  }, [categoryFilter, modeFilter]);

  const handleCreateTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHackathon) return;
    setIsSubmittingTeam(true);
    try {
      const rolesArray = rolesNeeded.split(',').map((r) => r.trim()).filter(Boolean);
      await api.createHackathonTeam({
        hackathon_id: selectedHackathon.id,
        team_name: teamName,
        description: teamDesc,
        roles_needed: rolesArray,
        contact_info: contactInfo,
      });
      setShowTeamModal(false);
      setTeamName('');
      setTeamDesc('');
      setRolesNeeded('');
      setContactInfo('');
      success('Team Registered!', 'Your open team is now listed for other students to join.');
      fetchHackathons();
    } catch (err: any) {
      warning('Registration Error', err.message);
    } finally {
      setIsSubmittingTeam(false);
    }
  };

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#686761] text-xs font-semibold mb-2">
          <Trophy className="w-3.5 h-3.5 text-[#686761]" />
          <span>Competitions & Hackathons</span>
        </div>
        <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
          Hackathon Discovery & Team Matchmaking
        </h1>
        <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl leading-relaxed">
          Demonstrate your abilities, collaborate in student teams, build innovative products, and win scholarships, prizes, and industry visibility.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-dark-card border border-dark-border p-4 rounded-2xl">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)] font-semibold">Scope:</span>
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-dark-surface border border-dark-border rounded-lg px-3 py-1.5 text-[var(--text-primary)] outline-none"
            >
              <option value="">All Scopes</option>
              <option value="National-level">National-level</option>
              <option value="International">International</option>
              <option value="AI/ML">AI & Generative Tech</option>
              <option value="Open Innovation">Open Innovation</option>
            </select>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[var(--text-secondary)] font-semibold">Format:</span>
            <select
              value={modeFilter}
              onChange={(e) => setModeFilter(e.target.value)}
              className="bg-dark-surface border border-dark-border rounded-lg px-3 py-1.5 text-[var(--text-primary)] outline-none"
            >
              <option value="">All Formats</option>
              <option value="online">Online / Virtual</option>
              <option value="hybrid">Hybrid (Regional centers)</option>
              <option value="offline">In-Person / Onsite</option>
            </select>
          </div>
        </div>

        <span className="text-xs text-[var(--text-secondary)] font-semibold">
          {hackathons.length} Verified Events
        </span>
      </div>

      {/* Hackathons Cards Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <Skeleton variant="rectangular" height={320} />
          <Skeleton variant="rectangular" height={320} />
          <Skeleton variant="rectangular" height={320} />
        </div>
      ) : hackathons.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {hackathons.map((h) => (
            <Card key={h.id} hover className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-3">
                  <Badge variant={h.category === 'National-level' ? 'cyan' : 'purple'}>
                    {h.category}
                  </Badge>
                  <span className="text-xs font-bold text-[#686761]">{h.prize_pool}</span>
                </div>

                <h3 className="text-lg font-bold text-[var(--text-primary)] mb-1 leading-snug">{h.title}</h3>
                <span className="text-xs font-semibold text-[#252525] block mb-3">{h.organizer}</span>

                <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-relaxed mb-4">
                  {h.description}
                </p>

                {/* Tags */}
                <div className="flex flex-wrap gap-1.5 mb-4">
                  {h.tags.map((t, idx) => (
                    <span
                      key={idx}
                      className="text-[10px] px-2 py-0.5 rounded bg-dark-surface border border-dark-border text-[var(--text-secondary)]"
                    >
                      {t}
                    </span>
                  ))}
                </div>

                {/* Deadlines & Format */}
                <div className="flex flex-col gap-1.5 p-3 rounded-xl bg-dark-surface border border-dark-border text-xs text-[var(--text-secondary)] mb-4">
                  <div className="flex items-center justify-between">
                    <span>Format: <strong className="text-[var(--text-primary)] capitalize">{h.mode}</strong></span>
                    <span>Deadline: <strong className="text-[#686761]">{new Date(h.registration_deadline).toLocaleDateString()}</strong></span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate">
                    Eligibility: {h.eligibility}
                  </div>
                </div>

                {/* Open Teams Count */}
                <div className="text-xs text-[var(--text-secondary)] mb-2 flex items-center justify-between">
                  <span>Student Teams Seeking Members:</span>
                  <strong className="text-[#252525]">{h.teams?.length || 0} Open</strong>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-2 pt-3 border-t border-dark-border">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setSelectedHackathon(h);
                    setShowTeamModal(true);
                  }}
                  className="text-xs"
                >
                  Post Team
                </Button>
                <a
                  href={h.official_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#252525] hover:bg-[#3A3936] text-[#FFFFFF] transition-all"
                >
                  Official Portal <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Card className="text-center py-16">
          <Trophy className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-bold text-[var(--text-primary)]">No Hackathons Match Filters</h3>
          <p className="text-xs text-[var(--text-secondary)] mt-1">Check back soon or adjust filters to view all events.</p>
        </Card>
      )}

      {/* Post Team Modal */}
      {showTeamModal && selectedHackathon && (
        <Modal
          isOpen={showTeamModal}
          onClose={() => setShowTeamModal(false)}
          title={`Find Teammates for ${selectedHackathon.title}`}
          description="Register your team and list the roles you need (e.g. Frontend, ML, UI Designer)."
          maxWidth="md"
        >
          <form onSubmit={handleCreateTeam} className="flex flex-col gap-4 mt-2">
            <Input
              label="Team Name"
              type="text"
              placeholder="e.g. QuantumInnovators"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
            />

            <div className="flex flex-col gap-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)]">Project Idea / Overview</label>
              <textarea
                placeholder="Briefly describe what your team plans to build..."
                rows={3}
                value={teamDesc}
                onChange={(e) => setTeamDesc(e.target.value)}
                required
                className="w-full bg-dark-surface border border-dark-border rounded-xl p-3 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
              />
            </div>

            <Input
              label="Roles Needed (comma-separated)"
              type="text"
              placeholder="e.g. React Frontend, FastAPI Backend, UI Designer"
              value={rolesNeeded}
              onChange={(e) => setRolesNeeded(e.target.value)}
              required
            />

            <Input
              label="Discord / Email Contact"
              type="text"
              placeholder="e.g. discord: #aryan_dev or email@institution.edu"
              value={contactInfo}
              onChange={(e) => setContactInfo(e.target.value)}
              required
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-dark-border">
              <Button variant="secondary" size="md" onClick={() => setShowTeamModal(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="md" isLoading={isSubmittingTeam}>
                Publish Team Listing
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};

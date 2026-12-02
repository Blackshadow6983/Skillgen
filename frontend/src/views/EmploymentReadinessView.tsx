import React, { useEffect, useState } from 'react';
import {
  Bookmark,
  CheckCircle2,
  Compass,
  ExternalLink,
  MapPin,
  Sparkles,
  Target,
} from 'lucide-react';
import { api } from '../services/api';

export const EmploymentReadinessView: React.FC = () => {
  const [tab, setTab] = useState<'opportunities' | 'readiness'>('opportunities');
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [filters, setFilters] = useState({ opportunity_type: 'all', search: '', skill: '', remote_only: '' });
  const [skillGap, setSkillGap] = useState<any>(null);
  const [applyTarget, setApplyTarget] = useState<any>(null);
  const [coverNote, setCoverNote] = useState('');

  const [readiness, setReadiness] = useState<any>(null);
  const [roadmaps, setRoadmaps] = useState<any[]>([]);
  const [targetRole, setTargetRole] = useState('Junior Web Developer');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [opps, ready, rms] = await Promise.all([
        api.discoverOpportunities(filters).catch(() => []),
        api.getCareerReadiness().catch(() => null),
        api.listMyRoadmaps().catch(() => []),
      ]);
      setOpportunities(opps || []);
      setReadiness(ready);
      setRoadmaps(rms || []);
    } catch (e: any) {
      setError(e?.message || 'Failed to load employment intelligence');
    }
  };

  useEffect(() => {
    loadAll();
  }, [filters.opportunity_type, filters.search, filters.skill, filters.remote_only]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    try {
      await api.applyToOpportunity(applyTarget.id, coverNote);
      setApplyTarget(null);
      setCoverNote('');
      setNotice('Application submitted');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Compass className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">Employment Intelligence & Career Readiness</h1>
            <p className="text-sm text-[#686761]">
              Transparent opportunity matching, skill-gap roadmaps, and evidence-based readiness tracking
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('opportunities')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'opportunities' ? 'bg-[#252525] text-white' : 'bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9]'
            }`}
          >
            Opportunities ({opportunities.length})
          </button>
          <button
            onClick={() => setTab('readiness')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'readiness' ? 'bg-[#252525] text-white' : 'bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9]'
            }`}
          >
            Career Readiness ({readiness?.readiness_score ?? 0}%)
          </button>
        </div>
      </div>

      {notice && (
        <div className="bg-white border border-[#252525] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#FAF9F6] border border-[#92918A] text-[#252525] px-4 py-3 rounded-lg text-sm">
          {error}
        </div>
      )}

      {/* TAB 1: OPPORTUNITIES */}
      {tab === 'opportunities' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-4 flex flex-wrap gap-3">
            <input
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Search jobs, internships, companies..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={filters.opportunity_type}
              onChange={(e) => setFilters({ ...filters, opportunity_type: e.target.value })}
            >
              <option value="all">All Categories</option>
              <option value="internship">Internships</option>
              <option value="entry_level">Entry-Level Jobs</option>
              <option value="apprenticeship">Apprenticeships</option>
              <option value="graduate_trainee">Graduate Trainee</option>
              <option value="government">Government</option>
              <option value="freelance">Freelance</option>
            </select>
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={filters.remote_only}
              onChange={(e) => setFilters({ ...filters, remote_only: e.target.value })}
            >
              <option value="">Remote & Onsite</option>
              <option value="true">Remote Only</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {opportunities.map((o) => (
              <div key={o.id} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3 flex flex-col justify-between">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#686761]">
                        <span>{o.organization_name}</span>
                        {o.is_demonstration && (
                          <span className="px-1.5 py-0.5 rounded bg-[#EEECE6] text-[10px] text-[#252525]">Demo Listing</span>
                        )}
                      </div>
                      <h3 className="font-semibold text-base text-[#252525] mt-0.5">{o.title}</h3>
                    </div>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#EEECE6] text-xs font-medium text-[#252525]">
                      {o.match?.match_percentage ?? 0}% Match
                    </span>
                  </div>
                  <p className="text-xs text-[#686761]">{o.description}</p>
                  <div className="text-xs text-[#252525] flex flex-wrap gap-3">
                    <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" /> {o.location}</span>
                    {o.compensation_text && <span>{o.compensation_text}</span>}
                    <span className="text-[#686761]">{o.match?.eligibility_status}</span>
                  </div>
                  <div className="text-[11px] text-[#92918A]">
                    Source: {o.source_name} • {o.match?.advisory_note}
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#E2E0D9]">
                  <div className="flex gap-2">
                    <button
                      onClick={() => api.toggleSaveOpportunity(o.id).then(loadAll)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] text-xs text-[#252525] flex items-center gap-1"
                    >
                      <Bookmark className="w-3.5 h-3.5" /> {o.is_saved ? 'Saved' : 'Save'}
                    </button>
                    <button
                      onClick={() => api.getOpportunitySkillGap(o.id).then(setSkillGap)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] text-xs text-[#252525]"
                    >
                      Skill Gap
                    </button>
                  </div>
                  {o.external_apply_url && !o.organization_id ? (
                    <a
                      href={o.external_apply_url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3.5 py-1.5 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center gap-1"
                    >
                      Apply Externally <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : o.my_application_status ? (
                    <span className="px-3 py-1 rounded bg-[#EEECE6] text-xs text-[#252525]">{o.my_application_status}</span>
                  ) : (
                    <button
                      onClick={() => setApplyTarget(o)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#252525] text-white text-xs font-medium"
                    >
                      Apply
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          {skillGap && (
            <div className="bg-white border border-[#252525] rounded-xl p-5 space-y-2 text-xs">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-sm text-[#252525]">Skill Gap Analysis: {skillGap.title}</h3>
                <button onClick={() => setSkillGap(null)} className="px-2 py-1 border border-[#E2E0D9] rounded">Close</button>
              </div>
              <div><strong>Possessed Skills:</strong> {(skillGap.possessed_skills || []).join(', ') || 'None yet'}</div>
              <div><strong>Missing Skills:</strong> {(skillGap.missing_skills || []).join(', ') || 'None — ready to apply!'}</div>
              {(skillGap.recommended_courses || []).length > 0 && (
                <div><strong>Recommended Courses:</strong> {skillGap.recommended_courses.map((c: any) => c.title).join(', ')}</div>
              )}
              {(skillGap.recommended_projects || []).length > 0 && (
                <div><strong>Recommended Projects:</strong> {skillGap.recommended_projects.map((p: any) => p.title).join(', ')}</div>
              )}
            </div>
          )}

          {applyTarget && (
            <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
              <form onSubmit={handleApply} className="bg-white border border-[#E2E0D9] rounded-xl p-6 max-w-md w-full space-y-3">
                <h3 className="text-base font-bold text-[#252525]">Apply to {applyTarget.title}</h3>
                <textarea
                  required
                  rows={3}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Cover note..."
                  value={coverNote}
                  onChange={(e) => setCoverNote(e.target.value)}
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setApplyTarget(null)} className="px-3 py-1.5 rounded border border-[#E2E0D9] text-xs">Cancel</button>
                  <button type="submit" className="px-4 py-1.5 rounded bg-[#252525] text-white text-xs font-medium">Submit Application</button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CAREER READINESS & ROADMAPS */}
      {tab === 'readiness' && readiness && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-[#686761]">Evidence-Based Readiness Score</p>
                <p className="text-3xl font-bold text-[#252525]">{readiness.readiness_score}%</p>
                <p className="text-xs text-[#92918A] mt-1">{readiness.scoring_methodology}</p>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Verified Skills</p>
                  <p className="text-lg font-bold text-[#252525]">{readiness.counts?.verified_skills ?? 0}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Projects</p>
                  <p className="text-lg font-bold text-[#252525]">{readiness.counts?.approved_projects ?? 0}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Work Exp</p>
                  <p className="text-lg font-bold text-[#252525]">{readiness.counts?.work_experience ?? 0}</p>
                </div>
              </div>
            </div>

            {readiness.recommended_next_steps?.length > 0 && (
              <div className="pt-3 border-t border-[#E2E0D9] space-y-1.5 text-xs">
                <strong className="text-[#252525]">Recommended Next Steps</strong>
                {readiness.recommended_next_steps.map((step: string, i: number) => (
                  <div key={i} className="text-[#686761]">• {step}</div>
                ))}
              </div>
            )}
          </div>

          <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <Target className="w-4 h-4" /> Personalized Career Roadmap
            </h2>
            <div className="flex gap-2">
              <input
                className="flex-1 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Target Role (e.g., Full Stack Developer)"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
              />
              <button
                onClick={() => api.generateCareerRoadmap(targetRole).then(() => { setNotice('Roadmap generated'); loadAll(); })}
                className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium flex items-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" /> Generate Roadmap
              </button>
            </div>

            {roadmaps.map((rm) => (
              <div key={rm.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                <div className="font-semibold text-sm text-[#252525]">{rm.target_role}</div>
                {(rm.steps || []).map((st: any) => (
                  <label key={st.id} className="flex items-center gap-2 text-xs p-2 rounded bg-white border border-[#E2E0D9] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(st.completed)}
                      onChange={() => api.toggleRoadmapStep(rm.id, st.id).then(loadAll)}
                    />
                    <span className={st.completed ? 'line-through text-[#92918A]' : 'text-[#252525]'}>
                      <strong>[{st.category}]</strong> {st.title}
                    </span>
                  </label>
                ))}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

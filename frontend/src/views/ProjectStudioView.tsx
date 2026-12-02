import React, { useEffect, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Code2,
  FolderGit2,
  Globe,
  Layers,
  Play,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../services/api';

const PROJECT_CATEGORIES = [
  'All',
  'Web Development',
  'Mobile App Development',
  'Artificial Intelligence',
  'Machine Learning',
  'Data Science',
  'Cybersecurity',
  'Cloud Computing',
  'Internet of Things',
  'Software Development',
  'Business and Management',
  'Digital Marketing',
  'Electronics and Hardware',
];

export const ProjectStudioView: React.FC = () => {
  const [tab, setTab] = useState<'discover' | 'workspaces' | 'portfolio'>('discover');
  const [templates, setTemplates] = useState<any[]>([]);
  const [recommendations, setRecommendations] = useState<any[]>([]);
  const [myProjects, setMyProjects] = useState<any[]>([]);
  const [portfolio, setPortfolio] = useState<any>({ approved_projects: [], verified_experience: [] });
  const [selectedProject, setSelectedProject] = useState<any>(null);

  const [category, setCategory] = useState('All');
  const [difficulty, setDifficulty] = useState('All');
  const [search, setSearch] = useState('');

  const [wsForm, setWsForm] = useState({ notes: '', github_url: '', live_url: '', deliverable_notes: '' });
  const [aiForm, setAiForm] = useState({ mode: 'explain', question: '', code_snippet: '' });
  const [aiReply, setAiReply] = useState<any>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadData = async () => {
    try {
      const [tpls, recs, projs, port] = await Promise.all([
        api.listProjectTemplates({ category, difficulty, search }).catch(() => []),
        api.getProjectRecommendations().catch(() => []),
        api.listMyProjects().catch(() => []),
        api.getMyPortfolio().catch(() => ({ approved_projects: [], verified_experience: [] })),
      ]);
      setTemplates(tpls || []);
      setRecommendations(recs || []);
      setMyProjects(projs || []);
      setPortfolio(port || { approved_projects: [], verified_experience: [] });
      if (selectedProject) {
        const updated = (projs || []).find((p: any) => p.id === selectedProject.id);
        if (updated) {
          setSelectedProject(updated);
          setWsForm({
            notes: updated.notes || '',
            github_url: updated.github_url || '',
            live_url: updated.live_url || '',
            deliverable_notes: '',
          });
        }
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load Project Studio');
    }
  };

  useEffect(() => {
    loadData();
  }, [category, difficulty, search]);

  const handleStartProject = async (tpl: any) => {
    setError(null);
    try {
      const created = await api.startProjectWorkspace({ template_id: tpl.id });
      setNotice(`Started workspace for "${created.title}"`);
      setSelectedProject(created);
      setWsForm({ notes: created.notes || '', github_url: '', live_url: '', deliverable_notes: '' });
      setTab('workspaces');
      loadData();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleSaveProgress = async () => {
    if (!selectedProject) return;
    try {
      const updated = await api.updateMyProject(selectedProject.id, {
        notes: wsForm.notes,
        github_url: wsForm.github_url || undefined,
        live_url: wsForm.live_url || undefined,
      });
      setSelectedProject(updated);
      setNotice('Project workspace saved');
      loadData();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleSubmitProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    try {
      const updated = await api.submitProjectDeliverables(selectedProject.id, {
        deliverable_notes: wsForm.deliverable_notes,
        github_url: wsForm.github_url || undefined,
        live_url: wsForm.live_url || undefined,
      });
      setSelectedProject(updated);
      setWsForm({ ...wsForm, deliverable_notes: '' });
      setNotice('Deliverables submitted for evaluation');
      loadData();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProject) return;
    try {
      const res = await api.projectAiAssist(selectedProject.id, aiForm);
      setAiReply(res);
      setError(null);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Code2 className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">Project Development Studio</h1>
            <p className="text-sm text-[#686761]">
              Build practical projects, track milestones, get guided AI mentorship, and publish verified portfolio work
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {[
            { id: 'discover', label: 'Discover' },
            { id: 'workspaces', label: `Workspaces (${myProjects.length})` },
            { id: 'portfolio', label: `Portfolio (${portfolio.approved_projects?.length || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium transition-colors ${
                tab === t.id ? 'bg-[#252525] text-white' : 'bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9] hover:bg-[#EAE8E1]'
              }`}
            >
              {t.label}
            </button>
          ))}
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

      {/* TAB 1: DISCOVER & RECOMMENDATIONS */}
      {tab === 'discover' && (
        <div className="space-y-6">
          {recommendations.length > 0 && (
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <Sparkles className="w-4 h-4" /> Recommended For Your Skill Profile
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {recommendations.slice(0, 3).map((rec: any) => (
                  <div key={rec.template.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex flex-col justify-between gap-3">
                    <div>
                      <div className="flex items-center justify-between text-xs text-[#686761] mb-1">
                        <span>{rec.template.category}</span>
                        <span className="px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">{rec.template.difficulty}</span>
                      </div>
                      <h3 className="font-semibold text-sm text-[#252525]">{rec.template.title}</h3>
                      <p className="text-xs text-[#686761] mt-1">{rec.why_recommended}</p>
                    </div>
                    <button
                      onClick={() => handleStartProject(rec.template)}
                      className="w-full py-2 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center justify-center gap-1.5"
                    >
                      <Play className="w-3.5 h-3.5" /> Start Workspace
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Filters */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-4 flex flex-wrap gap-3">
            <input
              className="flex-1 min-w-[200px] px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Search projects or skills..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              {PROJECT_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
            >
              <option value="All">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {templates.map((tpl) => (
              <div key={tpl.id} className="bg-white border border-[#E2E0D9] rounded-xl p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#686761]">{tpl.category}</span>
                    <span className="px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525] font-medium">{tpl.difficulty}</span>
                  </div>
                  <h3 className="font-semibold text-base text-[#252525]">{tpl.title}</h3>
                  <p className="text-xs text-[#686761] line-clamp-3">{tpl.description}</p>
                  <div className="flex flex-wrap gap-1 pt-1">
                    {(tpl.recommended_technologies || []).map((tech: string) => (
                      <span key={tech} className="px-2 py-0.5 rounded bg-[#FAF9F6] border border-[#E2E0D9] text-[11px] text-[#252525]">
                        {tech}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#E2E0D9]">
                  <span className="text-xs text-[#686761]">~{tpl.estimated_hours} hrs</span>
                  <button
                    onClick={() => handleStartProject(tpl)}
                    className="px-3.5 py-1.5 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center gap-1.5"
                  >
                    <Play className="w-3.5 h-3.5" /> Start Project
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: WORKSPACES & AI MENTOR */}
      {tab === 'workspaces' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-[#686761] uppercase tracking-wide">Your Projects</h2>
            {myProjects.length === 0 ? (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 text-sm text-[#686761]">
                Start a project from the Discover tab to open a workspace.
              </div>
            ) : (
              myProjects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedProject(p);
                    setWsForm({
                      notes: p.notes || '',
                      github_url: p.github_url || '',
                      live_url: p.live_url || '',
                      deliverable_notes: '',
                    });
                    setAiReply(null);
                  }}
                  className={`w-full text-left p-4 rounded-xl border transition-colors ${
                    selectedProject?.id === p.id
                      ? 'bg-[#EEECE6] border-[#252525]'
                      : 'bg-white border-[#E2E0D9] hover:bg-[#FAF9F6]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-[#252525]">{p.title}</span>
                    <span className="text-xs px-2 py-0.5 rounded bg-white border border-[#E2E0D9] text-[#252525]">
                      {p.status.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 rounded-full bg-[#E2E0D9] overflow-hidden">
                    <div className="h-full bg-[#252525]" style={{ width: `${p.progress_percentage || 0}%` }} />
                  </div>
                  <p className="text-xs text-[#686761] mt-1">{p.progress_percentage}% milestones • {p.verification_status.replace('_', ' ')}</p>
                </button>
              ))
            )}
          </div>

          <div className="lg:col-span-2 space-y-6">
            {!selectedProject ? (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center text-sm text-[#686761]">
                Select a project workspace on the left to track milestones, ask the AI Project Assistant, or submit deliverables.
              </div>
            ) : (
              <>
                <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-bold text-[#252525]">{selectedProject.title}</h2>
                      <p className="text-xs text-[#686761]">{selectedProject.category} • {selectedProject.difficulty}</p>
                    </div>
                    <button
                      onClick={() => api.runAutomatedProjectCheck(selectedProject.id).then((res) => { setSelectedProject(res); loadData(); })}
                      className="px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-medium text-[#252525] hover:bg-[#EAE8E1]"
                    >
                      Run Advisory Pre-Check
                    </button>
                  </div>

                  {/* Milestones */}
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761] flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" /> Milestones ({selectedProject.progress_percentage}%)
                    </h3>
                    {(selectedProject.milestones || []).map((m: any) => (
                      <label key={m.id} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={m.is_completed}
                          onChange={() => api.toggleProjectMilestone(selectedProject.id, m.id).then((res) => { setSelectedProject(res); loadData(); })}
                          className="mt-0.5"
                        />
                        <div className="text-xs">
                          <div className={`font-medium ${m.is_completed ? 'line-through text-[#92918A]' : 'text-[#252525]'}`}>{m.title}</div>
                          {m.description && <div className="text-[#686761]">{m.description}</div>}
                        </div>
                      </label>
                    ))}
                  </div>

                  {/* Workspace Links & Notes */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6]">
                      <FolderGit2 className="w-4 h-4 text-[#686761]" />
                      <input
                        className="flex-1 bg-transparent text-xs text-[#252525] outline-none"
                        placeholder="GitHub Repository URL"
                        value={wsForm.github_url}
                        onChange={(e) => setWsForm({ ...wsForm, github_url: e.target.value })}
                      />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6]">
                      <Globe className="w-4 h-4 text-[#686761]" />
                      <input
                        className="flex-1 bg-transparent text-xs text-[#252525] outline-none"
                        placeholder="Live Deployment URL"
                        value={wsForm.live_url}
                        onChange={(e) => setWsForm({ ...wsForm, live_url: e.target.value })}
                      />
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    placeholder="Project implementation notes..."
                    value={wsForm.notes}
                    onChange={(e) => setWsForm({ ...wsForm, notes: e.target.value })}
                  />
                  <button onClick={handleSaveProgress} className="px-4 py-1.5 rounded-lg border border-[#E2E0D9] text-xs font-medium text-[#252525] hover:bg-[#EAE8E1]">
                    Save Progress
                  </button>

                  {/* Submit Deliverables */}
                  <form onSubmit={handleSubmitProject} className="pt-3 border-t border-[#E2E0D9] space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761]">Submit Deliverables</h3>
                    <textarea
                      required
                      rows={2}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      placeholder="Summarize what you built and tested for reviewer evaluation..."
                      value={wsForm.deliverable_notes}
                      onChange={(e) => setWsForm({ ...wsForm, deliverable_notes: e.target.value })}
                    />
                    <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center gap-1.5">
                      <Send className="w-3.5 h-3.5" /> Submit for Evaluation
                    </button>
                  </form>

                  {/* Reviews */}
                  {(selectedProject.reviews || []).length > 0 && (
                    <div className="pt-3 border-t border-[#E2E0D9] space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761]">Evaluations & Feedback</h3>
                      {selectedProject.reviews.map((rev: any) => (
                        <div key={rev.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs space-y-1">
                          <div className="flex justify-between font-semibold text-[#252525]">
                            <span>{rev.reviewer_type.toUpperCase()} ({rev.decision})</span>
                            <span>{rev.overall_score}%</span>
                          </div>
                          <p className="text-[#686761]">{rev.feedback}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* AI Project Assistant */}
                <form onSubmit={handleAskAi} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-[#252525] flex items-center gap-2">
                    <Bot className="w-4 h-4" /> AI Project Assistant (Guided Mentorship)
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                    <select
                      className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      value={aiForm.mode}
                      onChange={(e) => setAiForm({ ...aiForm, mode: e.target.value })}
                    >
                      <option value="explain">Explain Requirements</option>
                      <option value="tasks">Break Into Tasks</option>
                      <option value="debug">Debug Error</option>
                      <option value="review">Review Code Snippet</option>
                      <option value="architecture">Explain Architecture</option>
                    </select>
                    <input
                      required
                      className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      placeholder="Ask a question about your implementation..."
                      value={aiForm.question}
                      onChange={(e) => setAiForm({ ...aiForm, question: e.target.value })}
                    />
                  </div>
                  <textarea
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-mono text-[#252525]"
                    placeholder="Optional code snippet or error trace..."
                    value={aiForm.code_snippet}
                    onChange={(e) => setAiForm({ ...aiForm, code_snippet: e.target.value })}
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium">
                    Get Guided Help
                  </button>
                  {aiReply && (
                    <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs text-[#252525] whitespace-pre-line">
                      <div className="font-semibold mb-1">
                        Mentor Guidance ({aiReply.provider_used}) • {aiReply.remaining_today} queries left today
                      </div>
                      {aiReply.guidance}
                    </div>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PORTFOLIO */}
      {tab === 'portfolio' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Approved Portfolio Projects
            </h2>
            {(portfolio.approved_projects || []).length === 0 ? (
              <p className="text-sm text-[#686761]">Complete and get a project approved by a trainer or institute to showcase it here.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {portfolio.approved_projects.map((p: any) => (
                  <div key={p.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold text-sm text-[#252525]">{p.title}</h3>
                      <span className="text-xs px-2 py-0.5 rounded bg-[#252525] text-white">{p.evaluation_score}%</span>
                    </div>
                    <p className="text-xs text-[#686761]">{p.reviewer_feedback}</p>
                    <div className="flex items-center justify-between pt-2">
                      <span className="text-xs text-[#686761]">{p.verification_status.replace('_', ' ')}</span>
                      <button
                        onClick={() => api.updateMyProject(p.id, { is_public_portfolio: !p.is_public_portfolio }).then(loadData)}
                        className="px-3 py-1 rounded border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                      >
                        {p.is_public_portfolio ? 'Public on Portfolio' : 'Private (Click to Publish)'}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

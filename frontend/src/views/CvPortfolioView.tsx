import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  Globe,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../services/api';

const CV_TEMPLATES = ['Classic', 'Modern', 'Minimal', 'Technical', 'Fresher', 'Corporate'];
const SUMMARY_STYLES = ['Fresher', 'Technical', 'Professional', 'Creative', 'Entry-level', 'Experienced'];

export const CvPortfolioView: React.FC = () => {
  const [tab, setTab] = useState<'cv' | 'portfolio'>('cv');
  const [cvs, setCvs] = useState<any[]>([]);
  const [selectedCv, setSelectedCv] = useState<any>(null);
  const [improveResult, setImproveResult] = useState<any>(null);

  const [portfolioData, setPortfolioData] = useState<any>(null);
  const [analytics, setAnalytics] = useState<any>(null);
  const [pfForm, setPfForm] = useState<any>({});

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [cvList, pfRes, anRes] = await Promise.all([
        api.listMyCvs().catch(() => []),
        api.getMyPortfolioConfig().catch(() => null),
        api.getMyPortfolioAnalytics().catch(() => null),
      ]);
      setCvs(cvList || []);
      if (selectedCv) {
        const updated = (cvList || []).find((c: any) => c.id === selectedCv.id);
        if (updated) setSelectedCv(updated);
      } else if ((cvList || []).length > 0) {
        setSelectedCv(cvList[0]);
      }
      setPortfolioData(pfRes);
      if (pfRes?.portfolio) setPfForm(pfRes.portfolio);
      setAnalytics(anRes);
    } catch (e: any) {
      setError(e?.message || 'Failed to load CV & Portfolio workspace');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const showToast = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleCreateCv = async () => {
    try {
      const created = await api.createCv({
        title: `SkillGen CV v${cvs.length + 1}`,
        template_name: 'Classic',
        summary_style: 'Fresher',
      });
      setSelectedCv(created);
      showToast('New CV created from your SkillGen profile');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSaveCv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCv) return;
    try {
      const updated = await api.updateCv(selectedCv.id, {
        title: selectedCv.title,
        template_name: selectedCv.template_name,
        font_family: selectedCv.font_family,
        layout_style: selectedCv.layout_style,
        target_role: selectedCv.target_role,
        summary_style: selectedCv.summary_style,
        professional_summary: selectedCv.professional_summary,
        career_objective: selectedCv.career_objective,
        sections_config: selectedCv.sections_config,
      });
      setSelectedCv(updated);
      showToast('CV saved');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSavePortfolio = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateMyPortfolioConfig({
        username: pfForm.username,
        headline: pfForm.headline,
        about: pfForm.about,
        template_name: pfForm.template_name,
        is_public: pfForm.is_public,
        show_contact: pfForm.show_contact,
        show_education: pfForm.show_education,
        show_projects: pfForm.show_projects,
        show_certificates: pfForm.show_certificates,
        show_experience: pfForm.show_experience,
        github_url: pfForm.github_url,
        linkedin_url: pfForm.linkedin_url,
        website_url: pfForm.website_url,
      });
      showToast('Portfolio settings updated');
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
            <FileText className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">AI CV Builder & Professional Portfolio</h1>
            <p className="text-sm text-[#686761]">
              Automatically built from your verified skills, projects, certificates, and micro-internship experience
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setTab('cv')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'cv' ? 'bg-[#252525] text-white' : 'bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9]'
            }`}
          >
            AI CV Builder ({cvs.length})
          </button>
          <button
            onClick={() => setTab('portfolio')}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              tab === 'portfolio' ? 'bg-[#252525] text-white' : 'bg-[#FAF9F6] text-[#252525] border border-[#E2E0D9]'
            }`}
          >
            Public Portfolio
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

      {/* TAB 1: AI CV BUILDER */}
      {tab === 'cv' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-3">
            <button
              onClick={handleCreateCv}
              className="w-full py-2.5 rounded-xl bg-[#252525] text-white text-sm font-medium flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Create New CV
            </button>
            {cvs.map((cv) => (
              <div
                key={cv.id}
                onClick={() => { setSelectedCv(cv); setImproveResult(null); }}
                className={`p-4 rounded-xl border cursor-pointer space-y-2 ${
                  selectedCv?.id === cv.id ? 'bg-[#EEECE6] border-[#252525]' : 'bg-white border-[#E2E0D9]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#252525]">{cv.title}</span>
                  {cv.is_default && <span className="text-[11px] px-2 py-0.5 rounded bg-[#252525] text-white">Default</span>}
                </div>
                <p className="text-xs text-[#686761]">{cv.template_name} • {cv.target_role || 'General'}</p>
                <div className="flex gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                  <button onClick={() => api.duplicateCv(cv.id).then(loadAll)} className="text-xs px-2 py-1 rounded border border-[#E2E0D9] bg-white flex items-center gap-1">
                    <Copy className="w-3 h-3" /> Duplicate
                  </button>
                  {!cv.is_default && (
                    <button onClick={() => api.setDefaultCv(cv.id).then(loadAll)} className="text-xs px-2 py-1 rounded border border-[#E2E0D9] bg-white">
                      Set Default
                    </button>
                  )}
                  <button onClick={() => api.deleteCv(cv.id).then(() => { setSelectedCv(null); loadAll(); })} className="text-xs px-2 py-1 rounded border border-[#E2E0D9] bg-white text-[#686761]">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="lg:col-span-2 space-y-5">
            {!selectedCv ? (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center text-sm text-[#686761]">
                Click "Create New CV" to auto-populate a CV from your verified SkillGen records.
              </div>
            ) : (
              <>
                <form onSubmit={handleSaveCv} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-semibold text-[#252525]">Customize CV</h2>
                    <button
                      type="button"
                      onClick={() => api.exportCvPdf(selectedCv.id, `${selectedCv.title}.pdf`)}
                      className="px-3.5 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <Download className="w-3.5 h-3.5" /> Export Selectable PDF
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <input
                      className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      placeholder="CV Title"
                      value={selectedCv.title}
                      onChange={(e) => setSelectedCv({ ...selectedCv, title: e.target.value })}
                    />
                    <input
                      className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      placeholder="Target Role (e.g., Junior Web Developer)"
                      value={selectedCv.target_role || ''}
                      onChange={(e) => setSelectedCv({ ...selectedCv, target_role: e.target.value })}
                    />
                    <select
                      className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      value={selectedCv.template_name}
                      onChange={(e) => setSelectedCv({ ...selectedCv, template_name: e.target.value })}
                    >
                      {CV_TEMPLATES.map((t) => (
                        <option key={t} value={t}>{t} Template</option>
                      ))}
                    </select>
                  </div>

                  {/* AI Summary Generator */}
                  <div className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#252525] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5" /> AI Professional Summary
                      </span>
                      <div className="flex items-center gap-2">
                        <select
                          className="px-2 py-1 rounded border border-[#E2E0D9] bg-white text-xs"
                          value={selectedCv.summary_style || 'Fresher'}
                          onChange={(e) => setSelectedCv({ ...selectedCv, summary_style: e.target.value })}
                        >
                          {SUMMARY_STYLES.map((st) => <option key={st} value={st}>{st}</option>)}
                        </select>
                        <button
                          type="button"
                          onClick={async () => {
                            const res = await api.generateCvSummary(selectedCv.id, selectedCv.summary_style || 'Fresher');
                            setSelectedCv({ ...selectedCv, professional_summary: res.summary });
                            showToast(`Summary generated (${res.provider_used})`);
                          }}
                          className="px-2.5 py-1 rounded bg-[#252525] text-white text-xs"
                        >
                          Generate Summary
                        </button>
                      </div>
                    </div>
                    <textarea
                      rows={3}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                      value={selectedCv.professional_summary || ''}
                      onChange={(e) => setSelectedCv({ ...selectedCv, professional_summary: e.target.value })}
                      placeholder="Click Generate Summary or write your own..."
                    />
                  </div>

                  {/* Sections Toggle */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-[#686761]">Active Sections (empty sections are omitted automatically)</p>
                    <div className="flex flex-wrap gap-2">
                      {(selectedCv.sections_config || []).map((sec: any, idx: number) => (
                        <label key={sec.key} className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sec.enabled}
                            onChange={() => {
                              const next = [...selectedCv.sections_config];
                              next[idx] = { ...sec, enabled: !sec.enabled };
                              setSelectedCv({ ...selectedCv, sections_config: next });
                            }}
                          />
                          <span>{sec.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium">
                      Save CV Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => api.improveCv(selectedCv.id).then(setImproveResult)}
                      className="px-4 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-medium text-[#252525]"
                    >
                      Run AI Improvement Check
                    </button>
                  </div>
                </form>

                {improveResult && (
                  <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-2 text-xs">
                    <h3 className="font-semibold text-[#252525]">CV Improvement Suggestions ({improveResult.target_role})</h3>
                    <ul className="list-disc pl-5 space-y-1 text-[#252525]">
                      {(improveResult.suggestions || []).map((s: string, i: number) => <li key={i}>{s}</li>)}
                    </ul>
                    <p className="text-[#92918A] pt-1">{improveResult.advisory_note}</p>
                  </div>
                )}

                {/* Live ATS-friendly Preview */}
                <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3 text-xs">
                  <div className="border-b border-[#E2E0D9] pb-2">
                    <h3 className="text-lg font-bold text-[#252525]">{selectedCv.personal?.full_name}</h3>
                    <p className="text-[#686761]">{selectedCv.personal?.email}</p>
                  </div>
                  {selectedCv.professional_summary && (
                    <div>
                      <strong className="text-[#252525] uppercase">Summary</strong>
                      <p className="text-[#252525] mt-0.5">{selectedCv.professional_summary}</p>
                    </div>
                  )}
                  {(selectedCv.technical_skills || []).length > 0 && (
                    <div>
                      <strong className="text-[#252525] uppercase">Skills</strong>
                      <p className="text-[#252525] mt-0.5">{selectedCv.technical_skills.join(', ')}</p>
                    </div>
                  )}
                  {(selectedCv.work_experience || []).length > 0 && (
                    <div>
                      <strong className="text-[#252525] uppercase">Verified Experience</strong>
                      {selectedCv.work_experience.map((w: any, i: number) => (
                        <p key={i} className="text-[#252525] mt-0.5">{w.title} — {w.organization}</p>
                      ))}
                    </div>
                  )}
                  {(selectedCv.projects || []).length > 0 && (
                    <div>
                      <strong className="text-[#252525] uppercase">Projects</strong>
                      {selectedCv.projects.map((p: any, i: number) => (
                        <p key={i} className="text-[#252525] mt-0.5">{p.title} ({p.verified ? 'Verified' : 'Self-Declared'})</p>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PORTFOLIO */}
      {tab === 'portfolio' && portfolioData && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <form onSubmit={handleSavePortfolio} className="lg:col-span-2 bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#252525]">Portfolio Configuration & Privacy</h2>
              {pfForm.is_public && (
                <a
                  href={`/?portfolio=${encodeURIComponent(pfForm.username || '')}`}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-medium text-[#252525] flex items-center gap-1.5"
                >
                  <Globe className="w-3.5 h-3.5" /> View Public Page
                </a>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Unique Portfolio Username"
                value={pfForm.username || ''}
                onChange={(e) => setPfForm({ ...pfForm, username: e.target.value })}
              />
              <select
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={pfForm.template_name || 'Classic'}
                onChange={(e) => setPfForm({ ...pfForm, template_name: e.target.value })}
              >
                <option value="Classic">Classic</option>
                <option value="Editorial">Editorial</option>
                <option value="Minimal">Minimal</option>
                <option value="Technical">Technical</option>
              </select>
              <input
                className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Professional Headline"
                value={pfForm.headline || ''}
                onChange={(e) => setPfForm({ ...pfForm, headline: e.target.value })}
              />
              <textarea
                rows={3}
                className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="About you..."
                value={pfForm.about || ''}
                onChange={(e) => setPfForm({ ...pfForm, about: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="GitHub URL"
                value={pfForm.github_url || ''}
                onChange={(e) => setPfForm({ ...pfForm, github_url: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="LinkedIn URL"
                value={pfForm.linkedin_url || ''}
                onChange={(e) => setPfForm({ ...pfForm, linkedin_url: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pt-1 text-xs">
              {[
                { key: 'is_public', label: 'Public Portfolio URL' },
                { key: 'show_contact', label: 'Show Contact Email' },
                { key: 'show_education', label: 'Show Education' },
                { key: 'show_projects', label: 'Show Projects' },
                { key: 'show_experience', label: 'Show Verified Experience' },
                { key: 'show_certificates', label: 'Show Certificates' },
              ].map((toggle) => (
                <label key={toggle.key} className="flex items-center gap-2 p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(pfForm[toggle.key])}
                    onChange={(e) => setPfForm({ ...pfForm, [toggle.key]: e.target.checked })}
                  />
                  <span className="text-[#252525]">{toggle.label}</span>
                </label>
              ))}
            </div>

            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Save Portfolio Settings
            </button>
          </form>

          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3 h-fit">
            <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <Eye className="w-4 h-4" /> Portfolio Analytics (Anonymous)
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                <p className="text-xs text-[#686761]">Portfolio Visits</p>
                <p className="text-xl font-bold text-[#252525]">{analytics?.portfolio_visits ?? 0}</p>
              </div>
              <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                <p className="text-xs text-[#686761]">Project Views</p>
                <p className="text-xl font-bold text-[#252525]">{analytics?.project_views ?? 0}</p>
              </div>
            </div>
            <p className="text-xs text-[#92918A]">Visitor identities are never recorded or exposed.</p>
          </div>
        </div>
      )}
    </div>
  );
};

export const PublicPortfolioView: React.FC<{ username: string; onClose: () => void }> = ({ username, onClose }) => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.viewPublicPortfolio(username).then(setData).catch((e) => setError(e?.message || 'Portfolio unavailable'));
  }, [username]);

  return (
    <div className="min-h-screen bg-[#F5F3EE] p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="bg-white border border-[#E2E0D9] rounded-2xl p-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-[#252525]">{data?.full_name || `@${username}`}</h1>
            {data?.headline && <p className="text-sm text-[#686761] mt-1">{data.headline}</p>}
            {data?.contact_email && <p className="text-xs text-[#686761] mt-1">{data.contact_email}</p>}
          </div>
          <button onClick={onClose} className="px-3.5 py-2 rounded-lg border border-[#E2E0D9] text-xs text-[#252525]">
            Back to SkillGen
          </button>
        </div>

        {error ? (
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 text-sm text-[#252525]">{error}</div>
        ) : data && (
          <>
            {data.about && (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6">
                <h2 className="text-sm font-semibold text-[#252525] mb-2">About</h2>
                <p className="text-sm text-[#686761]">{data.about}</p>
              </div>
            )}

            {data.projects?.length > 0 && (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-3">
                <h2 className="text-sm font-semibold text-[#252525]">Projects</h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {data.projects.map((p: any) => (
                    <div key={p.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-1.5">
                      <div className="flex justify-between items-center">
                        <h3 className="font-semibold text-sm text-[#252525]">{p.title}</h3>
                        <span className="text-[11px] px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">
                          {p.verified ? 'Verified' : 'Self-Declared'}
                        </span>
                      </div>
                      <p className="text-xs text-[#686761]">{p.description}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {data.experience?.length > 0 && (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-2">
                <h2 className="text-sm font-semibold text-[#252525]">Verified Work Experience</h2>
                {data.experience.map((w: any) => (
                  <div key={w.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs">
                    <div className="font-semibold text-[#252525]">{w.title} — {w.organization}</div>
                    <p className="text-[#686761] mt-0.5">{w.summary}</p>
                  </div>
                ))}
              </div>
            )}

            {data.certificates?.length > 0 && (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-2">
                <h2 className="text-sm font-semibold text-[#252525] flex items-center gap-1.5">
                  <Award className="w-4 h-4" /> Certificates
                </h2>
                {data.certificates.map((c: any) => (
                  <div key={c.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex justify-between text-xs">
                    <span className="font-medium text-[#252525]">{c.title} ({c.issuer})</span>
                    <span className="font-mono text-[#686761]">{c.verification_code}</span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

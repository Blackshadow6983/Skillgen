import React, { useEffect, useState } from 'react';
import {
  Award,
  Bookmark,
  Briefcase,
  Building2,
  CheckCircle2,
  Flag,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../services/api';

export const MicroInternshipsView: React.FC = () => {
  const [tab, setTab] = useState<'discover' | 'workspaces' | 'experience'>('discover');
  const [assignments, setAssignments] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [experience, setExperience] = useState<any[]>([]);

  const [filters, setFilters] = useState({ search: '', skill: '', compensation_type: 'all', remote_only: '' });
  const [applyTarget, setApplyTarget] = useState<any>(null);
  const [statement, setStatement] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [reportTarget, setReportTarget] = useState<any>(null);
  const [reportForm, setReportForm] = useState({ reason_category: 'misleading', details: '' });

  const [selectedWs, setSelectedWs] = useState<any>(null);
  const [subForm, setSubForm] = useState({ submission_notes: '', github_url: '' });
  const [messages, setMessages] = useState<any[]>([]);
  const [msgText, setMsgText] = useState('');

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [list, apps, wss, exp] = await Promise.all([
        api.discoverMicroAssignments(filters).catch(() => []),
        api.listMyApplications().catch(() => []),
        api.listMyStudentWorkspaces().catch(() => []),
        api.listMyWorkExperience().catch(() => []),
      ]);
      setAssignments(list || []);
      setApplications(apps || []);
      setWorkspaces(wss || []);
      setExperience(exp || []);
      if (selectedWs) {
        const updated = (wss || []).find((w: any) => w.id === selectedWs.id);
        if (updated) setSelectedWs(updated);
      }
    } catch (e: any) {
      setError(e?.message || 'Failed to load micro-internships');
    }
  };

  useEffect(() => {
    loadAll();
  }, [filters.search, filters.skill, filters.compensation_type, filters.remote_only]);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyTarget) return;
    try {
      await api.applyForAssignment(applyTarget.id, statement, portfolioUrl || undefined);
      setApplyTarget(null);
      setStatement('');
      setNotice('Application submitted');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      await api.reportOrganizationOrAssignment({
        organization_id: reportTarget.organization_id,
        assignment_id: reportTarget.id,
        reason_category: reportForm.reason_category,
        details: reportForm.details,
      });
      setReportTarget(null);
      setReportForm({ reason_category: 'misleading', details: '' });
      setNotice('Report submitted to platform moderation team');
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSubmitWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWs) return;
    try {
      await api.submitWorkspaceWork(selectedWs.id, {
        submission_notes: subForm.submission_notes,
        github_url: subForm.github_url || undefined,
      });
      setSubForm({ submission_notes: '', github_url: '' });
      setNotice('Work submitted for organization review');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openWorkspace = async (ws: any) => {
    setSelectedWs(ws);
    const msgs = await api.listAssignmentMessages(ws.assignment_id).catch(() => []);
    setMessages(msgs || []);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWs || !msgText.trim()) return;
    try {
      await api.postAssignmentMessage(selectedWs.assignment_id, msgText, 'question', selectedWs.id);
      setMsgText('');
      const msgs = await api.listAssignmentMessages(selectedWs.assignment_id);
      setMessages(msgs || []);
    } catch (err: any) {
      setError(err.message);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Briefcase className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#252525]">Organization Micro-Internships</h1>
            <p className="text-sm text-[#686761]">
              Gain verified work experience through real, scoped assignments from verified companies
            </p>
          </div>
        </div>
        <div className="flex gap-2">
          {[
            { id: 'discover', label: `Discover (${assignments.length})` },
            { id: 'workspaces', label: `My Work (${workspaces.length})` },
            { id: 'experience', label: `Verified Experience (${experience.length})` },
          ].map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id as any)}
              className={`px-3.5 py-2 rounded-lg text-sm font-medium ${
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

      {/* TAB 1: DISCOVER */}
      {tab === 'discover' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-4 flex flex-wrap gap-3">
            <input
              className="flex-1 min-w-[180px] px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Search assignments..."
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
            />
            <input
              className="w-44 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Filter by skill..."
              value={filters.skill}
              onChange={(e) => setFilters({ ...filters, skill: e.target.value })}
            />
            <select
              className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={filters.compensation_type}
              onChange={(e) => setFilters({ ...filters, compensation_type: e.target.value })}
            >
              <option value="all">All Compensation</option>
              <option value="paid">Paid</option>
              <option value="stipend">Stipend</option>
              <option value="fixed">Fixed Payment</option>
              <option value="unpaid">Unpaid (Educational)</option>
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

          {assignments.length === 0 ? (
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center text-sm text-[#686761]">
              No open micro-internships match your current filters.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {assignments.map((a) => (
                <div key={a.id} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#686761] flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" /> {a.company_name} • {a.location}
                        </p>
                        <h3 className="font-semibold text-base text-[#252525] mt-0.5">{a.title}</h3>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#EEECE6] text-xs font-medium text-[#252525]">
                        {a.match?.match_percentage ?? 0}% Match
                      </span>
                    </div>
                    <p className="text-xs text-[#686761]">{a.description}</p>
                    <div className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs text-[#252525]">
                      <div>
                        <strong>Compensation:</strong> {a.compensation_type.toUpperCase()}{' '}
                        {a.compensation_amount ? `(${a.compensation_amount})` : ''} • {a.estimated_workload} • {a.duration_weeks} weeks
                      </div>
                      {a.compensation_type === 'unpaid' && a.educational_value && (
                        <div className="text-[#686761] mt-1">Educational value: {a.educational_value}</div>
                      )}
                      <div className="text-[11px] text-[#92918A] mt-1">{a.match?.advisory_note}</div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-[#E2E0D9]">
                    <div className="flex gap-2">
                      <button
                        onClick={() => api.toggleSaveAssignment(a.id).then(loadAll)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] text-xs text-[#252525] flex items-center gap-1"
                      >
                        <Bookmark className="w-3.5 h-3.5" /> {a.is_saved ? 'Saved' : 'Save'}
                      </button>
                      <button
                        onClick={() => setReportTarget(a)}
                        className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] text-xs text-[#686761] flex items-center gap-1"
                      >
                        <Flag className="w-3.5 h-3.5" /> Report
                      </button>
                    </div>
                    {a.my_application_status ? (
                      <span className="px-3 py-1.5 rounded-lg bg-[#EEECE6] text-xs font-medium text-[#252525]">
                        {a.my_application_status.replace('_', ' ')}
                      </span>
                    ) : (
                      <button
                        onClick={() => setApplyTarget(a)}
                        className="px-4 py-1.5 rounded-lg bg-[#252525] text-white text-xs font-medium"
                      >
                        Apply Now
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Apply Modal */}
      {applyTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleApply} className="bg-white border border-[#E2E0D9] rounded-xl p-6 max-w-md w-full space-y-3">
            <h3 className="text-base font-bold text-[#252525]">Apply to {applyTarget.title}</h3>
            <p className="text-xs text-[#686761]">Your SkillGen profile, skills, approved projects, and certificates are attached automatically.</p>
            <textarea
              required
              rows={4}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Write a brief application statement..."
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Portfolio / GitHub URL (optional)"
              value={portfolioUrl}
              onChange={(e) => setPortfolioUrl(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApplyTarget(null)} className="px-3 py-1.5 rounded border border-[#E2E0D9] text-xs">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#252525] text-white text-xs font-medium">Submit Application</button>
            </div>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center p-4 z-50">
          <form onSubmit={handleReport} className="bg-white border border-[#E2E0D9] rounded-xl p-6 max-w-md w-full space-y-3">
            <h3 className="text-base font-bold text-[#252525]">Report {reportTarget.title}</h3>
            <select
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              value={reportForm.reason_category}
              onChange={(e) => setReportForm({ ...reportForm, reason_category: e.target.value })}
            >
              <option value="misleading">Misleading Assignment</option>
              <option value="exploitative_unpaid">Exploitative Unpaid Work</option>
              <option value="fraudulent_payment">Fraudulent Payment Claim</option>
              <option value="fake_org">Fake Organization</option>
              <option value="inappropriate">Inappropriate Communication</option>
            </select>
            <textarea
              required
              rows={3}
              className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
              placeholder="Provide details for administrators..."
              value={reportForm.details}
              onChange={(e) => setReportForm({ ...reportForm, details: e.target.value })}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReportTarget(null)} className="px-3 py-1.5 rounded border border-[#E2E0D9] text-xs">Cancel</button>
              <button type="submit" className="px-4 py-1.5 rounded bg-[#252525] text-white text-xs font-medium">Submit Report</button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: MY APPLICATIONS & WORKSPACES */}
      {tab === 'workspaces' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-[#252525]">My Applications ({applications.length})</h3>
              {applications.map((app) => (
                <div key={app.id} className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                  <span className="font-medium text-[#252525]">{app.assignment_title}</span>
                  <span className="px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">{app.status}</span>
                </div>
              ))}
            </div>

            <div className="bg-white border border-[#E2E0D9] rounded-xl p-4 space-y-2">
              <h3 className="text-sm font-semibold text-[#252525]">Active Workspaces ({workspaces.length})</h3>
              {workspaces.map((ws) => (
                <button
                  key={ws.id}
                  onClick={() => openWorkspace(ws)}
                  className={`w-full text-left p-3 rounded-lg border text-xs ${
                    selectedWs?.id === ws.id ? 'bg-[#EEECE6] border-[#252525]' : 'bg-[#FAF9F6] border-[#E2E0D9]'
                  }`}
                >
                  <div className="font-semibold text-[#252525]">{ws.assignment_title}</div>
                  <div className="text-[#686761]">{ws.organization_name} • {ws.status}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-2">
            {!selectedWs ? (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-8 text-center text-sm text-[#686761]">
                Select an active assignment workspace to submit work or message your supervisor.
              </div>
            ) : (
              <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-5">
                <div>
                  <h2 className="text-lg font-bold text-[#252525]">{selectedWs.assignment_title}</h2>
                  <p className="text-xs text-[#686761]">
                    {selectedWs.organization_name} • Supervisor: {selectedWs.supervisor_name} ({selectedWs.supervisor_email})
                  </p>
                  <p className="text-xs text-[#252525] mt-2 p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                    {selectedWs.instructions}
                  </p>
                </div>

                <form onSubmit={handleSubmitWork} className="space-y-2.5 pt-2 border-t border-[#E2E0D9]">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761]">Submit Deliverable / Revision</h3>
                  <input
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    placeholder="GitHub / Deliverable URL"
                    value={subForm.github_url}
                    onChange={(e) => setSubForm({ ...subForm, github_url: e.target.value })}
                  />
                  <textarea
                    required
                    rows={2}
                    className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                    placeholder="Submission summary..."
                    value={subForm.submission_notes}
                    onChange={(e) => setSubForm({ ...subForm, submission_notes: e.target.value })}
                  />
                  <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium flex items-center gap-1.5">
                    <Send className="w-3.5 h-3.5" /> Submit Version
                  </button>
                </form>

                {/* Submission History */}
                {(selectedWs.submissions || []).length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-[#E2E0D9]">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761]">Submission History</h3>
                    {selectedWs.submissions.map((s: any) => (
                      <div key={s.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs">
                        <div className="flex justify-between font-semibold text-[#252525]">
                          <span>Version {s.version_number} • {s.status.replace('_', ' ')}</span>
                          {s.performance_score !== null && <span>Score: {s.performance_score}%</span>}
                        </div>
                        <p className="text-[#686761] mt-1">{s.submission_notes}</p>
                        {s.review_feedback && <p className="text-[#252525] mt-1">Feedback: {s.review_feedback}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Supervisor Communication */}
                <div className="space-y-2.5 pt-2 border-t border-[#E2E0D9]">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-[#686761] flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5" /> Supervisor Communication
                  </h3>
                  <div className="max-h-44 overflow-y-auto space-y-2">
                    {messages.map((m) => (
                      <div key={m.id} className="p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] text-xs">
                        <span className="font-semibold text-[#252525] uppercase">{m.sender_role}: </span>
                        <span className="text-[#252525]">{m.content}</span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleSendMessage} className="flex gap-2">
                    <input
                      className="flex-1 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                      placeholder="Ask your supervisor a question..."
                      value={msgText}
                      onChange={(e) => setMsgText(e.target.value)}
                    />
                    <button type="submit" className="px-3.5 py-2 rounded-lg bg-[#252525] text-white text-xs font-medium">
                      Send
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: VERIFIED WORK EXPERIENCE */}
      {tab === 'experience' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <ShieldCheck className="w-4 h-4" /> Verified Work Experience & Certificates
          </h2>
          {experience.length === 0 ? (
            <p className="text-sm text-[#686761]">
              Verified work experience is awarded once an organization approves your completed assignment submission.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {experience.map((exp) => (
                <div key={exp.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-sm text-[#252525]">{exp.assignment_title}</h3>
                    <span className="px-2 py-0.5 rounded bg-[#252525] text-white text-xs">VERIFIED</span>
                  </div>
                  <p className="text-xs text-[#686761]">
                    {exp.organization_name} • Supervisor: {exp.supervisor_name} • {exp.working_hours} hrs
                  </p>
                  <p className="text-xs text-[#252525]">{exp.performance_feedback}</p>
                  {exp.certificate_code && (
                    <div className="pt-2 border-t border-[#E2E0D9] flex items-center justify-between text-xs">
                      <span className="font-mono text-[#252525] flex items-center gap-1">
                        <Award className="w-3.5 h-3.5" /> {exp.certificate_code}
                      </span>
                      <a
                        href={`/?exp=${encodeURIComponent(exp.certificate_code)}`}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2.5 py-1 rounded border border-[#E2E0D9] bg-white text-[#252525]"
                      >
                        Verify Link
                      </a>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const PublicExperienceVerifyView: React.FC<{ certificateCode: string; onClose: () => void }> = ({
  certificateCode,
  onClose,
}) => {
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .publicVerifyExperienceCertificate(certificateCode)
      .then(setResult)
      .catch((e) => setError(e?.message || 'Certificate not found'));
  }, [certificateCode]);

  return (
    <div className="min-h-screen bg-[#F5F3EE] flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-[#E2E0D9] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E2E0D9] pb-3">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-[#252525]" />
            <h1 className="text-lg font-bold text-[#252525]">Verified Work Experience</h1>
          </div>
          <button onClick={onClose} className="text-xs px-3 py-1 rounded border border-[#E2E0D9] text-[#252525]">
            Back to SkillGen
          </button>
        </div>
        {error ? (
          <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#92918A] text-sm text-[#252525]">{error}</div>
        ) : !result ? (
          <p className="text-sm text-[#686761]">Verifying {certificateCode}...</p>
        ) : (
          <div className="space-y-2.5 text-sm">
            <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
              <span className="font-semibold text-[#252525]">Status</span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#252525] text-white text-xs">VERIFIED EXPERIENCE</span>
            </div>
            <div><span className="text-[#686761]">Student:</span> <strong className="text-[#252525]">{result.student_name}</strong></div>
            <div><span className="text-[#686761]">Organization:</span> <strong className="text-[#252525]">{result.organization_name}</strong></div>
            <div><span className="text-[#686761]">Assignment:</span> <strong className="text-[#252525]">{result.assignment_title}</strong></div>
            <div><span className="text-[#686761]">Hours / Compensation:</span> <strong className="text-[#252525]">{result.working_hours} hrs ({result.compensation_type})</strong></div>
            <div><span className="text-[#686761]">Code:</span> <code className="font-mono text-[#252525]">{result.certificate_code}</code></div>
          </div>
        )}
      </div>
    </div>
  );
};

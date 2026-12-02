import React, { useEffect, useState } from 'react';
import {
  Award,
  Briefcase,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  MessageSquare,
  Plus,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';

interface OrganizationDashboardViewProps {
  activeSection?: string;
}

export const OrganizationDashboardView: React.FC<OrganizationDashboardViewProps> = ({
  activeSection = 'org-dashboard',
}) => {
  const [dashboard, setDashboard] = useState<any>(null);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [selectedAssignApps, setSelectedAssignApps] = useState<{ assignmentId: string; title: string; apps: any[] } | null>(null);
  const [workspaces, setWorkspaces] = useState<any[]>([]);
  const [experiences, setExperiences] = useState<any[]>([]);
  const [messagesByAssign, setMessagesByAssign] = useState<Record<string, any[]>>({});
  const [replyText, setReplyText] = useState<Record<string, string>>({});

  const [profileForm, setProfileForm] = useState<any>({});
  const [assignForm, setAssignForm] = useState({
    title: '',
    description: '',
    category: 'Software Development',
    required_skills: '',
    required_education: 'Any',
    difficulty: 'Beginner',
    positions_available: 2,
    estimated_workload: '8-10 hrs/week',
    expected_hours_per_week: 10,
    duration_weeks: 2,
    location: 'Remote',
    is_remote: true,
    compensation_type: 'stipend',
    compensation_amount: '',
    educational_value: '',
    deliverables: '',
  });
  const [reviewForm, setReviewForm] = useState<Record<string, { score: number; feedback: string }>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    try {
      const [dash, myAssigns, wss, exps] = await Promise.all([
        api.getOrganizationDashboard().catch(() => null),
        api.listMyOrgAssignments().catch(() => []),
        api.listOrgWorkspaces().catch(() => []),
        api.listOrgWorkExperience().catch(() => []),
      ]);
      setDashboard(dash);
      if (dash?.organization) setProfileForm(dash.organization);
      setAssignments(myAssigns || []);
      setWorkspaces(wss || []);
      setExperiences(exps || []);
    } catch (e: any) {
      setError(e?.message || 'Failed to load organization workspace');
    }
  };

  useEffect(() => {
    loadAll();
  }, [activeSection]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setError(null);
    setTimeout(() => setNotice(null), 4000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateOrganizationProfile({
        company_name: profileForm.company_name,
        industry: profileForm.industry,
        website: profileForm.website,
        company_size: profileForm.company_size,
        location: profileForm.location,
        description: profileForm.description,
        contact_email: profileForm.contact_email,
        representative_name: profileForm.representative_name,
        representative_role: profileForm.representative_role,
        verification_doc_url: profileForm.verification_doc_url,
      });
      showToast('Organization profile updated');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateAssignment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createMicroAssignment({
        ...assignForm,
        positions_available: Number(assignForm.positions_available) || 1,
        expected_hours_per_week: Number(assignForm.expected_hours_per_week) || 10,
        duration_weeks: Number(assignForm.duration_weeks) || 2,
        required_skills: assignForm.required_skills.split(',').map((s) => s.trim()).filter(Boolean),
        deliverables: assignForm.deliverables.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setAssignForm({
        ...assignForm,
        title: '',
        description: '',
        required_skills: '',
        compensation_amount: '',
        educational_value: '',
        deliverables: '',
      });
      showToast('Micro-internship published');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const openApplicants = async (assign: any) => {
    const apps = await api.listAssignmentApplications(assign.id).catch(() => []);
    setSelectedAssignApps({ assignmentId: assign.id, title: assign.title, apps: apps || [] });
  };

  const handleDecideApp = async (appId: string, status: string) => {
    try {
      await api.decideApplication(appId, { status });
      showToast(`Applicant marked ${status}`);
      if (selectedAssignApps) {
        const apps = await api.listAssignmentApplications(selectedAssignApps.assignmentId);
        setSelectedAssignApps({ ...selectedAssignApps, apps });
      }
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleReviewSubmission = async (subId: string, decision: 'approved' | 'revision_requested' | 'rejected') => {
    const rf = reviewForm[subId] || { score: 85, feedback: 'Reviewed by supervisor' };
    try {
      await api.reviewAssignmentSubmission(subId, {
        decision,
        performance_score: Number(rf.score) || 85,
        review_feedback: rf.feedback || (decision === 'approved' ? 'Approved' : 'Please revise'),
      });
      showToast(`Submission ${decision.replace('_', ' ')}`);
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const loadMsgs = async (assignmentId: string) => {
    const msgs = await api.listAssignmentMessages(assignmentId).catch(() => []);
    setMessagesByAssign({ ...messagesByAssign, [assignmentId]: msgs || [] });
  };

  const sendReply = async (assignmentId: string, wsId: string) => {
    const txt = replyText[assignmentId];
    if (!txt?.trim()) return;
    await api.postAssignmentMessage(assignmentId, txt, 'reply', wsId);
    setReplyText({ ...replyText, [assignmentId]: '' });
    loadMsgs(assignmentId);
  };

  const org = dashboard?.organization || {};
  const stats = dashboard?.stats || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <Building2 className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#252525]">{org.company_name || 'Organization Hub'}</h1>
              <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                {org.is_verified ? 'Verified Organization' : org.verification_status || 'Pending Verification'}
              </span>
            </div>
            <p className="text-sm text-[#686761]">
              {org.industry || 'Industry'} • {org.location || 'Location'}
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div className="bg-white border border-[#252525] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#FAF9F6] border border-[#92918A] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4" />
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: DASHBOARD & PROFILE */}
      {activeSection === 'org-dashboard' && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: 'Active Assignments', value: stats.active_tasks ?? 0 },
              { label: 'Total Applications', value: stats.total_applications ?? 0 },
              { label: 'Selected Students', value: stats.selected_students ?? 0 },
              { label: 'Pending Reviews', value: stats.pending_reviews ?? 0 },
              { label: 'Ongoing Workspaces', value: stats.ongoing_assignments ?? 0 },
              { label: 'Submitted Work', value: stats.submitted_work ?? 0 },
              { label: 'Completed Work', value: stats.completed_assignments ?? 0 },
              { label: 'Issued Certificates', value: stats.issued_certificates ?? 0 },
            ].map((k) => (
              <div key={k.label} className="bg-white border border-[#E2E0D9] rounded-xl p-4">
                <p className="text-xs text-[#686761]">{k.label}</p>
                <p className="text-2xl font-bold text-[#252525] mt-1">{k.value}</p>
              </div>
            ))}
          </div>

          <form onSubmit={handleSaveProfile} className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#252525]">Organization & Verification Profile</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Company Name"
                value={profileForm.company_name || ''}
                onChange={(e) => setProfileForm({ ...profileForm, company_name: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Industry"
                value={profileForm.industry || ''}
                onChange={(e) => setProfileForm({ ...profileForm, industry: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Website"
                value={profileForm.website || ''}
                onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Location"
                value={profileForm.location || ''}
                onChange={(e) => setProfileForm({ ...profileForm, location: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Authorized Representative Name"
                value={profileForm.representative_name || ''}
                onChange={(e) => setProfileForm({ ...profileForm, representative_name: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Verification Document URL"
                value={profileForm.verification_doc_url || ''}
                onChange={(e) => setProfileForm({ ...profileForm, verification_doc_url: e.target.value })}
              />
              <textarea
                rows={2}
                className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Company Description"
                value={profileForm.description || ''}
                onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
              Save Organization Profile
            </button>
          </form>
        </>
      )}

      {/* SECTION 2: MICRO-INTERNSHIPS & APPLICANTS */}
      {activeSection === 'org-assignments' && (
        <div className="space-y-6">
          {!org.is_verified && (
            <div className="bg-[#FAF9F6] border border-[#92918A] rounded-xl p-4 text-sm text-[#252525]">
              Your organization is currently <strong>{org.verification_status || 'pending'}</strong>. Admin verification is required before publishing micro-internships.
            </div>
          )}

          <form onSubmit={handleCreateAssignment} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
              <Briefcase className="w-4 h-4" /> Post Micro-Internship Assignment
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                required
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Assignment Title"
                value={assignForm.title}
                onChange={(e) => setAssignForm({ ...assignForm, title: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Category (e.g., Data Cleaning, Frontend Dev)"
                value={assignForm.category}
                onChange={(e) => setAssignForm({ ...assignForm, category: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Required Skills (comma-separated)"
                value={assignForm.required_skills}
                onChange={(e) => setAssignForm({ ...assignForm, required_skills: e.target.value })}
              />
              <select
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={assignForm.compensation_type}
                onChange={(e) => setAssignForm({ ...assignForm, compensation_type: e.target.value })}
              >
                <option value="stipend">Stipend-based</option>
                <option value="paid">Paid</option>
                <option value="fixed">Fixed Project Payment</option>
                <option value="unpaid">Unpaid (Must state educational value)</option>
              </select>
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Compensation Amount (e.g., ₹5,000 or $150)"
                value={assignForm.compensation_amount}
                onChange={(e) => setAssignForm({ ...assignForm, compensation_amount: e.target.value })}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Workload (e.g., 8 hrs/week)"
                value={assignForm.estimated_workload}
                onChange={(e) => setAssignForm({ ...assignForm, estimated_workload: e.target.value })}
              />
              {assignForm.compensation_type === 'unpaid' && (
                <input
                  required
                  className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Educational Value & Mentorship Provided (required for unpaid)"
                  value={assignForm.educational_value}
                  onChange={(e) => setAssignForm({ ...assignForm, educational_value: e.target.value })}
                />
              )}
              <textarea
                required
                rows={2}
                className="md:col-span-2 px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Assignment description & deliverables..."
                value={assignForm.description}
                onChange={(e) => setAssignForm({ ...assignForm, description: e.target.value })}
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium flex items-center gap-1.5">
              <Plus className="w-4 h-4" /> Publish Micro-Internship
            </button>
          </form>

          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#252525]">Posted Assignments ({assignments.length})</h3>
            {assignments.map((a) => (
              <div key={a.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#252525]">{a.title}</p>
                  <p className="text-xs text-[#686761]">
                    {a.compensation_type.toUpperCase()} {a.compensation_amount ? `(${a.compensation_amount})` : ''} • {a.application_count} applicants • {a.status}
                  </p>
                </div>
                <button
                  onClick={() => openApplicants(a)}
                  className="px-3 py-1.5 rounded bg-[#252525] text-white text-xs flex items-center gap-1"
                >
                  <Users className="w-3.5 h-3.5" /> Review Applicants
                </button>
              </div>
            ))}

            {selectedAssignApps && (
              <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                <h4 className="text-sm font-semibold text-[#252525]">Applicants for {selectedAssignApps.title}</h4>
                {selectedAssignApps.apps.length === 0 ? (
                  <p className="text-xs text-[#686761]">No applications yet.</p>
                ) : (
                  selectedAssignApps.apps.map((app) => (
                    <div key={app.id} className="p-3 rounded bg-white border border-[#E2E0D9] flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs">
                      <div>
                        <p className="font-semibold text-[#252525]">{app.student_name} ({app.match_score}% match) — {app.status}</p>
                        <p className="text-[#686761]">{app.statement}</p>
                      </div>
                      <div className="flex gap-1.5">
                        <button onClick={() => handleDecideApp(app.id, 'shortlisted')} className="px-2.5 py-1 rounded border border-[#E2E0D9]">Shortlist</button>
                        <button onClick={() => handleDecideApp(app.id, 'selected')} className="px-2.5 py-1 rounded bg-[#252525] text-white">Select</button>
                        <button onClick={() => handleDecideApp(app.id, 'rejected')} className="px-2.5 py-1 rounded border border-[#E2E0D9] text-[#686761]">Reject</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: SUBMISSIONS, REVIEWS & SUPERVISOR CHAT */}
      {activeSection === 'org-reviews' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-4">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <ClipboardCheck className="w-4 h-4" /> Student Workspaces & Submission Reviews
          </h2>
          {workspaces.length === 0 ? (
            <p className="text-sm text-[#686761]">Select applicants in Micro-Internships to create student workspaces.</p>
          ) : (
            workspaces.map((ws) => (
              <div key={ws.id} className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-sm text-[#252525]">{ws.assignment_title} — {ws.student_name}</h3>
                    <p className="text-xs text-[#686761]">Workspace Status: {ws.status}</p>
                  </div>
                  <button
                    onClick={() => loadMsgs(ws.assignment_id)}
                    className="px-2.5 py-1 rounded border border-[#E2E0D9] bg-white text-xs text-[#252525] flex items-center gap-1"
                  >
                    <MessageSquare className="w-3.5 h-3.5" /> Messages
                  </button>
                </div>

                {(ws.submissions || []).map((sub: any) => (
                  <div key={sub.id} className="p-3 rounded-lg bg-white border border-[#E2E0D9] space-y-2 text-xs">
                    <div className="flex justify-between font-semibold text-[#252525]">
                      <span>Version {sub.version_number} ({sub.status})</span>
                      {sub.github_url && <a href={sub.github_url} target="_blank" rel="noreferrer" className="underline">Repository</a>}
                    </div>
                    <p className="text-[#686761]">{sub.submission_notes}</p>
                    {sub.status === 'submitted' && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          className="w-20 px-2 py-1 rounded border border-[#E2E0D9] bg-[#FAF9F6]"
                          placeholder="Score"
                          value={reviewForm[sub.id]?.score ?? 85}
                          onChange={(e) => setReviewForm({ ...reviewForm, [sub.id]: { score: Number(e.target.value), feedback: reviewForm[sub.id]?.feedback || '' } })}
                        />
                        <input
                          className="flex-1 min-w-[160px] px-2 py-1 rounded border border-[#E2E0D9] bg-[#FAF9F6]"
                          placeholder="Supervisor feedback..."
                          value={reviewForm[sub.id]?.feedback || ''}
                          onChange={(e) => setReviewForm({ ...reviewForm, [sub.id]: { score: reviewForm[sub.id]?.score ?? 85, feedback: e.target.value } })}
                        />
                        <button onClick={() => handleReviewSubmission(sub.id, 'approved')} className="px-2.5 py-1 rounded bg-[#252525] text-white">Approve</button>
                        <button onClick={() => handleReviewSubmission(sub.id, 'revision_requested')} className="px-2.5 py-1 rounded border border-[#E2E0D9]">Request Revision</button>
                        <button onClick={() => handleReviewSubmission(sub.id, 'rejected')} className="px-2.5 py-1 rounded border border-[#E2E0D9] text-[#686761]">Reject</button>
                      </div>
                    )}
                  </div>
                ))}

                {messagesByAssign[ws.assignment_id] && (
                  <div className="p-3 rounded-lg bg-white border border-[#E2E0D9] space-y-2 text-xs">
                    {messagesByAssign[ws.assignment_id].map((m: any) => (
                      <div key={m.id}><strong>{m.sender_role.toUpperCase()}:</strong> {m.content}</div>
                    ))}
                    <div className="flex gap-2">
                      <input
                        className="flex-1 px-2.5 py-1.5 rounded border border-[#E2E0D9] bg-[#FAF9F6]"
                        placeholder="Reply to student..."
                        value={replyText[ws.assignment_id] || ''}
                        onChange={(e) => setReplyText({ ...replyText, [ws.assignment_id]: e.target.value })}
                      />
                      <button onClick={() => sendReply(ws.assignment_id, ws.id)} className="px-3 py-1.5 rounded bg-[#252525] text-white">Send</button>
                    </div>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* SECTION 4: VERIFIED EXPERIENCE & CERTIFICATES */}
      {activeSection === 'org-certificates' && (
        <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#252525] flex items-center gap-2">
            <Award className="w-4 h-4" /> Verified Work Experience & Certificates ({experiences.length})
          </h2>
          {experiences.length === 0 ? (
            <p className="text-sm text-[#686761]">
              Approve a student's completed assignment in Submissions & Reviews to create a verified work experience record.
            </p>
          ) : (
            experiences.map((exp) => (
              <div key={exp.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#252525]">{exp.student_name} — {exp.assignment_title}</p>
                  <p className="text-xs text-[#686761]">Score: {exp.performance_score ?? 'N/A'}% • {exp.working_hours} hrs</p>
                </div>
                {exp.certificate_code ? (
                  <span className="text-xs font-mono px-2.5 py-1 rounded bg-[#EEECE6] text-[#252525]">
                    {exp.certificate_code}
                  </span>
                ) : (
                  <button
                    onClick={() => api.issueWorkExperienceCertificate(exp.id).then(() => { showToast('Completion certificate issued'); loadAll(); })}
                    className="px-3 py-1.5 rounded bg-[#252525] text-white text-xs"
                  >
                    Issue Certificate
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

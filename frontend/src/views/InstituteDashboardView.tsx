import React, { useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClipboardCheck,
  Download,
  Layers,
  MailPlus,
  Plus,
  QrCode,
  RefreshCw,
  School,
  ShieldCheck,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import { api } from '../services/api';

interface InstituteDashboardViewProps {
  activeSection?: string;
}

export const InstituteDashboardView: React.FC<InstituteDashboardViewProps> = ({
  activeSection = 'inst-dashboard',
}) => {
  const [dashboard, setDashboard] = useState<any>(null);
  const [profile, setProfile] = useState<any>(null);
  const [programmes, setProgrammes] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [students, setStudents] = useState<any[]>([]);
  const [invitations, setInvitations] = useState<any[]>([]);
  const [trainers, setTrainers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [selectedSessionRecords, setSelectedSessionRecords] = useState<any>(null);
  const [report, setReport] = useState<any>(null);
  const [assessments, setAssessments] = useState<any[]>([]);
  const [selectedSubs, setSelectedSubs] = useState<{ assessmentId: string; items: any[] } | null>(null);
  const [certificates, setCertificates] = useState<any[]>([]);
  const [correctionRequests, setCorrectionRequests] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Forms
  const [editProfile, setEditProfile] = useState(false);
  const [profileForm, setProfileForm] = useState<any>({});
  const [progForm, setProgForm] = useState({ title: '', code: '', duration_weeks: 12, skills: '', description: '' });
  const [batchForm, setBatchForm] = useState({ programme_id: '', batch_name: '', batch_code: '', schedule_info: '', max_capacity: 60 });
  const [enrollForm, setEnrollForm] = useState({ batch_id: '', student_email: '', roll_number: '' });
  const [inviteForm, setInviteForm] = useState({ invitee_email: '', invitee_role: 'student', programme_id: '', batch_id: '', roll_number: '' });
  const [trainerForm, setTrainerForm] = useState({ email: '', full_name: '', specialization: '' });
  const [assignForm, setAssignForm] = useState({ trainer_id: '', programme_id: '', batch_id: '', role_label: 'Lead Trainer' });
  const [qrForm, setQrForm] = useState({ batch_id: '', session_title: '', valid_minutes: 10 });
  const [manualForm, setManualForm] = useState({ session_id: '', student_user_id: '', status: 'present', reason: '' });
  const [assessForm, setAssessForm] = useState({ programme_id: '', batch_id: '', title: '', assessment_type: 'practical', skills: '', max_score: 100 });
  const [certForm, setCertForm] = useState({ programme_id: '', student_user_id: '', certificate_title: '', grade_or_score: 'Distinction' });

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [dashRes, profRes, progsRes, batchesRes, stuRes, invRes, trRes, sessRes, repRes, assRes, certRes, corrRes] =
        await Promise.all([
          api.getInstituteDashboard().catch(() => null),
          api.getMyInstitute().catch(() => null),
          api.getInstituteProgrammes().catch(() => []),
          api.getInstituteBatches().catch(() => []),
          api.getInstituteStudents().catch(() => []),
          api.getInstituteInvitations().catch(() => []),
          api.getInstituteTrainers().catch(() => []),
          api.getAttendanceSessions().catch(() => []),
          api.getAttendanceReport('monthly').catch(() => null),
          api.getInstituteAssessments().catch(() => []),
          api.getInstituteCertificates().catch(() => []),
          api.listSkillCorrectionRequests().catch(() => []),
        ]);
      setDashboard(dashRes);
      setProfile(profRes);
      if (profRes) setProfileForm(profRes);
      setProgrammes(progsRes || []);
      setBatches(batchesRes || []);
      setStudents(stuRes || []);
      setInvitations(invRes || []);
      setTrainers(trRes || []);
      setSessions(sessRes || []);
      setReport(repRes);
      setAssessments(assRes || []);
      setCertificates(certRes || []);
      setCorrectionRequests(corrRes || []);
    } catch (e: any) {
      setError(e?.message || 'Failed to load institute data');
    } finally {
      setLoading(false);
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
      await api.updateInstituteProfile({
        institute_name: profileForm.institute_name,
        institute_type: profileForm.institute_type,
        accreditation: profileForm.accreditation,
        website: profileForm.website,
        city_state: profileForm.city_state,
        description: profileForm.description,
        address: profileForm.address,
        contact_email: profileForm.contact_email,
        contact_phone: profileForm.contact_phone,
        infrastructure_info: profileForm.infrastructure_info,
      });
      setEditProfile(false);
      showToast('Institute profile updated');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateProgramme = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createInstituteProgramme({
        title: progForm.title,
        code: progForm.code || undefined,
        duration_weeks: Number(progForm.duration_weeks) || 12,
        description: progForm.description || undefined,
        skills_covered: progForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        status: 'active',
      });
      setProgForm({ title: '', code: '', duration_weeks: 12, skills: '', description: '' });
      showToast('Programme created');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createInstituteBatch({
        programme_id: batchForm.programme_id,
        batch_name: batchForm.batch_name,
        batch_code: batchForm.batch_code || undefined,
        schedule_info: batchForm.schedule_info || undefined,
        max_capacity: Number(batchForm.max_capacity) || 60,
      });
      setBatchForm({ programme_id: '', batch_name: '', batch_code: '', schedule_info: '', max_capacity: 60 });
      showToast('Batch created');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleEnrollStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.enrollStudentInBatch(enrollForm.batch_id, enrollForm.student_email, enrollForm.roll_number || undefined);
      setEnrollForm({ batch_id: '', student_email: '', roll_number: '' });
      showToast('Student enrolled in batch');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createInstituteInvitation({
        invitee_email: inviteForm.invitee_email,
        invitee_role: inviteForm.invitee_role,
        programme_id: inviteForm.programme_id || undefined,
        batch_id: inviteForm.batch_id || undefined,
        roll_number: inviteForm.roll_number || undefined,
      });
      setInviteForm({ invitee_email: '', invitee_role: 'student', programme_id: '', batch_id: '', roll_number: '' });
      showToast('Invitation sent');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAddTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addInstituteTrainer(trainerForm);
      setTrainerForm({ email: '', full_name: '', specialization: '' });
      showToast('Trainer added');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleAssignTrainer = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.assignTrainerToBatch(assignForm.trainer_id, assignForm.programme_id, assignForm.batch_id, assignForm.role_label);
      showToast('Trainer assigned to batch');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateQRSession = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAttendanceSession(qrForm.batch_id, qrForm.session_title, Number(qrForm.valid_minutes) || 10);
      setQrForm({ batch_id: '', session_title: '', valid_minutes: 10 });
      showToast('Dynamic QR attendance session started');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleManualAttendance = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.manualAttendanceCorrection(manualForm.session_id, manualForm.student_user_id, manualForm.status, manualForm.reason);
      setManualForm({ ...manualForm, reason: '' });
      showToast('Attendance updated and audit-logged');
      if (manualForm.session_id) {
        const recs = await api.getSessionAttendanceRecords(manualForm.session_id);
        setSelectedSessionRecords(recs);
      }
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleCreateAssessment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createInstituteAssessment({
        programme_id: assessForm.programme_id,
        batch_id: assessForm.batch_id || undefined,
        title: assessForm.title,
        assessment_type: assessForm.assessment_type,
        skills_evaluated: assessForm.skills.split(',').map((s) => s.trim()).filter(Boolean),
        max_score: Number(assessForm.max_score) || 100,
      });
      setAssessForm({ programme_id: '', batch_id: '', title: '', assessment_type: 'practical', skills: '', max_score: 100 });
      showToast('Assessment created');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleIssueCert = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.issueInstituteCertificate({
        programme_id: certForm.programme_id,
        student_user_id: certForm.student_user_id,
        certificate_title: certForm.certificate_title,
        grade_or_score: certForm.grade_or_score || undefined,
      });
      setCertForm({ programme_id: '', student_user_id: '', certificate_title: '', grade_or_score: 'Distinction' });
      showToast('Certificate issued with unique verification code');
      loadAll();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDownloadCsv = async () => {
    try {
      const token = localStorage.getItem('skillgen_token');
      const res = await fetch('/api/v1/institutes/attendance/reports?period=monthly&export_format=csv', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'attendance_monthly.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading && !dashboard) {
    return (
      <div className="p-8 text-center text-[#686761]">Loading Institute Management Portal...</div>
    );
  }

  const metrics = dashboard?.metrics || {};

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-[#E2E0D9] rounded-xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-[#EEECE6] border border-[#E2E0D9] flex items-center justify-center">
            <School className="w-6 h-6 text-[#252525]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl font-bold text-[#252525]">
                {dashboard?.institute_name || 'Institute Management Hub'}
              </h1>
              <span className="px-2.5 py-0.5 text-xs font-medium rounded-full bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                {dashboard?.is_verified ? 'Verified Institute' : dashboard?.verification_status || 'Pending Verification'}
              </span>
            </div>
            <p className="text-sm text-[#686761]">
              {profile?.city_state || 'Manage programmes, batches, trainers, dynamic QR attendance, and verified certificates'}
            </p>
          </div>
        </div>
        {activeSection === 'inst-dashboard' && (
          <button
            onClick={() => setEditProfile(!editProfile)}
            className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium hover:bg-[#3a3a3a]"
          >
            {editProfile ? 'Close Profile Editor' : 'Edit Institute Profile'}
          </button>
        )}
      </div>

      {notice && (
        <div className="bg-white border border-[#252525] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="bg-[#FAF9F6] border border-[#92918A] text-[#252525] px-4 py-3 rounded-lg text-sm flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SECTION 1: DASHBOARD & PROFILE */}
      {activeSection === 'inst-dashboard' && (
        <>
          {editProfile && (
            <form onSubmit={handleSaveProfile} className="bg-white border border-[#E2E0D9] rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#252525]">Institute Profile Settings</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Institute Name"
                  value={profileForm.institute_name || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, institute_name: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Type (College, Bootcamp, University)"
                  value={profileForm.institute_type || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, institute_type: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Accreditation"
                  value={profileForm.accreditation || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, accreditation: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Website"
                  value={profileForm.website || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, website: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Contact Email"
                  value={profileForm.contact_email || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, contact_email: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Contact Phone"
                  value={profileForm.contact_phone || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, contact_phone: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] md:col-span-2"
                  placeholder="Address"
                  value={profileForm.address || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                />
                <textarea
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] md:col-span-2"
                  rows={2}
                  placeholder="Description & Infrastructure"
                  value={profileForm.description || ''}
                  onChange={(e) => setProfileForm({ ...profileForm, description: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Save Profile
              </button>
            </form>
          )}

          {/* KPI Cards */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {[
              { label: 'Enrolled Students', value: metrics.total_students ?? 0 },
              { label: 'Active Programmes', value: metrics.active_programmes ?? 0 },
              { label: 'Total Trainers', value: metrics.total_trainers ?? 0 },
              { label: 'Current Batches', value: metrics.current_batches ?? 0 },
              { label: "Today's Attendance", value: `${metrics.todays_attendance_rate ?? 0}%` },
              { label: 'Avg Attendance', value: `${metrics.average_attendance_rate ?? 0}%` },
            ].map((kpi) => (
              <div key={kpi.label} className="bg-white border border-[#E2E0D9] rounded-xl p-4">
                <p className="text-xs text-[#686761]">{kpi.label}</p>
                <p className="text-2xl font-bold text-[#252525] mt-1">{kpi.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Programme Completion Stats */}
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-5">
              <h3 className="text-base font-semibold text-[#252525] mb-3">Programme Completion Overview</h3>
              {(dashboard?.programme_completion_stats || []).length === 0 ? (
                <p className="text-sm text-[#92918A]">No programmes created yet. Open Programmes & Batches to create one.</p>
              ) : (
                <div className="space-y-2">
                  {dashboard.programme_completion_stats.map((p: any) => (
                    <div key={p.programme_id} className="flex items-center justify-between p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                      <div>
                        <p className="text-sm font-medium text-[#252525]">{p.title}</p>
                        <p className="text-xs text-[#686761]">{p.batch_count} batches • {p.enrolled_count} enrolled</p>
                      </div>
                      <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#EEECE6] text-[#252525]">
                        {p.certified_count} certified
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Recently Enrolled & Pending Activities */}
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-4">
              <h3 className="text-base font-semibold text-[#252525]">Pending Activities & Recent Students</h3>
              <div className="grid grid-cols-3 gap-2">
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Pending Invites</p>
                  <p className="text-lg font-bold text-[#252525]">{dashboard?.pending_activities?.pending_invitations ?? 0}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Ungraded Work</p>
                  <p className="text-lg font-bold text-[#252525]">{dashboard?.pending_activities?.ungraded_submissions ?? 0}</p>
                </div>
                <div className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                  <p className="text-xs text-[#686761]">Skill Reviews</p>
                  <p className="text-lg font-bold text-[#252525]">{dashboard?.pending_activities?.pending_skill_corrections ?? 0}</p>
                </div>
              </div>
              <div className="space-y-2">
                {(dashboard?.recent_students || []).map((s: any) => (
                  <div key={s.student_user_id + s.batch_name} className="flex items-center justify-between text-sm p-2.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                    <div>
                      <p className="font-medium text-[#252525]">{s.full_name}</p>
                      <p className="text-xs text-[#686761]">{s.email} {s.roll_number ? `• #${s.roll_number}` : ''}</p>
                    </div>
                    <span className="text-xs text-[#686761]">{s.batch_name}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* SECTION 2: PROGRAMMES, BATCHES, STUDENTS & TRAINERS */}
      {activeSection === 'inst-programmes' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create Programme */}
            <form onSubmit={handleCreateProgramme} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <Layers className="w-4 h-4" /> Create Programme
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  placeholder="Programme Title (e.g., Full-Stack Engineering)"
                  value={progForm.title}
                  onChange={(e) => setProgForm({ ...progForm, title: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Code (e.g., FSE-2026)"
                  value={progForm.code}
                  onChange={(e) => setProgForm({ ...progForm, code: e.target.value })}
                />
                <input
                  type="number"
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Duration (weeks)"
                  value={progForm.duration_weeks}
                  onChange={(e) => setProgForm({ ...progForm, duration_weeks: Number(e.target.value) })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  placeholder="Skills covered (comma-separated: Python, React, SQL)"
                  value={progForm.skills}
                  onChange={(e) => setProgForm({ ...progForm, skills: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Create Programme
              </button>
            </form>

            {/* Create Batch */}
            <form onSubmit={handleCreateBatch} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <Users className="w-4 h-4" /> Create Batch
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <select
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  value={batchForm.programme_id}
                  onChange={(e) => setBatchForm({ ...batchForm, programme_id: e.target.value })}
                >
                  <option value="">Select Programme</option>
                  {programmes.map((p) => (
                    <option key={p.id} value={p.id}>{p.title}</option>
                  ))}
                </select>
                <input
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Batch Name (e.g., Cohort A)"
                  value={batchForm.batch_name}
                  onChange={(e) => setBatchForm({ ...batchForm, batch_name: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Schedule (e.g., Mon-Fri 10am)"
                  value={batchForm.schedule_info}
                  onChange={(e) => setBatchForm({ ...batchForm, schedule_info: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium flex items-center gap-1.5">
                <Plus className="w-4 h-4" /> Create Batch
              </button>
            </form>
          </div>

          {/* Enrol & Invite */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleEnrollStudent} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <UserPlus className="w-4 h-4" /> Direct Student Enrolment
              </h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={enrollForm.batch_id}
                onChange={(e) => setEnrollForm({ ...enrollForm, batch_id: e.target.value })}
              >
                <option value="">Select Batch</option>
                {batches.filter((b) => b.status === 'active').map((b) => (
                  <option key={b.id} value={b.id}>{b.batch_name} ({b.programme_title})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="email"
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Student Email"
                  value={enrollForm.student_email}
                  onChange={(e) => setEnrollForm({ ...enrollForm, student_email: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Roll Number (optional)"
                  value={enrollForm.roll_number}
                  onChange={(e) => setEnrollForm({ ...enrollForm, roll_number: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Enrol Student
              </button>
            </form>

            <form onSubmit={handleSendInvite} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <MailPlus className="w-4 h-4" /> Send Student / Trainer Invitation
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  type="email"
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Invitee Email"
                  value={inviteForm.invitee_email}
                  onChange={(e) => setInviteForm({ ...inviteForm, invitee_email: e.target.value })}
                />
                <select
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  value={inviteForm.invitee_role}
                  onChange={(e) => setInviteForm({ ...inviteForm, invitee_role: e.target.value })}
                >
                  <option value="student">Student</option>
                  <option value="trainer">Trainer</option>
                </select>
                <select
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  value={inviteForm.batch_id}
                  onChange={(e) => {
                    const b = batches.find((x) => x.id === e.target.value);
                    setInviteForm({ ...inviteForm, batch_id: e.target.value, programme_id: b ? b.programme_id : '' });
                  }}
                >
                  <option value="">Select Batch (optional for trainers)</option>
                  {batches.filter((b) => b.status === 'active').map((b) => (
                    <option key={b.id} value={b.id}>{b.batch_name} ({b.programme_title})</option>
                  ))}
                </select>
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Send Invitation ({invitations.length} total)
              </button>
            </form>
          </div>

          {/* Trainers & Assignments */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleAddTrainer} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525]">Add Trainer</h3>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Trainer Name"
                  value={trainerForm.full_name}
                  onChange={(e) => setTrainerForm({ ...trainerForm, full_name: e.target.value })}
                />
                <input
                  required
                  type="email"
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Trainer Email"
                  value={trainerForm.email}
                  onChange={(e) => setTrainerForm({ ...trainerForm, email: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  placeholder="Specialization"
                  value={trainerForm.specialization}
                  onChange={(e) => setTrainerForm({ ...trainerForm, specialization: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Add Trainer
              </button>
            </form>

            <form onSubmit={handleAssignTrainer} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525]">Assign Trainer to Batch</h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={assignForm.trainer_id}
                onChange={(e) => setAssignForm({ ...assignForm, trainer_id: e.target.value })}
              >
                <option value="">Select Trainer</option>
                {trainers.map((t) => (
                  <option key={t.id} value={t.id}>{t.full_name} ({t.email})</option>
                ))}
              </select>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={assignForm.batch_id}
                onChange={(e) => {
                  const b = batches.find((x) => x.id === e.target.value);
                  setAssignForm({ ...assignForm, batch_id: e.target.value, programme_id: b ? b.programme_id : '' });
                }}
              >
                <option value="">Select Batch</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>{b.batch_name} ({b.programme_title})</option>
                ))}
              </select>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Assign Trainer
              </button>
            </form>
          </div>

          {/* Active Batches & Student Directory */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-4">
            <h3 className="text-base font-semibold text-[#252525]">Batches ({batches.length}) & Enrolled Students ({students.length})</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {batches.map((b) => (
                <div key={b.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{b.batch_name}</p>
                    <p className="text-xs text-[#686761]">{b.programme_title} • {b.enrolled_count}/{b.max_capacity} students</p>
                    {b.trainers?.length > 0 && <p className="text-xs text-[#92918A]">Trainers: {b.trainers.join(', ')}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">{b.status}</span>
                    {b.status === 'active' && (
                      <button
                        onClick={() => api.archiveInstituteBatch(b.id).then(loadAll)}
                        className="text-xs px-2.5 py-1 rounded border border-[#E2E0D9] hover:bg-[#EAE8E1] text-[#252525]"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {students.length > 0 && (
              <div className="overflow-x-auto pt-2">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-[#686761] border-b border-[#E2E0D9]">
                    <tr>
                      <th className="py-2 pr-3">Student</th>
                      <th className="py-2 pr-3">Roll #</th>
                      <th className="py-2 pr-3">Programme / Batch</th>
                      <th className="py-2 pr-3">Attendance</th>
                      <th className="py-2 pr-3">Skills</th>
                      <th className="py-2">Certs</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D9]">
                    {students.map((s) => (
                      <tr key={s.enrollment_id}>
                        <td className="py-2.5 pr-3">
                          <div className="font-medium text-[#252525]">{s.full_name}</div>
                          <div className="text-xs text-[#686761]">{s.email}</div>
                        </td>
                        <td className="py-2.5 pr-3 text-[#686761]">{s.roll_number || '—'}</td>
                        <td className="py-2.5 pr-3 text-[#252525]">{s.programme_title} / {s.batch_name}</td>
                        <td className="py-2.5 pr-3 text-[#252525]">{s.attendance_percentage}%</td>
                        <td className="py-2.5 pr-3 text-[#252525]">{s.skill_count}</td>
                        <td className="py-2.5 text-[#252525]">{s.certificate_count}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 3: DYNAMIC QR ATTENDANCE & REPORTS */}
      {activeSection === 'inst-attendance' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreateQRSession} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <QrCode className="w-4 h-4" /> Start Dynamic QR Attendance Session
              </h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={qrForm.batch_id}
                onChange={(e) => setQrForm({ ...qrForm, batch_id: e.target.value })}
              >
                <option value="">Select Batch</option>
                {batches.filter((b) => b.status === 'active').map((b) => (
                  <option key={b.id} value={b.id}>{b.batch_name} ({b.programme_title})</option>
                ))}
              </select>
              <div className="grid grid-cols-3 gap-3">
                <input
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525] col-span-2"
                  placeholder="Session Title (e.g., Morning Lab 1)"
                  value={qrForm.session_title}
                  onChange={(e) => setQrForm({ ...qrForm, session_title: e.target.value })}
                />
                <input
                  type="number"
                  min={1}
                  max={180}
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Mins"
                  value={qrForm.valid_minutes}
                  onChange={(e) => setQrForm({ ...qrForm, valid_minutes: Number(e.target.value) })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Generate Dynamic QR Token
              </button>
            </form>

            {/* Manual Attendance Correction */}
            <form onSubmit={handleManualAttendance} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525]">Manual Attendance Correction (Audit-Logged)</h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={manualForm.session_id}
                onChange={(e) => setManualForm({ ...manualForm, session_id: e.target.value })}
              >
                <option value="">Select Session</option>
                {sessions.map((s) => (
                  <option key={s.id} value={s.id}>{s.session_title} ({s.batch_name})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <select
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  value={manualForm.student_user_id}
                  onChange={(e) => setManualForm({ ...manualForm, student_user_id: e.target.value })}
                >
                  <option value="">Select Student</option>
                  {students.map((s) => (
                    <option key={s.student_user_id} value={s.student_user_id}>{s.full_name} ({s.batch_name})</option>
                  ))}
                </select>
                <select
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  value={manualForm.status}
                  onChange={(e) => setManualForm({ ...manualForm, status: e.target.value })}
                >
                  <option value="present">Present</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                  <option value="excused">Excused</option>
                </select>
              </div>
              <input
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Mandatory reason for manual correction"
                value={manualForm.reason}
                onChange={(e) => setManualForm({ ...manualForm, reason: e.target.value })}
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Apply Manual Correction
              </button>
            </form>
          </div>

          {/* Active Sessions */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-[#252525]">Attendance Sessions ({sessions.length})</h3>
              <button
                onClick={handleDownloadCsv}
                className="px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs font-medium text-[#252525] flex items-center gap-1.5 hover:bg-[#EAE8E1]"
              >
                <Download className="w-3.5 h-3.5" /> Export Monthly CSV ({report?.attendance_rate ?? 0}%)
              </button>
            </div>
            <div className="space-y-2">
              {sessions.map((s) => (
                <div key={s.id} className="p-3.5 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{s.session_title} — {s.batch_name}</p>
                    <p className="text-xs text-[#686761] font-mono mt-0.5">
                      QR Token: <span className="font-bold text-[#252525]">{s.qr_token}</span> • Expires: {new Date(s.token_expires_at).toLocaleTimeString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs px-2.5 py-1 rounded bg-[#EEECE6] text-[#252525]">{s.present_count} present</span>
                    <button
                      onClick={() => api.refreshAttendanceQR(s.id, 10).then(loadAll)}
                      className="px-2.5 py-1 rounded border border-[#E2E0D9] text-xs text-[#252525] hover:bg-[#EAE8E1] flex items-center gap-1"
                    >
                      <RefreshCw className="w-3 h-3" /> Refresh QR
                    </button>
                    <button
                      onClick={() => api.getSessionAttendanceRecords(s.id).then(setSelectedSessionRecords)}
                      className="px-2.5 py-1 rounded bg-[#252525] text-white text-xs"
                    >
                      View Roster
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {selectedSessionRecords && (
              <div className="mt-4 p-4 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9]">
                <h4 className="text-sm font-semibold text-[#252525] mb-2">
                  Roster: {selectedSessionRecords.session?.title}
                </h4>
                <div className="space-y-1.5">
                  {selectedSessionRecords.records?.map((r: any) => (
                    <div key={r.student_user_id} className="flex items-center justify-between text-xs p-2 bg-white rounded border border-[#E2E0D9]">
                      <span className="font-medium text-[#252525]">{r.full_name} ({r.email})</span>
                      <span className="px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">
                        {r.status} {r.marked_via ? `via ${r.marked_via}` : ''} {r.audit_count > 0 ? `(${r.audit_count} audit)` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 4: ASSESSMENTS, SKILL VERIFICATION & CERTIFICATES */}
      {activeSection === 'inst-assessments' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Create Assessment */}
            <form onSubmit={handleCreateAssessment} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4" /> Create Programme Assessment
              </h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={assessForm.programme_id}
                onChange={(e) => setAssessForm({ ...assessForm, programme_id: e.target.value })}
              >
                <option value="">Select Programme</option>
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <input
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Assessment Title"
                value={assessForm.title}
                onChange={(e) => setAssessForm({ ...assessForm, title: e.target.value })}
              />
              <input
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                placeholder="Skills Evaluated (comma-separated: Python, FastAPI)"
                value={assessForm.skills}
                onChange={(e) => setAssessForm({ ...assessForm, skills: e.target.value })}
              />
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Create Assessment
              </button>
            </form>

            {/* Issue Certificate */}
            <form onSubmit={handleIssueCert} className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <Award className="w-4 h-4" /> Issue Verified Certificate
              </h3>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={certForm.programme_id}
                onChange={(e) => setCertForm({ ...certForm, programme_id: e.target.value })}
              >
                <option value="">Select Programme</option>
                {programmes.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
              <select
                required
                className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                value={certForm.student_user_id}
                onChange={(e) => setCertForm({ ...certForm, student_user_id: e.target.value })}
              >
                <option value="">Select Enrolled Student</option>
                {students.map((s) => (
                  <option key={s.student_user_id} value={s.student_user_id}>{s.full_name} ({s.email})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Certificate Title"
                  value={certForm.certificate_title}
                  onChange={(e) => setCertForm({ ...certForm, certificate_title: e.target.value })}
                />
                <input
                  className="px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-sm text-[#252525]"
                  placeholder="Grade / Score"
                  value={certForm.grade_or_score}
                  onChange={(e) => setCertForm({ ...certForm, grade_or_score: e.target.value })}
                />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#252525] text-white text-sm font-medium">
                Issue Certificate
              </button>
            </form>
          </div>

          {/* Assessments & Submissions */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#252525]">Assessments ({assessments.length})</h3>
            <div className="space-y-2">
              {assessments.map((a) => (
                <div key={a.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{a.title}</p>
                    <p className="text-xs text-[#686761]">{a.assessment_type} • Max {a.max_score} • {a.submission_count} submissions</p>
                  </div>
                  <button
                    onClick={async () => {
                      const items = await api.getAssessmentSubmissions(a.id);
                      setSelectedSubs({ assessmentId: a.id, items });
                    }}
                    className="px-3 py-1.5 rounded bg-[#252525] text-white text-xs"
                  >
                    Grade Submissions
                  </button>
                </div>
              ))}
            </div>
            {selectedSubs && (
              <div className="p-4 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] space-y-2">
                <h4 className="text-sm font-semibold text-[#252525]">Submissions</h4>
                {selectedSubs.items.length === 0 ? (
                  <p className="text-xs text-[#686761]">No submissions yet.</p>
                ) : (
                  selectedSubs.items.map((sub) => (
                    <div key={sub.id} className="p-2.5 bg-white rounded border border-[#E2E0D9] flex items-center justify-between text-xs">
                      <div>
                        <p className="font-medium text-[#252525]">{sub.student_name} — {sub.status}</p>
                        <p className="text-[#686761]">{sub.submission_notes || sub.submission_url}</p>
                      </div>
                      <button
                        onClick={() => api.gradeInstituteAssessment(selectedSubs.assessmentId, sub.id, 85, 'Well executed').then(loadAll)}
                        className="px-2.5 py-1 rounded bg-[#252525] text-white"
                      >
                        Grade 85%
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Skill Correction Requests */}
          {correctionRequests.length > 0 && (
            <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
              <h3 className="text-base font-semibold text-[#252525] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Student Skill Correction Requests
              </h3>
              <div className="space-y-2">
                {correctionRequests.map((req) => (
                  <div key={req.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-[#252525]">
                        {req.student_name}: {req.skill_name} ({req.current_level} → {req.requested_level})
                      </p>
                      <p className="text-xs text-[#686761]">{req.reason}</p>
                    </div>
                    {req.status === 'pending' ? (
                      <div className="flex gap-2">
                        <button
                          onClick={() => api.reviewSkillCorrectionRequest(req.id, 'approve', 'Verified by trainer').then(loadAll)}
                          className="px-2.5 py-1 rounded bg-[#252525] text-white text-xs"
                        >
                          Approve
                        </button>
                        <button
                          onClick={() => api.reviewSkillCorrectionRequest(req.id, 'reject', 'Insufficient evidence').then(loadAll)}
                          className="px-2.5 py-1 rounded border border-[#E2E0D9] text-[#252525] text-xs"
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs px-2 py-0.5 rounded bg-[#EEECE6] text-[#252525]">{req.status}</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Issued Certificates */}
          <div className="bg-white border border-[#E2E0D9] rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-[#252525]">Issued Certificates ({certificates.length})</h3>
            <div className="space-y-2">
              {certificates.map((c) => (
                <div key={c.id} className="p-3 rounded-lg bg-[#FAF9F6] border border-[#E2E0D9] flex flex-col md:flex-row md:items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#252525]">{c.certificate_title} — {c.student_name}</p>
                    <p className="text-xs text-[#686761] font-mono">
                      Code: <span className="font-bold text-[#252525]">{c.verification_code}</span> • Status: {c.status}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={`/?cert=${encodeURIComponent(c.verification_code)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1 rounded border border-[#E2E0D9] text-xs text-[#252525] hover:bg-[#EAE8E1]"
                    >
                      Verify Link
                    </a>
                    {c.status === 'active' && (
                      <button
                        onClick={() => api.revokeInstituteCertificate(c.id, 'Revoked by institute admin').then(loadAll)}
                        className="px-2.5 py-1 rounded border border-[#E2E0D9] text-xs text-[#686761] hover:bg-[#EAE8E1]"
                      >
                        Revoke
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Users,
  Compass,
  GraduationCap,
  Trophy,
  Rocket,
  CheckCircle2,
  XCircle,
  Search,
  ShieldCheck,
  BarChart3,
  Layers,
  Plus,
  Edit,
  Trash2,
  ExternalLink,
  Briefcase,
  DollarSign,
  Award,
  AlertCircle,
  Filter,
  Check,
  RotateCcw
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { User, MentorProfile, Career, CareerCategory } from '../types';

export const AdminView: React.FC = () => {
  const { user } = useAuth();
  const { success, warning } = useToast();

  const [activeTab, setActiveTab] = useState<'overview' | 'careers' | 'users' | 'mentors' | 'moderation'>('overview');
  const [analytics, setAnalytics] = useState<any>(null);
  const [usersList, setUsersList] = useState<User[]>([]);
  const [mentorsList, setMentorsList] = useState<MentorProfile[]>([]);
  const [creatorsList, setCreatorsList] = useState<any[]>([]);
  const [ccForm, setCcForm] = useState({ email: '', full_name: '', password: '', display_name: '', expertise: '' });
  const [learningCoursesList, setLearningCoursesList] = useState<any[]>([]);
  const [reportsList, setReportsList] = useState<any[]>([]);
  const [orgsList, setOrgsList] = useState<any[]>([]);
  const [instsList, setInstsList] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(true);

  // Career Management state
  const [careersList, setCareersList] = useState<Career[]>([]);
  const [categoriesList, setCategoriesList] = useState<CareerCategory[]>([]);
  const [careerSearch, setCareerSearch] = useState('');
  const [careerCategoryFilter, setCareerCategoryFilter] = useState('all');
  const [careerSectorFilter, setCareerSectorFilter] = useState('all');

  // Career Modal state (Add / Edit)
  const [isCareerModalOpen, setIsCareerModalOpen] = useState(false);
  const [editingCareerId, setEditingCareerId] = useState<string | null>(null);
  const [careerFormData, setCareerFormData] = useState({
    title: '',
    category_id: '',
    description: '',
    sector: 'Government',
    work_type: 'Technical',
    minimum_education: "Bachelor's Degree",
    demand_level: 'High',
    is_government: true,
    official_website: '',
    starting_salary: '₹6-10 LPA',
    experienced_salary: '₹20-35 LPA',
    average_salary: '₹12-16 LPA',
    responsibilities: '',
    required_skills: '',
    educational_qualifications: '',
    eligibility_qualification: '',
    eligibility_age: '',
    eligibility_relaxations: '',
    eligibility_physical: '',
    advantages: '',
    challenges: '',
    exam_name: '',
    exam_conducting_body: '',
    exam_level: 'National',
    exam_url: '',
  });

  // Category Modal state
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryFormData, setCategoryFormData] = useState({
    name: '',
    description: '',
    icon: 'Briefcase',
  });

  // Delete Confirmation Modal
  const [deleteCareerTarget, setDeleteCareerTarget] = useState<Career | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const loadAdminData = async () => {
    setIsLoading(true);
    try {
      const [analyticsData, uList, mList, cList, catList, crList, lcList, repList, oList, iList] = await Promise.all([
        api.getAdminAnalytics(),
        api.listAdminUsers(undefined, searchQuery || undefined),
        api.listMentors(),
        api.adminListCareers().catch(() => []),
        api.getCategories().catch(() => []),
        api.adminListCreators().catch(() => []),
        api.adminListLearningCourses().catch(() => []),
        api.adminListReports().catch(() => []),
        api.adminListOrganizations().catch(() => []),
        api.adminListInstitutes().catch(() => []),
      ]);
      setAnalytics(analyticsData);
      setUsersList(uList);
      setMentorsList(mList);
      setCareersList(cList);
      setCategoriesList(catList);
      setCreatorsList(crList);
      setLearningCoursesList(lcList);
      setReportsList(repList);
      setOrgsList(oList);
      setInstsList(iList);
    } catch (err: any) {
      console.error('Failed to load admin data', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (user?.role === 'admin') {
      loadAdminData();
    }
  }, [user]);

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      await api.updateUserRole(userId, newRole);
      setUsersList((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: newRole as any } : u))
      );
      success('Role Updated', `User role successfully changed to ${newRole}.`);
    } catch (err: any) {
      warning('Update Failed', err.message);
    }
  };

  const handleVerifyMentor = async (mentorId: string, currentStatus: boolean) => {
    try {
      await api.verifyMentor(mentorId, !currentStatus);
      setMentorsList((prev) =>
        prev.map((m) => (m.id === mentorId ? { ...m, is_verified: !currentStatus } : m))
      );
      success('Mentor Status Updated', `Verification status toggled.`);
    } catch (err: any) {
      warning('Verification Failed', err.message);
    }
  };

  // --- Career CRUD Handlers ---
  const handleOpenAddCareer = () => {
    setEditingCareerId(null);
    setCareerFormData({
      title: '',
      category_id: categoriesList[0]?.id || '',
      description: '',
      sector: 'Government',
      work_type: 'Technical',
      minimum_education: "Bachelor's Degree",
      demand_level: 'High',
      is_government: true,
      official_website: '',
      starting_salary: '₹6-10 LPA',
      experienced_salary: '₹20-35 LPA',
      average_salary: '₹12-16 LPA',
      responsibilities: 'Core strategic planning\nExecution of key responsibilities\nCross-functional coordination',
      required_skills: 'Problem Solving, Analytical Thinking, Leadership, Communication',
      educational_qualifications: "Bachelor's Degree in relevant discipline from a recognized University",
      eligibility_qualification: "Graduation in any discipline",
      eligibility_age: "21-32 years",
      eligibility_relaxations: "OBC: +3 years, SC/ST: +5 years",
      eligibility_physical: "Standard physical and medical fitness",
      advantages: 'Job stability, high societal respect, rewarding growth',
      challenges: 'High competitive cutoff, demanding responsibilities',
      exam_name: '',
      exam_conducting_body: '',
      exam_level: 'National',
      exam_url: '',
    });
    setIsCareerModalOpen(true);
  };

  const handleOpenEditCareer = (career: Career) => {
    setEditingCareerId(career.id);
    const firstExam = career.exams?.[0];
    setCareerFormData({
      title: career.title,
      category_id: career.category_id || categoriesList[0]?.id || '',
      description: career.description,
      sector: career.sector || 'Government',
      work_type: career.work_type || 'Technical',
      minimum_education: career.minimum_education || "Bachelor's Degree",
      demand_level: career.demand_level || 'High',
      is_government: career.is_government !== undefined ? career.is_government : (career.sector === 'Government'),
      official_website: career.official_website || '',
      starting_salary: career.starting_salary || '₹6-10 LPA',
      experienced_salary: career.experienced_salary || '₹20-35 LPA',
      average_salary: career.average_salary || '₹12-16 LPA',
      responsibilities: (career.responsibilities || []).join('\n'),
      required_skills: (career.required_skills || []).join(', '),
      educational_qualifications: (career.educational_qualifications || []).join('\n'),
      eligibility_qualification: career.eligibility_criteria?.min_qualification || '',
      eligibility_age: career.eligibility_criteria?.age_limit || '',
      eligibility_relaxations: career.eligibility_criteria?.relaxations || '',
      eligibility_physical: career.eligibility_criteria?.physical_standards || '',
      advantages: (career.advantages || []).join(', '),
      challenges: (career.challenges || []).join(', '),
      exam_name: firstExam?.exam_name || '',
      exam_conducting_body: firstExam?.conducting_body || '',
      exam_level: firstExam?.exam_level || 'National',
      exam_url: firstExam?.official_url || '',
    });
    setIsCareerModalOpen(true);
  };

  const handleSaveCareer = async () => {
    if (!careerFormData.title.trim()) {
      warning('Missing Title', 'Career title is required.');
      return;
    }

    const payload: any = {
      title: careerFormData.title.trim(),
      category_id: careerFormData.category_id,
      description: careerFormData.description.trim(),
      sector: careerFormData.sector,
      work_type: careerFormData.work_type,
      minimum_education: careerFormData.minimum_education.trim(),
      demand_level: careerFormData.demand_level,
      is_government: careerFormData.sector === 'Government' || careerFormData.sector === 'Both',
      official_website: careerFormData.official_website.trim() || undefined,
      starting_salary: careerFormData.starting_salary.trim(),
      experienced_salary: careerFormData.experienced_salary.trim(),
      average_salary: careerFormData.average_salary.trim(),
      responsibilities: careerFormData.responsibilities
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      required_skills: careerFormData.required_skills
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      educational_qualifications: careerFormData.educational_qualifications
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
      eligibility_criteria: {
        min_qualification: careerFormData.eligibility_qualification.trim() || undefined,
        age_limit: careerFormData.eligibility_age.trim() || undefined,
        relaxations: careerFormData.eligibility_relaxations.trim() || undefined,
        physical_standards: careerFormData.eligibility_physical.trim() || undefined,
      },
      advantages: careerFormData.advantages
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      challenges: careerFormData.challenges
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      exams: careerFormData.exam_name.trim()
        ? [
            {
              exam_name: careerFormData.exam_name.trim(),
              conducting_body: careerFormData.exam_conducting_body.trim() || undefined,
              exam_level: careerFormData.exam_level || 'National',
              official_url: careerFormData.exam_url.trim() || undefined,
            },
          ]
        : [],
    };

    try {
      if (editingCareerId) {
        const updated = await api.adminUpdateCareer(editingCareerId, payload);
        setCareersList((prev) => prev.map((c) => (c.id === editingCareerId ? updated : c)));
        success('Career Updated', `Career profile '${payload.title}' was successfully saved.`);
      } else {
        const created = await api.adminCreateCareer(payload);
        setCareersList((prev) => [created, ...prev]);
        success('Career Created', `New career profile '${payload.title}' has been added.`);
      }
      setIsCareerModalOpen(false);
    } catch (err: any) {
      warning('Save Failed', err.message);
    }
  };

  const handleDeleteCareer = async () => {
    if (!deleteCareerTarget) return;
    setIsDeleting(true);
    try {
      await api.adminDeleteCareer(deleteCareerTarget.id);
      setCareersList((prev) => prev.filter((c) => c.id !== deleteCareerTarget.id));
      success('Career Deleted', `Career '${deleteCareerTarget.title}' has been removed.`);
      setDeleteCareerTarget(null);
    } catch (err: any) {
      warning('Delete Failed', err.message);
    } finally {
      setIsDeleting(false);
    }
  };

  // Filtered Careers
  const filteredCareers = careersList.filter((c) => {
    const matchSearch =
      !careerSearch.trim() ||
      c.title.toLowerCase().includes(careerSearch.toLowerCase()) ||
      c.description.toLowerCase().includes(careerSearch.toLowerCase());
    const matchCategory =
      careerCategoryFilter === 'all' || c.category_id === careerCategoryFilter;
    const matchSector =
      careerSectorFilter === 'all' || c.sector === careerSectorFilter;
    return matchSearch && matchCategory && matchSector;
  });

  if (user?.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto p-8 text-center">
        <Card className="p-8 border-rose-500/40">
          <ShieldAlert className="w-12 h-12 text-[#686761] mx-auto mb-3" />
          <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Access Denied</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            You must have administrator privileges to view this management console.
          </p>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
        <Skeleton variant="rectangular" height={140} />
        <div className="grid grid-cols-4 gap-4">
          <Skeleton variant="rectangular" height={90} />
          <Skeleton variant="rectangular" height={90} />
          <Skeleton variant="rectangular" height={90} />
          <Skeleton variant="rectangular" height={90} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-rose-500/30 text-[#686761] text-xs font-semibold mb-2">
            <ShieldAlert className="w-3.5 h-3.5 text-[#686761]" />
            <span>Administrator Control Center</span>
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-4xl font-extrabold text-[var(--text-primary)] tracking-tight">
            Platform & Career Administration
          </h1>
          <p className="text-xs sm:text-sm text-[var(--text-secondary)] mt-1 max-w-2xl">
            Real-time analytics, user role moderation, mentor verification, and complete management of 60+ dynamic career options and categories.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" onClick={loadAdminData}>
            Refresh Data
          </Button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-dark-border pb-2 overflow-x-auto">
        <button
          onClick={() => setActiveTab('overview')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'overview'
              ? 'bg-[#252525] text-[#FFFFFF] shadow-md'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-dark-surface'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Platform Overview</span>
        </button>

        <button
          onClick={() => setActiveTab('careers')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'careers'
              ? 'bg-[#252525] text-[#FFFFFF] shadow-md'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-dark-surface'
          }`}
        >
          <Compass className="w-4 h-4" />
          <span>Career Database ({careersList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'users'
              ? 'bg-[#252525] text-[#FFFFFF] shadow-md'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-dark-surface'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>User Moderation ({usersList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('mentors')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'mentors'
              ? 'bg-[#252525] text-[#FFFFFF] shadow-md'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-dark-surface'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Mentor Verification ({mentorsList.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('moderation')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'moderation'
              ? 'bg-[#252525] text-[#FFFFFF] shadow-md'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-dark-surface'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Moderation &amp; Verification</span>
        </button>
      </div>

      {/* TAB 1: PLATFORM OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Total Users</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_users || 0}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Active Careers</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_careers || careersList.length}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Certified Courses</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_courses || 0}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#686761] border border-[#E2E0D9]">
                <Trophy className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Hackathons</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_hackathons || 0}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                <Layers className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Academic Streams</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_streams || 7}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#686761] border border-rose-500/30">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Verified Mentors</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_mentors || mentorsList.length}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-[#EEECE6] text-[#252525] border border-[#E2E0D9]">
                <Rocket className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Deployments</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{analytics?.total_deployments || 0}</span>
              </div>
            </Card>

            <Card className="p-4 flex items-center gap-3">
              <div className="p-3 rounded-xl bg-teal-950/60 text-teal-400 border border-teal-500/30">
                <BarChart3 className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[11px] text-[var(--text-secondary)] block">Career Categories</span>
                <span className="text-xl font-bold text-[var(--text-primary)]">{categoriesList.length}</span>
              </div>
            </Card>
          </div>

          {/* Quick Category Summary */}
          <Card className="p-5">
            <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider mb-3">
              Career Categories & Distribution (11 Categories)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {categoriesList.map((cat) => (
                <div key={cat.id} className="p-3 rounded-xl bg-dark-surface border border-dark-border text-xs">
                  <span className="font-bold text-[var(--text-primary)] block truncate">{cat.name}</span>
                  <span className="text-[11px] text-[#252525]">
                    {cat.career_count || careersList.filter((c) => c.category_id === cat.id).length} Careers
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: CAREER DATABASE MANAGEMENT */}
      {activeTab === 'careers' && (
        <div className="flex flex-col gap-6">
          <Card className="p-5">
            {/* Top Bar: Search, Filters, Add Button */}
            <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 pb-4 border-b border-dark-border">
              <div className="flex flex-1 items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[var(--text-secondary)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={careerSearch}
                    onChange={(e) => setCareerSearch(e.target.value)}
                    placeholder="Search careers by title, description..."
                    className="w-full bg-dark-surface border border-dark-border rounded-xl pl-9 pr-4 py-2 text-xs text-[var(--text-primary)] placeholder-slate-500 focus:outline-none focus:border-brand-500"
                  />
                </div>

                <select
                  value={careerCategoryFilter}
                  onChange={(e) => setCareerCategoryFilter(e.target.value)}
                  className="bg-dark-surface border border-dark-border rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="all">All Categories</option>
                  {categoriesList.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                <select
                  value={careerSectorFilter}
                  onChange={(e) => setCareerSectorFilter(e.target.value)}
                  className="bg-dark-surface border border-dark-border rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="all">All Sectors</option>
                  <option value="Government">Government</option>
                  <option value="Private">Private</option>
                  <option value="Both">Both</option>
                </select>
              </div>

              <Button variant="primary" size="sm" onClick={handleOpenAddCareer} icon={<Plus className="w-4 h-4" />}>
                Add New Career
              </Button>
            </div>

            {/* Careers Table */}
            <div className="overflow-x-auto mt-4">
              <table className="w-full text-xs text-left text-[var(--text-secondary)]">
                <thead>
                  <tr className="border-b border-dark-border text-[var(--text-secondary)] uppercase text-[10px] tracking-wider">
                    <th className="pb-3 font-semibold">Career Title</th>
                    <th className="pb-3 font-semibold">Category</th>
                    <th className="pb-3 font-semibold">Sector</th>
                    <th className="pb-3 font-semibold">Work Type</th>
                    <th className="pb-3 font-semibold">Starting Salary</th>
                    <th className="pb-3 font-semibold">Experienced Salary</th>
                    <th className="pb-3 font-semibold">Demand</th>
                    <th className="pb-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-border">
                  {filteredCareers.map((c) => (
                    <tr key={c.id} className="hover:bg-dark-surface/50">
                      <td className="py-3 font-bold text-[var(--text-primary)]">
                        <div className="flex items-center gap-1.5">
                          <span>{c.title}</span>
                          {c.official_website && (
                            <a
                              href={c.official_website}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[#252525] hover:text-[#252525]"
                              title="Official Website"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </td>
                      <td className="py-3 text-[#252525]">{c.category_name || 'General'}</td>
                      <td className="py-3">
                        <Badge
                          variant={c.sector === 'Government' ? 'amber' : c.sector === 'Both' ? 'cyan' : 'slate'}
                          className="text-[10px]"
                        >
                          {c.sector}
                        </Badge>
                      </td>
                      <td className="py-3 text-[var(--text-secondary)]">{c.work_type || 'General'}</td>
                      <td className="py-3 text-[#252525] font-semibold">{c.starting_salary || '₹5-8 LPA'}</td>
                      <td className="py-3 text-[#252525] font-semibold">{c.experienced_salary || '₹20-35 LPA'}</td>
                      <td className="py-3">
                        <span className="font-semibold text-[var(--text-primary)]">{c.demand_level}</span>
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleOpenEditCareer(c)}
                            className="p-1.5 rounded-lg bg-dark-surface border border-dark-border text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-brand-500"
                            title="Edit Career"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setDeleteCareerTarget(c)}
                            className="p-1.5 rounded-lg bg-dark-surface border border-dark-border text-[#686761] hover:text-[#686761] hover:border-rose-500"
                            title="Delete Career"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="pt-4 text-xs text-[var(--text-secondary)] border-t border-dark-border mt-3 flex justify-between items-center">
              <span>Showing {filteredCareers.length} of {careersList.length} Careers</span>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: USER MODERATION */}
      {activeTab === 'users' && (
        <Card className="p-5">
          <div className="flex items-center justify-between pb-4 border-b border-dark-border mb-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider">User Account Moderation</h3>
              <span className="text-xs text-[var(--text-secondary)]">View registered students, update permissions and assign roles.</span>
            </div>
            <span className="text-xs font-semibold text-[var(--text-secondary)]">{usersList.length} Accounts Listed</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left text-[var(--text-secondary)]">
              <thead>
                <tr className="border-b border-dark-border text-[var(--text-secondary)] uppercase text-[10px] tracking-wider">
                  <th className="pb-3 font-semibold">User</th>
                  <th className="pb-3 font-semibold">Email</th>
                  <th className="pb-3 font-semibold">Education</th>
                  <th className="pb-3 font-semibold">Verified</th>
                  <th className="pb-3 font-semibold">Role</th>
                  <th className="pb-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-dark-border">
                {usersList.map((u) => (
                  <tr key={u.id} className="hover:bg-dark-surface/50">
                    <td className="py-3 font-bold text-[var(--text-primary)]">{u.profile?.full_name || 'Student'}</td>
                    <td className="py-3 text-[var(--text-secondary)] font-mono text-[11px]">{u.email}</td>
                    <td className="py-3 text-[var(--text-secondary)]">{u.education?.current_education || 'N/A'}</td>
                    <td className="py-3">
                      {u.is_verified ? (
                        <span className="text-[#252525] font-semibold flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-[#686761] font-semibold flex items-center gap-1">
                          <XCircle className="w-3.5 h-3.5" /> Pending OTP
                        </span>
                      )}
                    </td>
                    <td className="py-3">
                      <Badge variant={u.role === 'admin' ? 'rose' : u.role === 'mentor' ? 'emerald' : 'purple'}>
                        {u.role.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="bg-dark-surface border border-dark-border rounded-lg px-2 py-1 text-[11px] text-[var(--text-primary)] outline-none"
                      >
                        <option value="student">Student</option>
                        <option value="mentor">Mentor</option>
                        <option value="admin">Admin</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 4: MENTOR VERIFICATION */}
      {activeTab === 'mentors' && (
        <Card className="p-5">
          <h3 className="text-sm font-bold text-[var(--text-primary)] uppercase tracking-wider mb-4">
            Mentor Verification Management ({mentorsList.length})
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {mentorsList.map((m) => (
              <div key={m.id} className="p-4 rounded-xl bg-dark-surface border border-dark-border flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-[var(--text-primary)]">{m.full_name}</div>
                  <div className="text-[var(--text-secondary)]">{m.headline}</div>
                </div>
                <Button
                  variant={m.is_verified ? 'secondary' : 'primary'}
                  size="sm"
                  onClick={() => handleVerifyMentor(m.id, !m.is_verified)}
                >
                  {m.is_verified ? 'Revoke' : 'Verify'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB 5: CREATORS, COURSES, ORGS, INSTITUTES & REPORTS MODERATION */}
      {activeTab === 'moderation' && (
        <div className="space-y-6">
          <Card className="p-5 space-y-4">
            <h3 className="text-sm font-bold text-[#252525] uppercase tracking-wider">
              Content Creators ({creatorsList.length})
            </h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.adminCreateOrAssignCreator({
                    email: ccForm.email,
                    full_name: ccForm.full_name || ccForm.display_name,
                    password: ccForm.password || undefined,
                    display_name: ccForm.display_name,
                    expertise: ccForm.expertise.split(',').map((s) => s.trim()).filter(Boolean),
                  });
                  success('Content Creator Saved', 'Standalone CC account created or role assigned.');
                  setCcForm({ email: '', full_name: '', password: '', display_name: '', expertise: '' });
                  loadAdminData();
                } catch (err: any) {
                  warning('Failed', err.message);
                }
              }}
              className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] space-y-2.5"
            >
              <div className="text-xs font-semibold text-[#252525]">
                Create Standalone CC Account or Assign CC Role to Existing User
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                <input
                  required
                  type="email"
                  placeholder="Email *"
                  value={ccForm.email}
                  onChange={(e) => setCcForm({ ...ccForm, email: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                />
                <input
                  required
                  placeholder="Creator Display Name *"
                  value={ccForm.display_name}
                  onChange={(e) => setCcForm({ ...ccForm, display_name: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                />
                <input
                  placeholder="Password (required if new user)"
                  type="password"
                  value={ccForm.password}
                  onChange={(e) => setCcForm({ ...ccForm, password: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                />
                <input
                  placeholder="Full Name (optional)"
                  value={ccForm.full_name}
                  onChange={(e) => setCcForm({ ...ccForm, full_name: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                />
                <input
                  placeholder="Expertise (comma-separated)"
                  value={ccForm.expertise}
                  onChange={(e) => setCcForm({ ...ccForm, expertise: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] bg-white text-xs text-[#252525]"
                />
                <Button type="submit" variant="primary" size="sm">
                  Create / Assign CC
                </Button>
              </div>
            </form>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {creatorsList.map((c) => (
                <div key={c.id} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#252525]">{c.display_name}</div>
                    <div className="text-[#686761]">Status: {c.verification_status} • Quality: {c.quality_score}</div>
                  </div>
                  <Button
                    variant={c.is_verified ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={async () => {
                      await api.adminVerifyCreator(c.id, !c.is_verified);
                      success('Creator Updated', '');
                      loadAdminData();
                    }}
                  >
                    {c.is_verified ? 'Revoke' : 'Verify'}
                  </Button>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#252525] uppercase tracking-wider">
              Interactive Learning Courses ({learningCoursesList.length})
            </h3>
            <div className="space-y-2.5">
              {learningCoursesList.map((lc) => (
                <div key={lc.id} className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-[#252525]">{lc.title}</div>
                    <div className="text-[#686761]">By {lc.creator_name} • {lc.moderation_status}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={async () => {
                        await api.adminModerateLearningCourse(lc.id, 'approved');
                        success('Course Approved', '');
                        loadAdminData();
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={async () => {
                        await api.adminModerateLearningCourse(lc.id, 'rejected');
                        success('Course Rejected', '');
                        loadAdminData();
                      }}
                    >
                      Reject
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#252525] uppercase tracking-wider">
                Organizations ({orgsList.length})
              </h3>
              {orgsList.map((o) => (
                <div key={o.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#252525]">{o.company_name}</div>
                    <div className="text-[#686761]">{o.verification_status}</div>
                  </div>
                  <Button
                    variant={o.is_verified ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={async () => {
                      await api.adminVerifyOrganization(o.id, !o.is_verified);
                      success('Organization Updated', '');
                      loadAdminData();
                    }}
                  >
                    {o.is_verified ? 'Revoke' : 'Verify'}
                  </Button>
                </div>
              ))}
            </Card>

            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#252525] uppercase tracking-wider">
                Institutes ({instsList.length})
              </h3>
              {instsList.map((inst) => (
                <div key={inst.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#252525]">{inst.institute_name}</div>
                    <div className="text-[#686761]">{inst.verification_status}</div>
                  </div>
                  <Button
                    variant={inst.is_verified ? 'secondary' : 'primary'}
                    size="sm"
                    onClick={async () => {
                      await api.adminVerifyInstitute(inst.id, !inst.is_verified);
                      success('Institute Updated', '');
                      loadAdminData();
                    }}
                  >
                    {inst.is_verified ? 'Revoke' : 'Verify'}
                  </Button>
                </div>
              ))}
            </Card>
          </div>

          {reportsList.length > 0 && (
            <Card className="p-5 space-y-3">
              <h3 className="text-sm font-bold text-[#252525] uppercase tracking-wider">
                Content Reports ({reportsList.length})
              </h3>
              {reportsList.map((rep) => (
                <div key={rep.id} className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-semibold text-[#252525]">{rep.target_type}: {rep.reason}</div>
                    <div className="text-[#686761]">Status: {rep.status}</div>
                  </div>
                  {rep.status === 'open' && (
                    <div className="flex gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={async () => {
                          await api.adminResolveReport(rep.id, 'resolved');
                          success('Report Resolved', '');
                          loadAdminData();
                        }}
                      >
                        Resolve
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={async () => {
                          await api.adminResolveReport(rep.id, 'dismissed');
                          success('Report Dismissed', '');
                          loadAdminData();
                        }}
                      >
                        Dismiss
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </Card>
          )}
        </div>
      )}

      {/* ADD / EDIT CAREER MODAL */}
      {isCareerModalOpen && (
        <Modal
          isOpen={isCareerModalOpen}
          onClose={() => setIsCareerModalOpen(false)}
          title={editingCareerId ? 'Edit Career Profile' : 'Add New Career Profile'}
          description="Configure verified salary figures, educational standards, examination requirements, and recruitment links."
          maxWidth="2xl"
        >
          <div className="flex flex-col gap-4 max-h-[75vh] overflow-y-auto pr-2 text-xs">
            {/* Title & Category */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Career Title *</label>
                <input
                  type="text"
                  value={careerFormData.title}
                  onChange={(e) => setCareerFormData({ ...careerFormData, title: e.target.value })}
                  placeholder="e.g., Robotics Engineer"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Category *</label>
                <select
                  value={careerFormData.category_id}
                  onChange={(e) => setCareerFormData({ ...careerFormData, category_id: e.target.value })}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
                >
                  {categoriesList.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Description */}
            <div>
              <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Short Description *</label>
              <textarea
                rows={3}
                value={careerFormData.description}
                onChange={(e) => setCareerFormData({ ...careerFormData, description: e.target.value })}
                placeholder="Comprehensive overview of role, duties, and importance..."
                className="w-full bg-dark-surface border border-dark-border rounded-lg p-3 text-xs text-[var(--text-primary)] outline-none focus:border-brand-500"
              />
            </div>

            {/* Sector, Work Type, Demand, Min Education */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Sector</label>
                <select
                  value={careerFormData.sector}
                  onChange={(e) => setCareerFormData({ ...careerFormData, sector: e.target.value })}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="Government">Government</option>
                  <option value="Private">Private</option>
                  <option value="Both">Both</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Work Type</label>
                <select
                  value={careerFormData.work_type}
                  onChange={(e) => setCareerFormData({ ...careerFormData, work_type: e.target.value })}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="Technical">Technical</option>
                  <option value="Non-Technical">Non-Technical</option>
                  <option value="Hybrid">Hybrid</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Demand Level</label>
                <select
                  value={careerFormData.demand_level}
                  onChange={(e) => setCareerFormData({ ...careerFormData, demand_level: e.target.value })}
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                >
                  <option value="Very High">Very High</option>
                  <option value="High">High</option>
                  <option value="Steady">Steady</option>
                  <option value="Moderate">Moderate</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Min. Education</label>
                <input
                  type="text"
                  value={careerFormData.minimum_education}
                  onChange={(e) => setCareerFormData({ ...careerFormData, minimum_education: e.target.value })}
                  placeholder="e.g. Bachelor's Degree"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>

            {/* Salaries & Official Website */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Starting Salary (India)</label>
                <input
                  type="text"
                  value={careerFormData.starting_salary}
                  onChange={(e) => setCareerFormData({ ...careerFormData, starting_salary: e.target.value })}
                  placeholder="e.g., ₹6-10 LPA"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Experienced Salary</label>
                <input
                  type="text"
                  value={careerFormData.experienced_salary}
                  onChange={(e) => setCareerFormData({ ...careerFormData, experienced_salary: e.target.value })}
                  placeholder="e.g., ₹20-35 LPA"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Official Website</label>
                <input
                  type="text"
                  value={careerFormData.official_website}
                  onChange={(e) => setCareerFormData({ ...careerFormData, official_website: e.target.value })}
                  placeholder="https://..."
                  className="w-full bg-dark-surface border border-dark-border rounded-lg px-3 py-2 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>

            {/* Responsibilities */}
            <div>
              <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Main Responsibilities (one per line)</label>
              <textarea
                rows={3}
                value={careerFormData.responsibilities}
                onChange={(e) => setCareerFormData({ ...careerFormData, responsibilities: e.target.value })}
                placeholder="Core responsibility 1&#10;Core responsibility 2"
                className="w-full bg-dark-surface border border-dark-border rounded-lg p-2.5 text-xs text-[var(--text-primary)] outline-none"
              />
            </div>

            {/* Required Skills & Qualifications */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Required Skills (comma-separated)</label>
                <textarea
                  rows={2}
                  value={careerFormData.required_skills}
                  onChange={(e) => setCareerFormData({ ...careerFormData, required_skills: e.target.value })}
                  placeholder="Python, Cloud Architecture, Leadership"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg p-2.5 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-[var(--text-secondary)] block mb-1">Degrees/Qualifications (one per line)</label>
                <textarea
                  rows={2}
                  value={careerFormData.educational_qualifications}
                  onChange={(e) => setCareerFormData({ ...careerFormData, educational_qualifications: e.target.value })}
                  placeholder="B.E./B.Tech in Computer Science&#10;M.Tech/MS"
                  className="w-full bg-dark-surface border border-dark-border rounded-lg p-2.5 text-xs text-[var(--text-primary)] outline-none"
                />
              </div>
            </div>

            {/* Eligibility Details */}
            <div className="p-3.5 rounded-xl bg-dark-surface border border-dark-border flex flex-col gap-2.5">
              <span className="font-bold text-[#252525] uppercase tracking-wider text-[11px]">
                Recruitment & Eligibility Standards
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Min. Degree Requirement</label>
                  <input
                    type="text"
                    value={careerFormData.eligibility_qualification}
                    onChange={(e) => setCareerFormData({ ...careerFormData, eligibility_qualification: e.target.value })}
                    placeholder="Graduation in any discipline"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Age Limits</label>
                  <input
                    type="text"
                    value={careerFormData.eligibility_age}
                    onChange={(e) => setCareerFormData({ ...careerFormData, eligibility_age: e.target.value })}
                    placeholder="21-32 years"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Category Relaxations</label>
                  <input
                    type="text"
                    value={careerFormData.eligibility_relaxations}
                    onChange={(e) => setCareerFormData({ ...careerFormData, eligibility_relaxations: e.target.value })}
                    placeholder="OBC: +3 yrs, SC/ST: +5 yrs"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Physical / Medical Standards</label>
                  <input
                    type="text"
                    value={careerFormData.eligibility_physical}
                    onChange={(e) => setCareerFormData({ ...careerFormData, eligibility_physical: e.target.value })}
                    placeholder="Height: 165 cm, 6/6 vision"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* Primary Entrance Exam */}
            <div className="p-3.5 rounded-xl bg-dark-surface border border-dark-border flex flex-col gap-2.5">
              <span className="font-bold text-[#252525] uppercase tracking-wider text-[11px]">
                Primary Entrance Examination
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Exam Name</label>
                  <input
                    type="text"
                    value={careerFormData.exam_name}
                    onChange={(e) => setCareerFormData({ ...careerFormData, exam_name: e.target.value })}
                    placeholder="e.g. UPSC CSE / GATE / NEET-UG"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Conducting Body</label>
                  <input
                    type="text"
                    value={careerFormData.exam_conducting_body}
                    onChange={(e) => setCareerFormData({ ...careerFormData, exam_conducting_body: e.target.value })}
                    placeholder="e.g. UPSC / NTA"
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="text-[10px] text-[var(--text-secondary)] block mb-0.5">Exam Portal URL</label>
                  <input
                    type="text"
                    value={careerFormData.exam_url}
                    onChange={(e) => setCareerFormData({ ...careerFormData, exam_url: e.target.value })}
                    placeholder="https://..."
                    className="w-full bg-dark-card border border-dark-border rounded-lg px-2.5 py-1.5 text-xs text-[var(--text-primary)]"
                  />
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-2 pt-3 border-t border-dark-border">
              <Button variant="ghost" size="sm" onClick={() => setIsCareerModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" onClick={handleSaveCareer} icon={<Check className="w-4 h-4" />}>
                {editingCareerId ? 'Save Changes' : 'Create Career'}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* DELETE CAREER CONFIRMATION MODAL */}
      {deleteCareerTarget && (
        <Modal
          isOpen={!!deleteCareerTarget}
          onClose={() => setDeleteCareerTarget(null)}
          title="Confirm Career Deletion"
          description={`Are you sure you want to permanently delete '${deleteCareerTarget.title}' from the database? This action cannot be undone.`}
          maxWidth="md"
        >
          <div className="flex items-center justify-end gap-2 pt-4">
            <Button variant="secondary" size="sm" onClick={() => setDeleteCareerTarget(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              isLoading={isDeleting}
              onClick={handleDeleteCareer}
              className="bg-rose-600 hover:bg-rose-500 text-[var(--text-primary)]"
            >
              Delete Career
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
};

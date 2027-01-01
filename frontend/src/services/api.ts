const API_BASE = '/api/v1';

interface CacheEntry<T> {
  data: T;
  expiry: number;
}

class ApiClient {
  private token: string | null = null;
  private cache = new Map<string, CacheEntry<any>>();

  constructor() {
    this.token = localStorage.getItem('skillgen_token');
  }

  setToken(token: string | null) {
    this.token = token;
    this.cache.clear();
    if (token) {
      localStorage.setItem('skillgen_token', token);
    } else {
      localStorage.removeItem('skillgen_token');
    }
  }

  getToken(): string | null {
    return this.token;
  }

  clearCache(prefix?: string) {
    if (!prefix) {
      this.cache.clear();
    } else {
      for (const k of this.cache.keys()) {
        if (k.startsWith(prefix)) {
          this.cache.delete(k);
        }
      }
    }
  }

  private extractErrorMessage(data: any, status: number): string {
    if (status === 401) {
      return 'Your session has expired. Please log in again.';
    }
    const raw = data?.detail ?? data?.message;
    if (typeof raw === 'string' && raw.trim()) {
      return raw;
    }
    if (Array.isArray(raw)) {
      const msgs = raw
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const loc = Array.isArray(item.loc) ? item.loc.slice(-1)[0] : '';
            const msg = item.msg || item.message || 'Invalid input';
            return loc ? `${loc}: ${msg}` : msg;
          }
          return String(item);
        })
        .filter(Boolean);
      if (msgs.length > 0) return msgs.join('; ');
    }
    if (raw && typeof raw === 'object') {
      return raw.message || raw.msg || raw.error || `Request failed with status ${status}`;
    }
    if (status >= 500) {
      return 'Server error. Please try again later.';
    }
    return `Unable to complete request (status ${status}).`;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}, ttlSeconds: number = 0): Promise<T> {
    const isGet = !options.method || options.method.toUpperCase() === 'GET';
    const cacheKey = `${endpoint}`;

    // Return cached response if valid for GET requests
    if (isGet && ttlSeconds > 0) {
      const cached = this.cache.get(cacheKey);
      if (cached && Date.now() < cached.expiry) {
        return cached.data;
      }
    }

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.token) {
      headers['Authorization'] = `Bearer ${this.token}`;
    }

    // Resilience: Retry transient errors up to 2 times with exponential backoff
    let attempts = 0;
    const maxAttempts = 2;

    while (attempts <= maxAttempts) {
      try {
        const response = await fetch(`${API_BASE}${endpoint}`, {
          ...options,
          headers,
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {
          // If 502/503/504 or 429, retry
          if (attempts < maxAttempts && [429, 502, 503, 504].includes(response.status)) {
            attempts++;
            await new Promise((r) => setTimeout(r, attempts * 500));
            continue;
          }
          const errorMsg = this.extractErrorMessage(data, response.status);
          throw new Error(errorMsg);
        }

        // Cache successful GET requests
        if (isGet && ttlSeconds > 0) {
          this.cache.set(cacheKey, { data: data as T, expiry: Date.now() + ttlSeconds * 1000 });
        } else if (!isGet) {
          // Do not invalidate cache on read-only calculation POSTs
          const nonMutatingEndpoints = [
            '/subjects/match-careers',
            '/careers/assessment/submit',
            '/careers/compare',
          ];
          if (!nonMutatingEndpoints.some((ep) => endpoint.startsWith(ep))) {
            this.cache.clear();
          }
        }

        return data as T;
      } catch (err: any) {
        if (err instanceof TypeError || err?.name === 'TypeError') {
          if (attempts < maxAttempts) {
            attempts++;
            await new Promise((r) => setTimeout(r, attempts * 500));
            continue;
          }
          throw new Error('Unable to send request. Server may be unavailable.');
        }
        if (attempts < maxAttempts && !err.message?.includes('status 40') && !err.message?.includes('expired') && !err.message?.includes('join this community')) {
          attempts++;
          await new Promise((r) => setTimeout(r, attempts * 500));
          continue;
        }
        throw err;
      }
    }

    throw new Error('Network error. Please try again.');
  }

  // --- Auth ---
  signUp(payload: any) {
    return this.request<any>('/auth/sign-up', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  verifyOtp(email: string, otp: string) {
    return this.request<any>('/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email, otp }),
    });
  }

  resendOtp(email: string) {
    return this.request<any>('/auth/resend-otp', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  signIn(email: string, password: string) {
    return this.request<any>('/auth/sign-in', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  signOut() {
    if (!this.token) return Promise.resolve({ status: 'success' });
    return this.request<any>('/auth/sign-out', {
      method: 'POST',
      keepalive: true,
    });
  }

  forgotPassword(email: string) {
    return this.request<any>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  resetPassword(email: string, otp: string, new_password: string) {
    return this.request<any>('/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, otp, new_password }),
    });
  }

  getMe() {
    return this.request<any>('/auth/me');
  }

  // --- Onboarding ---
  selectPrimaryPurpose(primary_purpose: string) {
    return this.request<any>('/onboarding/select-purpose', {
      method: 'POST',
      body: JSON.stringify({ primary_purpose }),
    });
  }

  completeOnboarding() {
    return this.request<any>('/onboarding/complete', {
      method: 'POST',
    });
  }

  // --- Careers ---
  getCategories() {
    return this.request<any[]>('/careers/categories', {}, 60);
  }

  listCareers(params: {
    search?: string;
    category_id?: string;
    sector?: string;
    work_type?: string;
    education_level?: string;
    sort_by?: string;
  } = {}) {
    const query = new URLSearchParams();
    if (params.search) query.append('search', params.search);
    if (params.category_id) query.append('category_id', params.category_id);
    if (params.sector) query.append('sector', params.sector);
    if (params.work_type) query.append('work_type', params.work_type);
    if (params.education_level) query.append('education_level', params.education_level);
    if (params.sort_by) query.append('sort_by', params.sort_by);
    return this.request<any[]>(`/careers/list?${query.toString()}`, {}, 30);
  }

  getCareer(careerId: string) {
    return this.request<any>(`/careers/${careerId}`, {}, 60);
  }

  getAssessmentQuestions() {
    return this.request<any[]>('/careers/questions/assessment', {}, 300);
  }

  getScoringWeights() {
    return this.request<any>('/careers/scoring-weights', {}, 120);
  }

  getGuidanceQuizzes(track?: string) {
    const q = track ? `?track=${encodeURIComponent(track)}` : '';
    return this.request<any>(`/careers/guidance-quizzes${q}`);
  }

  submitGuidanceQuiz(payload: {
    student_group: 'after_10th' | 'after_12th' | 'engineering';
    track: string;
    answers: Record<string, number>;
    time_taken_seconds: number;
  }) {
    return this.request<any>('/careers/guidance-quizzes/submit', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  submitAssessment(
    responsesOrPayload: Record<string, any>,
    options: {
      student_group?: 'after_10th' | 'after_12th' | 'engineering' | null;
      stream_or_branch?: string | null;
      year_of_study?: string | null;
      aptitude_score?: number | null;
      skill_track?: string | null;
      skill_quiz_score?: number | null;
      skill_level?: 'Beginner' | 'Intermediate' | null;
    } = {}
  ) {
    const body =
      responsesOrPayload && typeof responsesOrPayload.responses === 'object' && Object.keys(options).length === 0
        ? responsesOrPayload
        : { responses: responsesOrPayload, ...options };
    return this.request<any>('/careers/assessment/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  getCareerAssessmentHistory() {
    if (!this.token) return Promise.resolve({ assessments: [], quiz_attempts: [] });
    return this.request<any>('/careers/history/me');
  }

  getMyCareerRecommendations() {
    if (!this.token) return Promise.resolve([]);
    return this.request<any[]>('/careers/recommendations/me', {}, 60);
  }

  getMySavedCareers() {
    if (!this.token) return Promise.resolve([]);
    return this.request<any[]>('/careers/saved/list', {}, 60);
  }

  compareCareers(careerIds: string[]) {
    return this.request<any[]>('/careers/compare', {
      method: 'POST',
      body: JSON.stringify({ career_ids: careerIds }),
    });
  }

  toggleSaveCareer(careerId: string) {
    return this.request<any>(`/careers/save/${careerId}`, {
      method: 'POST',
    });
  }

  // --- Subjects ---
  getStreams() {
    return this.request<any[]>('/subjects/streams', {}, 120);
  }

  matchCareersBySubjects(streamId: string, ratings: Array<{ subject_id: string; interest_rating: number }>) {
    return this.request<any[]>('/subjects/match-careers', {
      method: 'POST',
      body: JSON.stringify({ stream_id: streamId, ratings }),
    });
  }

  // --- Courses ---
  getCourseProviders() {
    return this.request<any[]>('/courses/providers');
  }

  listCourses(params: Record<string, any> = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') query.append(k, String(v));
    });
    return this.request<any[]>(`/courses/list?${query.toString()}`);
  }

  toggleSaveCourse(courseId: string) {
    return this.request<any>('/courses/save', {
      method: 'POST',
      body: JSON.stringify({ course_id: courseId }),
    });
  }

  updateCourseStatus(courseId: string, status: 'saved' | 'started' | 'completed') {
    return this.request<any>('/courses/status', {
      method: 'POST',
      body: JSON.stringify({ course_id: courseId, status }),
    });
  }

  getSavedCourses() {
    if (!this.token) return Promise.resolve([]);
    return this.request<any[]>('/courses/saved', {}, 60);
  }

  getRecommendedCourses() {
    return this.request<any[]>('/courses/recommendations');
  }

  // --- Communities & Chat ---
  listCommunities(category?: string) {
    const q = category ? `?category=${encodeURIComponent(category)}` : '';
    return this.request<any[]>(`/communities/list${q}`);
  }

  toggleJoinCommunity(communityId: string) {
    return this.request<any>(`/communities/${communityId}/join`, {
      method: 'POST',
    });
  }

  getChannelMessages(channelId: string) {
    return this.request<any[]>(`/communities/channels/${channelId}/messages`);
  }

  sendMessage(channelId: string, payload: { message_text: string; code_snippet?: string; code_language?: string; parent_id?: string }) {
    return this.request<any>(`/communities/channels/${channelId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ ...payload, channel_id: channelId }),
    });
  }

  reactToMessage(messageId: string, reactionEmoji: string) {
    return this.request<any>('/communities/messages/react', {
      method: 'POST',
      body: JSON.stringify({ message_id: messageId, reaction_emoji: reactionEmoji }),
    });
  }

  listForumPosts(communityId: string) {
    return this.request<any[]>(`/communities/${communityId}/posts`);
  }

  createForumPost(payload: { community_id: string; title: string; content: string; category?: string; tags?: string[] }) {
    return this.request<any>('/communities/posts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getForumPost(postId: string) {
    return this.request<any>(`/communities/posts/${postId}`);
  }

  addForumComment(postId: string, content: string) {
    return this.request<any>(`/communities/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content }),
    });
  }

  upvotePost(postId: string) {
    return this.request<any>(`/communities/posts/${postId}/upvote`, {
      method: 'POST',
    });
  }

  markBestAnswer(commentId: string) {
    return this.request<any>(`/communities/comments/${commentId}/best-answer`, {
      method: 'POST',
    });
  }

  listMentors() {
    return this.request<any[]>('/communities/mentors');
  }

  requestMentorship(mentorId: string, topic: string, message: string) {
    return this.request<any>('/communities/mentors/request', {
      method: 'POST',
      body: JSON.stringify({ mentor_id: mentorId, topic, message }),
    });
  }

  getMyMentorshipRequests() {
    return this.request<any[]>('/communities/mentorship/my-requests');
  }

  // --- Hackathons ---
  listHackathons(params: Record<string, any> = {}) {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) query.append(k, String(v));
    });
    return this.request<any[]>(`/hackathons/list?${query.toString()}`);
  }

  getHackathon(id: string) {
    return this.request<any>(`/hackathons/${id}`);
  }

  createHackathonTeam(payload: { hackathon_id: string; team_name: string; description: string; roles_needed: string[]; contact_info: string }) {
    return this.request<any>('/hackathons/teams', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Deployments ---
  getGithubStatus() {
    return this.request<any>('/deployments/status');
  }

  connectGithub(personal_access_token?: string, code?: string) {
    return this.request<any>('/deployments/github/connect', {
      method: 'POST',
      body: JSON.stringify({ personal_access_token, code }),
    });
  }

  disconnectGithub() {
    return this.request<any>('/deployments/github/disconnect', {
      method: 'POST',
    });
  }

  listGithubRepos() {
    return this.request<any[]>('/deployments/github/repos');
  }

  connectHostingProvider(payload: { provider: string; access_token: string; team_id?: string }) {
    return this.request<any>('/deployments/providers/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  disconnectHostingProvider(provider: string = 'Vercel') {
    return this.request<any>(`/deployments/providers/disconnect?provider=${encodeURIComponent(provider)}`, {
      method: 'POST',
    });
  }

  deployProject(payload: { project_id?: string; project_name: string; repository_name: string; branch?: string; framework?: string; provider?: string; build_settings?: any }) {
    return this.request<any>('/deployments/deploy', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  deployFiles(payload: { project_id?: string; project_name: string; framework?: string; provider?: string; build_settings?: any; files: Array<{ file: string; data: string; encoding: string }> }) {
    return this.request<any>('/deployments/deploy-files', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  syncDeployment(deploymentId: string) {
    return this.request<any>(`/deployments/${deploymentId}/sync`);
  }

  redeployDeployment(deploymentId: string) {
    return this.request<any>(`/deployments/${deploymentId}/redeploy`, {
      method: 'POST',
    });
  }

  deleteDeployment(deploymentId: string) {
    return this.request<any>(`/deployments/${deploymentId}`, {
      method: 'DELETE',
    });
  }

  listDeployments() {
    return this.request<any[]>('/deployments/list');
  }

  // --- Dashboard ---
  getDashboardOverview() {
    if (!this.token) return Promise.resolve(null);
    return this.request<any>('/dashboard/overview', {}, 30);
  }

  // --- Admin ---
  getAdminAnalytics() {
    return this.request<any>('/admin/analytics');
  }

  listAdminUsers(role?: string, search?: string) {
    const q = new URLSearchParams();
    if (role) q.append('role', role);
    if (search) q.append('search', search);
    return this.request<any[]>(`/admin/users?${q.toString()}`);
  }

  updateUserRole(userId: string, role: string) {
    return this.request<any>(`/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role }),
    });
  }

  verifyMentor(mentorId: string, isVerified: boolean) {
    return this.request<any>(`/admin/mentors/${mentorId}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ is_verified: isVerified }),
    });
  }

  // --- Admin Careers, Questions, Courses & Weights ---
  adminListQuestions() {
    return this.request<any[]>('/admin/questions');
  }

  adminCreateQuestion(payload: any) {
    return this.request<any>('/admin/questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminUpdateQuestion(id: string, payload: any) {
    return this.request<any>(`/admin/questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminDeleteQuestion(id: string) {
    return this.request<any>(`/admin/questions/${id}`, {
      method: 'DELETE',
    });
  }

  adminListGuidanceQuestions(track?: string) {
    const q = track ? `?track=${encodeURIComponent(track)}` : '';
    return this.request<any[]>(`/admin/guidance-questions${q}`);
  }

  adminCreateGuidanceQuestion(payload: any) {
    return this.request<any>('/admin/guidance-questions', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminUpdateGuidanceQuestion(id: string, payload: any) {
    return this.request<any>(`/admin/guidance-questions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminDeleteGuidanceQuestion(id: string) {
    return this.request<any>(`/admin/guidance-questions/${id}`, {
      method: 'DELETE',
    });
  }

  adminListCourses() {
    return this.request<any[]>('/admin/courses');
  }

  adminCreateCourse(payload: any) {
    return this.request<any>('/admin/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminUpdateCourse(id: string, payload: any) {
    return this.request<any>(`/admin/courses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminDeleteCourse(id: string) {
    return this.request<any>(`/admin/courses/${id}`, {
      method: 'DELETE',
    });
  }

  adminListWeights() {
    return this.request<any[]>('/admin/weights');
  }

  adminUpdateWeights(
    groupKey: 'school' | 'engineering' | 'default',
    payload: { riasec_weight: number; aptitude_weight: number; skill_weight: number }
  ) {
    return this.request<any>(`/admin/weights/${groupKey}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminListCareers(params: { search?: string; category_id?: string; sector?: string } = {}) {
    const q = new URLSearchParams();
    if (params.search) q.append('search', params.search);
    if (params.category_id) q.append('category_id', params.category_id);
    if (params.sector) q.append('sector', params.sector);
    return this.request<any[]>(`/admin/careers?${q.toString()}`);
  }

  adminCreateCareer(payload: any) {
    return this.request<any>('/admin/careers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminUpdateCareer(careerId: string, payload: any) {
    return this.request<any>(`/admin/careers/${careerId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminDeleteCareer(careerId: string) {
    return this.request<any>(`/admin/careers/${careerId}`, {
      method: 'DELETE',
    });
  }

  adminCreateCategory(payload: any) {
    return this.request<any>('/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminUpdateCategory(categoryId: string, payload: any) {
    return this.request<any>(`/admin/categories/${categoryId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  adminDeleteCategory(categoryId: string) {
    return this.request<any>(`/admin/categories/${categoryId}`, {
      method: 'DELETE',
    });
  }

  // --- Organization ---
  getOrganizationDashboard() {
    return this.request<any>('/organizations/dashboard');
  }

  updateOrganizationProfile(payload: any) {
    return this.request<any>('/organizations/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase 4: Organization Micro-Internships ---
  createMicroAssignment(payload: any) {
    return this.request<any>('/organizations/assignments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listMyOrgAssignments() {
    return this.request<any[]>('/organizations/my-assignments');
  }

  listAssignmentApplications(assignmentId: string, statusFilter?: string) {
    const q = statusFilter ? `?status_filter=${encodeURIComponent(statusFilter)}` : '';
    return this.request<any[]>(`/organizations/assignments/${assignmentId}/applications${q}`);
  }

  decideApplication(applicationId: string, payload: { status: string; reviewer_notes?: string; supervisor_name?: string; instructions?: string }) {
    return this.request<any>(`/organizations/applications/${applicationId}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listOrgWorkspaces() {
    return this.request<any[]>('/organizations/workspaces');
  }

  reviewAssignmentSubmission(submissionId: string, payload: { decision: string; performance_score?: number; review_feedback: string; working_hours?: number }) {
    return this.request<any>(`/organizations/submissions/${submissionId}/review`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  issueWorkExperienceCertificate(expId: string) {
    return this.request<any>(`/organizations/work-experience/${expId}/certificate`, {
      method: 'POST',
    });
  }

  listOrgWorkExperience() {
    return this.request<any[]>('/organizations/work-experience/org');
  }

  publicVerifyExperienceCertificate(code: string) {
    return this.request<any>(`/organizations/work-experience/verify/${encodeURIComponent(code)}`);
  }

  discoverMicroAssignments(params: Record<string, string> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.append(k, v);
    });
    return this.request<any[]>(`/organizations/assignments/discover?${q.toString()}`);
  }

  toggleSaveAssignment(assignmentId: string) {
    return this.request<any>(`/organizations/assignments/${assignmentId}/save`, { method: 'POST' });
  }

  applyForAssignment(assignmentId: string, statement: string, portfolioUrl?: string) {
    return this.request<any>(`/organizations/assignments/${assignmentId}/apply`, {
      method: 'POST',
      body: JSON.stringify({ statement, portfolio_url: portfolioUrl }),
    });
  }

  listMyApplications() {
    return this.request<any[]>('/organizations/my-applications');
  }

  listMyStudentWorkspaces() {
    return this.request<any[]>('/organizations/my-workspaces');
  }

  submitWorkspaceWork(workspaceId: string, payload: { submission_notes: string; github_url?: string; attachment_urls?: string[] }) {
    return this.request<any>(`/organizations/workspaces/${workspaceId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listMyWorkExperience() {
    return this.request<any[]>('/organizations/my-work-experience');
  }

  listAssignmentMessages(assignmentId: string) {
    return this.request<any[]>(`/organizations/assignments/${assignmentId}/messages`);
  }

  postAssignmentMessage(assignmentId: string, content: string, messageType = 'question', workspaceId?: string) {
    return this.request<any>(`/organizations/assignments/${assignmentId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ content, message_type: messageType, workspace_id: workspaceId }),
    });
  }

  reportOrganizationOrAssignment(payload: { organization_id: string; assignment_id?: string; reason_category: string; details: string }) {
    return this.request<any>('/organizations/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase 4: Project Development Studio ---
  listProjectTemplates(params: Record<string, string> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.append(k, v);
    });
    return this.request<any[]>(`/projects/templates?${q.toString()}`);
  }

  getProjectRecommendations() {
    return this.request<any[]>('/projects/recommendations');
  }

  startProjectWorkspace(payload: any) {
    return this.request<any>('/projects/start', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listMyProjects() {
    return this.request<any[]>('/projects/my-projects');
  }

  updateMyProject(projectId: string, payload: any) {
    return this.request<any>(`/projects/my-projects/${projectId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  toggleProjectMilestone(projectId: string, milestoneId: string) {
    return this.request<any>(`/projects/my-projects/${projectId}/milestones/${milestoneId}/toggle`, {
      method: 'POST',
    });
  }

  submitProjectDeliverables(projectId: string, payload: any) {
    return this.request<any>(`/projects/my-projects/${projectId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  projectAiAssist(projectId: string, payload: { mode: string; question: string; code_snippet?: string }) {
    return this.request<any>(`/projects/my-projects/${projectId}/ai-assist`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  runAutomatedProjectCheck(projectId: string) {
    return this.request<any>(`/projects/my-projects/${projectId}/automated-check`, {
      method: 'POST',
    });
  }

  getMyPortfolio() {
    return this.request<any>('/projects/portfolio/me');
  }

  // --- Institute ---
  getMyInstitute() {
    return this.request<any>('/institutes/me');
  }

  getInstituteDashboard() {
    return this.request<any>('/institutes/dashboard');
  }

  updateInstituteProfile(payload: any) {
    return this.request<any>('/institutes/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  getInstituteProgrammes() {
    return this.request<any[]>('/institutes/programmes');
  }

  createInstituteProgramme(payload: any) {
    return this.request<any>('/institutes/programmes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateInstituteProgramme(programmeId: string, payload: any) {
    return this.request<any>(`/institutes/programmes/${programmeId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  linkProgrammeCourse(programmeId: string, courseId: string, isMandatory = true) {
    return this.request<any>(`/institutes/programmes/${programmeId}/courses`, {
      method: 'POST',
      body: JSON.stringify({ course_id: courseId, is_mandatory: isMandatory }),
    });
  }

  getInstituteBatches(programmeId?: string) {
    const q = programmeId ? `?programme_id=${encodeURIComponent(programmeId)}` : '';
    return this.request<any[]>(`/institutes/batches${q}`);
  }

  createInstituteBatch(payload: any) {
    return this.request<any>('/institutes/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  archiveInstituteBatch(batchId: string) {
    return this.request<any>(`/institutes/batches/${batchId}/archive`, { method: 'POST' });
  }

  enrollStudentInBatch(batchId: string, studentEmail: string, rollNumber?: string) {
    return this.request<any>(`/institutes/batches/${batchId}/enroll`, {
      method: 'POST',
      body: JSON.stringify({ student_email: studentEmail, roll_number: rollNumber }),
    });
  }

  transferStudentBatch(batchId: string, studentUserId: string, targetBatchId: string) {
    return this.request<any>(`/institutes/batches/${batchId}/transfer`, {
      method: 'POST',
      body: JSON.stringify({ student_user_id: studentUserId, target_batch_id: targetBatchId }),
    });
  }

  getInstituteStudents(batchId?: string) {
    const q = batchId ? `?batch_id=${encodeURIComponent(batchId)}` : '';
    return this.request<any[]>(`/institutes/students${q}`);
  }

  getInstituteInvitations() {
    return this.request<any[]>('/institutes/invitations');
  }

  createInstituteInvitation(payload: any) {
    return this.request<any>('/institutes/invitations', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getMyInvitations() {
    return this.request<any[]>('/institutes/my-invitations');
  }

  respondToInvitation(invitationId: string, action: 'accept' | 'decline', consentAccepted: boolean) {
    return this.request<any>(`/institutes/invitations/${invitationId}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action, consent_accepted: consentAccepted }),
    });
  }

  getMyEnrolledInstitutes() {
    return this.request<any>('/institutes/my-institutes');
  }

  getInstituteTrainers() {
    return this.request<any[]>('/institutes/trainers');
  }

  addInstituteTrainer(payload: any) {
    return this.request<any>('/institutes/trainers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  assignTrainerToBatch(trainerId: string, programmeId: string, batchId: string, roleLabel = 'Lead Trainer') {
    return this.request<any>(`/institutes/trainers/${trainerId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ programme_id: programmeId, batch_id: batchId, role_label: roleLabel }),
    });
  }

  createAttendanceSession(batchId: string, sessionTitle: string, validMinutes = 10) {
    return this.request<any>('/institutes/attendance/sessions', {
      method: 'POST',
      body: JSON.stringify({ batch_id: batchId, session_title: sessionTitle, valid_minutes: validMinutes }),
    });
  }

  getAttendanceSessions(batchId?: string) {
    const q = batchId ? `?batch_id=${encodeURIComponent(batchId)}` : '';
    return this.request<any[]>(`/institutes/attendance/sessions${q}`);
  }

  refreshAttendanceQR(sessionId: string, validMinutes = 10) {
    return this.request<any>(`/institutes/attendance/sessions/${sessionId}/refresh-qr?valid_minutes=${validMinutes}`, {
      method: 'POST',
    });
  }

  getSessionAttendanceRecords(sessionId: string) {
    return this.request<any>(`/institutes/attendance/sessions/${sessionId}/records`);
  }

  scanAttendanceQR(qrToken: string) {
    return this.request<any>('/institutes/attendance/scan', {
      method: 'POST',
      body: JSON.stringify({ qr_token: qrToken }),
    });
  }

  manualAttendanceCorrection(sessionId: string, studentUserId: string, status: string, reason: string) {
    return this.request<any>('/institutes/attendance/manual', {
      method: 'POST',
      body: JSON.stringify({ session_id: sessionId, student_user_id: studentUserId, status, reason }),
    });
  }

  getAttendanceReport(period: 'daily' | 'weekly' | 'monthly' = 'monthly', batchId?: string) {
    const params = new URLSearchParams({ period });
    if (batchId) params.append('batch_id', batchId);
    return this.request<any>(`/institutes/attendance/reports?${params.toString()}`);
  }

  getInstituteAssessments(programmeId?: string) {
    const q = programmeId ? `?programme_id=${encodeURIComponent(programmeId)}` : '';
    return this.request<any[]>(`/institutes/assessments${q}`);
  }

  createInstituteAssessment(payload: any) {
    return this.request<any>('/institutes/assessments', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getAssessmentSubmissions(assessmentId: string) {
    return this.request<any[]>(`/institutes/assessments/${assessmentId}/submissions`);
  }

  submitInstituteAssessment(assessmentId: string, payload: any) {
    return this.request<any>(`/institutes/assessments/${assessmentId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  gradeInstituteAssessment(assessmentId: string, submissionId: string, score: number, feedback?: string) {
    return this.request<any>(`/institutes/assessments/${assessmentId}/submissions/${submissionId}/grade`, {
      method: 'POST',
      body: JSON.stringify({ score, feedback }),
    });
  }

  getInstituteCertificates() {
    return this.request<any[]>('/institutes/certificates');
  }

  issueInstituteCertificate(payload: any) {
    return this.request<any>('/institutes/certificates', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  revokeInstituteCertificate(certificateId: string, reason: string) {
    return this.request<any>(`/institutes/certificates/${certificateId}/revoke`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  publicVerifyCertificate(verificationCode: string) {
    return this.request<any>(`/institutes/certificates/verify/${encodeURIComponent(verificationCode)}`);
  }

  // --- Phase 3: Central Skill Repository ---
  getMySkills() {
    return this.request<any>('/skills/me');
  }

  getMySkillDetail(skillId: string) {
    return this.request<any>(`/skills/me/${skillId}`);
  }

  submitSkillCorrectionRequest(payload: { student_skill_id: string; requested_level: string; reason: string; supporting_url?: string }) {
    return this.request<any>('/skills/me/correction-request', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listSkillCorrectionRequests() {
    return this.request<any[]>('/skills/correction-requests');
  }

  reviewSkillCorrectionRequest(requestId: string, action: 'approve' | 'reject', reviewNotes?: string, awardedScore?: number) {
    return this.request<any>(`/skills/correction-requests/${requestId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action, review_notes: reviewNotes, awarded_score: awardedScore }),
    });
  }

  verifyStudentSkill(payload: { student_user_id: string; skill_name: string; category: string; score_awarded: number; notes?: string }) {
    return this.request<any>('/skills/verify-student-skill', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  // --- Admin Verification for Orgs & Institutes ---
  adminListOrganizations() {
    return this.request<any[]>('/admin/organizations');
  }

  adminVerifyOrganization(orgId: string, isVerified: boolean) {
    return this.request<any>(`/admin/organizations/${orgId}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ is_verified: isVerified }),
    });
  }

  adminListInstitutes() {
    return this.request<any[]>('/admin/institutes');
  }

  adminVerifyInstitute(instId: string, isVerified: boolean) {
    return this.request<any>(`/admin/institutes/${instId}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ is_verified: isVerified }),
    });
  }

  // --- Phase 2: Interactive Learning ---
  discoverLearningCourses(params: Record<string, string> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.append(k, v);
    });
    return this.request<any[]>(`/learning/courses?${q.toString()}`);
  }

  getLearningCourseDetail(courseId: string) {
    return this.request<any>(`/learning/courses/${courseId}`);
  }

  enrollLearningCourse(courseId: string) {
    return this.request<any>(`/learning/courses/${courseId}/enroll`, { method: 'POST' });
  }

  accessLearningLesson(lessonId: string) {
    return this.request<any>(`/learning/lessons/${lessonId}/access`, { method: 'POST' });
  }

  completeLearningLesson(lessonId: string) {
    return this.request<any>(`/learning/lessons/${lessonId}/complete`, { method: 'POST' });
  }

  submitCourseReview(courseId: string, payload: any) {
    return this.request<any>(`/learning/courses/${courseId}/reviews`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getMyLearningDashboard() {
    if (!this.token) return Promise.resolve(null);
    return this.request<any>('/learning/my-dashboard');
  }

  reportLearningContent(payload: { target_type: string; target_id: string; reason: string }) {
    return this.request<any>('/learning/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async uploadLearningFile(file: File, folder: 'materials' | 'thumbnails' | 'pdfs' = 'materials') {
    const formData = new FormData();
    formData.append('file', file);
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const res = await fetch(`/api/v1/learning/upload?folder=${folder}`, {
      method: 'POST',
      headers,
      body: formData,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.detail || 'File upload failed');
    return data;
  }

  // --- Phase 2: Quizzes & AI Question Generation ---
  getQuiz(quizId: string) {
    return this.request<any>(`/quizzes/${quizId}`);
  }

  submitQuiz(quizId: string, payload: { answers: Record<string, any>; time_taken_seconds: number; practice_mode?: boolean }) {
    return this.request<any>(`/quizzes/${quizId}/submit`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getQuizHistory(quizId: string) {
    return this.request<any[]>(`/quizzes/${quizId}/history`);
  }

  createQuiz(payload: any) {
    return this.request<any>('/quizzes/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  addManualQuizQuestion(quizId: string, payload: any) {
    return this.request<any>(`/quizzes/${quizId}/questions`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  generateAiQuizQuestions(quizId: string, payload: { content_text: string; topic: string; difficulty: string; num_questions: number }) {
    return this.request<any>(`/quizzes/${quizId}/generate-ai`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getPendingAiQuestions(quizId: string) {
    return this.request<any[]>(`/quizzes/${quizId}/pending-questions`);
  }

  reviewAiQuestion(questionId: string, payload: { approval_status: 'approved' | 'rejected' }) {
    return this.request<any>(`/quizzes/questions/${questionId}/review`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  // --- Phase 2: Content Creator Hub ---
  listCreators(search?: string) {
    const q = search ? `?search=${encodeURIComponent(search)}` : '';
    return this.request<any[]>(`/creators/list${q}`);
  }

  applyAsCreator(payload: any) {
    return this.request<any>('/creators/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getMyCreatorStudio() {
    return this.request<any>('/creators/me/studio');
  }

  creatorCreateCourse(payload: any) {
    return this.request<any>('/creators/me/courses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  creatorSubmitCourse(courseId: string) {
    return this.request<any>(`/creators/me/courses/${courseId}/submit`, { method: 'POST' });
  }

  creatorAddChapter(courseId: string, payload: any) {
    return this.request<any>(`/creators/me/courses/${courseId}/chapters`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  creatorAddLesson(chapterId: string, payload: any) {
    return this.request<any>(`/creators/me/chapters/${chapterId}/lessons`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  creatorAttachMaterial(courseId: string, payload: any) {
    return this.request<any>(`/creators/me/courses/${courseId}/materials`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  getCreatorDetail(creatorId: string) {
    return this.request<any>(`/creators/${creatorId}`);
  }

  creatorPublishVideo(payload: any) {
    return this.request<any>('/creators/me/videos', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  toggleFollowCreator(creatorId: string) {
    return this.request<any>(`/creators/${creatorId}/follow`, { method: 'POST' });
  }

  // --- Phase 2: Admin Moderation ---
  adminListCreators() {
    return this.request<any[]>('/admin/creators');
  }

  adminVerifyCreator(creatorId: string, isVerified: boolean) {
    return this.request<any>(`/admin/creators/${creatorId}/verify`, {
      method: 'PUT',
      body: JSON.stringify({ is_verified: isVerified }),
    });
  }

  adminCreateOrAssignCreator(payload: {
    email: string;
    full_name?: string;
    password?: string;
    display_name: string;
    bio?: string;
    expertise?: string[];
    qualifications?: string;
  }) {
    return this.request<any>('/admin/creators/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  adminListLearningCourses() {
    return this.request<any[]>('/admin/learning-courses');
  }

  adminModerateLearningCourse(courseId: string, status: 'approved' | 'rejected') {
    return this.request<any>(`/admin/learning-courses/${courseId}/moderate`, {
      method: 'PUT',
      body: JSON.stringify({ moderation_status: status }),
    });
  }

  adminListReports() {
    return this.request<any[]>('/admin/reports');
  }

  adminResolveReport(reportId: string, status: 'resolved' | 'dismissed', adminNotes?: string) {
    return this.request<any>(`/admin/reports/${reportId}/resolve`, {
      method: 'PUT',
      body: JSON.stringify({ status, admin_notes: adminNotes }),
    });
  }

  // --- Phase 5: AI CV Builder & Portfolio ---
  getCvProfileSnapshot() {
    return this.request<any>('/career-tools/cvs/profile-snapshot');
  }

  listMyCvs() {
    return this.request<any[]>('/career-tools/cvs');
  }

  createCv(payload: any) {
    return this.request<any>('/career-tools/cvs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  updateCv(cvId: string, payload: any) {
    return this.request<any>(`/career-tools/cvs/${cvId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  deleteCv(cvId: string) {
    return this.request<any>(`/career-tools/cvs/${cvId}`, { method: 'DELETE' });
  }

  duplicateCv(cvId: string) {
    return this.request<any>(`/career-tools/cvs/${cvId}/duplicate`, { method: 'POST' });
  }

  setDefaultCv(cvId: string) {
    return this.request<any>(`/career-tools/cvs/${cvId}/set-default`, { method: 'POST' });
  }

  generateCvSummary(cvId: string, style: string) {
    return this.request<any>(`/career-tools/cvs/${cvId}/ai-summary?style=${encodeURIComponent(style)}`, {
      method: 'POST',
    });
  }

  improveCv(cvId: string) {
    return this.request<any>(`/career-tools/cvs/${cvId}/ai-improve`, { method: 'POST' });
  }

  async exportCvPdf(cvId: string, filename = 'SkillGen_CV.pdf') {
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const res = await fetch(`/api/v1/career-tools/cvs/${cvId}/export-pdf`, { headers });
    if (!res.ok) throw new Error('Failed to export CV PDF');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  getMyPortfolioConfig() {
    return this.request<any>('/career-tools/portfolio/me');
  }

  updateMyPortfolioConfig(payload: any) {
    return this.request<any>('/career-tools/portfolio/me', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  getMyPortfolioAnalytics() {
    return this.request<any>('/career-tools/portfolio/me/analytics');
  }

  viewPublicPortfolio(username: string) {
    return this.request<any>(`/career-tools/portfolio/public/${encodeURIComponent(username)}`);
  }

  // --- Phase 5: Employment Intelligence & Career Readiness ---
  discoverOpportunities(params: Record<string, string> = {}) {
    const q = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v) q.append(k, v);
    });
    return this.request<any[]>(`/employment/opportunities?${q.toString()}`);
  }

  getOpportunitySkillGap(oppId: string) {
    return this.request<any>(`/employment/opportunities/${oppId}/skill-gap`);
  }

  toggleSaveOpportunity(oppId: string) {
    return this.request<any>(`/employment/opportunities/${oppId}/save`, { method: 'POST' });
  }

  applyToOpportunity(oppId: string, coverNote: string, cvId?: string) {
    return this.request<any>(`/employment/opportunities/${oppId}/apply`, {
      method: 'POST',
      body: JSON.stringify({ cover_note: coverNote, cv_id: cvId }),
    });
  }

  listMyOpportunityApplications() {
    return this.request<any[]>('/employment/my-applications');
  }

  publishOrgOpportunity(payload: any) {
    return this.request<any>('/employment/opportunities', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  listOrgPublishedOpportunities() {
    return this.request<any[]>('/employment/organization/opportunities');
  }

  getCareerReadiness() {
    return this.request<any>('/employment/readiness');
  }

  listMyRoadmaps() {
    return this.request<any[]>('/employment/roadmaps');
  }

  generateCareerRoadmap(targetRole: string, opportunityId?: string) {
    return this.request<any>('/employment/roadmaps/generate', {
      method: 'POST',
      body: JSON.stringify({ target_role: targetRole, opportunity_id: opportunityId }),
    });
  }

  toggleRoadmapStep(roadmapId: string, stepId: string) {
    return this.request<any>(`/employment/roadmaps/${roadmapId}/steps/${stepId}/toggle`, {
      method: 'POST',
    });
  }

  // --- Phase 6: Unified Notifications, Global Search & Analytics ---
  listNotifications(unreadOnly = false) {
    return this.request<any>(`/platform/notifications?unread_only=${unreadOnly}`);
  }

  markNotificationRead(notifId: string) {
    return this.request<any>(`/platform/notifications/${notifId}/read`, { method: 'POST' });
  }

  markAllNotificationsRead() {
    return this.request<any>('/platform/notifications/read-all', { method: 'POST' });
  }

  deleteNotification(notifId: string) {
    return this.request<any>(`/platform/notifications/${notifId}`, { method: 'DELETE' });
  }

  getNotificationPreferences() {
    return this.request<any>('/platform/notifications/preferences');
  }

  updateNotificationPreferences(payload: any) {
    return this.request<any>('/platform/notifications/preferences', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  globalSearch(query: string, category = 'all') {
    return this.request<any>(`/platform/search?q=${encodeURIComponent(query)}&category=${encodeURIComponent(category)}`);
  }

  getStudentAnalytics() {
    return this.request<any>('/platform/analytics/student');
  }

  getAdminPlatformAnalytics() {
    return this.request<any>('/platform/analytics/admin');
  }

  // --- Content Creator (CC) Separate Workspace APIs ---
  getCcDashboard() {
    return this.request<any>('/cc/dashboard');
  }

  getCcContent() {
    return this.request<any>('/cc/content');
  }

  getCcFollowers() {
    return this.request<any>('/cc/followers');
  }

  getCcReviews() {
    return this.request<any>('/cc/reviews');
  }

  getCcAnalytics() {
    return this.request<any>('/cc/analytics');
  }

  updateCcProfile(payload: any) {
    return this.request<any>('/cc/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  }

  getCcNotifications() {
    return this.request<any[]>('/cc/notifications');
  }
}

export const api = new ApiClient();

import React, { useState, useEffect, useCallback } from 'react';
import {
  Rocket,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Terminal,
  RefreshCw,
  FolderGit2,
  Server,
  Trash2,
  Upload,
  Unlink,
  Clock,
  ShieldCheck,
} from 'lucide-react';
import { Card } from '../components/common/Card';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Input } from '../components/common/Input';
import { Skeleton } from '../components/common/Skeleton';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { api } from '../services/api';
import { GithubRepo, Deployment } from '../types';

const GithubIcon = ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg viewBox="0 0 24 24" fill="currentColor" className={className}>
    <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const IN_PROGRESS_STATUSES = new Set(['Queued', 'Building', 'Deploying']);

export const DeploymentView: React.FC = () => {
  const { isAuthenticated, openAuthModal } = useAuth();
  const { success, warning } = useToast();

  const [statusInfo, setStatusInfo] = useState<any>(null);
  const [repos, setRepos] = useState<GithubRepo[]>([]);
  const [studentProjects, setStudentProjects] = useState<any[]>([]);
  const [deployments, setDeployments] = useState<Deployment[]>([]);

  // Connection inputs
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [vercelTokenInput, setVercelTokenInput] = useState('');
  const [vercelTeamInput, setVercelTeamInput] = useState('');
  const [isConnectingGh, setIsConnectingGh] = useState(false);
  const [isConnectingVercel, setIsConnectingVercel] = useState(false);

  // Source & configuration
  const [sourceMode, setSourceMode] = useState<'github' | 'files'>('github');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedRepo, setSelectedRepo] = useState<GithubRepo | null>(null);
  const [uploadedFiles, setUploadedFiles] = useState<Array<{ file: string; data: string; encoding: string }>>([]);

  const [provider, setProvider] = useState<'Vercel' | 'Netlify' | 'Render'>('Vercel');
  const [projectName, setProjectName] = useState('');
  const [branch, setBranch] = useState('main');
  const [framework, setFramework] = useState('React / Vite');
  const [buildCommand, setBuildCommand] = useState('npm run build');
  const [outputDir, setOutputDir] = useState('dist');
  const [reviewStep, setReviewStep] = useState(false);

  const [activeDeployment, setActiveDeployment] = useState<Deployment | null>(null);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [st, deployList, myProjects] = await Promise.all([
        api.getGithubStatus(),
        api.listDeployments().catch(() => []),
        api.listMyProjects().catch(() => []),
      ]);
      setStatusInfo(st);
      setDeployments(deployList || []);
      setStudentProjects(myProjects || []);
      if (deployList?.length > 0) {
        setActiveDeployment((prev) => prev || deployList[0]);
      }
      if (st?.is_connected) {
        const repoList = await api.listGithubRepos().catch(() => []);
        setRepos(repoList || []);
      } else {
        setRepos([]);
      }
    } catch (err) {
      console.error('Failed to load deployment data', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      loadData();
    } else {
      setIsLoading(false);
    }
  }, [isAuthenticated, loadData]);

  // Poll real Vercel status while Queued / Building / Deploying
  useEffect(() => {
    if (!activeDeployment || !IN_PROGRESS_STATUSES.has(activeDeployment.status)) {
      return;
    }
    const timer = setInterval(async () => {
      try {
        const updated = await api.syncDeployment(activeDeployment.id);
        setActiveDeployment(updated);
        setDeployments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
      } catch {
        // ignore transient poll errors
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [activeDeployment?.id, activeDeployment?.status]);

  const handleConnectGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) return openAuthModal('signin');
    if (!githubTokenInput.trim()) {
      return warning('Token Required', 'Enter a GitHub Personal Access Token (repo / read:user scope).');
    }
    setIsConnectingGh(true);
    try {
      const res = await api.connectGithub(githubTokenInput.trim());
      setGithubTokenInput('');
      success('GitHub Connected', res.message);
      await loadData();
    } catch (err: any) {
      warning('GitHub Connection Failed', err.message || 'Invalid GitHub token.');
    } finally {
      setIsConnectingGh(false);
    }
  };

  const handleDisconnectGithub = async () => {
    await api.disconnectGithub();
    setSelectedRepo(null);
    setRepos([]);
    success('GitHub Disconnected', 'Your GitHub token has been removed.');
    await loadData();
  };

  const handleConnectVercel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) return openAuthModal('signin');
    if (!vercelTokenInput.trim()) {
      return warning('Token Required', 'Enter your Vercel Personal Access Token.');
    }
    setIsConnectingVercel(true);
    try {
      const res = await api.connectHostingProvider({
        provider: 'Vercel',
        access_token: vercelTokenInput.trim(),
        team_id: vercelTeamInput.trim() || undefined,
      });
      setVercelTokenInput('');
      success('Vercel Connected', res.message);
      await loadData();
    } catch (err: any) {
      warning('Vercel Connection Failed', err.message || 'Invalid Vercel token.');
    } finally {
      setIsConnectingVercel(false);
    }
  };

  const handleDisconnectVercel = async () => {
    await api.disconnectHostingProvider('Vercel');
    success('Vercel Disconnected', 'Your Vercel access token has been removed.');
    await loadData();
  };

  const handleSelectRepo = (repo: GithubRepo) => {
    setSelectedRepo(repo);
    setProjectName(repo.name);
    setFramework(repo.detected_framework);
    setBranch(repo.default_branch || 'main');
    if (repo.detected_framework === 'Next.js') {
      setBuildCommand('npm run build');
      setOutputDir('.next');
    } else if (repo.detected_framework === 'FastAPI / Python') {
      setBuildCommand('pip install -r requirements.txt');
      setOutputDir('.');
    } else {
      setBuildCommand('npm run build');
      setOutputDir('dist');
    }
    setReviewStep(false);
  };

  const handleFileSelection = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const parsed: Array<{ file: string; data: string; encoding: string }> = [];
    for (let i = 0; i < Math.min(fileList.length, 50); i++) {
      const f = fileList[i];
      const relPath = (f as any).webkitRelativePath ? (f as any).webkitRelativePath.replace(/^[^/]+\//, '') : f.name;
      const buf = await f.arrayBuffer();
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let b = 0; b < bytes.byteLength; b++) binary += String.fromCharCode(bytes[b]);
      parsed.push({
        file: relPath,
        data: btoa(binary),
        encoding: 'base64',
      });
    }
    setUploadedFiles(parsed);
    if (!projectName) setProjectName('student-web-project');
    setFramework('Static HTML / JavaScript');
    setBuildCommand('');
    setOutputDir('.');
    setReviewStep(false);
  };

  const handleTriggerDeploy = async () => {
    if (!isAuthenticated) return openAuthModal('signin');
    setIsDeploying(true);
    try {
      let newDep: Deployment;
      if (sourceMode === 'github') {
        if (!selectedRepo) {
          warning('Select Repository', 'Choose a GitHub repository first.');
          setIsDeploying(false);
          return;
        }
        newDep = await api.deployProject({
          project_id: selectedProjectId || undefined,
          project_name: projectName,
          repository_name: selectedRepo.full_name,
          branch,
          framework,
          provider,
          build_settings: {
            build_command: buildCommand,
            output_dir: outputDir,
          },
        });
      } else {
        if (uploadedFiles.length === 0) {
          warning('Upload Files', 'Select project files before deploying.');
          setIsDeploying(false);
          return;
        }
        newDep = await api.deployFiles({
          project_id: selectedProjectId || undefined,
          project_name: projectName,
          framework,
          provider,
          build_settings: {
            build_command: buildCommand,
            output_dir: outputDir,
          },
          files: uploadedFiles,
        });
      }

      setActiveDeployment(newDep);
      setDeployments((prev) => [newDep, ...prev]);
      setReviewStep(false);
      success('Deployment Submitted', `Submitted to ${provider}. Current status: ${newDep.status}`);
    } catch (err: any) {
      warning('Deployment Rejected', err.message || 'Provider rejected deployment.');
    } finally {
      setIsDeploying(false);
    }
  };

  const handleSyncActive = async () => {
    if (!activeDeployment) return;
    setIsSyncing(true);
    try {
      const updated = await api.syncDeployment(activeDeployment.id);
      setActiveDeployment(updated);
      setDeployments((prev) => prev.map((d) => (d.id === updated.id ? updated : d)));
    } catch (err: any) {
      warning('Sync Failed', err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleRedeploy = async (id: string) => {
    try {
      const redep = await api.redeployDeployment(id);
      setActiveDeployment(redep);
      setDeployments((prev) => [redep, ...prev]);
      success('Redeployment Submitted', `Status: ${redep.status}`);
    } catch (err: any) {
      warning('Redeploy Failed', err.message);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.deleteDeployment(id);
      const remaining = deployments.filter((d) => d.id !== id);
      setDeployments(remaining);
      if (activeDeployment?.id === id) {
        setActiveDeployment(remaining[0] || null);
      }
      success('Deployment Deleted', 'Removed from provider and history.');
    } catch (err: any) {
      warning('Delete Failed', err.message);
    }
  };

  const vercelConnected = Boolean(statusInfo?.providers?.Vercel?.is_connected || statusInfo?.platform_vercel_configured);

  if (!isAuthenticated) {
    return (
      <div className="max-w-3xl mx-auto p-6">
        <Card className="p-8 text-center space-y-3">
          <Rocket className="w-10 h-10 text-[#252525] mx-auto" />
          <h2 className="text-xl font-bold text-[#252525]">Sign In to Deploy Projects</h2>
          <p className="text-xs text-[#686761]">
            Connect your GitHub repositories and Vercel account to deploy live student projects.
          </p>
          <Button variant="primary" size="md" onClick={() => openAuthModal('signin')}>
            Sign In
          </Button>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
        <Skeleton variant="rectangular" height={140} />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Skeleton variant="rectangular" height={350} />
          <Skeleton variant="rectangular" height={350} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-8">
      {/* Header */}
      <div className="border-b border-dark-border pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#EEECE6] border border-[#E2E0D9] text-[#252525] text-xs font-semibold mb-2">
            <Rocket className="w-3.5 h-3.5 text-[#252525]" />
            <span>Real Cloud Project Deployment</span>
          </div>
          <h1 className="font-serif-editorial text-2xl sm:text-3xl font-extrabold text-[#252525] tracking-tight">
            Project Deployment Studio
          </h1>
          <p className="text-xs sm:text-sm text-[#686761] mt-1 max-w-2xl">
            Connect your GitHub repositories or upload project files and deploy directly to Vercel&apos;s isolated build infrastructure.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D9] flex items-center gap-1.5">
            <GithubIcon className="w-3.5 h-3.5" />
            {statusInfo?.is_connected ? `@${statusInfo.github_username}` : 'GitHub: Not Connected'}
          </span>
          <span className="px-3 py-1.5 rounded-xl bg-white border border-[#E2E0D9] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            {vercelConnected ? 'Vercel: Connected' : 'Vercel: Not Connected'}
          </span>
        </div>
      </div>

      {/* Connections Bar: GitHub & Vercel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* GitHub Connection */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#252525]">
              <GithubIcon className="w-4 h-4" />
              <span>GitHub Connection</span>
            </div>
            {statusInfo?.is_connected && (
              <button
                onClick={handleDisconnectGithub}
                className="text-xs text-[#686761] hover:text-[#252525] flex items-center gap-1"
              >
                <Unlink className="w-3.5 h-3.5" /> Disconnect
              </button>
            )}
          </div>
          {statusInfo?.is_connected ? (
            <div className="text-xs text-[#686761]">
              Connected as <strong className="text-[#252525]">@{statusInfo.github_username}</strong> ({repos.length} repositories loaded).
            </div>
          ) : (
            <form onSubmit={handleConnectGithub} className="flex gap-2">
              <input
                type="password"
                value={githubTokenInput}
                onChange={(e) => setGithubTokenInput(e.target.value)}
                placeholder="GitHub Personal Access Token (ghp_...)"
                className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={isConnectingGh}>
                Connect
              </Button>
            </form>
          )}
        </Card>

        {/* Vercel Hosting Connection */}
        <Card className="p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-[#252525]">
              <Server className="w-4 h-4" />
              <span>Vercel Hosting Connection</span>
            </div>
            {statusInfo?.providers?.Vercel?.is_connected && (
              <button
                onClick={handleDisconnectVercel}
                className="text-xs text-[#686761] hover:text-[#252525] flex items-center gap-1"
              >
                <Unlink className="w-3.5 h-3.5" /> Disconnect
              </button>
            )}
          </div>
          {statusInfo?.providers?.Vercel?.is_connected ? (
            <div className="text-xs text-[#686761]">
              Connected as <strong className="text-[#252525]">{statusInfo.providers.Vercel.username}</strong> (token encrypted at rest).
            </div>
          ) : statusInfo?.platform_vercel_configured ? (
            <div className="text-xs text-[#686761]">
              Platform Vercel token is configured. You can also connect your personal Vercel token below.
            </div>
          ) : (
            <form onSubmit={handleConnectVercel} className="flex flex-col sm:flex-row gap-2">
              <input
                type="password"
                value={vercelTokenInput}
                onChange={(e) => setVercelTokenInput(e.target.value)}
                placeholder="Vercel Access Token *"
                className="flex-1 px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
              />
              <input
                type="text"
                value={vercelTeamInput}
                onChange={(e) => setVercelTeamInput(e.target.value)}
                placeholder="Team ID (optional)"
                className="sm:w-36 px-3 py-1.5 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
              />
              <Button type="submit" variant="primary" size="sm" isLoading={isConnectingVercel}>
                Connect
              </Button>
            </form>
          )}
        </Card>
      </div>

      {/* Main 2-column Workflow & Dashboard */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Source Selection & Deployment Config */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          <Card className="p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E2E0D9] pb-3">
              <h3 className="text-sm font-bold text-[#252525]">1. Project &amp; Source</h3>
              <div className="flex gap-1 bg-[#FAF9F6] p-1 rounded-lg border border-[#E2E0D9] text-xs">
                <button
                  type="button"
                  onClick={() => setSourceMode('github')}
                  className={`px-2.5 py-1 rounded-md font-medium ${sourceMode === 'github' ? 'bg-[#252525] text-white' : 'text-[#686761]'}`}
                >
                  GitHub Repo
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('files')}
                  className={`px-2.5 py-1 rounded-md font-medium ${sourceMode === 'files' ? 'bg-[#252525] text-white' : 'text-[#686761]'}`}
                >
                  Upload Files
                </button>
              </div>
            </div>

            {studentProjects.length > 0 && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#686761]">Link SkillGen Project (Optional)</label>
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2E0D9] bg-[#FAF9F6] text-xs text-[#252525]"
                >
                  <option value="">-- Standalone Deployment --</option>
                  {studentProjects.map((p: any) => (
                    <option key={p.id} value={p.id}>
                      {p.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {sourceMode === 'github' ? (
              !statusInfo?.is_connected ? (
                <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] text-xs text-[#686761]">
                  Connect your GitHub Personal Access Token above to list and select your repositories.
                </div>
              ) : (
                <div className="flex flex-col gap-2 max-h-[260px] overflow-y-auto pr-1">
                  {repos.length === 0 ? (
                    <p className="text-xs text-[#686761]">No repositories found on this GitHub account.</p>
                  ) : (
                    repos.map((repo) => {
                      const isSelected = selectedRepo?.id === repo.id;
                      return (
                        <div
                          key={repo.id}
                          onClick={() => handleSelectRepo(repo)}
                          className={`p-3 rounded-xl border cursor-pointer transition-all flex items-start justify-between gap-3 ${
                            isSelected ? 'bg-[#FAF9F6] border-[#252525]' : 'bg-white border-[#E2E0D9] hover:border-[#252525]/40'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <FolderGit2 className="w-3.5 h-3.5 text-[#252525] shrink-0" />
                              <span className="font-bold text-xs text-[#252525] truncate">{repo.full_name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#EEECE6] text-[#252525] font-mono">
                                {repo.detected_framework}
                              </span>
                            </div>
                            {repo.description && (
                              <p className="text-[11px] text-[#686761] line-clamp-1 mt-0.5">{repo.description}</p>
                            )}
                          </div>
                          <Badge variant="cyan" size="sm">{repo.default_branch}</Badge>
                        </div>
                      );
                    })
                  )}
                </div>
              )
            ) : (
              <div className="p-4 rounded-xl bg-[#FAF9F6] border border-dashed border-[#E2E0D9] space-y-2 text-xs">
                <label className="flex items-center gap-2 font-semibold text-[#252525] cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>Select Project Files (HTML, CSS, JS, JSON, etc.)</span>
                  <input type="file" multiple className="hidden" onChange={handleFileSelection} />
                </label>
                {uploadedFiles.length > 0 && (
                  <div className="text-[#686761]">
                    {uploadedFiles.length} file(s) staged: {uploadedFiles.slice(0, 4).map((f) => f.file).join(', ')}
                    {uploadedFiles.length > 4 ? ` +${uploadedFiles.length - 4} more` : ''}
                  </div>
                )}
              </div>
            )}
          </Card>

          {/* 2. Build & Provider Configuration */}
          {(selectedRepo || (sourceMode === 'files' && uploadedFiles.length > 0)) && (
            <Card className="p-5 space-y-4">
              <h3 className="text-sm font-bold text-[#252525] flex items-center gap-2 border-b border-[#E2E0D9] pb-3">
                <Server className="w-4 h-4" />
                <span>2. Configure &amp; Review Deployment</span>
              </h3>

              <div className="flex flex-col gap-3 text-xs">
                <div className="grid grid-cols-3 gap-2">
                  {(['Vercel', 'Netlify', 'Render'] as const).map((prov) => (
                    <button
                      key={prov}
                      type="button"
                      disabled={prov !== 'Vercel'}
                      onClick={() => setProvider(prov)}
                      className={`py-2 rounded-xl border text-xs font-bold transition-all ${
                        provider === prov
                          ? 'bg-[#252525] border-[#252525] text-white'
                          : 'bg-[#FAF9F6] border-[#E2E0D9] text-[#92918A] cursor-not-allowed'
                      }`}
                    >
                      {prov} {prov !== 'Vercel' ? '(Soon)' : ''}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Project Name"
                    type="text"
                    value={projectName}
                    onChange={(e) => setProjectName(e.target.value)}
                    required
                  />
                  {sourceMode === 'github' && (
                    <Input
                      label="Branch"
                      type="text"
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      required
                    />
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <Input
                    label="Framework"
                    type="text"
                    value={framework}
                    onChange={(e) => setFramework(e.target.value)}
                  />
                  <Input
                    label="Output Directory"
                    type="text"
                    value={outputDir}
                    onChange={(e) => setOutputDir(e.target.value)}
                  />
                </div>

                <Input
                  label="Build Command"
                  type="text"
                  value={buildCommand}
                  onChange={(e) => setBuildCommand(e.target.value)}
                />

                {!reviewStep ? (
                  <Button type="button" variant="primary" size="md" onClick={() => setReviewStep(true)}>
                    Review Configuration
                  </Button>
                ) : (
                  <div className="p-3.5 rounded-xl bg-[#FAF9F6] border border-[#252525] space-y-2">
                    <div className="font-bold text-[#252525]">Review Before Deploy</div>
                    <div className="text-[#686761] space-y-0.5">
                      <div>Provider: <strong className="text-[#252525]">{provider}</strong></div>
                      <div>Source: <strong className="text-[#252525]">{sourceMode === 'github' ? `${selectedRepo?.full_name}@${branch}` : `${uploadedFiles.length} uploaded file(s)`}</strong></div>
                      <div>Framework: <strong className="text-[#252525]">{framework}</strong></div>
                      <div>Build: <strong className="text-[#252525]">{buildCommand || '(none)'}</strong> → Output: <strong className="text-[#252525]">{outputDir || '.'}</strong></div>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <Button
                        type="button"
                        variant="primary"
                        size="md"
                        isLoading={isDeploying}
                        onClick={handleTriggerDeploy}
                        icon={<Rocket className="w-4 h-4" />}
                      >
                        Confirm &amp; Deploy
                      </Button>
                      <Button type="button" variant="secondary" size="md" onClick={() => setReviewStep(false)}>
                        Edit
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}
        </div>

        {/* Right: Active Deployment Dashboard & History */}
        <div className="lg:col-span-6 flex flex-col gap-5">
          {activeDeployment ? (
            <Card className="p-6 space-y-4">
              <div className="flex items-start justify-between gap-3 border-b border-[#E2E0D9] pb-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <Badge
                      variant={
                        activeDeployment.status === 'Ready'
                          ? 'emerald'
                          : activeDeployment.status === 'Failed' || activeDeployment.status === 'Cancelled'
                          ? 'rose'
                          : 'cyan'
                      }
                    >
                      {activeDeployment.status}
                    </Badge>
                    <span className="text-[11px] text-[#686761] flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {new Date(activeDeployment.updated_at).toLocaleString()}
                    </span>
                  </div>
                  <h3 className="text-lg font-bold text-[#252525]">{activeDeployment.project_name}</h3>
                  <div className="text-xs text-[#686761]">
                    {activeDeployment.repository_name} ({activeDeployment.branch}) • {activeDeployment.provider}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={handleSyncActive}
                    disabled={isSyncing}
                    title="Sync status & logs"
                    className="p-2 rounded-lg border border-[#E2E0D9] hover:bg-[#FAF9F6] text-[#252525]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                  </button>
                  <button
                    onClick={() => handleRedeploy(activeDeployment.id)}
                    title="Redeploy"
                    className="px-2.5 py-1.5 rounded-lg border border-[#E2E0D9] hover:bg-[#FAF9F6] text-xs font-medium text-[#252525]"
                  >
                    Redeploy
                  </button>
                  <button
                    onClick={() => handleDelete(activeDeployment.id)}
                    title="Delete deployment"
                    className="p-2 rounded-lg border border-[#E2E0D9] hover:bg-[#FAF9F6] text-[#686761] hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {activeDeployment.status === 'Ready' && activeDeployment.live_url && (
                <div className="p-3 rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] flex items-center justify-between gap-3 text-xs">
                  <span className="font-mono text-[#252525] truncate">{activeDeployment.live_url}</span>
                  <a
                    href={activeDeployment.live_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#252525] text-white font-medium shrink-0"
                  >
                    Open Live Site <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {activeDeployment.status === 'Failed' && activeDeployment.error_message && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-bold">Deployment Failed</div>
                    <div>{activeDeployment.error_message}</div>
                  </div>
                </div>
              )}

              {activeDeployment.provider_inspector_url && (
                <a
                  href={activeDeployment.provider_inspector_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-[#252525] underline"
                >
                  Open Vercel Build Inspector <ExternalLink className="w-3 h-3" />
                </a>
              )}

              <div className="rounded-xl bg-[#FAF9F6] border border-[#E2E0D9] p-4 font-mono text-xs">
                <div className="flex items-center justify-between pb-2 border-b border-[#E2E0D9] text-[10px] uppercase tracking-wider text-[#686761] mb-2">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-[#252525]" />
                    Provider Build &amp; Deployment Logs
                  </span>
                  <span>{activeDeployment.provider_deployment_id || 'local'}</span>
                </div>
                <div className="flex flex-col gap-1 max-h-[260px] overflow-y-auto text-[11px] text-[#252525]">
                  {activeDeployment.logs.length === 0 ? (
                    <span className="text-[#92918A]">Waiting for provider logs...</span>
                  ) : (
                    activeDeployment.logs.map((log) => (
                      <div key={log.id} className="flex items-start gap-2">
                        <span className="text-[#92918A] select-none">&gt;</span>
                        <span className="break-all">{log.log_text}</span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </Card>
          ) : (
            <Card className="text-center py-16 flex flex-col items-center">
              <Rocket className="w-10 h-10 text-[#92918A] mb-3" />
              <div className="text-base font-bold text-[#252525]">No Deployments Yet</div>
              <p className="text-xs text-[#686761] mt-1 max-w-sm">
                Connect GitHub or upload project files on the left and deploy to Vercel.
              </p>
            </Card>
          )}

          {deployments.length > 0 && (
            <Card className="p-4">
              <h4 className="text-xs font-bold text-[#686761] uppercase tracking-wider mb-3">
                Deployment History ({deployments.length})
              </h4>
              <div className="flex flex-col gap-2">
                {deployments.map((d) => (
                  <div
                    key={d.id}
                    onClick={() => setActiveDeployment(d)}
                    className={`p-3 rounded-xl border flex items-center justify-between text-xs cursor-pointer ${
                      activeDeployment?.id === d.id
                        ? 'bg-[#FAF9F6] border-[#252525]'
                        : 'bg-white border-[#E2E0D9] hover:border-[#252525]/40'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-[#252525] flex items-center gap-1.5">
                        {d.status === 'Ready' && <CheckCircle2 className="w-3.5 h-3.5 text-[#252525]" />}
                        {d.project_name}
                      </div>
                      <div className="text-[11px] text-[#686761]">
                        {d.provider} • {d.repository_name} • {new Date(d.created_at).toLocaleString()}
                      </div>
                    </div>
                    <Badge
                      variant={
                        d.status === 'Ready'
                          ? 'emerald'
                          : d.status === 'Failed' || d.status === 'Cancelled'
                          ? 'rose'
                          : 'cyan'
                      }
                    >
                      {d.status}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
};

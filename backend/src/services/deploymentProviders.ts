import crypto from "node:crypto";
import { settings } from "../config/env.js";
import { HttpError } from "../middleware/errorHandler.js";

const GITHUB_API_BASE = "https://api.github.com";
const VERCEL_API_BASE = "https://api.vercel.com";

const FORBIDDEN_EXTENSIONS = new Set([
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bat",
  ".cmd",
  ".ps1",
  ".sh",
  ".msi",
]);

const SECRET_PATTERN =
  /(ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|Bearer\s+[A-Za-z0-9._\-]{10,}|VERCEL_[A-Z_]*=[A-Za-z0-9._\-]+)/gi;

export function sanitizeLogLine(text: string): string {
  if (!text) return "";
  return text.replace(SECRET_PATTERN, "[REDACTED]");
}

export function detectFramework(
  repoName: string,
  language?: string | null
): string {
  const r = (repoName || "").toLowerCase();
  if (r.includes("next")) return "Next.js";
  if (
    r.includes("vite") ||
    r.includes("react") ||
    language === "TypeScript" ||
    language === "JavaScript"
  ) {
    return "React / Vite";
  }
  if (r.includes("vue")) return "Vue.js";
  if (r.includes("python") || r.includes("fastapi") || language === "Python") {
    return "FastAPI / Python";
  }
  return "Static HTML / JavaScript";
}

export function mapVercelFramework(framework: string): string | null {
  const fw = (framework || "").toLowerCase();
  if (fw.includes("next")) return "nextjs";
  if (fw.includes("vite") || fw.includes("react")) return "vite";
  if (fw.includes("vue")) return "vue";
  return null;
}

export function mapVercelState(readyState?: string | null): string {
  const state = (readyState || "").toUpperCase();
  if (state === "QUEUED" || state === "INITIALIZING") return "Queued";
  if (state === "BUILDING") return "Building";
  if (state === "DEPLOYING") return "Deploying";
  if (state === "READY") return "Ready";
  if (state === "ERROR") return "Failed";
  if (state === "CANCELED") return "Cancelled";
  return "Queued";
}

export function validateUploadedFiles(
  files: Array<{ file?: string; data?: string }>
): void {
  let totalBytes = 0;
  for (const item of files) {
    const p = (item.file || "").replace(/\\/g, "/").trim();
    if (!p || p.startsWith("/") || p.split("/").includes("..")) {
      throw new HttpError(400, `Invalid file path: ${p}`);
    }
    const lower = p.toLowerCase();
    for (const ext of FORBIDDEN_EXTENSIONS) {
      if (lower.endsWith(ext)) {
        throw new HttpError(400, `Unsupported or unsafe file type: ${p}`);
      }
    }
    totalBytes += Buffer.byteLength(item.data || "", "utf8");
    if (totalBytes > 10 * 1024 * 1024) {
      throw new HttpError(400, "Uploaded files exceed 10 MB limit.");
    }
  }
}

export async function exchangeGithubOauthCode(code: string): Promise<string> {
  if (!settings.GITHUB_CLIENT_ID || !settings.GITHUB_CLIENT_SECRET) {
    throw new HttpError(
      400,
      "GitHub OAuth is not configured on the server (missing GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET). Use a GitHub Personal Access Token instead."
    );
  }
  let resp: Response;
  try {
    resp = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        client_id: settings.GITHUB_CLIENT_ID,
        client_secret: settings.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: settings.GITHUB_REDIRECT_URI,
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new HttpError(502, `GitHub OAuth request failed: ${String(err)}`);
  }
  const data = (await resp.json()) as {
    access_token?: string;
    error_description?: string;
  };
  if (resp.status !== 200 || !data.access_token) {
    throw new HttpError(
      400,
      data.error_description || "Failed to exchange GitHub OAuth code."
    );
  }
  return data.access_token;
}

export async function fetchGithubUser(token: string) {
  let resp: Response;
  try {
    resp = await fetch(`${GITHUB_API_BASE}/user`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new HttpError(502, `Unable to reach GitHub API: ${String(err)}`);
  }
  if (resp.status === 401) {
    throw new HttpError(401, "Invalid or expired GitHub access token.");
  }
  if (resp.status >= 400) {
    const text = await resp.text();
    throw new HttpError(
      400,
      `GitHub API error (${resp.status}): ${text.slice(0, 200)}`
    );
  }
  return (await resp.json()) as Record<string, unknown>;
}

export async function fetchGithubRepos(token: string) {
  let resp: Response;
  try {
    resp = await fetch(
      `${GITHUB_API_BASE}/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        signal: AbortSignal.timeout(20_000),
      }
    );
  } catch (err) {
    throw new HttpError(502, `Unable to reach GitHub API: ${String(err)}`);
  }
  if (resp.status === 401) {
    throw new HttpError(
      401,
      "GitHub token expired or revoked. Please reconnect GitHub."
    );
  }
  if (resp.status >= 400) {
    throw new HttpError(
      400,
      `Failed to list GitHub repositories (${resp.status}).`
    );
  }
  const items = (await resp.json()) as Array<Record<string, unknown>>;
  return items.map((r) => ({
    id: r.id,
    name: r.name,
    full_name: r.full_name,
    html_url: r.html_url,
    description: (r.description as string) || "",
    default_branch: (r.default_branch as string) || "main",
    language: (r.language as string) || null,
    private: Boolean(r.private),
    detected_framework: detectFramework(
      String(r.name || ""),
      (r.language as string) || null
    ),
  }));
}

export async function fetchGithubRepoDetail(token: string, fullName: string) {
  let resp: Response;
  try {
    resp = await fetch(`${GITHUB_API_BASE}/repos/${fullName}`, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
      },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new HttpError(
      502,
      `Unable to verify GitHub repository: ${String(err)}`
    );
  }
  if (resp.status === 404) {
    throw new HttpError(
      404,
      `GitHub repository '${fullName}' not found or access denied.`
    );
  }
  if (resp.status >= 400) {
    throw new HttpError(
      400,
      `GitHub repository check failed (${resp.status}).`
    );
  }
  return (await resp.json()) as Record<string, unknown>;
}

function vercelQuery(teamId?: string | null): string {
  const tid = (teamId || settings.VERCEL_TEAM_ID || "").trim();
  return tid ? `?teamId=${encodeURIComponent(tid)}` : "";
}

export async function verifyVercelToken(token: string) {
  let resp: Response;
  try {
    resp = await fetch(`${VERCEL_API_BASE}/v2/user`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    });
  } catch (err) {
    throw new HttpError(502, `Unable to reach Vercel API: ${String(err)}`);
  }
  if (resp.status === 401 || resp.status === 403) {
    throw new HttpError(401, "Invalid or expired Vercel Access Token.");
  }
  if (resp.status >= 400) {
    throw new HttpError(
      400,
      `Vercel token verification failed (${resp.status}).`
    );
  }
  const json = (await resp.json()) as { user?: Record<string, unknown> } & Record<string, unknown>;
  return json.user || json;
}

export async function createVercelDeployment(params: {
  token: string;
  teamId?: string | null;
  projectName: string;
  framework: string;
  buildSettings: Record<string, unknown>;
  gitSource?: Record<string, unknown>;
  files?: Array<Record<string, unknown>>;
  deploymentIdToRedeploy?: string;
}) {
  const sanitizedName =
    params.projectName
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "skillgen-app";

  const payload: Record<string, unknown> = {
    name: sanitizedName,
    target: "production",
  };

  const applyProjectSettings = () => {
    const ps: Record<string, unknown> = {};
    const fwSlug = mapVercelFramework(params.framework);
    if (fwSlug) ps.framework = fwSlug;
    if (params.buildSettings.build_command) {
      ps.buildCommand = params.buildSettings.build_command;
    }
    const outDir =
      params.buildSettings.output_dir || params.buildSettings.output_directory;
    if (outDir) ps.outputDirectory = outDir;
    if (params.buildSettings.install_command) {
      ps.installCommand = params.buildSettings.install_command;
    }
    if (Object.keys(ps).length > 0) payload.projectSettings = ps;
  };

  if (params.deploymentIdToRedeploy) {
    payload.deploymentId = params.deploymentIdToRedeploy;
  } else if (params.files) {
    payload.files = params.files;
    applyProjectSettings();
  } else if (params.gitSource) {
    payload.gitSource = params.gitSource;
    applyProjectSettings();
  } else {
    throw new HttpError(
      400,
      "Either gitSource or files is required for Vercel deployment."
    );
  }

  let resp: Response;
  try {
    resp = await fetch(
      `${VERCEL_API_BASE}/v13/deployments${vercelQuery(params.teamId)}`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${params.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000),
      }
    );
  } catch (err) {
    throw new HttpError(
      502,
      `Failed to contact Vercel deployment API: ${String(err)}`
    );
  }
  const text = await resp.text();
  const data = text ? (JSON.parse(text) as Record<string, unknown>) : {};
  if (resp.status >= 400) {
    const errMsg =
      ((data.error as Record<string, unknown>)?.message as string) ||
      text.slice(0, 300);
    throw new HttpError(
      400,
      `Vercel deployment rejected: ${sanitizeLogLine(errMsg)}`
    );
  }
  return data;
}

export async function getVercelDeployment(
  token: string,
  teamId: string | null | undefined,
  providerDeploymentId: string
) {
  let resp: Response;
  try {
    resp = await fetch(
      `${VERCEL_API_BASE}/v13/deployments/${providerDeploymentId}${vercelQuery(teamId)}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
  } catch (err) {
    throw new HttpError(
      502,
      `Unable to query Vercel deployment status: ${String(err)}`
    );
  }
  if (resp.status >= 400) {
    throw new HttpError(400, `Vercel status fetch failed (${resp.status}).`);
  }
  return (await resp.json()) as Record<string, unknown>;
}

export async function getVercelDeploymentEvents(
  token: string,
  teamId: string | null | undefined,
  providerDeploymentId: string
): Promise<string[]> {
  try {
    const q = vercelQuery(teamId);
    const sep = q ? "&" : "?";
    const resp = await fetch(
      `${VERCEL_API_BASE}/v3/deployments/${providerDeploymentId}/events${q}${sep}limit=50`,
      {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (resp.status >= 400) return [];
    const events = (await resp.json()) as unknown;
    if (!Array.isArray(events)) return [];
    const lines: string[] = [];
    for (const ev of events) {
      const obj = ev as { payload?: { text?: string }; text?: string };
      const txt = obj.payload?.text || obj.text || "";
      if (txt) lines.push(sanitizeLogLine(String(txt)));
    }
    return lines.slice(-40);
  } catch {
    return [];
  }
}

export async function deleteVercelDeployment(
  token: string,
  teamId: string | null | undefined,
  providerDeploymentId: string
): Promise<[boolean, string]> {
  try {
    const resp = await fetch(
      `${VERCEL_API_BASE}/v13/deployments/${providerDeploymentId}${vercelQuery(teamId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(15_000),
      }
    );
    if ([200, 204, 404].includes(resp.status)) {
      return [true, "Deleted from Vercel."];
    }
    return [false, `Vercel returned ${resp.status}`];
  } catch (err) {
    return [false, String(err)];
  }
}

export function verifyVercelWebhookSignature(
  rawBody: Buffer,
  signatureHeader?: string | null
): boolean {
  const secret = settings.VERCEL_WEBHOOK_SECRET.trim();
  if (!secret || !signatureHeader) return false;
  const expected = crypto
    .createHmac("sha1", secret)
    .update(rawBody)
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signatureHeader.trim(), "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

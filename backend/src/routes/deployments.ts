import { Router } from "express";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.js";
import { settings } from "../config/env.js";
import { prisma } from "../config/db.js";
import { asyncHandler, HttpError } from "../middleware/errorHandler.js";
import { decryptField, encryptField } from "../utils/security.js";
import { parseBody } from "../middleware/validate.js";
import {
  createVercelDeployment,
  deleteVercelDeployment,
  exchangeGithubOauthCode,
  fetchGithubRepoDetail,
  fetchGithubRepos,
  fetchGithubUser,
  getVercelDeployment,
  getVercelDeploymentEvents,
  mapVercelState,
  sanitizeLogLine,
  validateUploadedFiles,
  verifyVercelToken,
  verifyVercelWebhookSignature,
} from "../services/deploymentProviders.js";
import { serializeDeployment } from "../serializers/index.js";

const router = Router();

const RATE_LIMIT_MAX_DEPLOYMENTS = 5;
const RATE_LIMIT_WINDOW_MINUTES = 5;

const GithubConnectSchema = z.object({
  personal_access_token: z.string().optional().nullable(),
  code: z.string().optional().nullable(),
});

const HostingProviderConnectSchema = z.object({
  provider: z.string(),
  access_token: z.string().min(1),
  team_id: z.string().optional().nullable(),
});

const CreateDeploymentSchema = z.object({
  project_id: z.string().optional().nullable(),
  project_name: z.string().min(1),
  repository_name: z.string().min(1),
  branch: z.string().default("main"),
  framework: z.string().default("React / Vite"),
  provider: z.string().default("Vercel"),
  build_settings: z.record(z.unknown()).optional().default({}),
});

const DeployFilesSchema = z.object({
  project_id: z.string().optional().nullable(),
  project_name: z.string().min(1),
  framework: z.string().default("Static HTML / JavaScript"),
  provider: z.string().default("Vercel"),
  build_settings: z.record(z.unknown()).optional().default({}),
  files: z.array(
    z.object({
      file: z.string(),
      data: z.string(),
      encoding: z.string().optional().default("utf-8"),
    })
  ),
});

async function enforceRateLimit(userId: string) {
  const cutoff = new Date(Date.now() - RATE_LIMIT_WINDOW_MINUTES * 60 * 1000);
  const recentCount = await prisma.deployments.count({
    where: { user_id: userId, created_at: { gte: cutoff } },
  });
  if (recentCount >= RATE_LIMIT_MAX_DEPLOYMENTS) {
    throw new HttpError(
      429,
      `Deployment rate limit exceeded (${RATE_LIMIT_MAX_DEPLOYMENTS} deployments per ${RATE_LIMIT_WINDOW_MINUTES} minutes).`
    );
  }
}

async function resolveVercelCredentials(
  userId: string
): Promise<[string, string | null]> {
  const conn = await prisma.hosting_connections.findFirst({
    where: { user_id: userId, provider: "Vercel" },
  });
  if (conn) {
    const token = decryptField(conn.access_token_enc);
    if (token) return [token, conn.provider_team_id ?? null];
  }
  if (settings.VERCEL_API_TOKEN.trim()) {
    return [
      settings.VERCEL_API_TOKEN.trim(),
      settings.VERCEL_TEAM_ID.trim() || null,
    ];
  }
  throw new HttpError(
    400,
    "Vercel account is not connected. Please connect your Vercel Access Token in Hosting Settings (or configure VERCEL_API_TOKEN on the server)."
  );
}

router.get(
  "/status",
  requireAuth,
  asyncHandler(async (req, res) => {
    const [gh, hostingRows] = await Promise.all([
      prisma.github_accounts.findUnique({ where: { user_id: req.user!.id } }),
      prisma.hosting_connections.findMany({
        where: { user_id: req.user!.id },
      }),
    ]);

    const providers: Record<string, unknown> = {};
    for (const h of hostingRows) {
      providers[h.provider] = {
        is_connected: true,
        username: h.provider_username,
        team_id: h.provider_team_id,
        connected_at: h.connected_at,
      };
    }

    res.json({
      is_connected: gh !== null,
      github_username: gh?.github_username ?? null,
      avatar_url: gh?.avatar_url ?? null,
      connected_at: gh?.connected_at ?? null,
      github_oauth_configured: Boolean(
        settings.GITHUB_CLIENT_ID && settings.GITHUB_CLIENT_SECRET
      ),
      platform_vercel_configured: Boolean(settings.VERCEL_API_TOKEN),
      providers,
    });
  })
);

router.post(
  "/github/connect",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(GithubConnectSchema, req.body);
    let token = (data.personal_access_token || "").trim();
    if (!token && data.code) {
      token = await exchangeGithubOauthCode(data.code.trim());
    }
    if (!token) {
      throw new HttpError(
        400,
        "A valid GitHub Personal Access Token or OAuth code is required."
      );
    }

    const ghUser = await fetchGithubUser(token);
    const username = ghUser.login as string | undefined;
    if (!username) {
      throw new HttpError(400, "Could not resolve GitHub username from token.");
    }
    const avatar = (ghUser.avatar_url as string) || null;
    const encToken = encryptField(token) || "";

    await prisma.github_accounts.upsert({
      where: { user_id: req.user!.id },
      create: {
        user_id: req.user!.id,
        github_username: username,
        avatar_url: avatar,
        access_token_enc: encToken,
      },
      update: {
        github_username: username,
        avatar_url: avatar,
        access_token_enc: encToken,
      },
    });

    res.json({
      status: "success",
      message: `Connected GitHub account @${username}`,
      github_username: username,
      avatar_url: avatar,
    });
  })
);

router.post(
  "/github/disconnect",
  requireAuth,
  asyncHandler(async (req, res) => {
    await prisma.github_accounts.deleteMany({
      where: { user_id: req.user!.id },
    });
    res.json({ status: "success", message: "GitHub account disconnected." });
  })
);

router.get(
  "/github/repos",
  requireAuth,
  asyncHandler(async (req, res) => {
    const account = await prisma.github_accounts.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!account) {
      throw new HttpError(400, "GitHub account not connected yet.");
    }
    const token = decryptField(account.access_token_enc);
    if (!token) {
      throw new HttpError(
        401,
        "Stored GitHub token could not be decrypted. Please reconnect."
      );
    }
    res.json(await fetchGithubRepos(token));
  })
);

router.post(
  "/providers/connect",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(HostingProviderConnectSchema, req.body);
    if (data.provider !== "Vercel") {
      throw new HttpError(
        400,
        `${data.provider} integration is not yet enabled. Currently supported real provider: Vercel.`
      );
    }

    const vUser = await verifyVercelToken(data.access_token.trim());
    const vUsername =
      (vUser.username as string) || (vUser.email as string) || "vercel-user";
    const enc = encryptField(data.access_token.trim()) || "";
    const teamId = (data.team_id || "").trim() || null;

    await prisma.hosting_connections.upsert({
      where: {
        user_id_provider: { user_id: req.user!.id, provider: "Vercel" },
      },
      create: {
        user_id: req.user!.id,
        provider: "Vercel",
        provider_username: vUsername,
        provider_team_id: teamId,
        access_token_enc: enc,
      },
      update: {
        provider_username: vUsername,
        provider_team_id: teamId,
        access_token_enc: enc,
      },
    });

    res.json({
      status: "success",
      provider: "Vercel",
      username: vUsername,
      message: `Connected Vercel account (${vUsername}).`,
    });
  })
);

router.post(
  "/providers/disconnect",
  requireAuth,
  asyncHandler(async (req, res) => {
    const provider = (req.query.provider as string) || "Vercel";
    await prisma.hosting_connections.deleteMany({
      where: { user_id: req.user!.id, provider },
    });
    res.json({ status: "success", message: `${provider} account disconnected.` });
  })
);

router.post(
  "/deploy",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(CreateDeploymentSchema, req.body);
    if (data.provider !== "Vercel") {
      throw new HttpError(
        400,
        `${data.provider} is not configured yet. Please select Vercel for live deployment.`
      );
    }

    await enforceRateLimit(req.user!.id);

    const ghAccount = await prisma.github_accounts.findUnique({
      where: { user_id: req.user!.id },
    });
    if (!ghAccount) {
      throw new HttpError(
        400,
        "Connect your GitHub account before deploying a repository."
      );
    }
    const ghToken = decryptField(ghAccount.access_token_enc);
    if (!ghToken) {
      throw new HttpError(
        401,
        "Stored GitHub token invalid. Please reconnect GitHub."
      );
    }

    const repoDetail = await fetchGithubRepoDetail(
      ghToken,
      data.repository_name
    );
    const [vercelToken, teamId] = await resolveVercelCredentials(req.user!.id);

    const vResp = await createVercelDeployment({
      token: vercelToken,
      teamId,
      projectName: data.project_name,
      framework: data.framework,
      buildSettings: data.build_settings,
      gitSource: {
        type: "github",
        repoId: repoDetail.id,
        ref:
          data.branch || (repoDetail.default_branch as string) || "main",
      },
    });

    const mappedStatus = mapVercelState(
      (vResp.readyState as string) || (vResp.status as string)
    );
    const vUrl = vResp.url as string | undefined;
    const liveUrl =
      vUrl && mappedStatus === "Ready"
        ? vUrl.startsWith("https://")
          ? vUrl
          : `https://${vUrl}`
        : null;

    const dep = await prisma.deployments.create({
      data: {
        user_id: req.user!.id,
        project_id: data.project_id ?? null,
        project_name: data.project_name,
        repository_name: data.repository_name,
        branch: data.branch,
        framework: data.framework,
        provider: "Vercel",
        source_type: "github",
        provider_deployment_id: (vResp.id as string) ?? null,
        provider_project_id: (vResp.projectId as string) ?? null,
        provider_inspector_url: (vResp.inspectorUrl as string) ?? null,
        status: mappedStatus,
        live_url: liveUrl,
        build_settings: data.build_settings as object,
        deployment_logs: {
          create: {
            log_text: `Submitted deployment ${String(vResp.id || "")} to Vercel for ${data.repository_name}@${data.branch} (status: ${mappedStatus}).`,
          },
        },
      },
      include: { deployment_logs: true },
    });

    res.json(serializeDeployment(dep));
  })
);

router.post(
  "/deploy-files",
  requireAuth,
  asyncHandler(async (req, res) => {
    const data = parseBody(DeployFilesSchema, req.body);
    if (data.provider !== "Vercel") {
      throw new HttpError(
        400,
        `${data.provider} is not configured yet. Please select Vercel for live deployment.`
      );
    }

    await enforceRateLimit(req.user!.id);
    validateUploadedFiles(data.files);

    const [vercelToken, teamId] = await resolveVercelCredentials(req.user!.id);
    const vResp = await createVercelDeployment({
      token: vercelToken,
      teamId,
      projectName: data.project_name,
      framework: data.framework,
      buildSettings: data.build_settings,
      files: data.files,
    });

    const mappedStatus = mapVercelState(
      (vResp.readyState as string) || (vResp.status as string)
    );
    const vUrl = vResp.url as string | undefined;
    const liveUrl =
      vUrl && mappedStatus === "Ready"
        ? vUrl.startsWith("https://")
          ? vUrl
          : `https://${vUrl}`
        : null;

    const dep = await prisma.deployments.create({
      data: {
        user_id: req.user!.id,
        project_id: data.project_id ?? null,
        project_name: data.project_name,
        repository_name: `uploaded-files (${data.files.length} files)`,
        branch: "upload",
        framework: data.framework,
        provider: "Vercel",
        source_type: "files",
        provider_deployment_id: (vResp.id as string) ?? null,
        provider_project_id: (vResp.projectId as string) ?? null,
        provider_inspector_url: (vResp.inspectorUrl as string) ?? null,
        status: mappedStatus,
        live_url: liveUrl,
        build_settings: data.build_settings as object,
        deployment_logs: {
          create: {
            log_text: `Uploaded ${data.files.length} validated files to Vercel deployment ${String(vResp.id || "")} (status: ${mappedStatus}).`,
          },
        },
      },
      include: { deployment_logs: true },
    });

    res.json(serializeDeployment(dep));
  })
);

router.get(
  "/list",
  requireAuth,
  asyncHandler(async (req, res) => {
    const list = await prisma.deployments.findMany({
      where: { user_id: req.user!.id },
      include: { deployment_logs: true },
      orderBy: { created_at: "desc" },
    });
    res.json(list.map(serializeDeployment));
  })
);

router.get(
  "/:deploymentId/sync",
  requireAuth,
  asyncHandler(async (req, res) => {
    const d = await prisma.deployments.findFirst({
      where: { id: req.params.deploymentId, user_id: req.user!.id },
      include: { deployment_logs: true },
    });
    if (!d) throw new HttpError(404, "Deployment not found.");

    if (d.provider === "Vercel" && d.provider_deployment_id) {
      const [token, teamId] = await resolveVercelCredentials(req.user!.id);
      const vData = await getVercelDeployment(
        token,
        teamId,
        d.provider_deployment_id
      );
      const newStatus = mapVercelState(
        (vData.readyState as string) || (vData.status as string)
      );
      const url = vData.url as string | undefined;
      const liveUrl =
        url && newStatus === "Ready"
          ? url.startsWith("https://")
            ? url
            : `https://${url}`
          : d.live_url;
      const errorMessage =
        newStatus === "Failed"
          ? sanitizeLogLine(
              String(
                vData.errorMessage ||
                  vData.errorCode ||
                  "Build failed on Vercel."
              )
            )
          : newStatus === "Ready"
            ? null
            : d.error_message;

      const events = await getVercelDeploymentEvents(
        token,
        teamId,
        d.provider_deployment_id
      );
      const existingTexts = new Set(d.deployment_logs.map((l) => l.log_text));
      const newLogs = events
        .filter((line) => !existingTexts.has(line))
        .map((line) => ({ deployment_id: d.id, log_text: line }));

      if (newLogs.length > 0) {
        await prisma.deployment_logs.createMany({ data: newLogs });
      }

      const updated = await prisma.deployments.update({
        where: { id: d.id },
        data: {
          status: newStatus,
          live_url: liveUrl,
          provider_inspector_url:
            (vData.inspectorUrl as string) || d.provider_inspector_url,
          error_message: errorMessage,
        },
        include: { deployment_logs: true },
      });
      res.json(serializeDeployment(updated));
      return;
    }

    res.json(serializeDeployment(d));
  })
);

router.post(
  "/:deploymentId/redeploy",
  requireAuth,
  asyncHandler(async (req, res) => {
    const orig = await prisma.deployments.findFirst({
      where: { id: req.params.deploymentId, user_id: req.user!.id },
    });
    if (!orig) throw new HttpError(404, "Deployment not found.");
    if (orig.provider !== "Vercel" || !orig.provider_deployment_id) {
      throw new HttpError(
        400,
        "Only Vercel deployments with a provider deployment ID can be redeployed."
      );
    }

    await enforceRateLimit(req.user!.id);
    const [token, teamId] = await resolveVercelCredentials(req.user!.id);
    const buildSettings =
      orig.build_settings && typeof orig.build_settings === "object"
        ? (orig.build_settings as Record<string, unknown>)
        : {};

    const vResp = await createVercelDeployment({
      token,
      teamId,
      projectName: orig.project_name,
      framework: orig.framework,
      buildSettings,
      deploymentIdToRedeploy: orig.provider_deployment_id,
    });

    const mappedStatus = mapVercelState(
      (vResp.readyState as string) || (vResp.status as string)
    );
    const vUrl = vResp.url as string | undefined;
    const liveUrl =
      vUrl && mappedStatus === "Ready"
        ? vUrl.startsWith("https://")
          ? vUrl
          : `https://${vUrl}`
        : null;

    const newDep = await prisma.deployments.create({
      data: {
        user_id: req.user!.id,
        project_id: orig.project_id,
        project_name: orig.project_name,
        repository_name: orig.repository_name,
        branch: orig.branch,
        framework: orig.framework,
        provider: "Vercel",
        source_type: orig.source_type,
        provider_deployment_id: (vResp.id as string) ?? null,
        provider_project_id: (vResp.projectId as string) ?? null,
        provider_inspector_url: (vResp.inspectorUrl as string) ?? null,
        status: mappedStatus,
        live_url: liveUrl,
        build_settings: buildSettings as object,
        deployment_logs: {
          create: {
            log_text: `Triggered redeployment ${String(vResp.id || "")} from ${orig.provider_deployment_id} (status: ${mappedStatus}).`,
          },
        },
      },
      include: { deployment_logs: true },
    });

    res.json(serializeDeployment(newDep));
  })
);

router.delete(
  "/:deploymentId",
  requireAuth,
  asyncHandler(async (req, res) => {
    const d = await prisma.deployments.findFirst({
      where: { id: req.params.deploymentId, user_id: req.user!.id },
    });
    if (!d) throw new HttpError(404, "Deployment not found.");

    let providerMsg = "Local deployment deleted.";
    if (d.provider === "Vercel" && d.provider_deployment_id) {
      try {
        const [token, teamId] = await resolveVercelCredentials(req.user!.id);
        const [ok, msg] = await deleteVercelDeployment(
          token,
          teamId,
          d.provider_deployment_id
        );
        providerMsg = ok ? msg : `Local deleted; provider note: ${msg}`;
      } catch {
        // ignore missing credentials on delete
      }
    }

    await prisma.deployments.delete({ where: { id: d.id } });
    res.json({ status: "success", message: providerMsg });
  })
);

router.post(
  "/webhooks/vercel",
  asyncHandler(async (req, res) => {
    const sig = req.headers["x-vercel-signature"] as string | undefined;
    const rawBody =
      (req as unknown as { rawBody?: Buffer }).rawBody ||
      Buffer.from(JSON.stringify(req.body || {}), "utf8");

    if (!verifyVercelWebhookSignature(rawBody, sig)) {
      throw new HttpError(
        401,
        "Invalid or unconfigured Vercel webhook signature."
      );
    }

    const payload = (req.body || {}) as {
      type?: string;
      payload?: { deployment?: Record<string, unknown> };
    };
    const eventType = payload.type || "";
    const depData = payload.payload?.deployment || {};
    const providerDepId = depData.id as string | undefined;
    if (!providerDepId) {
      res.json({ received: true, ignored: "no deployment id" });
      return;
    }

    const d = await prisma.deployments.findFirst({
      where: { provider_deployment_id: providerDepId },
    });
    if (!d) {
      res.json({ received: true, ignored: "unknown deployment" });
      return;
    }

    let nextStatus = d.status;
    let liveUrl = d.live_url;
    let errorMessage = d.error_message;

    if (eventType.includes("succeeded") || eventType.includes("ready")) {
      nextStatus = "Ready";
      const u = depData.url as string | undefined;
      if (u) liveUrl = u.startsWith("https://") ? u : `https://${u}`;
      errorMessage = null;
    } else if (eventType.includes("error")) {
      nextStatus = "Failed";
      errorMessage = sanitizeLogLine(
        String(depData.errorMessage || "Build failed on Vercel.")
      );
    } else if (eventType.includes("canceled")) {
      nextStatus = "Cancelled";
    } else if (eventType.includes("created")) {
      nextStatus = "Building";
    }

    await prisma.$transaction([
      prisma.deployments.update({
        where: { id: d.id },
        data: { status: nextStatus, live_url: liveUrl, error_message: errorMessage },
      }),
      prisma.deployment_logs.create({
        data: {
          deployment_id: d.id,
          log_text: `Webhook event '${eventType}' -> status ${nextStatus}.`,
        },
      }),
    ]);

    res.json({ received: true, deployment_id: d.id, status: nextStatus });
  })
);

export default router;

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type BackendHealthResponse,
  type CreativeDirectionCardDTO,
  type StudioJobSummary,
  type StudioProduceRequest,
  type StudioProductionResult,
  StudioApiClientError,
  createStudioApiClient
} from "@artforge/shared";
import {
  type ClientEnv,
  loadClientEnv,
  resolveBrowserApiBaseUrl
} from "../config/client-env.js";

function readViteImportMetaEnv(): Record<string, string | undefined> {
  const meta = import.meta as unknown as {
    env?: Record<string, string | undefined>;
  };
  return meta.env ?? {};
}

export type BackendConnectionState =
  | "CONNECTING"
  | "HEALTHY_OFFLINE_DETERMINISTIC"
  | "HEALTHY_LIVE"
  | "UNREACHABLE";

export interface StudioBackendState {
  readonly clientEnv: ClientEnv;
  readonly resolvedApiBaseUrl: string;
  readonly connectionState: BackendConnectionState;
  readonly loading: boolean;
  readonly health: BackendHealthResponse | null;
  readonly directions: readonly CreativeDirectionCardDTO[];
  readonly recentJobs: readonly StudioJobSummary[];
  readonly errorMessage: string | null;
  readonly lastCheckedAtIso: string | null;
  refresh(): Promise<void>;
  fetchDirectionDetail(slug: string): Promise<CreativeDirectionCardDTO>;
  produceStudio(request: StudioProduceRequest): Promise<StudioProductionResult>;
}

export function useStudioBackend(): StudioBackendState {
  const rawEnv = useMemo(() => readViteImportMetaEnv(), []);
  const clientEnv = useMemo(() => loadClientEnv(rawEnv), [rawEnv]);
  const resolvedEndpoints = useMemo(
    () =>
      resolveBrowserApiBaseUrl(
        rawEnv,
        typeof window !== "undefined" ? window.location : null
      ),
    [rawEnv]
  );

  const [activeBaseUrl, setActiveBaseUrl] = useState<string>(
    resolvedEndpoints.primaryBaseUrl
  );
  const [loading, setLoading] = useState(true);
  const [health, setHealth] = useState<BackendHealthResponse | null>(null);
  const [directions, setDirections] = useState<
    readonly CreativeDirectionCardDTO[]
  >([]);
  const [recentJobs, setRecentJobs] = useState<readonly StudioJobSummary[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [lastCheckedAtIso, setLastCheckedAtIso] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);

    const candidates =
      resolvedEndpoints.primaryBaseUrl ===
      resolvedEndpoints.directFallbackBaseUrl
        ? [resolvedEndpoints.primaryBaseUrl]
        : [
            resolvedEndpoints.primaryBaseUrl,
            resolvedEndpoints.directFallbackBaseUrl
          ];

    let lastErr: unknown = null;

    for (const candidateUrl of candidates) {
      try {
        const candidateClient = createStudioApiClient({
          baseUrl: candidateUrl
        });
        const [healthRes, catalogRes, jobsRes] = await Promise.all([
          candidateClient.getHealth(),
          candidateClient.listCreativeDirections(),
          candidateClient.listStudioJobs().catch(() => ({ jobs: [] }))
        ]);
        setActiveBaseUrl(candidateUrl);
        setHealth(healthRes);
        setDirections(catalogRes.directions);
        setRecentJobs(jobsRes.jobs);
        setLastCheckedAtIso(new Date().toISOString());
        setLoading(false);
        return;
      } catch (err) {
        lastErr = err;
      }
    }

    setHealth(null);
    setDirections([]);
    setRecentJobs([]);
    setLastCheckedAtIso(new Date().toISOString());
    if (lastErr instanceof StudioApiClientError) {
      setErrorMessage(
        `${lastErr.message} Confirma que o servidor ARTFORGE AI está activo.`
      );
    } else {
      setErrorMessage(
        lastErr instanceof Error
          ? lastErr.message
          : "Não foi possível estabelecer ligação ao servidor ARTFORGE AI."
      );
    }
    setLoading(false);
  }, [resolvedEndpoints]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const fetchDirectionDetail = useCallback(
    async (slug: string) => {
      const client = createStudioApiClient({ baseUrl: activeBaseUrl });
      return client.getCreativeDirectionBySlug(slug);
    },
    [activeBaseUrl]
  );

  const produceStudio = useCallback(
    async (request: StudioProduceRequest): Promise<StudioProductionResult> => {
      const client = createStudioApiClient({ baseUrl: activeBaseUrl });
      const result = await client.produceStudioAsset(request);
      setRecentJobs((prev) => {
        const summary: StudioJobSummary = {
          jobId: result.jobId,
          objectiveId: result.objectiveId,
          directionId: result.directionId,
          title: result.creativeConceptTitle,
          runtimeMode: result.runtimeMode,
          engineSource: result.engineSource,
          createdAtIso: result.createdAtIso
        };
        return [summary, ...prev.filter((j) => j.jobId !== result.jobId)].slice(
          0,
          50
        );
      });
      return result;
    },
    [activeBaseUrl]
  );

  const connectionState: BackendConnectionState = loading
    ? "CONNECTING"
    : health
      ? health.runtimeMode === "live"
        ? "HEALTHY_LIVE"
        : "HEALTHY_OFFLINE_DETERMINISTIC"
      : "UNREACHABLE";

  return {
    clientEnv,
    resolvedApiBaseUrl: activeBaseUrl,
    connectionState,
    loading,
    health,
    directions,
    recentJobs,
    errorMessage,
    lastCheckedAtIso,
    refresh,
    fetchDirectionDetail,
    produceStudio
  };
}

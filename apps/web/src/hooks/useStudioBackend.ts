import { useCallback, useEffect, useMemo, useState } from "react";
import {
  type BackendHealthResponse,
  type CreativeDirectionCardDTO,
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
  readonly errorMessage: string | null;
  readonly lastCheckedAtIso: string | null;
  refresh(): Promise<void>;
  fetchDirectionDetail(slug: string): Promise<CreativeDirectionCardDTO>;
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
        const [healthRes, catalogRes] = await Promise.all([
          candidateClient.getHealth(),
          candidateClient.listCreativeDirections()
        ]);
        setActiveBaseUrl(candidateUrl);
        setHealth(healthRes);
        setDirections(catalogRes.directions);
        setLastCheckedAtIso(new Date().toISOString());
        setLoading(false);
        return;
      } catch (err) {
        lastErr = err;
      }
    }

    setHealth(null);
    setDirections([]);
    setLastCheckedAtIso(new Date().toISOString());
    if (lastErr instanceof StudioApiClientError) {
      setErrorMessage(
        `${lastErr.message} Confirma que o serviço backend está ativo na porta 8081 ("npm run dev:api").`
      );
    } else {
      setErrorMessage(
        lastErr instanceof Error
          ? lastErr.message
          : "Não foi possível estabelecer ligação ao backend ARTFORGE AI (porta 8081)."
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
    errorMessage,
    lastCheckedAtIso,
    refresh,
    fetchDirectionDetail
  };
}

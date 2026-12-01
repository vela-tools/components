import { useQuery } from "@tanstack/react-query";
import { useNgsiContext } from "../runtime/ngsiContext";
import { ngsiKeys } from "../runtime/queryKeys";
import type { SourceIdentity } from "../types";

export type SourceIdentityResult = {
    identity: SourceIdentity | null;
    isLoading: boolean;
};

export function useSourceIdentity(): SourceIdentityResult {
    const { adapters, broker } = useNgsiContext();
    const { data, isLoading } = useQuery({
        queryKey: ngsiKeys.sourceIdentity(broker.id),
        queryFn: async ({ signal }) => (await adapters.brokerInfo?.sourceIdentity({ signal })) ?? null,
        enabled: adapters.brokerInfo !== undefined,
        retry: false,
    });
    return { identity: data ?? null, isLoading };
}

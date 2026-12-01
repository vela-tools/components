import { useQueries, type UseQueryResult } from "@tanstack/react-query";
import { useNgsiContext } from "../runtime/ngsiContext";
import { ngsiKeys } from "../runtime/queryKeys";
import type { EntityTypeInfo, EntityTypeRef } from "../types";

export type TypeDetailsResult = {
    details: EntityTypeInfo[];
    isLoading: boolean;
};

function combine(results: UseQueryResult<EntityTypeInfo | null>[]): TypeDetailsResult {
    return {
        details: results.flatMap((r) => (r.data ? [r.data] : [])),
        isLoading: results.some((r) => r.isLoading),
    };
}

export function useTypeDetails(types: readonly EntityTypeRef[]): TypeDetailsResult {
    const { adapters, broker } = useNgsiContext();
    const supported = adapters.entities.typeDetails !== undefined;
    return useQueries({
        queries: types.map((type) => ({
            queryKey: ngsiKeys.typeDetails(broker.id, type),
            queryFn: async ({ signal }: { signal: AbortSignal }) =>
                (await adapters.entities.typeDetails?.(type, { signal })) ?? null,
            enabled: supported,
            staleTime: Infinity,
        })),
        combine,
    });
}

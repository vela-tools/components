import { useQuery } from "@tanstack/react-query";
import { useNgsiContext } from "../runtime/ngsiContext";
import { ngsiKeys } from "../runtime/queryKeys";

const NO_CONTEXTS: string[] = [];

export function useBrokerContexts(): string[] {
    const { adapters, broker } = useNgsiContext();
    const { data } = useQuery({
        queryKey: ngsiKeys.contexts(broker.id),
        queryFn: async ({ signal }) => (await adapters.brokerInfo?.listContexts({ signal })) ?? NO_CONTEXTS,
        enabled: adapters.brokerInfo !== undefined,
        retry: false,
        staleTime: 5 * 60_000,
    });
    return data ?? NO_CONTEXTS;
}

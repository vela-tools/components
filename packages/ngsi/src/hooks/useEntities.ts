import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { EntityReadOptions } from "../adapters";
import { useNgsiContext } from "../runtime/ngsiContext";
import { ngsiKeys } from "../runtime/queryKeys";
import type { EntityQuery } from "../types";
import { useNgsiSelector } from "./useNgsiSelector";

export function useEntities(query?: EntityQuery, read?: Pick<EntityReadOptions, "sysAttrs">) {
    const { adapters, broker } = useNgsiContext();
    const active = useNgsiSelector((s) => s.query);
    const storeSysAttrs = useNgsiSelector((s) => s.sysAttrs);
    const resolved = query ?? active;
    const sysAttrs = read?.sysAttrs ?? storeSysAttrs;

    return useQuery({
        queryKey: ngsiKeys.entities(broker.id, resolved, { sysAttrs }),
        queryFn: ({ signal }) => adapters.entities.queryEntities(resolved, { signal, sysAttrs }),
        placeholderData: keepPreviousData,
    });
}

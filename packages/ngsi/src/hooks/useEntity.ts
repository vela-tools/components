import { useQuery } from "@tanstack/react-query";
import type { EntityReadOptions } from "../adapters";
import { useNgsiContext } from "../runtime/ngsiContext";
import { ngsiKeys } from "../runtime/queryKeys";
import { useNgsiSelector } from "./useNgsiSelector";

export function useEntity(id?: string | null, read?: EntityReadOptions) {
    const { adapters, broker } = useNgsiContext();
    const selectedId = useNgsiSelector((s) => s.entityId);
    const storeSysAttrs = useNgsiSelector((s) => s.sysAttrs);
    const queryLang = useNgsiSelector((s) => s.query.lang);
    const entityId = id !== undefined ? id : selectedId;
    const options: EntityReadOptions = {
        sysAttrs: read?.sysAttrs ?? storeSysAttrs,
        lang: read?.lang ?? queryLang,
        format: read?.format,
    };

    return useQuery({
        queryKey: ngsiKeys.entity(broker.id, entityId, options),
        queryFn: ({ signal }) => adapters.entities.getEntity(entityId as string, { signal, ...options }),
        enabled: entityId != null,
    });
}

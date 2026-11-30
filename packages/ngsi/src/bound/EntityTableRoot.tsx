import { useCallback, useMemo, useState, type ReactNode } from "react";
import { hashKey } from "@tanstack/react-query";
import { EntityTableProvider, generateTypeColors, type EntityTableContextValue } from "@vela-tools/ui";
import { useEntities } from "../hooks/useEntities";
import { useNgsiCommands } from "../hooks/useNgsi";
import { useNgsiSelector } from "../hooks/useNgsiSelector";
import type { EntityQuery, EntityTypeRef, NgsiLdEntity } from "../types";
import { errorMessage } from "./errorMessage";
import { useSelectionMode, type SelectionMode } from "./useSelectionMode";

export type EntityTableRootProps = {
    types?: EntityTypeRef[];
    query?: EntityQuery;
    selection?: SelectionMode;
    selectedId?: string | null;
    onSelect?: (id: string | null) => void;
    defaultColumns?: string[];
    typeColors?: Record<string, string>;
    autoGenerateTypeColors?: boolean;
    pageSize?: number;
    children: ReactNode;
};

const DEFAULT_COLUMNS = ["id", "type"];
const NO_ENTITIES: NgsiLdEntity[] = [];

export function EntityTableRoot({
    types,
    query,
    selection = "shared",
    selectedId: controlledId,
    onSelect,
    defaultColumns = DEFAULT_COLUMNS,
    typeColors,
    autoGenerateTypeColors = false,
    pageSize = 10,
    children,
}: EntityTableRootProps) {
    const active = useNgsiSelector((s) => s.query);
    const resolved = useMemo(() => {
        const base = query ?? active;
        return types ? { ...base, types } : base;
    }, [query, active, types]);
    const scopeKey = hashKey([resolved, pageSize]);
    const [paging, setPaging] = useState({ scopeKey, page: 1 });
    const requested = paging.scopeKey === scopeKey ? paging.page : 1;
    const paged = useMemo(
        () => ({ ...resolved, limit: pageSize, offset: (requested - 1) * pageSize }),
        [resolved, pageSize, requested],
    );
    const result = useEntities(paged);
    const entities = result.data?.entities ?? NO_ENTITIES;
    const total = result.data?.total;
    const lastPage = total === undefined ? undefined : Math.max(1, Math.ceil(total / pageSize));
    const page = lastPage === undefined ? requested : Math.min(requested, lastPage);
    if (page !== paging.page || paging.scopeKey !== scopeKey) setPaging({ scopeKey, page });
    const setPage = useCallback((next: number) => setPaging({ scopeKey, page: Math.max(1, next) }), [scopeKey]);
    const sharedId = useNgsiSelector((s) => s.entityId);
    const sysAttrs = useNgsiSelector((s) => s.sysAttrs);
    const { selectEntity, setSysAttrs: setStoreSysAttrs } = useNgsiCommands();
    const setSysAttrs = useCallback((on: boolean) => void setStoreSysAttrs(on), [setStoreSysAttrs]);

    const [columns, setColumns] = useState(defaultColumns);
    const [showFilters, setShowFilters] = useState(false);

    const selectShared = useCallback((id: string | null) => void selectEntity(id), [selectEntity]);
    const { selectedId, select } = useSelectionMode({
        mode: selection,
        controlledId,
        onSelect,
        sharedId,
        selectShared,
    });

    const colors = useMemo(
        () => (autoGenerateTypeColors ? generateTypeColors([...new Set(entities.map((e) => e.type))]) : typeColors),
        [autoGenerateTypeColors, entities, typeColors],
    );

    const value = useMemo<EntityTableContextValue>(
        () => ({
            entities,
            defaultColumns,
            columns,
            setColumns,
            selectedId,
            select,
            showFilters,
            setShowFilters,
            sysAttrs,
            setSysAttrs,
            typeColors: colors,
            pageSize,
            page,
            total,
            setPage,
            stale: result.isFetching && (result.isPlaceholderData || result.isPending),
            error: result.error ? errorMessage(result.error) : null,
        }),
        [
            entities,
            defaultColumns,
            columns,
            selectedId,
            select,
            showFilters,
            sysAttrs,
            setSysAttrs,
            colors,
            pageSize,
            page,
            total,
            setPage,
            result.isFetching,
            result.isPlaceholderData,
            result.isPending,
            result.error,
        ],
    );

    return <EntityTableProvider value={value}>{children}</EntityTableProvider>;
}

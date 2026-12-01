import {
    generateTypeColors,
    newQueryCondition,
    type QueryBuilderAttributes,
    type QueryBuilderDraft,
    type QueryBuilderEntityIds,
    type QueryBuilderSavedItem,
    type QueryBuilderType,
} from "@vela-tools/ui";
import {
    buildNgsiQuery,
    conditionText,
    isCompleteCondition,
    parseConditions,
    parseNgsiQuery,
    QueryParseError,
} from "../../query/ngsiQuery";
import { fullType } from "../../query/params";
import type { EntityQuery, EntityTypeInfo, EntityTypeRef, SavedQuery } from "../../types";

const SEPARATOR = "|";

export const typeKey = (ref: EntityTypeRef): string => `${ref.contextUri ?? ""}${SEPARATOR}${ref.type}`;

export function refFromKey(key: string): EntityTypeRef {
    const at = key.lastIndexOf(SEPARATOR);
    const contextUri = at < 0 ? "" : key.slice(0, at);
    const type = at < 0 ? key : key.slice(at + 1);
    return contextUri ? { type, contextUri } : { type };
}

type TypeAttribute = EntityTypeInfo["attributes"][number];

const inConditions = (a: TypeAttribute) =>
    a.kinds ? a.kinds.some((kind) => kind !== "JsonProperty") : a.kind === "Property";

export function toBuilderTypes(infos: EntityTypeInfo[], details: EntityTypeInfo[] = []): QueryBuilderType[] {
    const colors = generateTypeColors(infos.map((info) => info.type.type));
    const detailsOf = new Map(details.map((d) => [fullType(d.type), d.attributes]));
    return infos.map((info) => {
        const attributes = detailsOf.get(fullType(info.type)) ?? info.attributes;
        const known = attributes.flatMap((a) => (a.kinds ? [[a.name, a.kinds] as const] : []));
        return {
            key: typeKey(info.type),
            label: info.type.type,
            count: info.count,
            color: colors[info.type.type],
            properties: attributes.filter(inConditions).map((a) => a.name),
            attributes: [...new Set([...info.attributes, ...attributes].map((a) => a.name))],
            ...(known.length > 0 && { attributeKinds: Object.fromEntries(known) }),
        };
    });
}

export function emptyDraft(): QueryBuilderDraft {
    return { typeKeys: [], mode: "builder", conditions: [newQueryCondition()], text: "", geo: null };
}

export type DraftResult = { ok: true; query: EntityQuery } | { ok: false; error: string };

export function conditionProperties(draft: QueryBuilderDraft): string[] {
    if (draft.mode !== "builder") return [];
    return [...new Set(draft.conditions.filter(isCompleteCondition).map((c) => c.property))];
}

export function clearConditions(draft: QueryBuilderDraft): QueryBuilderDraft {
    return { ...draft, conditions: [newQueryCondition()] };
}

function entityIdsQuery(entityIds: QueryBuilderEntityIds | undefined): Pick<EntityQuery, "ids" | "idPattern"> {
    if (!entityIds) return {};
    if (entityIds.mode === "pattern") {
        const idPattern = entityIds.value.trim();
        return idPattern ? { idPattern } : {};
    }
    const ids = entityIds.value.split(/[\s,]+/).filter(Boolean);
    return ids.length ? { ids } : {};
}

function attributesQuery(attributes: QueryBuilderAttributes | undefined): Pick<EntityQuery, "pick" | "omit"> {
    const names = attributes?.names.map((n) => n.trim()).filter(Boolean) ?? [];
    if (!attributes || !names.length) return {};
    return attributes.mode === "pick" ? { pick: names } : { omit: names };
}

function builderQuery(draft: QueryBuilderDraft): EntityQuery {
    const query: EntityQuery = {};
    if (draft.typeKeys.length) query.types = draft.typeKeys.map(refFromKey);
    Object.assign(query, entityIdsQuery(draft.entityIds));
    const q = draft.conditions.filter(isCompleteCondition).map(conditionText).join(";");
    if (q) query.q = q;
    if (draft.geo) query.geo = { ...draft.geo };
    Object.assign(query, attributesQuery(draft.attributes));
    return query;
}

export function draftToQuery(draft: QueryBuilderDraft, knownTypes: EntityTypeRef[] = []): DraftResult {
    if (draft.mode === "builder") return { ok: true, query: builderQuery(draft) };
    try {
        return { ok: true, query: parseNgsiQuery(draft.text.trim(), knownTypes) };
    } catch (error) {
        if (error instanceof QueryParseError) return { ok: false, error: error.message };
        throw error;
    }
}

export function previewOf(draft: QueryBuilderDraft): string {
    if (draft.mode === "text") return draft.text;
    return buildNgsiQuery(builderQuery(draft));
}

const IN_BUILDER: Record<keyof EntityQuery, boolean> = {
    types: true,
    ids: true,
    idPattern: true,
    q: true,
    scopeQ: false,
    geo: true,
    geoShape: false,
    geoproperty: false,
    pick: true,
    omit: true,
    lang: false,
    limit: false,
    offset: false,
    extra: false,
};

const onlyBuilderMembers = (query: EntityQuery) =>
    (Object.keys(query) as (keyof EntityQuery)[]).every((key) => query[key] === undefined || IN_BUILDER[key]) &&
    !(query.ids && query.idPattern) &&
    !(query.pick && query.omit);

function entityIdsDraft({ ids, idPattern }: EntityQuery): Pick<QueryBuilderDraft, "entityIds"> {
    if (ids?.length) return { entityIds: { mode: "ids", value: ids.join(", ") } };
    return idPattern ? { entityIds: { mode: "pattern", value: idPattern } } : {};
}

function attributesDraft({ pick, omit }: EntityQuery): Pick<QueryBuilderDraft, "attributes"> {
    if (pick?.length) return { attributes: { mode: "pick", names: [...pick] } };
    return omit?.length ? { attributes: { mode: "omit", names: [...omit] } } : {};
}

export function queryToDraft(query: EntityQuery): QueryBuilderDraft {
    const typeKeys = (query.types ?? []).map(typeKey);
    const geo = query.geo ? { ...query.geo } : null;
    const rows = query.q ? parseConditions(query.q) : [];
    const rebuilt = rows.map(conditionText).join(";");
    const fitsRows = !query.q || (!/[|()]/.test(query.q) && rebuilt === query.q.trim());
    const fitsBuilder = fitsRows && onlyBuilderMembers(query);
    const conditions = rows.length ? rows.map((r) => newQueryCondition(r)) : [newQueryCondition()];
    const members = { ...entityIdsDraft(query), ...attributesDraft(query) };

    if (fitsBuilder) return { typeKeys, mode: "builder", conditions, text: "", geo, ...members };
    return { typeKeys, mode: "text", conditions, text: buildNgsiQuery(query), geo, ...members };
}

export function followActiveQuery(draft: QueryBuilderDraft, active: EntityQuery): QueryBuilderDraft {
    if (draft.mode === "text") return draft;
    return { ...draft, typeKeys: (active.types ?? []).map(typeKey), geo: active.geo ? { ...active.geo } : null };
}

export function toSavedItem(saved: SavedQuery): QueryBuilderSavedItem {
    const { types, q, geo } = saved.query;
    const parts = [types?.length ? types.map((t) => t.type).join(", ") : "(all types)"];
    if (q) parts.push(q);
    if (geo) parts.push(`${geo.label ?? `${geo.lat}, ${geo.lon}`} ${geo.radiusKm} km`);
    return { id: saved.id, name: saved.name, createdAt: saved.createdAt, description: parts.join(" · ") };
}

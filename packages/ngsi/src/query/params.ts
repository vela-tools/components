import type { EntityQuery, EntityTypeRef } from "../types";

type Param = [name: string, value: string];

type ParamWriters = { [K in keyof EntityQuery]-?: (value: NonNullable<EntityQuery[K]>) => Param[] };

export const fullType = (t: EntityTypeRef) => `${t.contextUri ?? ""}${t.type}`;

const GEO_PARAMS = ["georel", "geometry", "coordinates"] as const;

const MEMBER_PARAMS = {
    types: ["type"],
    ids: ["id"],
    idPattern: ["idPattern"],
    q: ["q"],
    scopeQ: ["scopeQ"],
    geo: GEO_PARAMS,
    geoShape: GEO_PARAMS,
    geoproperty: ["geoproperty"],
    pick: ["pick"],
    omit: ["omit"],
    lang: ["lang"],
    limit: ["limit"],
    offset: ["offset"],
    extra: [],
} as const satisfies Record<keyof EntityQuery, readonly string[]>;

export const MODELLED_PARAMS: ReadonlySet<string> = new Set(Object.values(MEMBER_PARAMS).flat());

const list = (name: string, values: string[]): Param[] => (values.length ? [[name, values.join(",")]] : []);

const text = (name: string, value: string): Param[] => (value ? [[name, value]] : []);

function hasTopLevelOr(q: string): boolean {
    let depth = 0;
    let quoted = false;
    for (let i = 0; i < q.length; i++) {
        const c = q[i];
        if (c === "\\" && quoted) i++;
        else if (c === '"') quoted = !quoted;
        else if (quoted) continue;
        else if (c === "(") depth++;
        else if (c === ")") depth--;
        else if (c === "|" && depth === 0) return true;
    }
    return false;
}

const ENTITY_MEMBERS = ["id", "type"];

export function brokerQuery(query: EntityQuery): EntityQuery {
    const q = query.q?.trim();
    const pick = query.pick?.filter((a) => !ENTITY_MEMBERS.includes(a)) ?? [];
    const safe = { ...query };
    if (q && hasTopLevelOr(q)) safe.q = `(${q})`;
    if (pick.length) safe.pick = [...ENTITY_MEMBERS, ...pick];
    return safe;
}

const WRITERS: ParamWriters = {
    types: (types) => list("type", types.map(fullType)),
    ids: (ids) => list("id", ids),
    idPattern: (pattern) => text("idPattern", pattern),
    q: (q) => text("q", q.trim()),
    scopeQ: (scopeQ) => text("scopeQ", scopeQ),
    geo: (geo) => [
        ["geometry", "Point"],
        ["coordinates", JSON.stringify([geo.lon, geo.lat])],
        ["georel", `near;maxDistance==${Math.round(geo.radiusKm * 1000)}`],
    ],
    geoShape: (shape) => [
        ["geometry", shape.geometry],
        ["coordinates", JSON.stringify(shape.coordinates)],
        ["georel", shape.georel],
    ],
    geoproperty: (name) => text("geoproperty", name),
    pick: (pick) => list("pick", pick),
    omit: (omit) => list("omit", omit),
    lang: (lang) => text("lang", lang),
    limit: (limit) => [["limit", String(limit)]],
    offset: (offset) => [["offset", String(offset)]],
    extra: (extra) => Object.entries(extra),
};

export function toNgsiParams(query: EntityQuery): Record<string, string> {
    const params: Record<string, string> = {};
    for (const key of Object.keys(WRITERS) as (keyof EntityQuery)[]) {
        const value = query[key];
        if (value === undefined || key === "extra") continue;
        const write = WRITERS[key] as (v: typeof value) => Param[];
        for (const [name, v] of write(value)) params[name] = v;
    }
    for (const [name, v] of WRITERS.extra(query.extra ?? {})) if (!(name in params)) params[name] = v;
    return params;
}

export function hasEntitySelector(query: EntityQuery): boolean {
    return !!(
        query.types?.length ||
        query.ids?.length ||
        query.q?.trim() ||
        query.geo ||
        query.geoShape ||
        query.pick?.length
    );
}

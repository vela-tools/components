import type { EntityQuery, EntityTypeRef, GeoShapeGeometry } from "../types";
import { fullType, MODELLED_PARAMS, toNgsiParams } from "./params";

export type QueryCondition = { property: string; operator: string; value: string };

export type NgsiQueryInput = EntityQuery & { conditions?: QueryCondition[] };

export const EXISTS_OPERATOR = "exists";

export const isCompleteCondition = (c: QueryCondition) =>
    !!(c.property && c.operator && (c.value || c.operator === EXISTS_OPERATOR));

export const conditionText = (c: QueryCondition) =>
    c.operator === EXISTS_OPERATOR ? c.property : `${c.property}${c.operator}${c.value}`;

export function buildNgsiQuery({ conditions, ...query }: NgsiQueryInput): string {
    const valid = (conditions ?? []).filter(isCompleteCondition);
    const q = [query.q, ...valid.map(conditionText)].filter(Boolean).join(";");
    return Object.entries(toNgsiParams({ ...query, q: q || undefined }))
        .map(([name, value]) => `${name}=${value}`)
        .join("&");
}

export class QueryParseError extends Error {
    constructor(
        message: string,
        readonly query: string,
    ) {
        super(message);
        this.name = "QueryParseError";
    }
}

const GEOMETRIES: GeoShapeGeometry[] = [
    "Point",
    "MultiPoint",
    "LineString",
    "MultiLineString",
    "Polygon",
    "MultiPolygon",
];

const DISTANCE = /^near;(maxDistance|minDistance)==(\d+(?:\.\d+)?)$/;

const RELATIONS = new Set(["within", "contains", "intersects", "equals", "disjoint", "overlaps"]);

function decode(value: string): string {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

const listOf = (value: string, separator: RegExp | string = ",") =>
    value
        .split(separator)
        .map((v) => v.trim())
        .filter(Boolean);

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const isPosition = (v: unknown): v is number[] =>
    Array.isArray(v) && (v.length === 2 || v.length === 3) && v.every(isNumber);

function nested(v: unknown, depth: number): boolean {
    if (depth === 0) return isPosition(v);
    return Array.isArray(v) && v.length > 0 && v.every((item) => nested(item, depth - 1));
}

const DEPTH: Record<GeoShapeGeometry, number> = {
    Point: 0,
    MultiPoint: 1,
    LineString: 1,
    MultiLineString: 2,
    Polygon: 2,
    MultiPolygon: 3,
};

type GeoResult = Pick<EntityQuery, "geo" | "geoShape">;

function parseGeo(params: Map<string, string>, query: string): GeoResult {
    const georel = params.get("georel");
    const geometry = params.get("geometry");
    const coordinates = params.get("coordinates");
    if (!georel && !geometry && !coordinates) return {};
    const fail = (message: string) => new QueryParseError(message, query);

    if (!georel) throw fail('The geo query needs "georel".');
    if (!coordinates) throw fail('The geo query needs "coordinates".');
    const distance = DISTANCE.exec(georel);
    if (!distance && !RELATIONS.has(georel))
        throw fail(
            `"georel=${georel}" is not a geo relation. Use near;maxDistance==<metres>, near;minDistance==<metres>, within, contains, intersects, equals, disjoint or overlaps.`,
        );

    let parsed: unknown;
    try {
        parsed = JSON.parse(coordinates);
    } catch {
        throw fail('"coordinates" must be a JSON array, for example [14.5,46.05].');
    }

    const name = geometry ?? (distance?.[1] === "maxDistance" ? "Point" : undefined);
    if (!name) throw fail('The geo query needs "geometry".');
    if (!(GEOMETRIES as string[]).includes(name))
        throw fail(`"geometry=${name}" is not supported. Use ${GEOMETRIES.join(", ")}.`);
    const shape = name as GeoShapeGeometry;
    if (!nested(parsed, DEPTH[shape])) throw fail(`"coordinates" don't fit a ${shape}.`);

    if (shape === "Point" && distance?.[1] === "maxDistance" && isPosition(parsed) && parsed.length === 2) {
        return { geo: { lat: parsed[1], lon: parsed[0], radiusKm: Number(distance[2]) / 1000 } };
    }
    return { geoShape: { georel, geometry: shape, coordinates: parsed } };
}

function parseCount(params: Map<string, string>, key: "limit" | "offset", query: string): number | undefined {
    const value = params.get(key);
    if (value === undefined || value === "") return undefined;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) throw new QueryParseError(`"${key}" must be a whole number in the query`, query);
    return n;
}

const OR_ONLY_TYPES = /^[^();]*$/;
const NOT_NORMALIZED_OPTIONS = new Set(["keyValues", "concise", "simplified"]);

export function parseNgsiQuery(query: string, knownTypes: EntityTypeRef[] = []): EntityQuery {
    const params = new Map<string, string>();
    for (const part of query.split("&")) {
        if (!part.trim()) continue;
        const at = part.indexOf("=");
        params.set((at < 0 ? part : part.slice(0, at)).trim(), decode(at < 0 ? "" : part.slice(at + 1)));
    }

    const format = params.get("format")?.trim();
    if (format && format !== "normalized")
        throw new QueryParseError(
            `"format=${format}" can't be used here: entities are always read as normalized.`,
            query,
        );
    const notNormalized = listOf(params.get("options") ?? "").find((o) => NOT_NORMALIZED_OPTIONS.has(o));
    if (notNormalized)
        throw new QueryParseError(
            `"options=${notNormalized}" can't be used here: entities are always read as normalized.`,
            query,
        );

    const result: EntityQuery = {};
    const extra: Record<string, string> = {};
    for (const [name, value] of params) if (!MODELLED_PARAMS.has(name)) extra[name] = value;

    const type = params.get("type")?.trim();
    if (type && OR_ONLY_TYPES.test(type)) {
        const names = listOf(type, /[,|]/);
        if (names.length)
            result.types = names.map((name) => knownTypes.find((t) => fullType(t) === name) ?? { type: name });
    } else if (type) {
        extra.type = type;
    }

    const ids = listOf(params.get("id") ?? "");
    if (ids.length) result.ids = ids;
    const pick = listOf(params.get("pick") ?? "");
    if (pick.length) result.pick = pick;
    const omit = listOf(params.get("omit") ?? "");
    if (omit.length) result.omit = omit;

    for (const key of ["idPattern", "q", "scopeQ", "geoproperty", "lang"] as const) {
        const value = params.get(key);
        if (value?.trim()) result[key] = value;
    }

    Object.assign(result, parseGeo(params, query));

    const limit = parseCount(params, "limit", query);
    if (limit !== undefined) result.limit = limit;
    const offset = parseCount(params, "offset", query);
    if (offset !== undefined) result.offset = offset;

    if (Object.keys(extra).length) result.extra = extra;
    return result;
}

const COMPARISON = /^(.+?)(>=|<=|==|!=|~=|>|<)(.+)$/;

const ATTRIBUTE = /^[^\s=!<>~|();"']+$/;

export function parseConditions(q: string): QueryCondition[] {
    return q.split(";").flatMap((part) => {
        const s = part.trim();
        const m = COMPARISON.exec(s);
        if (m) return [{ property: m[1], operator: m[2], value: m[3] }];
        return ATTRIBUTE.test(s) ? [{ property: s, operator: EXISTS_OPERATOR, value: "" }] : [];
    });
}

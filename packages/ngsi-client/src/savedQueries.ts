import type { EntityQuery, SavedQuery, SavedQueryStore } from "@vela-tools/ngsi";
import { z } from "zod";
import type { NgsiLdClientConfig } from "./config";
import type { Http } from "./http";
import { randomUuid } from "./ids";
import { propertyValue } from "./iri";
import { allPages, truncatedReason } from "./pages";
import { entitySchema, reasonOf } from "./schemas";

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

function parseJson(text: unknown): unknown {
    if (typeof text !== "string" || !text) return undefined;
    try {
        return JSON.parse(text);
    } catch {
        return undefined;
    }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function withoutUndefined<T extends object>(value: T): T {
    return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}

const typeRefSchema = z.object({ type: z.string(), contextUri: z.string().optional().catch(undefined) });

const nonEmpty = <T>(items: T[]) => (items.length ? items : undefined);

const lenient = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined);

const text = lenient(z.string().min(1));

const texts = lenient(z.array(z.string().min(1)).transform(nonEmpty));

const count = lenient(z.number().int().min(0));

const QUERY_SHAPE = {
    types: lenient(
        z.array(z.unknown()).transform((items) =>
            nonEmpty(
                items.flatMap((item) => {
                    const r = typeRefSchema.safeParse(item);
                    return r.success ? [withoutUndefined(r.data)] : [];
                }),
            ),
        ),
    ),
    ids: texts,
    idPattern: text,
    q: text,
    scopeQ: text,
    geo: lenient(
        z.object({
            lat: z.number(),
            lon: z.number(),
            radiusKm: z.number(),
            label: z.string().optional().catch(undefined),
        }),
    ),
    geoShape: lenient(
        z.object({
            georel: z.string().min(1),
            geometry: z.enum(["Point", "MultiPoint", "LineString", "MultiLineString", "Polygon", "MultiPolygon"]),
            coordinates: z.array(z.unknown()),
        }),
    ),
    geoproperty: text,
    pick: texts,
    omit: texts,
    lang: text,
    limit: count,
    offset: count,
    extra: lenient(z.record(z.string(), z.string())),
} satisfies { [K in keyof EntityQuery]-?: z.ZodType<EntityQuery[K]> };

const entityQuerySchema = z.object(QUERY_SHAPE).transform((query): EntityQuery => {
    const { geo, ...rest } = query;
    return withoutUndefined({ ...rest, ...(geo && { geo: withoutUndefined(geo) }) });
});

function asQuery(v: unknown): EntityQuery {
    const r = entityQuerySchema.safeParse(v);
    return r.success ? r.data : {};
}

function legacyQuery(e: Record<string, unknown>): EntityQuery {
    const q = str(propertyValue(e, "query"))
        ?.split("&")
        .find((p) => p.startsWith("q="))
        ?.slice(2);
    return asQuery({
        types: parseJson(propertyValue(e, "entityTypes")),
        q,
        geo: parseJson(propertyValue(e, "geoFilter")),
    });
}

function toSavedQuery(e: Record<string, unknown> & { id: string }, systemCreatedAt: string | undefined): SavedQuery {
    const stored = parseJson(propertyValue(e, "entityQuery"));
    return {
        id: e.id,
        name: str(propertyValue(e, "name")) ?? "",
        query: stored === undefined ? legacyQuery(e) : asQuery(stored),
        createdAt: str(propertyValue(e, "createdAt")) ?? systemCreatedAt ?? "",
    };
}

const attributes = (q: Pick<SavedQuery, "name" | "query">) => ({
    name: { type: "Property", value: q.name },
    entityQuery: { type: "Property", value: JSON.stringify(q.query) },
});

export function createSavedQueryStore(http: Http, config: NgsiLdClientConfig): SavedQueryStore {
    const type = config.savedQueryEntityType ?? "SavedQuery";
    const entityPath = (id: string) => `/entities/${encodeURIComponent(id)}`;
    return {
        async list(opts) {
            const items = await allPages(http, "/entities", "saved query entities", {
                query: { type, options: "sysAttrs" },
                signal: opts?.signal,
                onTruncated: () =>
                    config.onInvalid?.({
                        kind: "savedQuery",
                        value: undefined,
                        reason: truncatedReason("saved queries"),
                    }),
            });
            return items
                .flatMap((item) => {
                    const { createdAt, modifiedAt: _modifiedAt, ...rest } = isObject(item) ? item : {};
                    const system = typeof createdAt === "string" ? createdAt : undefined;
                    const r = entitySchema.safeParse(
                        system === undefined && createdAt !== undefined ? { ...rest, createdAt } : rest,
                    );
                    if (!r.success) {
                        config.onInvalid?.({ kind: "savedQuery", value: item, reason: reasonOf(r.error) });
                        return [];
                    }
                    return [toSavedQuery(r.data, system)];
                })
                .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        },

        async save(query, opts) {
            const id = `urn:ngsi-ld:${type}:${randomUuid()}`;
            const createdAt = new Date().toISOString();
            await http.request("POST", "/entities", { signal: opts?.signal, body: { id, type, ...attributes(query) } });
            return { ...query, id, createdAt };
        },

        async update(query, opts) {
            await http.request("POST", `${entityPath(query.id)}/attrs`, {
                signal: opts?.signal,
                body: attributes(query),
            });
            return query;
        },

        async remove(id, opts) {
            await http.request("DELETE", entityPath(id), { signal: opts?.signal });
        },
    };
}

import type { EntityQuery, EntitySource, EntityTypeInfo, NgsiLdAttribute, NgsiLdEntity } from "@vela-tools/ngsi";
import { z } from "zod";
import { brokerQuery, hasEntitySelector, toNgsiParams } from "@vela-tools/ngsi/query";
import type { NgsiLdClientConfig } from "./config";
import { NgsiClientError, type Http } from "./http";
import { contextFromLink, fromTypeRef, toTypeRef } from "./iri";
import { entitySchema, reasonOf, typeDetailsSchema, typeInfoSchema, typeListSchema } from "./schemas";
import { createSegmentGetter } from "./segments";

export const CORE_CONTEXT = "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld";
type AttributeKind = NgsiLdAttribute["type"];

const KINDS: Record<AttributeKind, true> = {
    Property: true,
    GeoProperty: true,
    Relationship: true,
    LanguageProperty: true,
    VocabProperty: true,
    ListProperty: true,
    ListRelationship: true,
    JsonProperty: true,
};

const isKind = (t: string): t is AttributeKind => Object.hasOwn(KINDS, t);

function attributeKinds(name: string, attributeTypes: string[] | undefined): EntityTypeInfo["attributes"][number] {
    const kinds = [...new Set((attributeTypes ?? []).filter(isKind))];
    return kinds.length ? { name, kind: kinds[0], kinds } : { name, kind: "Property" };
}
const GEO_ATTRIBUTES = new Set(["location", "observationSpace", "operationSpace"]);
const DETAILS_CONCURRENCY = 4;

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
    const results = new Array<R>(items.length);
    let next = 0;
    const worker = async () => {
        while (next < items.length) {
            const i = next++;
            results[i] = await fn(items[i]);
        }
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
    return results;
}

const otherFormatSchema = z.looseObject({ id: z.string().min(1), type: z.string().min(1) });

function withSysAttrs(params: Record<string, string>, sysAttrs: boolean | undefined): Record<string, string> {
    if (!sysAttrs) return params;
    const options = new Set(
        (params.options ?? "")
            .split(",")
            .map((o) => o.trim())
            .filter(Boolean),
    );
    options.add("sysAttrs");
    return { ...params, options: [...options].join(",") };
}

export class NgsiValidationError extends Error {
    constructor(
        message: string,
        readonly value: unknown,
    ) {
        super(message);
        this.name = "NgsiValidationError";
    }
}

export function createEntitySource(http: Http, config: NgsiLdClientConfig): EntitySource {
    const contextOf = (headers: Headers) => config.context ?? contextFromLink(headers.get("link")) ?? CORE_CONTEXT;

    function validEntities(raw: unknown, headers: Headers): NgsiLdEntity[] {
        if (!Array.isArray(raw))
            throw new NgsiValidationError("The broker answered with something other than a list of entities.", raw);
        const context = contextOf(headers);
        return raw.flatMap((item) => {
            const r = entitySchema.safeParse(item);
            if (!r.success) {
                config.onInvalid?.({ kind: "entity", value: item, reason: reasonOf(r.error) });
                return [];
            }
            return [{ ...r.data, "@context": context }];
        });
    }

    const getBySegment = createSegmentGetter(http);

    async function typeNames(signal?: AbortSignal): Promise<string[]> {
        const { body } = await http.request("GET", "/types", { signal });
        const r = typeListSchema.safeParse(body);
        if (!r.success)
            throw new NgsiValidationError(
                `The broker's list of entity types can't be read: ${reasonOf(r.error)}`,
                body,
            );
        return r.data;
    }

    async function readTypeInfo(name: string, signal?: AbortSignal): Promise<EntityTypeInfo | null> {
        try {
            const { body } = await getBySegment("/types", name, { signal });
            const r = typeInfoSchema.safeParse(body);
            if (!r.success) {
                config.onInvalid?.({ kind: "type", value: body, reason: reasonOf(r.error) });
                return null;
            }
            return {
                type: toTypeRef(name),
                attributes: r.data.attributeDetails.map((a) => attributeKinds(a.attributeName, a.attributeTypes)),
                count: r.data.entityCount,
            };
        } catch (e) {
            if (!(e instanceof NgsiClientError)) throw e;
            if (e.status !== 404)
                config.onInvalid?.({
                    kind: "type",
                    value: name,
                    reason: `its details could not be read: ${e.message}`,
                });
            return null;
        }
    }

    return {
        async listTypes(opts) {
            const { body } = await http.request("GET", "/types", { signal: opts?.signal, query: { details: "true" } });
            const details = typeDetailsSchema.safeParse(body);
            if (details.success) {
                return details.data.map((t) => ({
                    type: toTypeRef(t.typeName),
                    attributes: t.attributeNames.map((name) => ({
                        name,
                        kind: GEO_ATTRIBUTES.has(name) ? ("GeoProperty" as const) : ("Property" as const),
                    })),
                }));
            }
            const names = typeListSchema.safeParse(body);
            if (!names.success)
                throw new NgsiValidationError(
                    `The broker's list of entity types can't be read: ${reasonOf(names.error)}`,
                    body,
                );
            return mapLimit(
                names.data,
                DETAILS_CONCURRENCY,
                async (n) => (await readTypeInfo(n, opts?.signal)) ?? { type: toTypeRef(n), attributes: [] },
            );
        },

        typeDetails(type, opts) {
            return readTypeInfo(fromTypeRef(type), opts?.signal);
        },

        async queryEntities(query: EntityQuery, opts) {
            const params = toNgsiParams(brokerQuery(query));
            if (!hasEntitySelector(query) && !params.type) {
                const types = await typeNames(opts?.signal);
                if (types.length) params.type = types.join(",");
            }
            const { body, headers } = await http.request("GET", "/entities", {
                signal: opts?.signal,
                query: { ...withSysAttrs(params, opts?.sysAttrs), count: "true" },
            });
            const count = Number(headers.get("ngsild-results-count"));
            return {
                entities: validEntities(body, headers),
                total: Number.isFinite(count) && headers.has("ngsild-results-count") ? count : undefined,
            };
        },

        async getEntity(id, opts) {
            const format = opts?.format && opts.format !== "normalized" ? opts.format : undefined;
            try {
                const { body, headers } = await getBySegment("/entities", id, {
                    signal: opts?.signal,
                    query: {
                        ...(opts?.sysAttrs && { options: "sysAttrs" }),
                        ...(opts?.lang && { lang: opts.lang }),
                        ...(format && { format }),
                    },
                });
                if (format) {
                    const r = otherFormatSchema.safeParse(body);
                    if (!r.success)
                        throw new NgsiValidationError(
                            `Entity ${id} from the broker can't be read: ${reasonOf(r.error)}`,
                            body,
                        );
                    return { ...r.data, "@context": contextOf(headers) };
                }
                const r = entitySchema.safeParse(body);
                if (!r.success) {
                    config.onInvalid?.({ kind: "entity", value: body, reason: reasonOf(r.error) });
                    throw new NgsiValidationError(
                        `Entity ${id} from the broker can't be read: ${reasonOf(r.error)}`,
                        body,
                    );
                }
                return { ...r.data, "@context": contextOf(headers) };
            } catch (e) {
                if (e instanceof NgsiClientError && e.status === 404) return null;
                throw e;
            }
        },
    };
}

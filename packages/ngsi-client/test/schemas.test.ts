import { describe, expect, it } from "vitest";
import crowd from "./fixtures/entities-crowd-flow.json";
import sensors from "./fixtures/entities-virtual-camera-sensor.json";
import types from "./fixtures/types.json";
import details from "./fixtures/types-details.json";
import { entitySchema, typeListSchema } from "../src/schemas";

const seededAll = {
    id: "urn:ngsi-ld:AttributeSample:all",
    type: "AttributeSample",
    title: { type: "LanguageProperty", languageMap: { en: "River", sl: "Reka" } },
    category: { type: "VocabProperty", vocab: "river" },
    config: { type: "JsonProperty", json: { modes: ["a", "b"], nested: { on: true }, threshold: 5 } },
    mixed: { type: "ListProperty", valueList: [1, "a", null] },
    readings: { type: "ListProperty", valueList: [1, 2, 3] },
    related: {
        type: "ListRelationship",
        objectList: [
            { object: "urn:ngsi-ld:AttributeSample:language" },
            { object: "urn:ngsi-ld:AttributeSample:vocab" },
        ],
    },
    speed: [
        { type: "Property", value: 55 },
        { type: "Property", value: 54.5, datasetId: "urn:ngsi-ld:Dataset:gps" },
        { type: "Property", value: 56, datasetId: "urn:ngsi-ld:Dataset:radar" },
    ],
    tags: { type: "VocabProperty", vocab: ["fresh", "protected"] },
    temperature: {
        type: "Property",
        value: 21.5,
        observedAt: "2026-11-30T14:07:40Z",
        unitCode: "CEL",
        accuracy: { type: "Property", value: 0.1, method: { type: "Property", value: "calibrated" } },
        measuredBy: { type: "Relationship", object: "urn:ngsi-ld:AttributeSample:multi" },
    },
};

describe("entitySchema", () => {
    it("accepts every entity from the broker fixtures", () => {
        for (const e of [...crowd.body, ...sensors.body]) expect(entitySchema.safeParse(e).success).toBe(true);
    });

    it("accepts multi-instance attributes and newer attribute kinds", () => {
        const e = {
            id: "urn:x",
            type: "T",
            count: [
                { type: "Property", value: 1, datasetId: "urn:a" },
                { type: "Property", value: 2, datasetId: "urn:b" },
            ],
            label: { type: "LanguageProperty", languageMap: { en: "x" } },
        };
        expect(entitySchema.safeParse(e).success).toBe(true);
    });

    it.each([
        ["LanguageProperty", { type: "LanguageProperty", languageMap: { en: "River", sl: ["Reka", "Potok"] } }],
        ["Property from a LanguageProperty with lang", { type: "Property", value: "Reka", lang: "sl" }],
        ["VocabProperty with one term", { type: "VocabProperty", vocab: "river" }],
        ["VocabProperty with a list", { type: "VocabProperty", vocab: ["fresh", "protected"] }],
        ["ListProperty", { type: "ListProperty", valueList: [1, "a", null, { k: 1 }] }],
        ["ListRelationship", { type: "ListRelationship", objectList: [{ object: "urn:a" }, { object: "urn:b" }] }],
        ["ListRelationship with plain ids", { type: "ListRelationship", objectList: ["urn:a"] }],
        ["JsonProperty", { type: "JsonProperty", json: { threshold: 5, modes: ["a"] } }],
        ["JsonProperty with null", { type: "JsonProperty", json: null }],
        ["an unknown attribute type", { type: "FutureProperty", anything: 1 }],
        [
            "sub-attributes, unitCode and system attributes",
            {
                type: "Property",
                value: 21.5,
                unitCode: "CEL",
                observedAt: "2026-11-30T14:07:40Z",
                createdAt: "2026-11-30T14:07:40.772000Z",
                accuracy: { type: "Property", value: 0.1, method: { type: "Property", value: "calibrated" } },
                measuredBy: { type: "Relationship", object: "urn:s" },
            },
        ],
        [
            "instances with datasetId",
            [
                { type: "Property", value: 55 },
                { type: "VocabProperty", vocab: "fast", datasetId: "urn:ngsi-ld:Dataset:gps" },
            ],
        ],
    ])("accepts an attribute: %s", (_, a) => {
        expect(entitySchema.safeParse({ id: "urn:x", type: "T", a }).success).toBe(true);
    });

    it("accepts every attribute shape Scorpio returns (tests/entities/seed-types.sh)", () => {
        expect(entitySchema.safeParse(seededAll).success).toBe(true);
    });

    it("accepts scope and system attributes on the entity", () => {
        const e = {
            id: "urn:x",
            type: "T",
            scope: ["/Ljubljana/Center", "/Maribor"],
            createdAt: "2026-11-30T14:14:03.562000Z",
            modifiedAt: "2026-11-30T14:14:03.562000Z",
            n: { type: "Property", value: 1, createdAt: "2026-11-30T14:14:03.562000Z" },
        };
        expect(entitySchema.safeParse(e).success).toBe(true);
        expect(entitySchema.safeParse({ ...e, scope: "/Ljubljana" }).success).toBe(true);
    });

    it.each([
        ["no id", { type: "T" }],
        ["empty type", { id: "urn:x", type: "" }],
        ["Property without value", { id: "urn:x", type: "T", a: { type: "Property" } }],
        [
            "GeoProperty with a bad geometry",
            { id: "urn:x", type: "T", loc: { type: "GeoProperty", value: { type: "Point", coordinates: ["a"] } } },
        ],
        ["Relationship without object", { id: "urn:x", type: "T", r: { type: "Relationship" } }],
        ["attribute that is not an object", { id: "urn:x", type: "T", a: 5 }],
        ["scope that is not a string", { id: "urn:x", type: "T", scope: { type: "Property", value: "/a" } }],
        ["createdAt that is not a string", { id: "urn:x", type: "T", createdAt: 5 }],
        ["LanguageProperty without languageMap", { id: "urn:x", type: "T", a: { type: "LanguageProperty" } }],
        [
            "LanguageProperty with a number",
            { id: "urn:x", type: "T", a: { type: "LanguageProperty", languageMap: { en: 1 } } },
        ],
        ["VocabProperty without vocab", { id: "urn:x", type: "T", a: { type: "VocabProperty", value: "x" } }],
        ["ListProperty with a value", { id: "urn:x", type: "T", a: { type: "ListProperty", value: [1] } }],
        [
            "ListRelationship with a bad item",
            { id: "urn:x", type: "T", a: { type: "ListRelationship", objectList: [{ id: "urn:a" }] } },
        ],
        ["JsonProperty without json", { id: "urn:x", type: "T", a: { type: "JsonProperty", value: {} } }],
        ["datasetId that is not a string", { id: "urn:x", type: "T", a: { type: "Property", value: 1, datasetId: 5 } }],
    ])("rejects an entity with %s", (_, e) => {
        expect(entitySchema.safeParse(e).success).toBe(false);
    });
});

describe("typeListSchema", () => {
    it("reads the EntityTypeList shape", () => {
        expect(typeListSchema.parse(types.body)).toContain("https://example.org/vela/VirtualCameraSensor");
    });
    it("reads the details=true shape", () => {
        expect(typeListSchema.parse(details.body)).toEqual(details.body.map((t) => t.typeName));
    });
    it("reads the older { types } and string[] shapes", () => {
        expect(typeListSchema.parse({ types: ["A"] })).toEqual(["A"]);
        expect(typeListSchema.parse(["A", "B"])).toEqual(["A", "B"]);
    });
    it("reads the answer of a broker without entities as no types", () => {
        expect(typeListSchema.parse(null)).toEqual([]);
        expect(typeListSchema.parse("")).toEqual([]);
        expect(typeListSchema.parse({})).toEqual([]);
        expect(typeListSchema.parse({ id: "urn:ngsi-ld:EntityTypeList:1", type: "EntityTypeList" })).toEqual([]);
        expect(typeListSchema.parse({ typeList: [] })).toEqual([]);
        expect(typeListSchema.parse([])).toEqual([]);
    });
    it("still refuses an answer that is not a type list", () => {
        expect(typeListSchema.safeParse({ title: "Bad request" }).success).toBe(false);
        expect(typeListSchema.safeParse("Failed to connect").success).toBe(false);
    });
});

import { describe, expect, it } from "vitest";
import type { CellComponent } from "tabulator-tables";
import { generateTypeColors, lightenColor } from "../../src/utils/color";
import {
    attributeRowFields,
    columnGroups,
    entityAttributeRows,
    entityRows,
    typeBadgeFormatter,
    type EntityRecord,
} from "../../src/utils/entity";

const camera: EntityRecord = {
    id: "urn:ngsi-ld:Camera:camera-1",
    type: "Camera",
    "@context": "https://example.invalid/context.jsonld",
    status: { type: "Property", value: "ok", observedAt: "2026-11-10T08:00:00Z" },
    config: { type: "Property", value: { fps: 25 } },
    location: { type: "GeoProperty", value: { type: "Point", coordinates: [4.3, 52.1] } },
    hasDevice: { type: "Relationship", object: "urn:ngsi-ld:Device:1", modifiedAt: "2026-11-09T00:00:00Z" },
};

const crowd: EntityRecord = {
    id: "urn:ngsi-ld:CrowdFlowObserved:1",
    type: "CrowdFlowObserved",
    peopleCount: [
        { type: "Property", value: 42, observedAt: "2026-11-10T08:00:00Z" },
        { type: "Property", value: 17, observedAt: "2026-11-10T08:00:00Z" },
    ],
};

const sample: EntityRecord = {
    id: "urn:ngsi-ld:AttributeSample:all",
    type: "AttributeSample",
    title: { type: "LanguageProperty", languageMap: { en: "River", sl: ["Reka", "Potok"] } },
    category: { type: "VocabProperty", vocab: "river" },
    tags: { type: "VocabProperty", vocab: ["fresh", "protected"] },
    readings: { type: "ListProperty", valueList: [1, 2, 3] },
    mixed: { type: "ListProperty", valueList: [1, "a", null, { k: 1 }, [2, 3]] },
    related: { type: "ListRelationship", objectList: [{ object: "urn:a" }, { object: "urn:b" }] },
    plainIds: { type: "ListRelationship", objectList: ["urn:c"] },
    config: { type: "JsonProperty", json: { threshold: 5 } },
    empty: { type: "JsonProperty", json: null },
    temperature: {
        type: "Property",
        value: 21.5,
        unitCode: "CEL",
        accuracy: { type: "Property", value: 0.1 },
    },
    future: { type: "FutureProperty", payload: { a: 1 }, observedAt: "2026-11-30T00:00:00Z" },
    legacy: { type: "FutureProperty", value: "kept" },
    speed: [
        { type: "Property", value: 54.5, datasetId: "urn:ngsi-ld:Dataset:gps", unitCode: "KMH" },
        { type: "Property", value: 55, unitCode: "KMH" },
        { type: "Property", value: 56, datasetId: "urn:ngsi-ld:Dataset:radar", unitCode: "KMH" },
    ],
    noDefault: [
        { type: "Property", value: 1, datasetId: "urn:a" },
        { type: "Property", value: 2, datasetId: "urn:b" },
    ],
    title_sl: { type: "Property", value: "Reka", lang: "sl" },
};

const cell = (value: unknown) => ({ getValue: () => value }) as unknown as CellComponent;

describe("entityAttributeRows", () => {
    it("lists attributes without id, type and @context by default", () => {
        expect(entityAttributeRows(camera).map((r) => r.key)).toEqual(["status", "config", "location", "hasDevice"]);
    });

    it("includes id and type on request", () => {
        expect(entityAttributeRows(camera, { includeIdAndType: true }).slice(0, 2)).toEqual([
            { key: "id", value: camera.id },
            { key: "type", value: "Camera" },
        ]);
    });

    it("formats Property, GeoProperty and Relationship values", () => {
        const rows = Object.fromEntries(entityAttributeRows(camera).map((r) => [r.key, r]));
        expect(rows.status).toEqual({
            key: "status",
            type: "Property",
            value: "ok",
            observedAt: "2026-11-10T08:00:00Z",
        });
        expect(rows.config.value).toBe('{"fps":25}');
        expect(rows.location.value).toBe("Point [4.3,52.1]");
        expect(rows.hasDevice).toEqual({
            key: "hasDevice",
            type: "Relationship",
            value: "urn:ngsi-ld:Device:1",
            modifiedAt: "2026-11-09T00:00:00Z",
        });
    });

    it("shows a multi-instance attribute as a parent row with one child per instance", () => {
        const speed = entityAttributeRows(sample).find((r) => r.key === "speed");
        expect(speed).toMatchObject({ key: "speed", type: "Property", value: "3 instances" });
        expect(speed?._children).toEqual([
            { key: "speed", type: "Property", value: 54.5, unitCode: "KMH", datasetId: "urn:ngsi-ld:Dataset:gps" },
            { key: "speed", type: "Property", value: 55, unitCode: "KMH", datasetId: "default" },
            { key: "speed", type: "Property", value: 56, unitCode: "KMH", datasetId: "urn:ngsi-ld:Dataset:radar" },
        ]);
    });

    it("leaves the type of a parent row empty when the instances differ", () => {
        const mixed = {
            id: "x",
            type: "T",
            a: [
                { type: "Property", value: 1 },
                { type: "VocabProperty", vocab: "v", datasetId: "urn:d" },
            ],
        };
        expect(entityAttributeRows(mixed)[0]).toMatchObject({ type: undefined, value: "2 instances" });
    });

    it("shows sub-attributes as child rows, at every level", () => {
        const nested: EntityRecord = {
            id: "x",
            type: "T",
            temperature: {
                type: "Property",
                value: 21.5,
                unitCode: "CEL",
                observedAt: "2026-11-30T14:07:40Z",
                createdAt: "2026-11-30T14:07:40.772000Z",
                accuracy: { type: "Property", value: 0.1, method: { type: "Property", value: "calibrated" } },
                measuredBy: { type: "Relationship", object: "urn:s" },
            },
        };
        expect(entityAttributeRows(nested)).toEqual([
            {
                key: "temperature",
                type: "Property",
                value: 21.5,
                unitCode: "CEL",
                observedAt: "2026-11-30T14:07:40Z",
                createdAt: "2026-11-30T14:07:40.772000Z",
                _children: [
                    {
                        key: "accuracy",
                        type: "Property",
                        value: 0.1,
                        _children: [{ key: "method", type: "Property", value: "calibrated" }],
                    },
                    { key: "measuredBy", type: "Relationship", value: "urn:s" },
                ],
            },
        ]);
    });

    it("never shows value members, metadata or previous values as sub-attributes", () => {
        const e: EntityRecord = {
            id: "x",
            type: "T",
            a: {
                type: "Property",
                value: { type: "Point", coordinates: [1, 2] },
                previousValue: { type: "Property", value: 0 },
                datasetId: "urn:d",
            },
            r: { type: "Relationship", object: "urn:a", objectType: { type: "Building" } },
            j: { type: "JsonProperty", json: { type: "Property", value: 1 } },
            l: { type: "ListProperty", valueList: [{ type: "Property", value: 1 }] },
            t: { type: "Property", value: "Reka", lang: "sl" },
        };
        for (const row of entityAttributeRows(e)) expect(row._children).toBeUndefined();
    });

    it("formats every newer attribute type", () => {
        const rows = Object.fromEntries(entityAttributeRows(sample).map((r) => [r.key, r.value]));
        expect(rows).toMatchObject({
            title: "en: River · sl: Reka, Potok",
            category: "river",
            tags: "fresh, protected",
            readings: "1, 2, 3",
            mixed: '1, a, null, {"k":1}, [2,3]',
            related: "urn:a, urn:b",
            plainIds: "urn:c",
            config: '{"threshold":5}',
            empty: "null",
            temperature: 21.5,
            title_sl: "Reka",
        });
    });

    it("shows an unknown type as its value, or as JSON without metadata", () => {
        const rows = Object.fromEntries(entityAttributeRows(sample).map((r) => [r.key, r]));
        expect(rows.future).toMatchObject({ type: "FutureProperty", value: '{"payload":{"a":1}}' });
        expect(rows.legacy.value).toBe("kept");
    });

    it("keeps unitCode next to the value", () => {
        const row = entityAttributeRows(sample).find((r) => r.key === "temperature");
        expect(row).toMatchObject({ value: 21.5, unitCode: "CEL" });
    });

    it("lists the optional fields used by any row, children included", () => {
        expect(attributeRowFields(entityAttributeRows(camera))).toEqual(new Set(["observedAt", "modifiedAt"]));
        expect(attributeRowFields(entityAttributeRows(sample))).toEqual(
            new Set(["unitCode", "datasetId", "observedAt"]),
        );
        expect(attributeRowFields([])).toEqual(new Set());
    });

    it("returns nothing for a missing entity", () => {
        expect(entityAttributeRows(null)).toEqual([]);
    });
});

describe("entityRows", () => {
    it("flattens entities into rows that keep the raw entity", () => {
        const [row] = entityRows([camera]);
        expect(row).toMatchObject({ id: camera.id, type: "Camera", status: "ok" });
        expect(row._raw).toBe(camera);
        expect(row).not.toHaveProperty("@context");
    });

    it("shows every attribute type in its cell, with the unit", () => {
        const [row] = entityRows([sample]);
        expect(row).toMatchObject({
            title: "en: River · sl: Reka, Potok",
            tags: "fresh, protected",
            related: "urn:a, urn:b",
            config: '{"threshold":5}',
            temperature: "21.5 CEL",
        });
    });

    it("shows the default instance of a multi-instance attribute and how many others there are", () => {
        const [row] = entityRows([sample]);
        expect(row.speed).toBe("55 KMH (+2)");
        expect(row.noDefault).toBe("1 (+1)");
    });

    it("keeps numbers as numbers when there is no unit", () => {
        expect(entityRows([camera, crowd])[1]).toMatchObject({ peopleCount: "42 (+1)" });
        expect(entityRows([{ id: "x", type: "T", n: { type: "Property", value: 3 } }])[0].n).toBe(3);
    });
});

describe("columnGroups", () => {
    it("collects the attribute names per type", () => {
        expect(columnGroups([camera, crowd, { id: "x", type: "Camera", extra: 1 }])).toEqual([
            { type: "Camera", attributes: ["status", "config", "location", "hasDevice", "extra"] },
            { type: "CrowdFlowObserved", attributes: ["peopleCount"] },
        ]);
    });
});

describe("typeBadgeFormatter", () => {
    it("returns the escaped value without colours", () => {
        expect(typeBadgeFormatter()(cell("<b>Camera</b>"))).toBe("&lt;b&gt;Camera&lt;/b&gt;");
    });

    it("wraps the value in a coloured badge", () => {
        const html = typeBadgeFormatter({ Camera: "#2563eb" })(cell("Camera"));
        expect(html).toContain("color:#2563eb");
        expect(html).toContain(">Camera</span>");
    });

    it("escapes every HTML special character", () => {
        expect(typeBadgeFormatter()(cell(`&<>"'`))).toBe("&amp;&lt;&gt;&quot;&#39;");
    });

    it("escapes HTML inside the badge", () => {
        expect(typeBadgeFormatter({})(cell("<img onerror=x>"))).toContain("&lt;img onerror=x&gt;");
    });
});

describe("colors", () => {
    it("lightens towards white", () => {
        expect(lightenColor("#000000", 100)).toBe("#ffffff");
        expect(lightenColor("#000000", 0)).toBe("#000000");
    });

    it("gives every type a distinct colour", () => {
        const colors = generateTypeColors(["A", "B", "C"]);
        expect(Object.keys(colors)).toEqual(["A", "B", "C"]);
        expect(new Set(Object.values(colors)).size).toBe(3);
    });
});

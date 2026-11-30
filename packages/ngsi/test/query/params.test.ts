import { describe, expect, it } from "vitest";
import { brokerQuery, hasEntitySelector, toNgsiParams } from "../../src/query/params";
import type { EntityQuery } from "../../src/types";

const SDM = "https://smartdatamodels.org/dataModel.Transportation/";
const polygon = [
    [
        [14.49, 46.02],
        [14.51, 46.02],
        [14.51, 46.03],
        [14.49, 46.02],
    ],
];

describe("toNgsiParams", () => {
    it("writes nothing for an empty query", () => {
        expect(toNgsiParams({})).toEqual({});
    });

    it("writes every member as its NGSI-LD parameter, in a fixed order", () => {
        const query: Required<EntityQuery> = {
            types: [{ type: "CrowdFlowObserved", contextUri: SDM }, { type: "Camera" }],
            ids: ["urn:a", "urn:b"],
            idPattern: "urn:.*",
            q: "a>1",
            scopeQ: "/Ljubljana/#",
            geo: { lat: 46, lon: 14.5, radiusKm: 1.25 },
            geoShape: { georel: "within", geometry: "Polygon", coordinates: polygon },
            geoproperty: "observationSpace",
            pick: ["name"],
            omit: ["location"],
            lang: "sl",
            limit: 20,
            offset: 40,
            extra: { orderBy: "name", datasetId: "urn:ds:a" },
        };
        const params = toNgsiParams(query);
        expect(Object.keys(params)).toEqual([
            "type",
            "id",
            "idPattern",
            "q",
            "scopeQ",
            "geometry",
            "coordinates",
            "georel",
            "geoproperty",
            "pick",
            "omit",
            "lang",
            "limit",
            "offset",
            "orderBy",
            "datasetId",
        ]);
        expect(params).toMatchObject({
            type: `${SDM}CrowdFlowObserved,Camera`,
            id: "urn:a,urn:b",
            idPattern: "urn:.*",
            scopeQ: "/Ljubljana/#",
            geoproperty: "observationSpace",
            pick: "name",
            omit: "location",
            lang: "sl",
            limit: "20",
            offset: "40",
            orderBy: "name",
            datasetId: "urn:ds:a",
        });
    });

    it("writes the circle as near a point, in whole metres", () => {
        expect(toNgsiParams({ geo: { lat: 46.05, lon: 14.5, radiusKm: 1.2345 } })).toEqual({
            geometry: "Point",
            coordinates: "[14.5,46.05]",
            georel: "near;maxDistance==1235",
        });
    });

    it("writes any other geo shape as given", () => {
        expect(toNgsiParams({ geoShape: { georel: "within", geometry: "Polygon", coordinates: polygon } })).toEqual({
            geometry: "Polygon",
            coordinates: JSON.stringify(polygon),
            georel: "within",
        });
    });

    it("skips empty lists and blank text", () => {
        expect(toNgsiParams({ types: [], ids: [], pick: [], q: "  ", idPattern: "", lang: "" })).toEqual({});
    });

    it("keeps q as typed", () => {
        expect(toNgsiParams({ q: 'a=="x"|b>2' }).q).toBe('a=="x"|b>2');
    });

    it("does not let extra override a modelled member", () => {
        expect(toNgsiParams({ q: "a>1", extra: { q: "b>2", type: "X", csf: "y" } })).toEqual({
            q: "a>1",
            type: "X",
            csf: "y",
        });
    });
});

describe("brokerQuery", () => {
    it("wraps a q with a top-level OR in brackets", () => {
        expect(brokerQuery({ q: 'category=="school"|district=="Center"' }).q).toBe(
            '(category=="school"|district=="Center")',
        );
        expect(brokerQuery({ q: " a>1|b>2 " }).q).toBe("(a>1|b>2)");
    });

    it("leaves a q without a top-level OR alone", () => {
        expect(brokerQuery({ q: "a>1;b<2" }).q).toBe("a>1;b<2");
        expect(brokerQuery({ q: "(a>1|b>2)" }).q).toBe("(a>1|b>2)");
        expect(brokerQuery({ q: "c==1;(a>1|b>2)" }).q).toBe("c==1;(a>1|b>2)");
        expect(brokerQuery({ q: 'name=="a|b"' }).q).toBe('name=="a|b"');
        expect(brokerQuery({ q: 'name=="a\\"|b"' }).q).toBe('name=="a\\"|b"');
    });

    it("adds id and type to pick once, first", () => {
        expect(brokerQuery({ pick: ["name", "type", "level"] }).pick).toEqual(["id", "type", "name", "level"]);
    });

    it("leaves pick unset or empty when there is nothing to pick", () => {
        expect(brokerQuery({ q: "a>1" })).toEqual({ q: "a>1" });
        expect(brokerQuery({ pick: [] }).pick).toEqual([]);
        expect(brokerQuery({ pick: ["id"] }).pick).toEqual(["id"]);
    });

    it("keeps every other member", () => {
        const query: EntityQuery = { types: [{ type: "A" }], idPattern: "x", extra: { orderBy: "name" } };
        expect(brokerQuery(query)).toEqual(query);
    });
});

describe("hasEntitySelector", () => {
    it("is true for type, id, q, geo or pick", () => {
        for (const query of [
            { types: [{ type: "A" }] },
            { ids: ["urn:a"] },
            { q: "a>1" },
            { geo: { lat: 1, lon: 2, radiusKm: 1 } },
            { geoShape: { georel: "within", geometry: "Polygon" as const, coordinates: polygon } },
            { pick: ["name"] },
        ])
            expect(hasEntitySelector(query)).toBe(true);
    });

    it("is false for idPattern, scopeQ or an empty query, which the broker refuses on their own", () => {
        for (const query of [{}, { idPattern: "x" }, { scopeQ: "/a" }, { types: [], q: " " }, { omit: ["a"] }])
            expect(hasEntitySelector(query)).toBe(false);
    });
});

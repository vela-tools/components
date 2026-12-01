import { describe, expect, it } from "vitest";
import type { QueryBuilderType } from "../../../src/primitives/QueryBuilder/QueryBuilder.types";
import {
    DEFAULT_OPERATORS,
    EXISTS_OPERATOR,
    needsValue,
    allTypesSelected,
    filterTypes,
    geoFromInputs,
    geoLabel,
    kindsOf,
    newQueryCondition,
    operatorsFor,
    removeCondition,
    sameGeo,
    selectedAttributeKinds,
    selectedAttributes,
    selectedProperties,
    setConditionProperty,
    toggleTypeKey,
    totalCount,
    updateCondition,
} from "../../../src/primitives/QueryBuilder/queryBuilder.utils";

const types: QueryBuilderType[] = [
    { key: "a|Camera", label: "Camera", count: 3, properties: ["status", "location"] },
    { key: "b|CrowdFlowObserved", label: "CrowdFlowObserved", count: 10, properties: ["peopleCount", "status"] },
    { key: "c|OSMPlace", label: "OSMPlace", properties: ["name"] },
];

describe("newQueryCondition", () => {
    it("makes an empty row with the default operator and a fresh id", () => {
        const a = newQueryCondition();
        const b = newQueryCondition();
        expect(a).toMatchObject({ property: "", operator: ">", value: "" });
        expect(a.id).not.toBe(b.id);
    });

    it("takes initial values but always makes its own id", () => {
        const c = newQueryCondition({ property: "status", operator: "==", value: '"on"' });
        expect(c).toMatchObject({ property: "status", operator: "==", value: '"on"' });
        expect(c.id).toMatch(/^qbc-/);
    });
});

describe("filterTypes", () => {
    it("matches labels that start with the search, ignoring case and spaces", () => {
        expect(filterTypes(types, " c ").map((t) => t.label)).toEqual(["Camera", "CrowdFlowObserved"]);
        expect(filterTypes(types, "OSM").map((t) => t.label)).toEqual(["OSMPlace"]);
    });

    it("returns every type for an empty search", () => {
        expect(filterTypes(types, "")).toBe(types);
    });
});

describe("allTypesSelected", () => {
    it("is true only when every type is selected", () => {
        expect(allTypesSelected(types, ["a|Camera", "b|CrowdFlowObserved"])).toBe(false);
        expect(allTypesSelected(types, ["c|OSMPlace", "a|Camera", "b|CrowdFlowObserved"])).toBe(true);
    });

    it("is false without types", () => {
        expect(allTypesSelected([], [])).toBe(false);
    });
});

describe("toggleTypeKey", () => {
    it("adds a missing key and removes a present one", () => {
        expect(toggleTypeKey(["a|Camera"], "c|OSMPlace")).toEqual(["a|Camera", "c|OSMPlace"]);
        expect(toggleTypeKey(["a|Camera", "c|OSMPlace"], "a|Camera")).toEqual(["c|OSMPlace"]);
    });
});

describe("totalCount", () => {
    it("sums the known counts", () => {
        expect(totalCount(types)).toBe(13);
    });

    it("is undefined when no type has a count", () => {
        expect(totalCount([types[2]])).toBeUndefined();
    });
});

describe("selectedProperties", () => {
    it("lists the properties of the selected types once each", () => {
        expect(selectedProperties(types, ["a|Camera", "b|CrowdFlowObserved"])).toEqual([
            "status",
            "location",
            "peopleCount",
        ]);
    });

    it("is empty without a selection", () => {
        expect(selectedProperties(types, [])).toEqual([]);
    });
});

describe("selectedAttributes", () => {
    it("joins every attribute of the selected types, sorted, falling back to the properties", () => {
        const withAttributes: QueryBuilderType[] = [
            { key: "a", label: "A", properties: ["level"], attributes: ["level", "location", "owner"] },
            { key: "b", label: "B", properties: ["name", "level"] },
            { key: "c", label: "C", properties: ["skip"] },
        ];
        expect(selectedAttributes(withAttributes, ["a", "b"])).toEqual(["level", "location", "name", "owner"]);
        expect(selectedAttributes(withAttributes, [])).toEqual([]);
    });
});

describe("exists operator", () => {
    it("is offered after the comparisons and needs no value", () => {
        expect(DEFAULT_OPERATORS.map((o) => o.value)).toEqual([
            ">",
            ">=",
            "<",
            "<=",
            "==",
            "!=",
            "~=",
            EXISTS_OPERATOR,
        ]);
        expect(needsValue(EXISTS_OPERATOR)).toBe(false);
        expect(needsValue(">")).toBe(true);
    });

    it("clears the value when a row switches to exists", () => {
        const row = newQueryCondition({ property: "level", operator: ">", value: "3" });
        expect(updateCondition([row], row.id, "operator", EXISTS_OPERATOR)[0]).toMatchObject({
            operator: EXISTS_OPERATOR,
            value: "",
        });
        expect(updateCondition([row], row.id, "operator", "<")[0]).toMatchObject({ operator: "<", value: "3" });
    });
});

describe("operators per attribute kind", () => {
    const values = (kinds: string[] | undefined) => operatorsFor(DEFAULT_OPERATORS, kinds).map((o) => o.value);
    const ALL = [">", ">=", "<", "<=", "==", "!=", "~=", EXISTS_OPERATOR];
    const MATCH = ["==", "!=", "~=", EXISTS_OPERATOR];

    it("offers every operator when the kind is unknown", () => {
        expect(values(undefined)).toEqual(ALL);
        expect(values([])).toEqual(ALL);
        expect(values(["FutureProperty"])).toEqual(ALL);
    });

    it("offers the operators that fit each kind", () => {
        expect(values(["Property"])).toEqual(ALL);
        expect(values(["ListProperty"])).toEqual(ALL);
        expect(values(["Relationship"])).toEqual(MATCH);
        expect(values(["ListRelationship"])).toEqual(MATCH);
        expect(values(["LanguageProperty"])).toEqual(MATCH);
        expect(values(["VocabProperty"])).toEqual(MATCH);
        expect(values(["GeoProperty"])).toEqual([EXISTS_OPERATOR]);
        expect(values(["JsonProperty"])).toEqual([EXISTS_OPERATOR]);
    });

    it("offers only the operators that fit every kind of a mixed attribute", () => {
        expect(values(["Property", "Relationship"])).toEqual(MATCH);
        expect(values(["Relationship", "GeoProperty"])).toEqual([EXISTS_OPERATOR]);
        expect(values(["Relationship", "FutureProperty"])).toEqual(MATCH);
    });

    it("keeps an operator it doesn't know", () => {
        const custom = [...DEFAULT_OPERATORS, { value: "near", label: "near" }];
        expect(operatorsFor(custom, ["GeoProperty"]).map((o) => o.value)).toEqual([EXISTS_OPERATOR, "near"]);
    });
});

describe("selectedAttributeKinds", () => {
    const kinded: QueryBuilderType[] = [
        {
            key: "A",
            label: "A",
            properties: ["owner", "x", "free", "constructor"],
            attributeKinds: { owner: ["Relationship"], x: ["Property"], constructor: ["Property"] },
        },
        {
            key: "B",
            label: "B",
            properties: ["owner", "x"],
            attributeKinds: { owner: ["Relationship"], x: ["Relationship"] },
        },
        { key: "C", label: "C", properties: ["owner", "level"] },
    ];

    it("joins the kinds of the selected types", () => {
        expect(selectedAttributeKinds(kinded, ["A", "B"])).toEqual({
            owner: ["Relationship"],
            x: ["Property", "Relationship"],
            constructor: ["Property"],
        });
    });

    it("leaves an attribute out when one selected type doesn't know its kind", () => {
        expect(selectedAttributeKinds(kinded, ["A", "C"])).toEqual({ x: ["Property"], constructor: ["Property"] });
    });

    it("gives nothing for unselected types or types without kinds", () => {
        expect(selectedAttributeKinds(kinded, [])).toEqual({});
        expect(selectedAttributeKinds(types, ["a|Camera"])).toEqual({});
    });

    it("reads only own entries", () => {
        expect(kindsOf({ x: ["Property"] }, "x")).toEqual(["Property"]);
        expect(kindsOf({ x: ["Property"] }, "toString")).toBeUndefined();
        expect(kindsOf(undefined, "x")).toBeUndefined();
        expect(
            selectedAttributeKinds([{ key: "D", label: "D", properties: ["toString"], attributeKinds: {} }], ["D"]),
        ).toEqual({});
    });
});

describe("setConditionProperty", () => {
    const relationship = operatorsFor(DEFAULT_OPERATORS, ["Relationship"]);
    const geo = operatorsFor(DEFAULT_OPERATORS, ["GeoProperty"]);

    it("keeps an operator that still fits", () => {
        const row = newQueryCondition({ property: "a", operator: "==", value: "x" });
        expect(setConditionProperty([row], row.id, "owner", relationship)[0]).toEqual({
            ...row,
            property: "owner",
        });
    });

    it("switches to the first fitting operator, and clears the value for exists", () => {
        const row = newQueryCondition({ property: "a", operator: ">", value: "3" });
        expect(setConditionProperty([row], row.id, "owner", relationship)[0]).toMatchObject({
            property: "owner",
            operator: "==",
            value: "3",
        });
        expect(setConditionProperty([row], row.id, "location", geo)[0]).toMatchObject({
            property: "location",
            operator: EXISTS_OPERATOR,
            value: "",
        });
    });

    it("leaves other rows alone", () => {
        const rows = [newQueryCondition({ property: "a" }), newQueryCondition({ property: "b" })];
        expect(setConditionProperty(rows, rows[1].id, "c", DEFAULT_OPERATORS)[0]).toBe(rows[0]);
    });
});

describe("condition rows", () => {
    const rows = [newQueryCondition({ property: "status" }), newQueryCondition({ property: "name" })];

    it("updates one field of one row", () => {
        const next = updateCondition(rows, rows[1].id, "value", '"pier"');
        expect(next[1]).toEqual({ ...rows[1], value: '"pier"' });
        expect(next[0]).toBe(rows[0]);
    });

    it("removes a row but keeps the last one", () => {
        const one = removeCondition(rows, rows[0].id);
        expect(one).toEqual([rows[1]]);
        expect(removeCondition(one, rows[1].id)).toBe(one);
    });
});

describe("geoLabel", () => {
    it("shows the label, or the coordinates without one, and the radius", () => {
        expect(geoLabel({ label: "Scheveningen", lat: 52.1, lon: 4.27, radiusKm: 2 })).toBe("Scheveningen · 2 km");
        expect(geoLabel({ lat: 52.1, lon: 4.27, radiusKm: 0.5 })).toBe("52.1°, 4.27° · 0.5 km");
    });

    it("says when no region is set", () => {
        expect(geoLabel(null)).toBe("No region set");
    });
});

describe("sameGeo", () => {
    const geo = { label: "Pier", lat: 52.1, lon: 4.27, radiusKm: 2 };

    it("compares every field", () => {
        expect(sameGeo(geo, { ...geo })).toBe(true);
        expect(sameGeo(geo, { ...geo, radiusKm: 3 })).toBe(false);
        expect(sameGeo(geo, { ...geo, label: "Other" })).toBe(false);
    });

    it("handles null", () => {
        expect(sameGeo(null, null)).toBe(true);
        expect(sameGeo(geo, null)).toBe(false);
    });
});

describe("geoFromInputs", () => {
    it("reads numbers and numeric strings", () => {
        expect(geoFromInputs(52.1, "4.27", "2")).toEqual({ lat: 52.1, lon: 4.27, radiusKm: 2 });
    });

    it("adds a trimmed label when one is given", () => {
        expect(geoFromInputs(52.1, 4.27, 2, " Pier ")).toEqual({ label: "Pier", lat: 52.1, lon: 4.27, radiusKm: 2 });
        expect(geoFromInputs(52.1, 4.27, 2, "  ")).toEqual({ lat: 52.1, lon: 4.27, radiusKm: 2 });
    });

    it("is null for empty, non-numeric or out-of-range input", () => {
        expect(geoFromInputs("", 4.27, 2)).toBeNull();
        expect(geoFromInputs("abc", 4.27, 2)).toBeNull();
        expect(geoFromInputs(91, 4.27, 2)).toBeNull();
        expect(geoFromInputs(52.1, -181, 2)).toBeNull();
        expect(geoFromInputs(52.1, 4.27, 0)).toBeNull();
    });
});

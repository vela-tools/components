import { describe, expect, it } from "vitest";
import { buildNgsiQuery, parseConditions, parseNgsiQuery, QueryParseError } from "../../src/query/ngsiQuery";

const SDM = "https://smartdatamodels.org/dataModel.Transportation/";
const crowd = { type: "CrowdFlowObserved", contextUri: SDM };
const centre = { label: "Centre", lat: 52.0705, lon: 4.3007, radiusKm: 1.5 };

describe("buildNgsiQuery", () => {
    it("writes nothing for an empty query", () => {
        expect(buildNgsiQuery({})).toBe("");
    });

    it("writes types with their context, comma separated", () => {
        expect(buildNgsiQuery({ types: [crowd, { type: "Camera" }] })).toBe(`type=${SDM}CrowdFlowObserved,Camera`);
    });

    it("joins complete conditions with ; and skips incomplete rows", () => {
        const conditions = [
            { property: "peopleCount", operator: ">", value: "10" },
            { property: "status", operator: "==", value: '"open"' },
            { property: "speed", operator: ">", value: "" },
            { property: "", operator: "<", value: "3" },
        ];
        expect(buildNgsiQuery({ conditions })).toBe('q=peopleCount>10;status=="open"');
    });

    it("puts a ready q before the conditions", () => {
        expect(buildNgsiQuery({ q: "a>1", conditions: [{ property: "b", operator: "<", value: "2" }] })).toBe(
            "q=a>1;b<2",
        );
    });

    it("writes a geo filter as near a point, in whole metres", () => {
        expect(buildNgsiQuery({ geo: { ...centre, radiusKm: 1.1 } })).toBe(
            "geometry=Point&coordinates=[4.3007,52.0705]&georel=near;maxDistance==1100",
        );
    });

    it("writes types, conditions, geo, limit and offset in that order", () => {
        expect(
            buildNgsiQuery({
                types: [crowd],
                conditions: [{ property: "peopleCount", operator: ">", value: "10" }],
                geo: centre,
                limit: 20,
                offset: 40,
            }),
        ).toBe(
            `type=${SDM}CrowdFlowObserved&q=peopleCount>10&geometry=Point&coordinates=[4.3007,52.0705]&georel=near;maxDistance==1500&limit=20&offset=40`,
        );
    });
});

describe("buildNgsiQuery with the newer members", () => {
    it("writes them after the type, as typed by the user", () => {
        expect(
            buildNgsiQuery({
                types: [{ type: "Building" }],
                ids: ["urn:a"],
                idPattern: ".*b00[1-3]",
                q: "a>1|b>2",
                pick: ["name"],
                extra: { orderBy: "name" },
            }),
        ).toBe("type=Building&id=urn:a&idPattern=.*b00[1-3]&q=a>1|b>2&pick=name&orderBy=name");
    });
});

describe("parseNgsiQuery", () => {
    it("reads back what buildNgsiQuery writes, keeping the known type refs", () => {
        const query = {
            types: [crowd],
            q: "peopleCount>10",
            geo: { lat: 52.0705, lon: 4.3007, radiusKm: 1.5 },
            limit: 20,
            offset: 40,
        };
        expect(parseNgsiQuery(buildNgsiQuery(query), [crowd])).toEqual(query);
    });

    it("keeps unknown types as plain names", () => {
        expect(parseNgsiQuery("type=A,B")).toEqual({ types: [{ type: "A" }, { type: "B" }] });
    });

    it("reads percent-encoded values and leaves a literal % alone", () => {
        expect(parseNgsiQuery("q=name%3D%3D%22x%22")).toEqual({ q: 'name=="x"' });
        expect(parseNgsiQuery("q=rate<50%")).toEqual({ q: "rate<50%" });
    });

    it("reads an empty string as an empty query", () => {
        expect(parseNgsiQuery("")).toEqual({});
    });

    it("reads every modelled parameter into its member", () => {
        expect(
            parseNgsiQuery(
                "type=A|B&id=urn:a,urn:b&idPattern=urn:.*&q=a>1&scopeQ=/x/#&geoproperty=observationSpace&pick=name,level&omit=location&lang=sl&limit=5&offset=10",
            ),
        ).toEqual({
            types: [{ type: "A" }, { type: "B" }],
            ids: ["urn:a", "urn:b"],
            idPattern: "urn:.*",
            q: "a>1",
            scopeQ: "/x/#",
            geoproperty: "observationSpace",
            pick: ["name", "level"],
            omit: ["location"],
            lang: "sl",
            limit: 5,
            offset: 10,
        });
    });

    it("keeps every other parameter in extra, as typed", () => {
        expect(parseNgsiQuery("type=A&orderBy=name;desc&attrs=x&options=sysAttrs&datasetId=urn:ds:a")).toEqual({
            types: [{ type: "A" }],
            extra: { orderBy: "name;desc", attrs: "x", options: "sysAttrs", datasetId: "urn:ds:a" },
        });
    });

    it.each([
        ["format=keyValues", '"format=keyValues"'],
        ["format=concise", '"format=concise"'],
        ["format=simplified", '"format=simplified"'],
        ["options=keyValues", '"options=keyValues"'],
        ["options=sysAttrs,concise", '"options=concise"'],
    ])("rejects %s, since entities are always read as normalized", (text, named) => {
        expect(() => parseNgsiQuery(`type=A&${text}`)).toThrow(QueryParseError);
        expect(() => parseNgsiQuery(`type=A&${text}`)).toThrow(named);
    });

    it("accepts format=normalized", () => {
        expect(parseNgsiQuery("type=A&format=normalized")).toEqual({
            types: [{ type: "A" }],
            extra: { format: "normalized" },
        });
    });

    it("keeps a type expression with AND groups as typed", () => {
        expect(parseNgsiQuery("type=(A;B),C")).toEqual({ extra: { type: "(A;B),C" } });
    });

    it("ignores empty values", () => {
        expect(parseNgsiQuery("type=&id=&q=&pick=,&lang=&limit=")).toEqual({});
    });

    it("reads a near;maxDistance query around a Point as the circle, with or without geometry", () => {
        const circle = { geo: { lat: 46.05, lon: 14.5, radiusKm: 1.5 } };
        expect(parseNgsiQuery("georel=near;maxDistance==1500&coordinates=[14.5,46.05]")).toEqual(circle);
        expect(parseNgsiQuery("geometry=Point&coordinates=[14.5,46.05]&georel=near;maxDistance==1500")).toEqual(circle);
    });

    it("reads every other geo query as a shape", () => {
        const square = [
            [
                [14.49, 46.02],
                [14.51, 46.02],
                [14.51, 46.03],
                [14.49, 46.02],
            ],
        ];
        expect(parseNgsiQuery(`georel=within&geometry=Polygon&coordinates=${JSON.stringify(square)}`)).toEqual({
            geoShape: { georel: "within", geometry: "Polygon", coordinates: square },
        });
        expect(parseNgsiQuery("georel=near;minDistance==200&geometry=Point&coordinates=[14.5,46]")).toEqual({
            geoShape: { georel: "near;minDistance==200", geometry: "Point", coordinates: [14.5, 46] },
        });
        expect(
            parseNgsiQuery("georel=intersects&geometry=LineString&coordinates=[[14.49,46.02],[14.51,46.02]]"),
        ).toEqual({
            geoShape: {
                georel: "intersects",
                geometry: "LineString",
                coordinates: [
                    [14.49, 46.02],
                    [14.51, 46.02],
                ],
            },
        });
        expect(
            parseNgsiQuery("georel=near;maxDistance==10&geometry=MultiPoint&coordinates=[[1,2],[3,4]]").geoShape,
        ).toMatchObject({ geometry: "MultiPoint" });
    });

    it("refuses malformed values with a reason", () => {
        const fails = (text: string, message: string) => {
            expect(() => parseNgsiQuery(text)).toThrow(QueryParseError);
            expect(() => parseNgsiQuery(text)).toThrow(message);
        };
        fails("geometry=Polygon&coordinates=[1,2]", '"georel"');
        fails("georel=within&geometry=Polygon", '"coordinates"');
        fails("georel=within&coordinates=[[[1,2]]]", '"geometry"');
        fails("georel=nearby&geometry=Point&coordinates=[1,2]", "not a geo relation");
        fails("georel=near;maxDistance==x&geometry=Point&coordinates=[1,2]", "not a geo relation");
        fails("georel=within&geometry=GeometryCollection&coordinates=[]", "not supported");
        fails("georel=within&geometry=Polygon&coordinates=[1,2", "JSON array");
        fails("georel=within&geometry=Polygon&coordinates=[1,2]", "don't fit a Polygon");
        fails("georel=equals&geometry=Point&coordinates=[[1,2]]", "don't fit a Point");
        fails("limit=-1", "limit");
        fails("offset=1.5", "offset");
    });

    it("reads back what buildNgsiQuery writes for every member", () => {
        const query = {
            types: [crowd],
            ids: ["urn:a"],
            idPattern: "urn:.*",
            q: "a>1|b<2",
            scopeQ: "/x",
            geoShape: {
                georel: "within",
                geometry: "MultiPolygon" as const,
                coordinates: [
                    [
                        [
                            [1, 2],
                            [3, 4],
                            [1, 2],
                        ],
                    ],
                ],
            },
            geoproperty: "location",
            pick: ["name"],
            omit: ["level"],
            lang: "sl",
            limit: 1,
            offset: 2,
            extra: { orderBy: "name", options: "sysAttrs" },
        };
        expect(parseNgsiQuery(buildNgsiQuery(query), [crowd])).toEqual(query);
    });
});

describe("parseConditions with exists", () => {
    it("reads a bare attribute as an exists row", () => {
        expect(parseConditions("level;temperature.observedAt;address[city]")).toEqual([
            { property: "level", operator: "exists", value: "" },
            { property: "temperature.observedAt", operator: "exists", value: "" },
            { property: "address[city]", operator: "exists", value: "" },
        ]);
    });

    it("skips non-existence and groups", () => {
        expect(parseConditions('!level;(a|b);name=="x"')).toEqual([{ property: "name", operator: "==", value: '"x"' }]);
    });

    it("writes an exists condition as the bare attribute", () => {
        expect(
            buildNgsiQuery({
                conditions: [
                    { property: "level", operator: "exists", value: "" },
                    { property: "a", operator: ">", value: "1" },
                    { property: "b", operator: ">", value: "" },
                ],
            }),
        ).toBe("q=level;a>1");
    });
});

describe("parseConditions", () => {
    it("splits a q string into rows and skips parts that are not a comparison", () => {
        expect(parseConditions('peopleCount>=10;status=="open";(a|b)')).toEqual([
            { property: "peopleCount", operator: ">=", value: "10" },
            { property: "status", operator: "==", value: '"open"' },
        ]);
    });
});

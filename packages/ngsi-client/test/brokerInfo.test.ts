import { describe, expect, it, vi } from "vitest";
import { BASE, mockFetch, type Fixture } from "./fixtures/mockFetch";
import { createBrokerInfoSource } from "../src/brokerInfo";
import { createHttp } from "../src/http";
import type { NgsiLdClientConfig } from "../src/config";

const json = (body: unknown): Fixture => ({ status: 200, headers: { "content-type": "application/json" }, body });

function source(fixture: Fixture, config: Partial<NgsiLdClientConfig> = {}) {
    const fetch = mockFetch({ "GET /jsonldContexts": fixture });
    const onInvalid = vi.fn();
    const cfg = { url: BASE, fetch, onInvalid, ...config };
    return { src: createBrokerInfoSource(createHttp(cfg), cfg), fetch, onInvalid };
}

describe("listContexts", () => {
    it("lists the stored contexts and skips Scorpio's junk entry", async () => {
        const { src, fetch, onInvalid } = source(
            json([
                "http://localhost:9090/ngsi-ld/v1/jsonldContexts/%29%24%25%5E%26",
                "http://localhost:9090/ngsi-ld/v1/jsonldContexts/urn%3Aece4de39878cf845074616a513314804",
            ]),
        );
        expect(await src.listContexts()).toEqual([
            "http://localhost:9090/ngsi-ld/v1/jsonldContexts/urn%3Aece4de39878cf845074616a513314804",
        ]);
        expect(new URL(String(fetch.mock.calls[0][0])).pathname).toBe("/ngsi-ld/v1/jsonldContexts");
        expect(onInvalid).toHaveBeenCalledTimes(1);
        expect(onInvalid).toHaveBeenCalledWith({
            kind: "context",
            value: "http://localhost:9090/ngsi-ld/v1/jsonldContexts/%29%24%25%5E%26",
            reason: "skipped because its last path segment has no letters or digits",
        });
    });

    it("skips values that aren't http(s) URLs and repeated ones", async () => {
        const { src, onInvalid } = source(
            json([
                "https://a.example/context.jsonld",
                "https://a.example/context.jsonld",
                "not a url",
                "ftp://a.example/context.jsonld",
                7,
                "https://b.example/ctx/v1.jsonld",
            ]),
        );
        expect(await src.listContexts()).toEqual([
            "https://a.example/context.jsonld",
            "https://b.example/ctx/v1.jsonld",
        ]);
        expect(onInvalid.mock.calls.map(([item]) => item.reason)).toEqual([
            "skipped because it is not a URL",
            "skipped because it is not an http(s) URL",
            "skipped because it is not a URL",
        ]);
    });

    it("reads a single context compacted to a string, and an empty answer", async () => {
        expect(await source(json("https://a.example/context.jsonld")).src.listContexts()).toEqual([
            "https://a.example/context.jsonld",
        ]);
        expect(await source(json([])).src.listContexts()).toEqual([]);
        expect(await source({ status: 200, headers: {}, body: null }).src.listContexts()).toEqual([]);
    });

    it("throws the broker's error", async () => {
        const { src } = source({ status: 405, headers: {}, body: "Method Not Allowed" });
        await expect(src.listContexts()).rejects.toMatchObject({ name: "NgsiClientError", status: 405 });
    });

    it("sends the tenant", async () => {
        const { src, fetch } = source(json([]), { tenant: "city" });
        await src.listContexts();
        expect((fetch.mock.calls[0][1]!.headers as Record<string, string>)["NGSILD-Tenant"]).toBe("city");
    });
});

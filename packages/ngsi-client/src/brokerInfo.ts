import type { BrokerInfoSource } from "@vela-tools/ngsi";
import { z } from "zod";
import type { NgsiLdClientConfig } from "./config";
import type { Http } from "./http";
import { NgsiValidationError } from "./entities";
import { reasonOf } from "./schemas";

const contextListSchema = z.union([z.array(z.unknown()), z.unknown().transform((value) => [value])]);

function lastSegment(url: URL): string {
    const segment = url.pathname.split("/").filter(Boolean).at(-1) ?? "";
    try {
        return decodeURIComponent(segment);
    } catch {
        return segment;
    }
}

function contextIssue(value: unknown): string | null {
    if (typeof value !== "string") return "it is not a URL";
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return "it is not a URL";
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") return "it is not an http(s) URL";
    if (!/[\p{L}\p{N}]/u.test(lastSegment(url))) return "its last path segment has no letters or digits";
    return null;
}

export function createBrokerInfoSource(http: Http, config: NgsiLdClientConfig): BrokerInfoSource {
    return {
        async listContexts(opts) {
            const { body } = await http.request("GET", "/jsonldContexts", { signal: opts?.signal });
            const r = contextListSchema.safeParse(body ?? []);
            if (!r.success)
                throw new NgsiValidationError(
                    `The broker's list of contexts can't be read: ${reasonOf(r.error)}`,
                    body,
                );
            const contexts: string[] = [];
            for (const value of r.data) {
                const issue = contextIssue(value);
                if (issue) config.onInvalid?.({ kind: "context", value, reason: `skipped because ${issue}` });
                else if (!contexts.includes(value as string)) contexts.push(value as string);
            }
            return contexts;
        },
    };
}

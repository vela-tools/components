import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrokerInfoSource, NgsiAdapters } from "../../src/adapters";
import { useSourceIdentity } from "../../src/hooks/useSourceIdentity";
import { NgsiProvider } from "../../src/runtime/NgsiProvider";
import { createMockNgsiAdapter } from "../../src/testing/createMockNgsiAdapter";
import type { SourceIdentity } from "../../src/types";

const IDENTITY: SourceIdentity = { id: "urn:cs:1", alias: "local", uptime: "PT5M", timeAt: "2026-12-01T10:00:00Z" };

let queryClient: QueryClient;
let adapters: NgsiAdapters;
let sourceIdentity: ReturnType<typeof vi.fn<BrokerInfoSource["sourceIdentity"]>>;

beforeEach(() => {
    queryClient = new QueryClient();
    sourceIdentity = vi.fn<BrokerInfoSource["sourceIdentity"]>(async () => IDENTITY);
    adapters = { ...createMockNgsiAdapter(), brokerInfo: { listContexts: async () => [], sourceIdentity } };
});

afterEach(cleanup);

function Wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            <NgsiProvider broker={{ id: "test", name: "Test" }} adapters={adapters}>
                {children}
            </NgsiProvider>
        </QueryClientProvider>
    );
}

describe("useSourceIdentity", () => {
    it("gives the broker's identity", async () => {
        const { result } = renderHook(() => useSourceIdentity(), { wrapper: Wrapper });
        expect(result.current).toEqual({ identity: null, isLoading: true });
        await waitFor(() => expect(result.current).toEqual({ identity: IDENTITY, isLoading: false }));
        expect(queryClient.getQueryData(["ngsi", "test", "sourceIdentity"])).toEqual(IDENTITY);
    });

    it("gives null when the broker doesn't describe itself or the request fails, asking once", async () => {
        sourceIdentity.mockResolvedValueOnce(null);
        const first = renderHook(() => useSourceIdentity(), { wrapper: Wrapper });
        await waitFor(() => expect(first.result.current.isLoading).toBe(false));
        expect(first.result.current.identity).toBeNull();

        queryClient = new QueryClient();
        sourceIdentity.mockReset();
        sourceIdentity.mockRejectedValue(new Error("boom"));
        const second = renderHook(() => useSourceIdentity(), { wrapper: Wrapper });
        await waitFor(() => expect(second.result.current.isLoading).toBe(false));
        expect(second.result.current.identity).toBeNull();
        expect(sourceIdentity).toHaveBeenCalledTimes(1);
    });

    it("asks for nothing when the adapter has no broker info", () => {
        const { brokerInfo: _, ...rest } = adapters;
        adapters = rest;
        const { result } = renderHook(() => useSourceIdentity(), { wrapper: Wrapper });
        expect(result.current).toEqual({ identity: null, isLoading: false });
        expect(sourceIdentity).not.toHaveBeenCalled();
    });
});

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { BrokerInfoSource, NgsiAdapters } from "../../src/adapters";
import { useBrokerContexts } from "../../src/hooks/useBrokerContexts";
import { NgsiProvider } from "../../src/runtime/NgsiProvider";
import { createMockNgsiAdapter } from "../../src/testing/createMockNgsiAdapter";

let queryClient: QueryClient;
let adapters: NgsiAdapters;
let listContexts: ReturnType<typeof vi.fn<BrokerInfoSource["listContexts"]>>;

beforeEach(() => {
    queryClient = new QueryClient();
    listContexts = vi.fn<BrokerInfoSource["listContexts"]>(async () => ["https://a.example/context.jsonld"]);
    adapters = { ...createMockNgsiAdapter(), brokerInfo: { listContexts, sourceIdentity: async () => null } };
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

describe("useBrokerContexts", () => {
    it("gives the broker's contexts", async () => {
        const { result } = renderHook(() => useBrokerContexts(), { wrapper: Wrapper });
        expect(result.current).toEqual([]);
        await waitFor(() => expect(result.current).toEqual(["https://a.example/context.jsonld"]));
        expect(queryClient.getQueryData(["ngsi", "test", "contexts"])).toEqual(["https://a.example/context.jsonld"]);
    });

    it("gives none, asking once, when the broker fails", async () => {
        listContexts.mockRejectedValue(new Error("405"));
        const { result } = renderHook(() => useBrokerContexts(), { wrapper: Wrapper });
        await waitFor(() => expect(queryClient.getQueryState(["ngsi", "test", "contexts"])?.status).toBe("error"));
        expect(result.current).toEqual([]);
        expect(listContexts).toHaveBeenCalledTimes(1);
    });

    it("asks for nothing when the adapter has no broker info", () => {
        const { brokerInfo: _, ...rest } = adapters;
        adapters = rest;
        const { result } = renderHook(() => useBrokerContexts(), { wrapper: Wrapper });
        expect(result.current).toEqual([]);
        expect(listContexts).not.toHaveBeenCalled();
    });
});

import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NgsiBrokersProvider } from "../../src/brokers/NgsiBrokersProvider";
import { createMockNgsiAdapter, defaultMockFixtures } from "../../src/testing/createMockNgsiAdapter";
import { BrokerConnector } from "../../src/composites/BrokerConnector";

const STORED = "https://a.example/ngsi-ld/v1/jsonldContexts/urn%3Aabc";
const createAdapters = () => createMockNgsiAdapter({ ...defaultMockFixtures(), contexts: [STORED] });

beforeEach(() => {
    localStorage.clear();
});

afterEach(cleanup);

function renderConnector(contextField?: boolean, tenantField?: boolean, overview?: boolean) {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
        <MantineProvider>
            <QueryClientProvider client={queryClient}>
                <NgsiBrokersProvider
                    defaultBrokers={[{ name: "Den Haag", url: "https://a.example/ngsi-ld/v1" }]}
                    createAdapters={createAdapters}
                >
                    <BrokerConnector contextField={contextField} tenantField={tenantField} overview={overview} />
                </NgsiBrokersProvider>
            </QueryClientProvider>
        </MantineProvider>,
    );
}

const card = () => screen.getByRole("button", { name: /Broker ·/ });

async function openDetails() {
    fireEvent.click(card());
    return within(await screen.findByRole("dialog"));
}

describe("BrokerConnector", () => {
    it("shows the selected broker and lists the brokers in its details", async () => {
        renderConnector();
        expect(within(card()).getByText("Den Haag")).toBeTruthy();
        const dialog = await openDetails();
        expect(dialog.getByText("NGSI-LD brokers")).toBeTruthy();
        expect((dialog.getByLabelText("Den Haag") as HTMLInputElement).checked).toBe(true);
        expect((dialog.getByLabelText("Delete Den Haag") as HTMLButtonElement).disabled).toBe(true);
    });

    it("adds a broker and connects to it when selected", async () => {
        renderConnector();
        const dialog = await openDetails();
        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        expect((dialog.getByLabelText("Context URL") as HTMLInputElement).value).toBe(
            "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld",
        );
        fireEvent.change(dialog.getByLabelText("Broker name"), { target: { value: "Rotterdam" } });
        fireEvent.change(dialog.getByLabelText("Broker URL"), { target: { value: "https://b.example/ngsi-ld/v1" } });
        fireEvent.click(dialog.getByRole("button", { name: "Save" }));

        fireEvent.click(await dialog.findByLabelText("Rotterdam"));
        await waitFor(() => expect(within(card()).getByText("Rotterdam")).toBeTruthy());
        expect(within(card()).getByText("https://b.example/ngsi-ld/v1")).toBeTruthy();
    });

    it("flags a taken name", async () => {
        renderConnector();
        const dialog = await openDetails();
        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        fireEvent.change(dialog.getByLabelText("Broker name"), { target: { value: "Den Haag" } });
        fireEvent.change(dialog.getByLabelText("Broker URL"), { target: { value: "https://b.example" } });
        expect(dialog.getByText("A broker with this name already exists.")).toBeTruthy();
        expect((dialog.getByRole("button", { name: "Save" }) as HTMLButtonElement).disabled).toBe(true);
    });

    it("adds a broker with a tenant and shows the tenant once it is selected", async () => {
        renderConnector();
        const dialog = await openDetails();
        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        expect((dialog.getByLabelText("Tenant") as HTMLInputElement).value).toBe("");
        fireEvent.change(dialog.getByLabelText("Broker name"), { target: { value: "City" } });
        fireEvent.change(dialog.getByLabelText("Broker URL"), { target: { value: "https://a.example/ngsi-ld/v1" } });
        fireEvent.change(dialog.getByLabelText("Tenant"), { target: { value: " city " } });
        fireEvent.click(dialog.getByRole("button", { name: "Save" }));

        expect(await dialog.findByText("https://a.example/ngsi-ld/v1 · tenant city")).toBeTruthy();
        fireEvent.click(dialog.getByLabelText("City"));
        await waitFor(() =>
            expect(within(card()).getByText("https://a.example/ngsi-ld/v1 · tenant city")).toBeTruthy(),
        );

        fireEvent.click(dialog.getByLabelText("Edit City"));
        expect((dialog.getByLabelText("Tenant") as HTMLInputElement).value).toBe("city");
    });

    it("offers the selected broker's stored contexts, and none for a new broker", async () => {
        renderConnector();
        const dialog = await openDetails();
        fireEvent.click(dialog.getByLabelText("Edit Den Haag"));
        const context = () => dialog.getByLabelText("Context URL", { selector: "input" });
        await waitFor(() => expect(context().getAttribute("role")).toBe("combobox"));
        fireEvent.click(context());
        expect((await screen.findAllByRole("option", { hidden: true })).map((o) => o.textContent)).toEqual([
            "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld",
            STORED,
        ]);
        fireEvent.click(dialog.getByRole("button", { name: "Cancel" }));

        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        expect(context().getAttribute("role")).toBeNull();
        fireEvent.click(context());
        expect(screen.queryAllByRole("option", { hidden: true })).toHaveLength(0);
    });

    it("shows the broker overview above the brokers, unless turned off", async () => {
        renderConnector();
        const dialog = await openDetails();
        expect(dialog.getByText("Entity types")).toBeTruthy();
        expect(dialog.getByText("URL").closest("tr")?.querySelector("td")?.textContent).toBe(
            "https://a.example/ngsi-ld/v1",
        );
        cleanup();
        renderConnector(undefined, undefined, false);
        expect((await openDetails()).queryByText("Entity types")).toBeNull();
    });

    it("can leave out the tenant field", async () => {
        renderConnector(undefined, false);
        const dialog = await openDetails();
        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        expect(dialog.queryByLabelText("Tenant")).toBeNull();
        expect(dialog.getByLabelText("Context URL")).toBeTruthy();
    });

    it("can leave out the context URL field", async () => {
        renderConnector(false);
        const dialog = await openDetails();
        fireEvent.click(dialog.getByRole("button", { name: "New broker" }));
        expect(dialog.queryByLabelText("Context URL")).toBeNull();
    });
});

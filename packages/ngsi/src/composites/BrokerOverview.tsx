import type { CSSProperties, ReactNode } from "react";
import { Table, Text } from "@mantine/core";
import { useEntityTypes } from "../hooks/useEntityTypes";
import { useNgsi } from "../hooks/useNgsi";
import { useSourceIdentity } from "../hooks/useSourceIdentity";

export type BrokerOverviewProps = {
    className?: string;
    style?: CSSProperties;
};

function Row({ label, children }: { label: string; children: ReactNode }) {
    return (
        <Table.Tr>
            <Table.Th w={110} fw={500} c="dimmed">
                {label}
            </Table.Th>
            <Table.Td style={{ wordBreak: "break-all" }}>{children}</Table.Td>
        </Table.Tr>
    );
}

export function BrokerOverview({ className, style }: BrokerOverviewProps) {
    const { broker } = useNgsi();
    const types = useEntityTypes();
    const { identity, isLoading } = useSourceIdentity();

    return (
        <Table fz="xs" verticalSpacing={2} withRowBorders={false} className={className} style={style}>
            <Table.Tbody>
                {broker.url && <Row label="URL">{broker.url}</Row>}
                {broker.contextUrl && <Row label="Context">{broker.contextUrl}</Row>}
                <Row label="Tenant">{broker.tenant ?? "default"}</Row>
                <Row label="Entity types">{types.data ? types.data.length : "–"}</Row>
                {identity ? (
                    <>
                        <Row label="Alias">{identity.alias}</Row>
                        <Row label="Uptime">{identity.uptime}</Row>
                        <Row label="Broker time">{identity.timeAt}</Row>
                    </>
                ) : (
                    <Row label="Identity">
                        <Text component="span" fz="xs" c="dimmed">
                            {isLoading ? "Loading…" : "The broker doesn't describe itself (/info/sourceIdentity)."}
                        </Text>
                    </Row>
                )}
            </Table.Tbody>
        </Table>
    );
}

import { useEffect, useRef, useState, type RefObject } from "react";
import { TabulatorFull as Tabulator, type ColumnDefinition, type Options, type RowComponent } from "tabulator-tables";
import type { EntityRow } from "../../utils/entity";

export type EntityTablePaging = {
    page: number;
    total?: number;
    onPageChange: (page: number) => void;
};

type UseEntityTableOptions = {
    rows: EntityRow[];
    columnDefs: ColumnDefinition[];
    selectedId?: string | null;
    pageSize: number;
    paging?: EntityTablePaging;
    onRowClick?: (row: EntityRow) => void;
};

type RemotePage = { data: EntityRow[]; last_page: number; last_row?: number };

function lastPage(page: number, size: number, rows: number, total: number | undefined) {
    if (total !== undefined) return Math.max(1, Math.ceil(total / size));
    return rows < size ? page : page + 1;
}

function syncSelection(table: Tabulator, id: string | null | undefined, followPage: boolean) {
    table.deselectRow();
    const row = id ? table.getRow(id) : false;
    if (row) {
        row.select();
        if (followPage) void table.setPageToRow(row);
    }
}

export function useEntityTable(
    containerRef: RefObject<HTMLDivElement | null>,
    { rows, columnDefs, selectedId, pageSize, paging, onRowClick }: UseEntityTableOptions,
) {
    const tableRef = useRef<Tabulator | null>(null);
    const [ready, setReady] = useState(false);

    const onRowClickRef = useRef(onRowClick);
    const selectedIdRef = useRef(selectedId);
    const remoteRef = useRef({ rows, paging });
    const initialRef = useRef({ columnDefs, pageSize, remote: paging !== undefined, page: paging?.page ?? 1 });

    useEffect(() => {
        onRowClickRef.current = onRowClick;
        selectedIdRef.current = selectedId;
        remoteRef.current = { rows, paging };
    });

    useEffect(() => {
        if (!containerRef.current) return;
        const { columnDefs, pageSize, remote, page } = initialRef.current;
        const pagingOptions: Options = remote
            ? {
                  paginationMode: "remote",
                  paginationInitialPage: page,
                  paginationCounter: "rows",
                  dataLoader: false,
                  ajaxURL: "entities",
                  ajaxRequestFunc: (_url: string, _config: unknown, params: { page: number; size: number }) => {
                      const { rows, paging } = remoteRef.current;
                      if (paging && params.page !== paging.page) paging.onPageChange(params.page);
                      const result: RemotePage = {
                          data: rows,
                          last_page: lastPage(params.page, params.size, rows.length, paging?.total),
                          last_row: paging?.total,
                      };
                      return Promise.resolve(result);
                  },
              }
            : { data: [], paginationMode: "local" };
        const table = new Tabulator(containerRef.current, {
            index: "id",
            columns: columnDefs,
            layout: "fitColumns",
            pagination: true,
            paginationSize: pageSize,
            selectableRows: 1,
            ...pagingOptions,
        });
        table.on("tableBuilt", () => setReady(true));
        table.on("rowClick", (_e: UIEvent, row: RowComponent) => onRowClickRef.current?.(row.getData() as EntityRow));
        tableRef.current = table;
        return () => {
            table.destroy();
            tableRef.current = null;
            setReady(false);
        };
    }, [containerRef]);

    const remotePage = paging?.page;
    const remoteTotal = paging?.total;

    useEffect(() => {
        const table = tableRef.current;
        if (!ready || !table || initialRef.current.remote) return;
        const page = table.getPage();
        void table.replaceData(rows).then(() => {
            const max = table.getPageMax();
            if (typeof page === "number" && typeof max === "number" && max > 0) void table.setPage(Math.min(page, max));
            syncSelection(table, selectedIdRef.current, true);
        });
    }, [ready, rows]);

    useEffect(() => {
        const table = tableRef.current;
        if (!ready || !table || !initialRef.current.remote || remotePage === undefined) return;
        void table.setPage(remotePage).then(() => syncSelection(table, selectedIdRef.current, false));
    }, [ready, rows, remotePage, remoteTotal]);

    useEffect(() => {
        if (ready && tableRef.current) tableRef.current.setColumns(columnDefs);
    }, [ready, columnDefs]);

    useEffect(() => {
        if (ready && tableRef.current) tableRef.current.setPageSize(pageSize);
    }, [ready, pageSize]);

    useEffect(() => {
        if (ready && tableRef.current) syncSelection(tableRef.current, selectedId, !initialRef.current.remote);
    }, [ready, selectedId]);
}

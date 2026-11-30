import { ColumnChooser, Error, FiltersToggle, Grid, SysAttrsToggle, Toolbar } from "./parts";

export const EntityTable = {
    Grid,
    Toolbar,
    FiltersToggle,
    SysAttrsToggle,
    ColumnChooser,
    Error,
};

export type EntityTableParts = typeof EntityTable;

export { EntityTableProvider, useEntityTableContext } from "./EntityTable.context";
export type { EntityTableContextValue } from "./EntityTable.context";
export type {
    EntityTableColumnChooserProps,
    EntityTableFiltersToggleProps,
    EntityTablePartProps,
    EntityTableSysAttrsToggleProps,
    EntityTableToolbarProps,
} from "./parts";

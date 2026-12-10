import { useMemo, useState } from "react";
import useLanguage from "../../context/useLanguage";

const collator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: "base",
});

const getSortValue = (row, column) =>
  typeof column.sortValue === "function"
    ? column.sortValue(row)
    : row[column.accessor];

export default function DataTable({
  columns,
  data,
  onEdit,
  onDelete,
  onCopy,
  ariaLabel,
  pageSize: initialPageSize = 10,
}) {
  const { t } = useLanguage();
  const [sort, setSort] = useState({ key: null, direction: "ascending" });
  const [pagination, setPagination] = useState({ signature: "", page: 0 });
  const [pageSize, setPageSize] = useState(initialPageSize);
  const pageSignature = data
    .map(
      (row, index) =>
        row.id ??
        row.checkpointCode ??
        row.agentCode ??
        row.deviceCode ??
        row.nom ??
        index,
    )
    .join("\u001f");
  const page = pagination.signature === pageSignature ? pagination.page : 0;

  const setPage = (update) => {
    setPagination((current) => ({
      signature: pageSignature,
      page:
        typeof update === "function"
          ? update(current.signature === pageSignature ? current.page : 0)
          : update,
    }));
  };

  const sortedData = useMemo(() => {
    if (!sort.key) return data;
    const column = columns.find((item) => item.accessor === sort.key);
    if (!column) return data;

    return [...data].sort((left, right) => {
      const leftValue = getSortValue(left, column);
      const rightValue = getSortValue(right, column);
      const result =
        typeof leftValue === "number" && typeof rightValue === "number"
          ? leftValue - rightValue
          : collator.compare(String(leftValue ?? ""), String(rightValue ?? ""));
      return sort.direction === "ascending" ? result : -result;
    });
  }, [columns, data, sort]);

  const pageCount = Math.max(1, Math.ceil(sortedData.length / pageSize));
  const currentPage = Math.min(page, pageCount - 1);
  const visibleData = sortedData.slice(
    currentPage * pageSize,
    currentPage * pageSize + pageSize,
  );
  const firstVisibleRow = sortedData.length ? currentPage * pageSize + 1 : 0;
  const lastVisibleRow = Math.min((currentPage + 1) * pageSize, sortedData.length);

  const toggleSort = (column) => {
    if (!column.accessor || column.sortable === false) return;
    setSort((current) => ({
      key: column.accessor,
      direction:
        current.key === column.accessor && current.direction === "ascending"
          ? "descending"
          : "ascending",
    }));
    setPage(0);
  };

  return (
    <div className="w-full">
      <div className="w-full overflow-x-auto rounded-lg border border-border">
        <table
          className="w-full border-collapse text-left"
          aria-label={ariaLabel ? t(ariaLabel) : undefined}
        >
          <caption className="sr-only">
            {t(ariaLabel ?? "Tableau de données")}
          </caption>
          <thead className="bg-gray-50">
            <tr className="border-b border-gray-200 text-xs font-semibold uppercase tracking-wide text-text-secondary">
              {columns.map((col, index) => (
                <th
                  key={col.id ?? col.accessor ?? `${col.header}-${index}`}
                  scope="col"
                  aria-sort={
                    sort.key !== col.accessor ? "none" : sort.direction
                  }
                  className={`whitespace-nowrap px-4 py-3 ${
                    col.align === "right" ? "text-right" : ""
                  }`}
                >
                  {col.accessor && col.sortable !== false ? (
                    <button
                      type="button"
                      onClick={() => toggleSort(col)}
                      className="inline-flex items-center gap-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      {col.header}
                      <span aria-hidden="true">
                        {sort.key === col.accessor
                          ? sort.direction === "ascending"
                            ? "↑"
                            : "↓"
                          : "↕"}
                      </span>
                    </button>
                  ) : (
                    col.header
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 text-sm text-text-primary">
            {visibleData.length > 0 ? (
              visibleData.map((row, rowIndex) => (
                <tr
                  key={row.id ?? `${currentPage}-${rowIndex}`}
                  className="transition-colors odd:bg-surface even:bg-gray-50/40 hover:bg-primary/5"
                >
                  {columns.map((col, colIndex) => (
                    <td
                      key={col.id ?? col.accessor ?? `${col.header}-${colIndex}`}
                      className={`px-4 py-3.5 ${
                        col.align === "right" ? "text-right" : ""
                      }`}
                    >
                      {col.render
                        ? col.render(row, { onEdit, onDelete, onCopy })
                        : row[col.accessor]}
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td
                  colSpan={columns.length}
                  className="px-4 py-10 text-center text-sm text-text-secondary"
                >
                  {t("Aucun résultat trouvé.")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-col gap-3 text-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between">
        <p aria-live="polite">
          {firstVisibleRow}–{lastVisibleRow} {t("sur")} {sortedData.length}
        </p>
        {sortedData.length > initialPageSize && (
          <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
            <label className="flex items-center gap-2">
              <span>{t("Lignes par page")}</span>
              <select
                value={pageSize}
                onChange={(event) => {
                  setPageSize(Number(event.target.value));
                  setPage(0);
                }}
                className="rounded-md border border-border bg-surface px-2 py-1 text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                {[10, 25, 50].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((value) => Math.max(0, value - 1))}
                disabled={currentPage === 0}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("Précédent")}
              </button>
              <span aria-live="polite">
                {t("Page")} {currentPage + 1} {t("sur")} {pageCount}
              </span>
              <button
                type="button"
                onClick={() =>
                  setPage((value) => Math.min(pageCount - 1, value + 1))
                }
                disabled={currentPage >= pageCount - 1}
                className="rounded-md border border-border px-3 py-1.5 hover:bg-gray-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
              >
                {t("Suivant")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

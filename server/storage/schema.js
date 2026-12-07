export const tables = {
  periods: { title: "Períodos", fields: ["id", "reference"] },
  entries: {
    title: "Lançamentos",
    fields: [
      "id",
      "period",
      "type",
      "categoryId",
      "description",
      "cents",
      "reference",
      "due",
      "status",
      "effective",
      "include",
      "notes",
      "isInvoice",
      "version",
      "deleted",
    ],
  },
  categories: {
    title: "Categorias",
    fields: ["id", "name", "archived", "version"],
  },
  repasses: { title: "Repasses", fields: ["id", "period", "entryIds"] },
  operations: {
    title: "Operações",
    fields: ["id", "hash", "result", "createdAt"],
  },
};

// Optional table initialized atomically with the first structured installment.
export const installmentTable = {
  title: "Parcelamentos",
  fields: ["id", "seriesId", "number", "total"],
};

export const optionalTables = {
  installments: installmentTable,
  transferNames: { title: "Nomes de grupos", fields: ["id", "name"] },
};

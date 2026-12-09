// Informe mensual de tareas en Excel (formato del cuadro de actividades TDV).
(function (root) {
  "use strict";

  const MONTHS_L = ["Enero","Febrero","Marzo","Abril","Mayo","Junio","Julio","Agosto","Septiembre","Octubre","Noviembre","Diciembre"];
  const ESTADO = { pendiente: "PENDIENTE", ejecucion: "EN EJECUCIÓN", detenida: "DETENIDO", finalizada: "FINALIZADO" };
  const HEADERS = ["MES", "PROYECTO", "ACTIVIDAD", "ESTADO", "DETALLES", "Día estimado de certificación", "# TEST PLAN",
    "FECHA INICIO", "FECHA FIN", "FECHA FIN REAL", "CUMPLE", "COMENTARIOS"];
  const WIDTHS = [12, 12, 38, 16, 50, 14, 14, 14, 14, 16, 10, 40];

  const parse = s => { if (!s || !/^\d{4}-\d{2}-\d{2}/.test(s)) return null; const [y, m, d] = s.slice(0, 10).split("-").map(Number); return Date.UTC(y, m - 1, d); };

  // Días hábiles (lunes a viernes) entre inicio y fin, ambos incluidos.
  function businessDays(start, end) {
    const a = parse(start), b = parse(end);
    if (a == null || b == null || b < a) return 0;
    let n = 0;
    for (let t = a; t <= b; t += 86400000) { const wd = new Date(t).getUTCDay(); if (wd !== 0 && wd !== 6) n++; }
    return n;
  }

  // "Sí" si terminó a tiempo, "No" si terminó tarde, vacío si no ha terminado.
  function cumple(task) {
    if (task.status !== "finalizada" || !task.completed_at) return "";
    return parse(task.completed_at) <= parse(task.end_date) ? "Sí" : "No";
  }

  // Tareas cuyas fechas se cruzan con el mes (ym = "AAAA-MM").
  function tasksInMonth(tasks, ym) {
    const [y, m] = ym.split("-").map(Number);
    const first = Date.UTC(y, m - 1, 1), last = Date.UTC(y, m, 0);
    return tasks.filter(t => parse(t.start_date) <= last && parse(t.end_date) >= first)
      .sort((p, q) => (p.start_date || "").localeCompare(q.start_date || "") || (p.title || "").localeCompare(q.title || ""));
  }

  function buildRows(tasks, ym, projectLabel) {
    const month = MONTHS_L[Number(ym.split("-")[1]) - 1];
    return tasksInMonth(tasks, ym).map(t => ({
      mes: month,
      proyecto: projectLabel,
      actividad: t.title || "",
      estado: ESTADO[t.status] || String(t.status || "").toUpperCase(),
      detalles: t.description || "",
      dias: businessDays(t.start_date, t.end_date),
      testPlan: "No aplica",
      inicio: parse(t.start_date),
      fin: parse(t.end_date),
      finReal: parse(t.completed_at),
      cumple: cumple(t),
      comentarios: t.notes || "",
    }));
  }

  async function toXlsx(rows, ym) {
    const ExcelJS = root.ExcelJS;
    if (!ExcelJS) throw new Error("No se pudo cargar el generador de Excel. Revisa tu conexión y recarga la página.");
    const wb = new ExcelJS.Workbook();
    wb.creator = "Planes de Trabajo";
    wb.created = new Date();
    const ws = wb.addWorksheet("Informe " + ym, { views: [{ state: "frozen", ySplit: 1 }] });
    ws.columns = WIDTHS.map(w => ({ width: w }));

    const border = { top: { style: "thin" }, left: { style: "thin" }, bottom: { style: "thin" }, right: { style: "thin" } };
    const head = ws.addRow(HEADERS);
    head.height = 48;
    head.eachCell(c => {
      c.font = { name: "Arial", bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF4F81BD" } };
      c.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
      c.border = border;
    });

    const date = ms => ms == null ? null : new Date(ms);
    rows.forEach(r => {
      const row = ws.addRow([r.mes, r.proyecto, r.actividad, r.estado, r.detalles, r.dias, r.testPlan,
        date(r.inicio), date(r.fin), date(r.finReal), r.cumple, r.comentarios]);
      row.eachCell({ includeEmpty: true }, (c, col) => {
        c.font = { name: "Arial", size: 10 };
        c.border = border;
        const left = col === 3 || col === 5 || col === 12;
        c.alignment = { horizontal: left ? "left" : "center", vertical: "middle", wrapText: true };
        if (col >= 8 && col <= 10) c.numFmt = "m/d/yyyy";
      });
    });

    const buf = await wb.xlsx.writeBuffer();
    return new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  const api = { businessDays, cumple, tasksInMonth, buildRows, toXlsx, MONTHS_L };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  root.Report = api;
})(typeof window !== "undefined" ? window : globalThis);

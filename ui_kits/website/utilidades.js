// =============================================================================
// Utilidades compartidas por el sitio y el panel. JavaScript plano (sin JSX)
// para que el navegador lo cargue directo.
// =============================================================================

(function () {
  // Enlace de WhatsApp a partir de un teléfono escrito como sea:
  // «55 1234 5678», «+52 (55) 1234-5678», «5215512345678»... Si tiene 10
  // dígitos se asume México (+52). Devuelve '' si no parece un teléfono.
  window.enlaceWhatsApp = function (telefono, texto) {
    var d = String(telefono || '').replace(/\D/g, '');
    if (d.length === 10) d = '52' + d;
    else if (d.length === 13 && d.indexOf('521') === 0) d = '52' + d.slice(3);
    if (d.length < 11) return '';
    return 'https://wa.me/' + d + (texto ? '?text=' + encodeURIComponent(texto) : '');
  };

  // Descarga una lista como archivo de Excel (.xlsx).
  //   nombre   nombre del archivo, sin extensión
  //   filas    arreglo de objetos
  //   columnas arreglo de { titulo, valor: function (fila) } en el orden deseado
  //
  // Usa SheetJS si está cargado (solo el panel lo carga). Si no, descarga un
  // CSV con marca UTF-8, que Excel abre bien con acentos.
  window.descargarExcel = function (nombre, filas, columnas) {
    var fecha = new Date().toISOString().slice(0, 10);
    var archivo = nombre + ' ' + fecha;
    var datos = (filas || []).map(function (f) {
      var o = {};
      columnas.forEach(function (c) {
        var v = c.valor(f);
        o[c.titulo] = v === null || v === undefined ? '' : v;
      });
      return o;
    });

    if (window.XLSX) {
      var hoja = window.XLSX.utils.json_to_sheet(datos, { header: columnas.map(function (c) { return c.titulo; }) });
      // Anchos de columna razonables según el contenido.
      hoja['!cols'] = columnas.map(function (c) {
        var largo = c.titulo.length;
        datos.forEach(function (d) { largo = Math.max(largo, String(d[c.titulo]).length); });
        return { wch: Math.min(Math.max(largo + 2, 10), 60) };
      });
      var libro = window.XLSX.utils.book_new();
      window.XLSX.utils.book_append_sheet(libro, hoja, nombre.slice(0, 31));
      window.XLSX.writeFile(libro, archivo + '.xlsx');
      return;
    }

    var esc = function (v) { var s = String(v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    var csv = [columnas.map(function (c) { return esc(c.titulo); }).join(',')]
      .concat(datos.map(function (d) { return columnas.map(function (c) { return esc(d[c.titulo]); }).join(','); }))
      .join('\r\n');
    var blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = archivo + '.csv';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  };

  // Fecha legible en español de México. Acepta 'AAAA-MM-DD' o una fecha ISO.
  window.fechaLegible = function (v) {
    if (!v) return '';
    var d = /^\d{4}-\d{2}-\d{2}$/.test(v) ? new Date(v + 'T12:00:00') : new Date(v);
    if (isNaN(d)) return String(v);
    return d.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' });
  };
})();

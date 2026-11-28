using System.IO.Compression;
using System.Xml.Linq;

namespace Monferini;

internal static class ExcelSheetReader
{
    private static readonly XNamespace Main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";

    public static (IReadOnlyList<string> Headers, IReadOnlyList<Dictionary<string, string?>> Rows) Read(Stream stream)
    {
        using var archive = new ZipArchive(stream, ZipArchiveMode.Read, leaveOpen: true);
        var sheetEntry = archive.GetEntry("xl/worksheets/sheet1.xml") ??
            throw new InvalidDataException("El archivo no contiene una primera hoja de cálculo válida.");
        var shared = new List<string>();
        if (archive.GetEntry("xl/sharedStrings.xml") is { } stringsEntry)
        {
            using var input = stringsEntry.Open();
            var document = XDocument.Load(input);
            shared.AddRange(document.Root?.Elements(Main + "si").Select(item => string.Concat(item.Descendants(Main + "t").Select(value => value.Value))) ?? []);
        }

        using var sheetStream = sheetEntry.Open();
        var sheet = XDocument.Load(sheetStream);
        var grid = new List<List<string?>>();
        foreach (var row in sheet.Descendants(Main + "sheetData").Elements(Main + "row"))
        {
            var cells = new List<string?>();
            foreach (var cell in row.Elements(Main + "c"))
            {
                var index = ColumnIndex((string?)cell.Attribute("r") ?? "A1");
                while (cells.Count <= index) cells.Add(null);
                var type = (string?)cell.Attribute("t");
                var value = type == "inlineStr"
                    ? string.Concat(cell.Descendants(Main + "t").Select(item => item.Value))
                    : cell.Element(Main + "v")?.Value;
                if (type == "s" && int.TryParse(value, out var stringIndex) && stringIndex >= 0 && stringIndex < shared.Count)
                    value = shared[stringIndex];
                cells[index] = value;
            }
            grid.Add(cells);
            if (grid.Count > 5001) throw new InvalidDataException("El archivo supera el límite de 5000 filas.");
        }

        var headerRow = grid.FirstOrDefault() ?? throw new InvalidDataException("La hoja está vacía.");
        var headers = headerRow.Select((value, index) => string.IsNullOrWhiteSpace(value) ? $"Columna {index + 1}" : value.Trim()).ToArray();
        if (headers.Length == 0 || headers.Length > 100) throw new InvalidDataException("La hoja debe tener entre 1 y 100 columnas.");
        var rows = grid.Skip(1).Where(cells => cells.Any(value => !string.IsNullOrWhiteSpace(value))).Select(cells =>
        {
            var data = new Dictionary<string, string?>(StringComparer.Ordinal);
            for (var index = 0; index < headers.Length; index++) data[headers[index]] = index < cells.Count ? cells[index]?.Trim() : null;
            return data;
        }).ToArray();
        return (headers, rows);
    }

    private static int ColumnIndex(string reference)
    {
        var value = 0;
        foreach (var character in reference.TakeWhile(char.IsAsciiLetter)) value = value * 26 + char.ToUpperInvariant(character) - 'A' + 1;
        return Math.Max(0, value - 1);
    }
}
